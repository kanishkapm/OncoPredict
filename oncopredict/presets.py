"""Synthetic clinical vignettes demonstrating OncoPredict multi-domain scenarios."""

from __future__ import annotations

from dataclasses import asdict
from typing import Any

from .schemas import (
    LongitudinalMRI,
    MolecularPathology,
    MRITimepoint,
    PatientPhysiology,
    TreatmentExposure,
)


def get_presets() -> list[dict[str, Any]]:
    """Return synthetic patient presets illustrating key clinical regimes."""
    presets = [
        {
            "id": "early_responder",
            "name": "Early Biological Responder (HER2+)",
            "badge": "Favorable • Proceed",
            "description": (
                "Volume has barely changed by Day 14 (-4%), but ADC rose +24% and ctDNA cleared 72%. "
                "Physics-informed coupling identifies treatment response weeks before RECIST shrinkage."
            ),
            "mri": LongitudinalMRI(
                timepoints=[
                    MRITimepoint(day=0, tumor_volume_cm3=24.5, adc_1e3_mm2_s=0.92, ktrans_min_inv=0.38),
                    MRITimepoint(day=7, tumor_volume_cm3=24.1, adc_1e3_mm2_s=1.03, ktrans_min_inv=0.35),
                    MRITimepoint(day=14, tumor_volume_cm3=23.4, adc_1e3_mm2_s=1.14, ktrans_min_inv=0.31),
                ],
                image_quality_score=0.94,
            ),
            "treatment": TreatmentExposure(
                regimen_name="HER2-Targeted + Taxane",
                dose_intensity=1.05,
                schedule_interval_days=21,
                cycles_completed=2,
                target_potency=0.84,
            ),
            "physiology": PatientPhysiology(
                egfr_ml_min=92.0,
                hepatic_clearance_index=1.0,
                albumin_g_dl=4.2,
                ecog_status=0,
                nlr_ratio=2.1,
            ),
            "molecular": MolecularPathology(
                subtype="HER2-Enriched",
                ki67_percent=48.0,
                ctdna_clearance_pct=72.0,
                biomarker_positivity=0.9,
                hypoxia_resistance_index=0.18,
            ),
        },
        {
            "id": "pseudo_progression",
            "name": "Pseudo-Progression / Ambiguous Signals",
            "badge": "Uncertain • Request Info",
            "description": (
                "Apparent +11% volume swelling at Day 14 (immune edema), yet ADC increased +16% and ctDNA "
                "dropped 45%. Conflicting signals elevate epistemic uncertainty and trigger short-interval MRI."
            ),
            "mri": LongitudinalMRI(
                timepoints=[
                    MRITimepoint(day=0, tumor_volume_cm3=18.2, adc_1e3_mm2_s=0.88, ktrans_min_inv=0.29),
                    MRITimepoint(day=14, tumor_volume_cm3=20.2, adc_1e3_mm2_s=1.02, ktrans_min_inv=0.34),
                ],
                image_quality_score=0.78,
            ),
            "treatment": TreatmentExposure(
                regimen_name="PD-1 Checkpoint + Chemo",
                dose_intensity=0.95,
                schedule_interval_days=21,
                cycles_completed=1,
                target_potency=0.68,
            ),
            "physiology": PatientPhysiology(
                egfr_ml_min=76.0,
                hepatic_clearance_index=0.88,
                albumin_g_dl=3.7,
                ecog_status=1,
                nlr_ratio=3.6,
            ),
            "molecular": MolecularPathology(
                subtype="Triple-Negative",
                ki67_percent=58.0,
                ctdna_clearance_pct=45.0,
                biomarker_positivity=0.65,
                hypoxia_resistance_index=0.36,
            ),
        },
        {
            "id": "primary_resistant",
            "name": "Primary Resistant / High Hypoxia",
            "badge": "Non-Responder • Deferral",
            "description": (
                "Flat ADC (+2%), rising tumor burden (+12%), high hypoxia resistance (0.78), and rising ctDNA. "
                "Confident early non-response supports considering regimen switch to avoid toxicity."
            ),
            "mri": LongitudinalMRI(
                timepoints=[
                    MRITimepoint(day=0, tumor_volume_cm3=31.0, adc_1e3_mm2_s=0.81, ktrans_min_inv=0.14),
                    MRITimepoint(day=7, tumor_volume_cm3=32.8, adc_1e3_mm2_s=0.82, ktrans_min_inv=0.13),
                    MRITimepoint(day=14, tumor_volume_cm3=34.7, adc_1e3_mm2_s=0.83, ktrans_min_inv=0.12),
                ],
                image_quality_score=0.91,
            ),
            "treatment": TreatmentExposure(
                regimen_name="Standard Cytotoxic Doublet",
                dose_intensity=0.82,
                schedule_interval_days=21,
                cycles_completed=2,
                target_potency=0.45,
            ),
            "physiology": PatientPhysiology(
                egfr_ml_min=54.0,
                hepatic_clearance_index=0.72,
                albumin_g_dl=3.1,
                ecog_status=1,
                nlr_ratio=5.4,
            ),
            "molecular": MolecularPathology(
                subtype="Basal-Like / Hypoxic",
                ki67_percent=66.0,
                ctdna_clearance_pct=-12.0,
                biomarker_positivity=0.22,
                hypoxia_resistance_index=0.78,
            ),
        },
        {
            "id": "sparse_baseline",
            "name": "Baseline-Only Sparse Imaging",
            "badge": "Incomplete Data • Request Info",
            "description": (
                "Only Day-0 MRI is available with moderate scan quality. Model preserves predictive "
                "humility by widening confidence bounds and recommending longitudinal follow-up."
            ),
            "mri": LongitudinalMRI(
                timepoints=[
                    MRITimepoint(day=0, tumor_volume_cm3=21.4, adc_1e3_mm2_s=0.95, ktrans_min_inv=0.27),
                ],
                image_quality_score=0.62,
            ),
            "treatment": TreatmentExposure(
                regimen_name="Neoadjuvant Chemo-Immunotherapy",
                dose_intensity=1.0,
                schedule_interval_days=14,
                cycles_completed=1,
                target_potency=0.70,
            ),
            "physiology": PatientPhysiology(
                egfr_ml_min=84.0,
                hepatic_clearance_index=0.95,
                albumin_g_dl=3.9,
                ecog_status=0,
                nlr_ratio=2.8,
            ),
            "molecular": MolecularPathology(
                subtype="Luminal B",
                ki67_percent=35.0,
                ctdna_clearance_pct=0.0,
                biomarker_positivity=0.60,
                hypoxia_resistance_index=0.30,
            ),
        },
    ]

    serialized = []
    for p in presets:
        serialized.append(
            {
                "id": p["id"],
                "name": p["name"],
                "badge": p["badge"],
                "description": p["description"],
                "mri": asdict(p["mri"]),
                "treatment": asdict(p["treatment"]),
                "physiology": asdict(p["physiology"]),
                "molecular": asdict(p["molecular"]),
            }
        )
    return serialized


def get_preset_by_id(preset_id: str) -> dict[str, Any] | None:
    """Lookup a synthetic preset by ID."""
    for preset in get_presets():
        if preset["id"] == preset_id:
            return preset
    return None
