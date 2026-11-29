"""Unit and API tests for the OncoPredict coupled model, uncertainty, PINN, and Flask endpoints."""

from __future__ import annotations

import unittest

from backend.app import create_app
from oncopredict import (
    DecisionAction,
    LongitudinalMRI,
    MolecularPathology,
    MRITimepoint,
    PatientPhysiology,
    TreatmentExposure,
    get_preset_by_id,
    get_presets,
    run_prediction,
)
from oncopredict.pinn import run_pinn_training_demo


def _build_domain_objects(preset_dict: dict) -> tuple[LongitudinalMRI, TreatmentExposure, PatientPhysiology, MolecularPathology]:
    mri = LongitudinalMRI(
        timepoints=[MRITimepoint(**tp) for tp in preset_dict["mri"]["timepoints"]],
        image_quality_score=preset_dict["mri"]["image_quality_score"],
    )
    tx = TreatmentExposure(**preset_dict["treatment"])
    phys = PatientPhysiology(**preset_dict["physiology"])
    mol = MolecularPathology(**preset_dict["molecular"])
    return mri, tx, phys, mol


class TestOncoPredictEngine(unittest.TestCase):
    def test_presets_present(self) -> None:
        presets = get_presets()
        self.assertGreaterEqual(len(presets), 4)
        ids = {p["id"] for p in presets}
        self.assertIn("early_responder", ids)
        self.assertIn("pseudo_progression", ids)
        self.assertIn("primary_resistant", ids)

    def test_early_responder_proceeds_with_high_confidence(self) -> None:
        preset = get_preset_by_id("early_responder")
        assert preset is not None
        mri, tx, phys, mol = _build_domain_objects(preset)
        res = run_prediction(mri, tx, phys, mol)

        self.assertGreater(res.response.responder_probability, 0.7)
        self.assertEqual(res.response.predicted_label, "Responder")
        self.assertEqual(res.decision_support.action, DecisionAction.PROCEED)
        self.assertGreater(res.response.early_adc_shift_pct, 8.0)
        self.assertEqual(len(res.response.trajectory), 9)  # Day 0..56 weekly

    def test_primary_resistant_triggers_deferral(self) -> None:
        preset = get_preset_by_id("primary_resistant")
        assert preset is not None
        mri, tx, phys, mol = _build_domain_objects(preset)
        res = run_prediction(mri, tx, phys, mol)

        self.assertLess(res.response.responder_probability, 0.35)
        self.assertEqual(res.response.predicted_label, "Non-Responder")
        self.assertEqual(res.decision_support.action, DecisionAction.CONSIDER_DEFERRAL)

    def test_sparse_and_conflict_increase_uncertainty_and_request_info(self) -> None:
        early = get_preset_by_id("early_responder")
        sparse = get_preset_by_id("sparse_baseline")
        pseudo = get_preset_by_id("pseudo_progression")
        assert early and sparse and pseudo

        res_early = run_prediction(*_build_domain_objects(early))
        res_sparse = run_prediction(*_build_domain_objects(sparse))
        res_pseudo = run_prediction(*_build_domain_objects(pseudo))

        self.assertGreater(res_sparse.uncertainty.epistemic_std, res_early.uncertainty.epistemic_std)
        self.assertGreater(res_pseudo.uncertainty.epistemic_std, res_early.uncertainty.epistemic_std)
        self.assertEqual(res_sparse.decision_support.action, DecisionAction.REQUEST_MORE_INFO)
        self.assertEqual(res_pseudo.decision_support.action, DecisionAction.REQUEST_MORE_INFO)

    def test_pinn_training_reduces_loss(self) -> None:
        metrics = run_pinn_training_demo(epochs=60)
        final_total = metrics.final_data_loss + 25.0 * metrics.final_physics_loss
        self.assertLess(final_total, metrics.initial_loss)
        self.assertGreater(metrics.predicted_day56_volume_cm3, 0.0)
        self.assertGreaterEqual(metrics.mc_dropout_std_cm3, 0.0)

    def test_flask_api_endpoints(self) -> None:
        app = create_app()
        client = app.test_client()

        health_resp = client.get("/api/health")
        self.assertEqual(health_resp.status_code, 200)
        self.assertEqual(health_resp.get_json()["status"], "ok")

        presets_resp = client.get("/api/presets")
        self.assertEqual(presets_resp.status_code, 200)
        presets = presets_resp.get_json()["presets"]
        self.assertGreaterEqual(len(presets), 4)

        pred_resp = client.post("/api/predict", json=presets[0])
        self.assertEqual(pred_resp.status_code, 200)
        body = pred_resp.get_json()
        self.assertIn("response", body)
        self.assertIn("uncertainty", body)
        self.assertIn("decision_support", body)

        pinn_resp = client.post("/api/pinn-demo", json={"epochs": 40})
        self.assertEqual(pinn_resp.status_code, 200)
        self.assertIn("predicted_day56_volume_cm3", pinn_resp.get_json())


if __name__ == "__main__":
    unittest.main()
