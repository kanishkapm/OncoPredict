"""Clinical decision-support triage driven by predicted response & explicit uncertainty."""

from __future__ import annotations

from .physics_model import CoupledParameters
from .schemas import (
    DecisionAction,
    DecisionSupportResult,
    LongitudinalMRI,
    MolecularPathology,
    PatientPhysiology,
    ResponsePrediction,
    TreatmentExposure,
    UncertaintyEstimate,
)


def _compute_domain_drivers(
    params: CoupledParameters,
    mri: LongitudinalMRI,
    treatment: TreatmentExposure,
    physiology: PatientPhysiology,
    molecular: MolecularPathology,
) -> list[dict[str, object]]:
    """Compute human-readable contribution scores across the 4 coupled domains."""
    mri_score = (params.observed_adc_shift_pct / 25.0) - (params.observed_volume_shift_pct / 40.0)
    tx_score = (treatment.dose_intensity - 0.85) * 1.4 + (treatment.target_potency - 0.6) * 1.2
    phys_score = (
        ((physiology.egfr_ml_min - 70.0) / 50.0) * 0.45
        + (physiology.hepatic_clearance_index - 0.85) * 0.5
        - max(0.0, physiology.nlr_ratio - 3.0) * 0.12
    )
    mol_score = (
        (molecular.biomarker_positivity - 0.5) * 1.1
        + (molecular.ctdna_clearance_pct / 100.0) * 0.8
        - (molecular.hypoxia_resistance_index - 0.3) * 1.1
    )

    def _status(val: float) -> str:
        if val >= 0.2:
            return "favorable"
        if val <= -0.2:
            return "unfavorable"
        return "neutral"

    return [
        {
            "domain": "Quantitative MRI (Longitudinal)",
            "impact_score": round(mri_score, 3),
            "status": _status(mri_score),
            "summary": (
                f"Early ADC shift {params.observed_adc_shift_pct:+.1f}% | "
                f"Volume shift {params.observed_volume_shift_pct:+.1f}% "
                f"({len(mri.timepoints)} timepoint(s))"
            ),
        },
        {
            "domain": "Treatment Exposure",
            "impact_score": round(tx_score, 3),
            "status": _status(tx_score),
            "summary": (
                f"{treatment.regimen_name} at {treatment.dose_intensity:.2f}x dose intensity "
                f"(q{treatment.schedule_interval_days}d)"
            ),
        },
        {
            "domain": "Patient Physiology",
            "impact_score": round(phys_score, 3),
            "status": _status(phys_score),
            "summary": (
                f"eGFR {physiology.egfr_ml_min:.0f} mL/min, "
                f"Albumin {physiology.albumin_g_dl:.1f} g/dL, "
                f"ECOG {physiology.ecog_status}, NLR {physiology.nlr_ratio:.1f}"
            ),
        },
        {
            "domain": "Molecular / Pathology",
            "impact_score": round(mol_score, 3),
            "status": _status(mol_score),
            "summary": (
                f"{molecular.subtype} | Ki-67 {molecular.ki67_percent:.0f}% | "
                f"ctDNA Δ {molecular.ctdna_clearance_pct:+.0f}% | "
                f"Resistance {molecular.hypoxia_resistance_index:.2f}"
            ),
        },
    ]


def evaluate_decision_support(
    params: CoupledParameters,
    response: ResponsePrediction,
    uncertainty: UncertaintyEstimate,
    mri: LongitudinalMRI,
    treatment: TreatmentExposure,
    physiology: PatientPhysiology,
    molecular: MolecularPathology,
) -> DecisionSupportResult:
    """Translate response probability and explicit uncertainty into clinical decision support."""
    prob = response.responder_probability
    conf = uncertainty.confidence_score
    drivers = _compute_domain_drivers(params, mri, treatment, physiology, molecular)

    # Low confidence or sparse data or biological/volumetric conflict -> REQUEST_MORE_INFO
    if conf < 0.56 or uncertainty.data_completeness < 0.62 or (0.38 <= prob <= 0.62):
        steps = [
            "Acquire short-interval follow-up quantitative MRI (DWI/ADC + DCE Ktrans) within 7-10 days.",
            "Obtain paired ctDNA molecular clearance assay to disambiguate pseudo-progression vs. resistance.",
        ]
        if mri.image_quality_score < 0.75:
            steps.append("Repeat diffusion-weighted sequence with motion correction (current MRI quality is suboptimal).")

        return DecisionSupportResult(
            action=DecisionAction.REQUEST_MORE_INFO,
            headline="Request More Information — Indeterminate or High-Uncertainty Regime",
            rationale=(
                f"Predicted responder probability is {prob * 100:.0f}% with calibration confidence "
                f"{conf * 100:.0f}% (epistemic std {uncertainty.epistemic_std:.2f}, data completeness "
                f"{uncertainty.data_completeness * 100:.0f}%). Explicit uncertainty exceeds the threshold "
                "for autonomous treatment modification."
            ),
            recommended_next_steps=steps,
            domain_drivers=drivers,
        )

    # High confidence non-responder -> CONSIDER_DEFERRAL
    if prob < 0.38:
        steps = [
            "Review alternative systemic regimen or targeted/combination trial options at tumor board.",
            "Assess organ reserve (eGFR, hepatic clearance) to avoid unnecessary cumulative toxicity.",
            "Confirm non-response trajectory with targeted molecular resistance profiling.",
        ]
        return DecisionSupportResult(
            action=DecisionAction.CONSIDER_DEFERRAL,
            headline="Consider Deferral / Regimen Switch — Confident Early Non-Response",
            rationale=(
                f"Coupled model predicts low treatment response probability ({prob * 100:.0f}%) with "
                f"{conf * 100:.0f}% confidence. Projected Day-56 volume change is "
                f"{response.projected_day56_volume_change_pct:+.1f}% with minimal early ADC response "
                f"({response.early_adc_shift_pct:+.1f}%)."
            ),
            recommended_next_steps=steps,
            domain_drivers=drivers,
        )

    # High confidence responder -> PROCEED
    steps = [
        f"Proceed with scheduled {treatment.regimen_name} cycles at {treatment.dose_intensity:.2f}x intensity.",
        "Monitor standard organ function labs prior to subsequent cycles.",
        f"Validate morphological shrinkage at standard imaging follow-up (estimated {response.early_response_lead_days} days earlier signal captured).",
    ]
    return DecisionSupportResult(
        action=DecisionAction.PROCEED,
        headline="Proceed with Current Regimen — Confident Early Biological Response",
        rationale=(
            f"Coupled model predicts favorable response ({prob * 100:.0f}% probability) with "
            f"{conf * 100:.0f}% confidence. Early biological response indicators (ADC {response.early_adc_shift_pct:+.1f}%, "
            f"ctDNA Δ {molecular.ctdna_clearance_pct:+.0f}%) align with projected Day-56 tumor reduction "
            f"({response.projected_day56_volume_change_pct:+.1f}%)."
        ),
        recommended_next_steps=steps,
        domain_drivers=drivers,
    )
