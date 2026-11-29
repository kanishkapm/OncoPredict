"""Coupled multi-domain physics-informed treatment-response ODE model.

Models tumor cellularity & volume dynamics coupled with:
- Pharmacokinetic drug exposure modulated by patient renal/hepatic physiology
- Proliferation & therapy sensitivity informed by Ki-67, biomarkers, and resistance
- Quantitative MRI observables: early Apparent Diffusion Coefficient (ADC) rise
  reflecting cytotoxic apoptosis prior to gross tumor volume shrinkage.
"""

from __future__ import annotations

from dataclasses import dataclass
import math
import numpy as np

from .schemas import (
    LongitudinalMRI,
    MolecularPathology,
    PatientPhysiology,
    TreatmentExposure,
)


@dataclass(frozen=True)
class CoupledParameters:
    """Biophysical parameters derived from the 4 multi-domain inputs."""

    growth_rate_per_day: float
    carrying_capacity_cm3: float
    effective_kill_rate: float
    pk_elimination_rate: float
    immune_recruitment_rate: float
    resistance_factor: float
    baseline_volume_cm3: float
    baseline_adc: float
    baseline_ktrans: float
    observed_adc_shift_pct: float
    observed_volume_shift_pct: float


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def derive_coupled_parameters(
    mri: LongitudinalMRI,
    treatment: TreatmentExposure,
    physiology: PatientPhysiology,
    molecular: MolecularPathology,
) -> CoupledParameters:
    """Couple all 4 clinical/imaging/molecular domains into biophysical ODE parameters."""
    sorted_pts = sorted(mri.timepoints, key=lambda p: p.day)
    baseline = sorted_pts[0]
    latest = sorted_pts[-1]

    # Observed early biological (ADC) and morphological (volume) changes
    observed_adc_shift_pct = (
        (latest.adc_1e3_mm2_s - baseline.adc_1e3_mm2_s)
        / max(baseline.adc_1e3_mm2_s, 1e-4)
        * 100.0
    )
    observed_volume_shift_pct = (
        (latest.tumor_volume_cm3 - baseline.tumor_volume_cm3)
        / max(baseline.tumor_volume_cm3, 1e-4)
        * 100.0
    )

    # 1. Tumor growth rate driven by Ki-67 proliferation index
    ki67_norm = _clamp(molecular.ki67_percent / 100.0, 0.05, 0.95)
    growth_rate = 0.012 + 0.036 * ki67_norm

    # Carrying capacity scales relative to baseline tumor burden
    carrying_capacity = max(baseline.tumor_volume_cm3 * 4.5, 45.0)

    # 2. Pharmacokinetics modulated by Patient Physiology (renal eGFR, hepatic, albumin)
    renal_factor = _clamp(physiology.egfr_ml_min / 90.0, 0.3, 1.25)
    hepatic_factor = _clamp(physiology.hepatic_clearance_index, 0.3, 1.25)
    albumin_binding = _clamp(physiology.albumin_g_dl / 4.0, 0.55, 1.15)
    pk_elim = 0.14 * (0.55 * renal_factor + 0.45 * hepatic_factor) / albumin_binding

    # 3. Effective therapy kill rate couples Treatment, Molecular, and MRI perfusion (Ktrans)
    # Higher Ktrans improves intratumoral drug delivery; higher early ADC rise & ctDNA drop
    # corroborate effective biological cell kill.
    perfusion_delivery = _clamp(0.55 + 1.1 * baseline.ktrans_min_inv, 0.5, 1.25)
    biomarker_sens = 0.45 + 0.65 * _clamp(molecular.biomarker_positivity, 0.0, 1.0)
    ctdna_signal = _clamp(0.75 + 0.55 * (molecular.ctdna_clearance_pct / 100.0), 0.35, 1.35)
    adc_biological_signal = _clamp(1.0 + observed_adc_shift_pct / 65.0, 0.65, 1.45)

    resistance_factor = _clamp(
        0.15 + 0.75 * molecular.hypoxia_resistance_index,
        0.1,
        0.95,
    )

    # Immune competence modulated by NLR & ECOG
    nlr_penalty = _clamp(1.0 - (physiology.nlr_ratio - 2.0) * 0.06, 0.55, 1.1)
    ecog_factor = {0: 1.05, 1: 0.92, 2: 0.75}.get(physiology.ecog_status, 0.85)
    immune_rate = 0.015 * nlr_penalty * ecog_factor * (0.6 + 0.4 * molecular.biomarker_positivity)

    effective_kill = (
        0.068
        * _clamp(treatment.target_potency, 0.2, 1.0)
        * _clamp(treatment.dose_intensity, 0.4, 1.3)
        * perfusion_delivery
        * biomarker_sens
        * ctdna_signal
        * adc_biological_signal
        * (1.0 - 0.58 * resistance_factor)
    )

    return CoupledParameters(
        growth_rate_per_day=growth_rate,
        carrying_capacity_cm3=carrying_capacity,
        effective_kill_rate=effective_kill,
        pk_elimination_rate=pk_elim,
        immune_recruitment_rate=immune_rate,
        resistance_factor=resistance_factor,
        baseline_volume_cm3=baseline.tumor_volume_cm3,
        baseline_adc=baseline.adc_1e3_mm2_s,
        baseline_ktrans=baseline.ktrans_min_inv,
        observed_adc_shift_pct=observed_adc_shift_pct,
        observed_volume_shift_pct=observed_volume_shift_pct,
    )


def _drug_infusion_profile(
    t_days: float,
    treatment: TreatmentExposure,
    pk_elim: float,
) -> float:
    """Compute effective circulating drug exposure C(t) across scheduled cycles."""
    interval = max(1, treatment.schedule_interval_days)
    if treatment.cycles_completed <= 0:
        return 0.0

    # Sum decaying exponential boluses from each scheduled cycle up to t_days
    exposure = 0.0
    num_doses = int(t_days // interval) + 1
    for k in range(num_doses):
        dose_day = k * interval
        if t_days >= dose_day:
            dt = t_days - dose_day
            exposure += treatment.dose_intensity * math.exp(-pk_elim * dt)
    return _clamp(exposure, 0.0, 2.5)


def simulate_ode_trajectory(
    params: CoupledParameters,
    treatment: TreatmentExposure,
    days: np.ndarray,
    kill_multiplier: float = 1.0,
    growth_multiplier: float = 1.0,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Integrate coupled tumor volume V(t), ADC(t), and drug exposure C(t) via RK4.

    State vector:
      V(t): viable + necrotic tumor volume (cm^3)
      D_cell(t): fractional cellularity density in [0.15, 1.25]
    ADC(t) rises inversely with cellularity D_cell(t) as cytotoxic kill reduces cell packing.
    """
    v = params.baseline_volume_cm3
    # Start cellularity at 1.0 normalized baseline
    d_cell = 1.0

    volumes = np.zeros_like(days, dtype=float)
    adcs = np.zeros_like(days, dtype=float)
    exposures = np.zeros_like(days, dtype=float)

    r_eff = params.growth_rate_per_day * growth_multiplier
    k_eff = params.effective_kill_rate * kill_multiplier
    k_cap = params.carrying_capacity_cm3

    def derivatives(t: float, state_v: float, state_d: float) -> tuple[float, float, float]:
        c_t = _drug_infusion_profile(t, treatment, params.pk_elimination_rate)
        # Gompertz-logistic proliferation attenuated by resistance and therapy kill
        prolif = r_eff * state_v * max(0.0, 1.0 - state_v / k_cap)
        therapy_kill = (k_eff * c_t + params.immune_recruitment_rate * min(1.5, c_t + 0.35)) * state_v
        dv_dt = prolif - therapy_kill

        # Cellularity drops faster than gross volume (early biological response!)
        # Apoptosis lowers cell density before macrophage clearance reduces bulk volume
        cell_kill_drive = (k_eff * 1.45 * c_t + params.immune_recruitment_rate * 0.9) * state_d
        cell_rebound = r_eff * 0.85 * state_d * max(0.0, 1.0 - state_d)
        dd_dt = cell_rebound - cell_kill_drive
        return dv_dt, dd_dt, c_t

    for i, t in enumerate(days):
        volumes[i] = max(0.2, v)
        # ADC inversely tracks cellularity relative to baseline
        adcs[i] = _clamp(params.baseline_adc * (1.0 + 0.65 * (1.0 - d_cell)), 0.45, 2.65)
        exposures[i] = _drug_infusion_profile(float(t), treatment, params.pk_elimination_rate)

        if i < len(days) - 1:
            dt = float(days[i + 1] - t)
            k1_v, k1_d, _ = derivatives(float(t), v, d_cell)
            k2_v, k2_d, _ = derivatives(float(t + 0.5 * dt), max(0.1, v + 0.5 * dt * k1_v), _clamp(d_cell + 0.5 * dt * k1_d, 0.15, 1.35))
            k3_v, k3_d, _ = derivatives(float(t + 0.5 * dt), max(0.1, v + 0.5 * dt * k2_v), _clamp(d_cell + 0.5 * dt * k2_d, 0.15, 1.35))
            k4_v, k4_d, _ = derivatives(float(t + dt), max(0.1, v + dt * k3_v), _clamp(d_cell + dt * k3_d, 0.15, 1.35))

            v = max(0.2, v + (dt / 6.0) * (k1_v + 2 * k2_v + 2 * k3_v + k4_v))
            d_cell = _clamp(d_cell + (dt / 6.0) * (k1_d + 2 * k2_d + 2 * k3_d + k4_d), 0.18, 1.30)

    return volumes, adcs, exposures
