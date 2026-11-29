"""End-to-end simulation pipeline orchestrating the OncoPredict coupled model."""

from __future__ import annotations

import numpy as np

from .decision_support import evaluate_decision_support
from .physics_model import derive_coupled_parameters, simulate_ode_trajectory
from .schemas import (
    LongitudinalMRI,
    MolecularPathology,
    PatientPhysiology,
    PredictionResult,
    ResponsePrediction,
    TrajectoryPoint,
    TreatmentExposure,
)
from .uncertainty import run_uncertainty_ensemble


def run_prediction(
    mri: LongitudinalMRI,
    treatment: TreatmentExposure,
    physiology: PatientPhysiology,
    molecular: MolecularPathology,
    horizon_days: int = 56,
    n_samples: int = 80,
    seed: int = 42,
) -> PredictionResult:
    """Execute the full coupled multi-domain physics-informed prediction pipeline."""
    if not mri.timepoints:
        raise ValueError("At least one baseline MRI timepoint is required.")

    params = derive_coupled_parameters(mri, treatment, physiology, molecular)
    days = np.arange(0, horizon_days + 1, 7, dtype=float)  # Weekly grid: Day 0..56

    vol_samples, adc_samples, day56_changes, responder_prob, uncertainty = run_uncertainty_ensemble(
        params=params,
        mri=mri,
        treatment=treatment,
        molecular=molecular,
        days=days,
        n_samples=n_samples,
        seed=seed,
    )
    _, _, nominal_exposures = simulate_ode_trajectory(params, treatment, days)

    vol_mean = np.mean(vol_samples, axis=0)
    vol_low = np.percentile(vol_samples, 5, axis=0)
    vol_high = np.percentile(vol_samples, 95, axis=0)

    adc_mean = np.mean(adc_samples, axis=0)
    adc_low = np.percentile(adc_samples, 5, axis=0)
    adc_high = np.percentile(adc_samples, 95, axis=0)

    trajectory: list[TrajectoryPoint] = []
    for idx, day in enumerate(days):
        trajectory.append(
            TrajectoryPoint(
                day=float(day),
                volume_mean_cm3=round(float(vol_mean[idx]), 2),
                volume_lower_cm3=round(float(vol_low[idx]), 2),
                volume_upper_cm3=round(float(vol_high[idx]), 2),
                adc_mean=round(float(adc_mean[idx]), 3),
                adc_lower=round(float(adc_low[idx]), 3),
                adc_upper=round(float(adc_high[idx]), 3),
                drug_exposure=round(float(nominal_exposures[idx]), 3),
            )
        )

    projected_change_pct = float(np.mean(day56_changes))
    # Early biological ADC shift at Day 14 (index 2 on 7-day grid)
    day14_idx = min(2, len(adc_mean) - 1)
    early_adc_shift_pct = (
        (float(adc_mean[day14_idx]) - params.baseline_adc)
        / max(params.baseline_adc, 1e-4)
        * 100.0
    )

    # Estimate how many days earlier ADC biological shift (>= 10%) appears vs RECIST volume shrinkage (>= 20%)
    bio_day = None
    recist_day = None
    for idx, day in enumerate(days):
        adc_pct = (adc_mean[idx] - params.baseline_adc) / max(params.baseline_adc, 1e-4) * 100.0
        vol_pct = (vol_mean[idx] - params.baseline_volume_cm3) / max(params.baseline_volume_cm3, 1e-4) * 100.0
        if bio_day is None and adc_pct >= 10.0:
            bio_day = int(day)
        if recist_day is None and vol_pct <= -20.0:
            recist_day = int(day)

    if bio_day is not None and recist_day is not None and recist_day > bio_day:
        lead_days = recist_day - bio_day
    elif bio_day is not None and projected_change_pct <= -15.0:
        lead_days = max(14, 42 - bio_day)
    else:
        lead_days = 0

    if responder_prob >= 0.62:
        label = "Responder"
    elif responder_prob <= 0.38:
        label = "Non-Responder"
    else:
        label = "Indeterminate"

    response = ResponsePrediction(
        responder_probability=round(responder_prob, 3),
        predicted_label=label,
        projected_day56_volume_change_pct=round(projected_change_pct, 1),
        early_adc_shift_pct=round(early_adc_shift_pct, 1),
        early_response_lead_days=lead_days,
        trajectory=trajectory,
    )

    decision_support = evaluate_decision_support(
        params=params,
        response=response,
        uncertainty=uncertainty,
        mri=mri,
        treatment=treatment,
        physiology=physiology,
        molecular=molecular,
    )

    return PredictionResult(
        response=response,
        uncertainty=uncertainty,
        decision_support=decision_support,
        model_metadata={
            "model_version": "0.1.0-poc",
            "stage": "Research Proof-of-Concept (Synthetic Simulation — Not Clinically Validated)",
            "ode_parameters": {
                "growth_rate_per_day": round(params.growth_rate_per_day, 4),
                "effective_kill_rate": round(params.effective_kill_rate, 4),
                "pk_elimination_rate": round(params.pk_elimination_rate, 4),
                "resistance_factor": round(params.resistance_factor, 3),
            },
        },
    )
