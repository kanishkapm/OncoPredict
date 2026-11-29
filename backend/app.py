"""Flask REST API for the OncoPredict Proof-of-Concept simulation engine."""

from __future__ import annotations

from dataclasses import asdict
import os
import sys
from typing import Any

from flask import Flask, jsonify, request

# Ensure repository root is importable when executed directly
REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if REPO_ROOT not in sys.path:
    sys.path.insert(0, REPO_ROOT)

from oncopredict import (
    LongitudinalMRI,
    MolecularPathology,
    MRITimepoint,
    PatientPhysiology,
    TreatmentExposure,
    get_presets,
    run_prediction,
)
from oncopredict.pinn import run_pinn_training_demo


def create_app() -> Flask:
    """Create and configure the Flask application."""
    app = Flask(__name__)

    @app.after_request
    def _add_cors_headers(response: Any) -> Any:
        response.headers["Access-Control-Allow-Origin"] = "*"
        response.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
        response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
        return response

    @app.get("/api/health")
    def health() -> Any:
        return jsonify(
            {
                "status": "ok",
                "service": "oncopredict-poc-api",
                "stage": "Research Proof-of-Concept (Non-Clinical)",
            }
        )

    @app.get("/api/presets")
    def presets() -> Any:
        return jsonify({"presets": get_presets()})

    @app.post("/api/predict")
    def predict() -> Any:
        payload = request.get_json(silent=True) or {}
        try:
            mri_raw = payload["mri"]
            tx_raw = payload["treatment"]
            phys_raw = payload["physiology"]
            mol_raw = payload["molecular"]

            timepoints = [
                MRITimepoint(
                    day=float(tp["day"]),
                    tumor_volume_cm3=float(tp["tumor_volume_cm3"]),
                    adc_1e3_mm2_s=float(tp["adc_1e3_mm2_s"]),
                    ktrans_min_inv=float(tp["ktrans_min_inv"]),
                )
                for tp in mri_raw["timepoints"]
            ]

            mri = LongitudinalMRI(
                timepoints=timepoints,
                image_quality_score=float(mri_raw.get("image_quality_score", 0.9)),
            )
            treatment = TreatmentExposure(
                regimen_name=str(tx_raw.get("regimen_name", "Chemo-Immunotherapy")),
                dose_intensity=float(tx_raw.get("dose_intensity", 1.0)),
                schedule_interval_days=int(tx_raw.get("schedule_interval_days", 21)),
                cycles_completed=int(tx_raw.get("cycles_completed", 2)),
                target_potency=float(tx_raw.get("target_potency", 0.72)),
            )
            physiology = PatientPhysiology(
                egfr_ml_min=float(phys_raw.get("egfr_ml_min", 85.0)),
                hepatic_clearance_index=float(phys_raw.get("hepatic_clearance_index", 0.95)),
                albumin_g_dl=float(phys_raw.get("albumin_g_dl", 4.0)),
                ecog_status=int(phys_raw.get("ecog_status", 0)),
                nlr_ratio=float(phys_raw.get("nlr_ratio", 2.5)),
            )
            molecular = MolecularPathology(
                subtype=str(mol_raw.get("subtype", "HER2-Enriched")),
                ki67_percent=float(mol_raw.get("ki67_percent", 42.0)),
                ctdna_clearance_pct=float(mol_raw.get("ctdna_clearance_pct", 55.0)),
                biomarker_positivity=float(mol_raw.get("biomarker_positivity", 0.8)),
                hypoxia_resistance_index=float(mol_raw.get("hypoxia_resistance_index", 0.22)),
            )
        except (KeyError, TypeError, ValueError) as exc:
            return jsonify({"error": f"Invalid multi-domain payload: {exc}"}), 400

        result = run_prediction(
            mri=mri,
            treatment=treatment,
            physiology=physiology,
            molecular=molecular,
            horizon_days=int(payload.get("horizon_days", 56)),
        )
        return jsonify(result.to_dict())

    @app.post("/api/pinn-demo")
    def pinn_demo() -> Any:
        payload = request.get_json(silent=True) or {}
        metrics = run_pinn_training_demo(
            v0=float(payload.get("v0", 24.5)),
            r_prolif=float(payload.get("r_prolif", 0.029)),
            k_kill=float(payload.get("k_kill", 0.068)),
            epochs=min(250, max(20, int(payload.get("epochs", 100)))),
        )
        return jsonify(asdict(metrics))

    return app


if __name__ == "__main__":
    app = create_app()
    port = int(os.environ.get("ONCOPREDICT_PORT", "5050"))
    app.run(host="127.0.0.1", port=port, debug=False)
