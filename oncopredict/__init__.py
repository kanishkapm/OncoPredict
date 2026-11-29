"""OncoPredict: Physics-Informed AI for Earlier Cancer Treatment Response Prediction.

Research Proof-of-Concept (PoC) simulation framework integrating:
1. Longitudinal Quantitative MRI (Tumor Volume, ADC, Ktrans)
2. Treatment Exposure (Regimen, Dose Intensity, Schedule)
3. Patient Physiology (Renal/Hepatic clearance, Albumin, ECOG, NLR)
4. Molecular / Pathology (Subtype, Ki-67, ctDNA clearance, Resistance/Hypoxia)
"""

from .schemas import (
    DecisionAction,
    DecisionSupportResult,
    LongitudinalMRI,
    MolecularPathology,
    MRITimepoint,
    PatientPhysiology,
    PredictionResult,
    ResponsePrediction,
    TreatmentExposure,
    UncertaintyEstimate,
)
from .simulator import run_prediction
from .presets import get_presets, get_preset_by_id

__all__ = [
    "DecisionAction",
    "DecisionSupportResult",
    "LongitudinalMRI",
    "MolecularPathology",
    "MRITimepoint",
    "PatientPhysiology",
    "PredictionResult",
    "ResponsePrediction",
    "TreatmentExposure",
    "UncertaintyEstimate",
    "run_prediction",
    "get_presets",
    "get_preset_by_id",
]
