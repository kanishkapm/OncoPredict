"""Explicit uncertainty quantification via Monte Carlo parameter ensembles.

Separates:
- Epistemic uncertainty: parameter/model uncertainty inflated by sparse MRI timepoints
  or conflicting multi-domain signals (e.g., rising ADC vs. stable/growing volume).
- Aleatoric uncertainty: intrinsic biological variability and MRI measurement noise.
"""

from __future__ import annotations

import math
import numpy as np

from .physics_model import CoupledParameters, simulate_ode_trajectory
from .schemas import LongitudinalMRI, MolecularPathology, TreatmentExposure, UncertaintyEstimate


def _gaussian_pdf(x: float, mean: float, std: float) -> float:
    safe_std = max(std, 1e-3)
    z = (x - mean) / safe_std
    return math.exp(-0.5 * z * z) / (safe_std * math.sqrt(2.0 * math.pi))


def compute_data_completeness(mri: LongitudinalMRI, molecular: MolecularPathology) -> float:
    """Assess completeness & quality of longitudinal imaging and molecular inputs."""
    num_pts = len(mri.timepoints)
    timepoint_score = min(1.0, num_pts / 3.0)  # >= 3 timepoints (e.g. Day 0, 7, 14) is ideal
    span_days = max(p.day for p in mri.timepoints) - min(p.day for p in mri.timepoints)
    span_score = min(1.0, span_days / 14.0) if num_pts > 1 else 0.25
    quality_score = max(0.2, min(1.0, mri.image_quality_score))

    # Slight penalty if ctDNA was not informative (near 0) AND only 1 MRI point exists
    molecular_score = 0.85 if abs(molecular.ctdna_clearance_pct) < 1e-6 else 1.0
    completeness = 0.40 * timepoint_score + 0.25 * span_score + 0.25 * quality_score + 0.10 * molecular_score
    return round(max(0.2, min(1.0, completeness)), 3)


def run_uncertainty_ensemble(
    params: CoupledParameters,
    mri: LongitudinalMRI,
    treatment: TreatmentExposure,
    molecular: MolecularPathology,
    days: np.ndarray,
    n_samples: int = 80,
    seed: int = 42,
) -> tuple[np.ndarray, np.ndarray, np.ndarray, float, UncertaintyEstimate]:
    """Run Monte Carlo ensemble over biophysical parameters to quantify prediction confidence."""
    rng = np.random.default_rng(seed)
    completeness = compute_data_completeness(mri, molecular)

    # Signal conflict increases epistemic uncertainty (e.g., pseudo-progression)
    adc_suggests_response = params.observed_adc_shift_pct > 10.0
    vol_suggests_growth = params.observed_volume_shift_pct > 6.0
    has_signal_conflict = adc_suggests_response and vol_suggests_growth
    conflict_penalty = 0.14 if has_signal_conflict else 0.0

    # Epistemic std reflects missing longitudinal data + domain conflict
    epistemic_std = 0.055 + 0.18 * (1.0 - completeness) + conflict_penalty
    # Aleatoric std reflects inherent tumor heterogeneity + MRI scan noise
    aleatoric_std = 0.05 + 0.07 * (1.0 - max(0.2, min(1.0, mri.image_quality_score)))
    total_std = math.sqrt(epistemic_std**2 + aleatoric_std**2)

    vol_samples = np.zeros((n_samples, len(days)), dtype=float)
    adc_samples = np.zeros((n_samples, len(days)), dtype=float)
    day56_changes = np.zeros(n_samples, dtype=float)

    # Sample multiplicative perturbations around coupled parameters
    kill_mults = np.clip(rng.normal(1.0, epistemic_std * 1.35 + aleatoric_std * 0.7, size=n_samples), 0.4, 1.7)
    growth_mults = np.clip(rng.normal(1.0, epistemic_std * 0.9 + aleatoric_std * 0.6, size=n_samples), 0.5, 1.6)

    for i in range(n_samples):
        v_traj, a_traj, _ = simulate_ode_trajectory(
            params=params,
            treatment=treatment,
            days=days,
            kill_multiplier=float(kill_mults[i]),
            growth_multiplier=float(growth_mults[i]),
        )
        # Add aleatoric observation noise
        v_noise = rng.normal(0.0, aleatoric_std * 0.35 * params.baseline_volume_cm3, size=len(days))
        a_noise = rng.normal(0.0, aleatoric_std * 0.25, size=len(days))

        vol_samples[i] = np.clip(v_traj + v_noise, 0.2, params.carrying_capacity_cm3)
        adc_samples[i] = np.clip(a_traj + a_noise, 0.45, 2.7)
        day56_changes[i] = (vol_samples[i, -1] - params.baseline_volume_cm3) / max(params.baseline_volume_cm3, 1e-4) * 100.0

    # Define responder threshold as >= 20% tumor volume reduction by Day 56
    responder_threshold_pct = -20.0
    responder_prob = float(np.mean(day56_changes <= responder_threshold_pct))
    # Smooth probability slightly using logistic calibration around the threshold
    mean_change = float(np.mean(day56_changes))
    std_change = max(4.0, float(np.std(day56_changes)))
    z_score = (responder_threshold_pct - mean_change) / std_change
    calibrated_prob = 0.5 * responder_prob + 0.5 * (1.0 / (1.0 + math.exp(-1.45 * z_score)))
    if has_signal_conflict:
        # Shrink extreme probability toward indeterminate when imaging/biological signals conflict
        calibrated_prob = 0.65 * calibrated_prob + 0.35 * 0.5
    calibrated_prob = max(0.02, min(0.98, calibrated_prob))

    # Confidence score is high when total_std is low and posterior is far from 0.5
    separation = abs(calibrated_prob - 0.5) * 2.0  # 0 to 1
    uncertainty_penalty = min(0.85, total_std * 2.7)
    confidence_score = max(0.15, min(0.97, (0.65 * (1.0 - uncertainty_penalty) + 0.35 * separation)))

    # Generate posterior density curve across [0, 1] response score axis for visualization
    resp_center = 0.25 + 0.60 * calibrated_prob
    non_resp_center = 0.15 + 0.50 * (1.0 - calibrated_prob)
    curve_width = 0.085 + 0.35 * total_std
    curve_points: list[dict[str, float]] = []
    for k in range(41):
        x = k / 40.0
        curve_points.append(
            {
                "x": round(x, 3),
                "responder_pdf": round(_gaussian_pdf(x, resp_center, curve_width), 4),
                "non_responder_pdf": round(_gaussian_pdf(x, non_resp_center, curve_width * 1.05), 4),
            }
        )

    uncertainty = UncertaintyEstimate(
        confidence_score=round(confidence_score, 3),
        epistemic_std=round(epistemic_std, 4),
        aleatoric_std=round(aleatoric_std, 4),
        total_std=round(total_std, 4),
        responder_density_curve=curve_points,
        data_completeness=completeness,
    )

    return vol_samples, adc_samples, day56_changes, calibrated_prob, uncertainty
