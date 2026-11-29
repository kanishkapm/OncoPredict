export type DecisionAction = "PROCEED" | "REQUEST_MORE_INFO" | "CONSIDER_DEFERRAL";

export interface MRITimepoint {
  day: number;
  tumor_volume_cm3: number;
  adc_1e3_mm2_s: number;
  ktrans_min_inv: number;
}

export interface LongitudinalMRI {
  timepoints: MRITimepoint[];
  image_quality_score: number;
}

export interface TreatmentExposure {
  regimen_name: string;
  dose_intensity: number;
  schedule_interval_days: number;
  cycles_completed: number;
  target_potency: number;
}

export interface PatientPhysiology {
  egfr_ml_min: number;
  hepatic_clearance_index: number;
  albumin_g_dl: number;
  ecog_status: number;
  nlr_ratio: number;
}

export interface MolecularPathology {
  subtype: string;
  ki67_percent: number;
  ctdna_clearance_pct: number;
  biomarker_positivity: number;
  hypoxia_resistance_index: number;
}

export interface PatientInputPayload {
  mri: LongitudinalMRI;
  treatment: TreatmentExposure;
  physiology: PatientPhysiology;
  molecular: MolecularPathology;
}

export interface PatientPreset extends PatientInputPayload {
  id: string;
  name: string;
  badge: string;
  description: string;
}

export interface TrajectoryPoint {
  day: number;
  volume_mean_cm3: number;
  volume_lower_cm3: number;
  volume_upper_cm3: number;
  adc_mean: number;
  adc_lower: number;
  adc_upper: number;
  drug_exposure: number;
}

export interface DensityPoint {
  x: number;
  responder_pdf: number;
  non_responder_pdf: number;
}

export interface DomainDriver {
  domain: string;
  impact_score: number;
  status: "favorable" | "neutral" | "unfavorable";
  summary: string;
}

export interface PredictionResult {
  response: {
    responder_probability: number;
    predicted_label: string;
    projected_day56_volume_change_pct: number;
    early_adc_shift_pct: number;
    early_response_lead_days: number;
    trajectory: TrajectoryPoint[];
  };
  uncertainty: {
    confidence_score: number;
    epistemic_std: number;
    aleatoric_std: number;
    total_std: number;
    responder_density_curve: DensityPoint[];
    data_completeness: number;
  };
  decision_support: {
    action: DecisionAction;
    headline: string;
    rationale: string;
    recommended_next_steps: string[];
    domain_drivers: DomainDriver[];
  };
  model_metadata: {
    model_version: string;
    stage: string;
    ode_parameters: {
      growth_rate_per_day: number;
      effective_kill_rate: number;
      pk_elimination_rate: number;
      resistance_factor: number;
    };
  };
}

export interface PINNDemoMetrics {
  epochs: number;
  initial_loss: number;
  final_data_loss: number;
  final_physics_loss: number;
  predicted_day56_volume_cm3: number;
  mc_dropout_std_cm3: number;
}
