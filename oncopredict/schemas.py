"""Typed domain schemas for OncoPredict multi-domain inputs and outputs."""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from enum import Enum
from typing import Any


class DecisionAction(str, Enum):
    """Clinical decision-support recommendations."""

    PROCEED = "PROCEED"
    REQUEST_MORE_INFO = "REQUEST_MORE_INFO"
    CONSIDER_DEFERRAL = "CONSIDER_DEFERRAL"


@dataclass(frozen=True)
class MRITimepoint:
    """Single longitudinal quantitative MRI observation."""

    day: float
    tumor_volume_cm3: float
    adc_1e3_mm2_s: float  # Apparent Diffusion Coefficient (x 10^-3 mm^2/s)
    ktrans_min_inv: float  # Vascular permeability K^trans (min^-1)


@dataclass(frozen=True)
class LongitudinalMRI:
    """Domain 1: Longitudinal Quantitative MRI measurements."""

    timepoints: list[MRITimepoint]
    image_quality_score: float = 0.9  # 0.2 (poor/motion) to 1.0 (optimal)


@dataclass(frozen=True)
class TreatmentExposure:
    """Domain 2: Treatment regimen, dosing, and schedule."""

    regimen_name: str = "Chemo-Immunotherapy"
    dose_intensity: float = 1.0  # Relative dose intensity (0.4 to 1.3)
    schedule_interval_days: int = 21  # q1w=7, q2w=14, q3w=21
    cycles_completed: int = 2
    target_potency: float = 0.72  # Mechanistic regimen sensitivity baseline (0.2 - 1.0)


@dataclass(frozen=True)
class PatientPhysiology:
    """Domain 3: Patient organ function and systemic physiology."""

    egfr_ml_min: float = 85.0  # Renal function (15 - 120)
    hepatic_clearance_index: float = 0.95  # Normalized hepatic clearance (0.3 - 1.2)
    albumin_g_dl: float = 4.0  # Serum albumin (2.0 - 5.0)
    ecog_status: int = 0  # 0, 1, or 2
    nlr_ratio: float = 2.5  # Neutrophil-to-lymphocyte ratio (1.0 - 10.0)


@dataclass(frozen=True)
class MolecularPathology:
    """Domain 4: Molecular biomarkers and tumor pathology."""

    subtype: str = "HER2-Enriched"
    ki67_percent: float = 42.0  # Proliferation index (5 - 90%)
    ctdna_clearance_pct: float = 55.0  # Early ctDNA drop (-20 to +100%)
    biomarker_positivity: float = 0.8  # Target/immune expression (0.0 - 1.0)
    hypoxia_resistance_index: float = 0.22  # Intrinsic resistance/hypoxia (0.0 - 1.0)


@dataclass(frozen=True)
class TrajectoryPoint:
    """Simulated longitudinal trajectory point with uncertainty bounds."""

    day: float
    volume_mean_cm3: float
    volume_lower_cm3: float
    volume_upper_cm3: float
    adc_mean: float
    adc_lower: float
    adc_upper: float
    drug_exposure: float


@dataclass(frozen=True)
class ResponsePrediction:
    """Output 1: Predicted treatment response and longitudinal trajectories."""

    responder_probability: float  # 0.0 - 1.0
    predicted_label: str  # "Responder" | "Indeterminate" | "Non-Responder"
    projected_day56_volume_change_pct: float  # Negative = shrinkage
    early_adc_shift_pct: float  # Biological response indicator
    early_response_lead_days: int  # Estimated days earlier than RECIST threshold
    trajectory: list[TrajectoryPoint]


@dataclass(frozen=True)
class UncertaintyEstimate:
    """Output 2: Explicit epistemic and aleatoric uncertainty quantification."""

    confidence_score: float  # 0.0 - 1.0
    epistemic_std: float  # Model/parameter uncertainty
    aleatoric_std: float  # Measurement/biological noise
    total_std: float
    responder_density_curve: list[dict[str, float]]  # x, responder_pdf, non_responder_pdf
    data_completeness: float


@dataclass(frozen=True)
class DecisionSupportResult:
    """Output 3: Clinical decision-support triage and explanation."""

    action: DecisionAction
    headline: str
    rationale: str
    recommended_next_steps: list[str]
    domain_drivers: list[dict[str, Any]]


@dataclass(frozen=True)
class PredictionResult:
    """Complete OncoPredict coupled model output."""

    response: ResponsePrediction
    uncertainty: UncertaintyEstimate
    decision_support: DecisionSupportResult
    model_metadata: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        """Serialize PredictionResult into JSON-compatible dict."""
        data = asdict(self)
        data["decision_support"]["action"] = self.decision_support.action.value
        return data
