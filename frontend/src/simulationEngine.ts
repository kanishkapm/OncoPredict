import {
  DecisionAction,
  DensityPoint,
  DomainDriver,
  PatientInputPayload,
  PatientPreset,
  PredictionResult,
  TrajectoryPoint,
} from "./types";

export const SYNTHETIC_PRESETS: PatientPreset[] = [
  {
    id: "early_responder",
    name: "Early Biological Responder (HER2+)",
    badge: "Favorable • Proceed",
    description:
      "Volume has barely changed by Day 14 (-4%), but ADC rose +24% and ctDNA cleared 72%. Physics-informed coupling identifies treatment response weeks before RECIST shrinkage.",
    mri: {
      timepoints: [
        { day: 0, tumor_volume_cm3: 24.5, adc_1e3_mm2_s: 0.92, ktrans_min_inv: 0.38 },
        { day: 7, tumor_volume_cm3: 24.1, adc_1e3_mm2_s: 1.03, ktrans_min_inv: 0.35 },
        { day: 14, tumor_volume_cm3: 23.4, adc_1e3_mm2_s: 1.14, ktrans_min_inv: 0.31 },
      ],
      image_quality_score: 0.94,
    },
    treatment: {
      regimen_name: "HER2-Targeted + Taxane",
      dose_intensity: 1.05,
      schedule_interval_days: 21,
      cycles_completed: 2,
      target_potency: 0.84,
    },
    physiology: {
      egfr_ml_min: 92,
      hepatic_clearance_index: 1.0,
      albumin_g_dl: 4.2,
      ecog_status: 0,
      nlr_ratio: 2.1,
    },
    molecular: {
      subtype: "HER2-Enriched",
      ki67_percent: 48,
      ctdna_clearance_pct: 72,
      biomarker_positivity: 0.9,
      hypoxia_resistance_index: 0.18,
    },
  },
  {
    id: "pseudo_progression",
    name: "Pseudo-Progression / Ambiguous Signals",
    badge: "Uncertain • Request Info",
    description:
      "Apparent +11% volume swelling at Day 14 (immune edema), yet ADC increased +16% and ctDNA dropped 45%. Conflicting signals elevate epistemic uncertainty and trigger short-interval MRI.",
    mri: {
      timepoints: [
        { day: 0, tumor_volume_cm3: 18.2, adc_1e3_mm2_s: 0.88, ktrans_min_inv: 0.29 },
        { day: 14, tumor_volume_cm3: 20.2, adc_1e3_mm2_s: 1.02, ktrans_min_inv: 0.34 },
      ],
      image_quality_score: 0.78,
    },
    treatment: {
      regimen_name: "PD-1 Checkpoint + Chemo",
      dose_intensity: 0.95,
      schedule_interval_days: 21,
      cycles_completed: 1,
      target_potency: 0.68,
    },
    physiology: {
      egfr_ml_min: 76,
      hepatic_clearance_index: 0.88,
      albumin_g_dl: 3.7,
      ecog_status: 1,
      nlr_ratio: 3.6,
    },
    molecular: {
      subtype: "Triple-Negative",
      ki67_percent: 58,
      ctdna_clearance_pct: 45,
      biomarker_positivity: 0.65,
      hypoxia_resistance_index: 0.36,
    },
  },
  {
    id: "primary_resistant",
    name: "Primary Resistant / High Hypoxia",
    badge: "Non-Responder • Deferral",
    description:
      "Flat ADC (+2%), rising tumor burden (+12%), high hypoxia resistance (0.78), and rising ctDNA. Confident early non-response supports considering regimen switch to avoid toxicity.",
    mri: {
      timepoints: [
        { day: 0, tumor_volume_cm3: 31.0, adc_1e3_mm2_s: 0.81, ktrans_min_inv: 0.14 },
        { day: 7, tumor_volume_cm3: 32.8, adc_1e3_mm2_s: 0.82, ktrans_min_inv: 0.13 },
        { day: 14, tumor_volume_cm3: 34.7, adc_1e3_mm2_s: 0.83, ktrans_min_inv: 0.12 },
      ],
      image_quality_score: 0.91,
    },
    treatment: {
      regimen_name: "Standard Cytotoxic Doublet",
      dose_intensity: 0.82,
      schedule_interval_days: 21,
      cycles_completed: 2,
      target_potency: 0.45,
    },
    physiology: {
      egfr_ml_min: 54,
      hepatic_clearance_index: 0.72,
      albumin_g_dl: 3.1,
      ecog_status: 1,
      nlr_ratio: 5.4,
    },
    molecular: {
      subtype: "Basal-Like / Hypoxic",
      ki67_percent: 66,
      ctdna_clearance_pct: -12,
      biomarker_positivity: 0.22,
      hypoxia_resistance_index: 0.78,
    },
  },
  {
    id: "sparse_baseline",
    name: "Baseline-Only Sparse Imaging",
    badge: "Incomplete Data • Request Info",
    description:
      "Only Day-0 MRI is available with moderate scan quality. Model preserves predictive humility by widening confidence bounds and recommending longitudinal follow-up.",
    mri: {
      timepoints: [{ day: 0, tumor_volume_cm3: 21.4, adc_1e3_mm2_s: 0.95, ktrans_min_inv: 0.27 }],
      image_quality_score: 0.62,
    },
    treatment: {
      regimen_name: "Neoadjuvant Chemo-Immunotherapy",
      dose_intensity: 1.0,
      schedule_interval_days: 14,
      cycles_completed: 1,
      target_potency: 0.7,
    },
    physiology: {
      egfr_ml_min: 84,
      hepatic_clearance_index: 0.95,
      albumin_g_dl: 3.9,
      ecog_status: 0,
      nlr_ratio: 2.8,
    },
    molecular: {
      subtype: "Luminal B",
      ki67_percent: 35,
      ctdna_clearance_pct: 0,
      biomarker_positivity: 0.6,
      hypoxia_resistance_index: 0.3,
    },
  },
];

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function sampleNormal(rng: () => number, mean: number, std: number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return mean + std * z;
}

function gaussianPdf(x: number, mean: number, std: number): number {
  const s = Math.max(std, 1e-3);
  const z = (x - mean) / s;
  return Math.exp(-0.5 * z * z) / (s * Math.sqrt(2 * Math.PI));
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

/**
 * Deterministic client-side TypeScript mirror of the Python physics-informed
 * coupled ODE & Monte Carlo uncertainty engine.
 */
export function runClientPrediction(input: PatientInputPayload): PredictionResult {
  const sortedPts = [...input.mri.timepoints].sort((a, b) => a.day - b.day);
  const baseline = sortedPts[0];
  const latest = sortedPts[sortedPts.length - 1];

  const obsAdcShiftPct =
    ((latest.adc_1e3_mm2_s - baseline.adc_1e3_mm2_s) / Math.max(baseline.adc_1e3_mm2_s, 1e-4)) *
    100;
  const obsVolShiftPct =
    ((latest.tumor_volume_cm3 - baseline.tumor_volume_cm3) /
      Math.max(baseline.tumor_volume_cm3, 1e-4)) *
    100;

  const ki67Norm = clamp(input.molecular.ki67_percent / 100, 0.05, 0.95);
  const growthRate = 0.012 + 0.036 * ki67Norm;
  const carryingCap = Math.max(baseline.tumor_volume_cm3 * 4.5, 45.0);

  const renalFactor = clamp(input.physiology.egfr_ml_min / 90.0, 0.3, 1.25);
  const hepaticFactor = clamp(input.physiology.hepatic_clearance_index, 0.3, 1.25);
  const albuminFactor = clamp(input.physiology.albumin_g_dl / 4.0, 0.55, 1.15);
  const pkElim = (0.14 * (0.55 * renalFactor + 0.45 * hepaticFactor)) / albuminFactor;

  const perfusion = clamp(0.55 + 1.1 * baseline.ktrans_min_inv, 0.5, 1.25);
  const biomarkerSens = 0.45 + 0.65 * clamp(input.molecular.biomarker_positivity, 0.0, 1.0);
  const ctdnaSignal = clamp(0.75 + 0.55 * (input.molecular.ctdna_clearance_pct / 100.0), 0.35, 1.35);
  const adcSignal = clamp(1.0 + obsAdcShiftPct / 65.0, 0.65, 1.45);
  const resistance = clamp(0.15 + 0.75 * input.molecular.hypoxia_resistance_index, 0.1, 0.95);

  const nlrPenalty = clamp(1.0 - (input.physiology.nlr_ratio - 2.0) * 0.06, 0.55, 1.1);
  const ecogMap: Record<number, number> = { 0: 1.05, 1: 0.92, 2: 0.75 };
  const ecogFactor = ecogMap[input.physiology.ecog_status] ?? 0.85;
  const immuneRate =
    0.015 * nlrPenalty * ecogFactor * (0.6 + 0.4 * input.molecular.biomarker_positivity);

  const effectiveKill =
    0.068 *
    clamp(input.treatment.target_potency, 0.2, 1.0) *
    clamp(input.treatment.dose_intensity, 0.4, 1.3) *
    perfusion *
    biomarkerSens *
    ctdnaSignal *
    adcSignal *
    (1.0 - 0.58 * resistance);

  const drugExposureAt = (tDays: number): number => {
    const interval = Math.max(1, input.treatment.schedule_interval_days);
    if (input.treatment.cycles_completed <= 0) return 0;
    let exp = 0;
    const numDoses = Math.floor(tDays / interval) + 1;
    for (let k = 0; k < numDoses; k++) {
      const doseDay = k * interval;
      if (tDays >= doseDay) {
        exp += input.treatment.dose_intensity * Math.exp(-pkElim * (tDays - doseDay));
      }
    }
    return clamp(exp, 0, 2.5);
  };

  const days = [0, 7, 14, 21, 28, 35, 42, 49, 56];

  const simulateOne = (killMult: number, growthMult: number) => {
    let v = baseline.tumor_volume_cm3;
    let dCell = 1.0;
    const rEff = growthRate * growthMult;
    const kEff = effectiveKill * killMult;
    const vols: number[] = [];
    const adcs: number[] = [];
    const exps: number[] = [];

    const deriv = (t: number, sv: number, sd: number): [number, number] => {
      const c = drugExposureAt(t);
      const prolif = rEff * sv * Math.max(0, 1 - sv / carryingCap);
      const kill = (kEff * c + immuneRate * Math.min(1.5, c + 0.35)) * sv;
      const cellKill = (kEff * 1.45 * c + immuneRate * 0.9) * sd;
      const cellReb = rEff * 0.85 * sd * Math.max(0, 1 - sd);
      return [prolif - kill, cellReb - cellKill];
    };

    for (let i = 0; i < days.length; i++) {
      const t = days[i];
      vols.push(Math.max(0.2, v));
      adcs.push(clamp(baseline.adc_1e3_mm2_s * (1 + 0.65 * (1 - dCell)), 0.45, 2.65));
      exps.push(drugExposureAt(t));

      if (i < days.length - 1) {
        const dt = days[i + 1] - t;
        const [k1v, k1d] = deriv(t, v, dCell);
        const [k2v, k2d] = deriv(
          t + 0.5 * dt,
          Math.max(0.1, v + 0.5 * dt * k1v),
          clamp(dCell + 0.5 * dt * k1d, 0.15, 1.35)
        );
        const [k3v, k3d] = deriv(
          t + 0.5 * dt,
          Math.max(0.1, v + 0.5 * dt * k2v),
          clamp(dCell + 0.5 * dt * k2d, 0.15, 1.35)
        );
        const [k4v, k4d] = deriv(
          t + dt,
          Math.max(0.1, v + dt * k3v),
          clamp(dCell + dt * k3d, 0.15, 1.35)
        );
        v = Math.max(0.2, v + (dt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v));
        dCell = clamp(dCell + (dt / 6) * (k1d + 2 * k2d + 2 * k3d + k4d), 0.18, 1.3);
      }
    }
    return { vols, adcs, exps };
  };

  // Data completeness & epistemic/aleatoric uncertainty
  const numPts = sortedPts.length;
  const tpScore = Math.min(1.0, numPts / 3.0);
  const spanDays = latest.day - baseline.day;
  const spanScore = numPts > 1 ? Math.min(1.0, spanDays / 14.0) : 0.25;
  const qualScore = clamp(input.mri.image_quality_score, 0.2, 1.0);
  const molScore = Math.abs(input.molecular.ctdna_clearance_pct) < 1e-6 ? 0.85 : 1.0;
  const completeness = Number(
    clamp(0.4 * tpScore + 0.25 * spanScore + 0.25 * qualScore + 0.1 * molScore, 0.2, 1.0).toFixed(3)
  );

  const hasConflict = obsAdcShiftPct > 10.0 && obsVolShiftPct > 6.0;
  const conflictPenalty = hasConflict ? 0.14 : 0.0;
  const epistemicStd = 0.055 + 0.18 * (1 - completeness) + conflictPenalty;
  const aleatoricStd = 0.05 + 0.07 * (1 - qualScore);
  const totalStd = Math.sqrt(epistemicStd * epistemicStd + aleatoricStd * aleatoricStd);

  const nSamples = 80;
  const rng = createRng(42);
  const volSamples: number[][] = Array.from({ length: days.length }, () => []);
  const adcSamples: number[][] = Array.from({ length: days.length }, () => []);
  const day56Changes: number[] = [];

  for (let s = 0; s < nSamples; s++) {
    const km = clamp(sampleNormal(rng, 1.0, epistemicStd * 1.35 + aleatoricStd * 0.7), 0.4, 1.7);
    const gm = clamp(sampleNormal(rng, 1.0, epistemicStd * 0.9 + aleatoricStd * 0.6), 0.5, 1.6);
    const sim = simulateOne(km, gm);
    for (let i = 0; i < days.length; i++) {
      const vn = sampleNormal(rng, 0, aleatoricStd * 0.35 * baseline.tumor_volume_cm3);
      const an = sampleNormal(rng, 0, aleatoricStd * 0.25);
      const vv = clamp(sim.vols[i] + vn, 0.2, carryingCap);
      const aa = clamp(sim.adcs[i] + an, 0.45, 2.7);
      volSamples[i].push(vv);
      adcSamples[i].push(aa);
    }
    const endVol = volSamples[days.length - 1][s];
    day56Changes.push(((endVol - baseline.tumor_volume_cm3) / Math.max(baseline.tumor_volume_cm3, 1e-4)) * 100);
  }

  const nominal = simulateOne(1.0, 1.0);
  const trajectory: TrajectoryPoint[] = days.map((day, idx) => {
    const vArr = [...volSamples[idx]].sort((a, b) => a - b);
    const aArr = [...adcSamples[idx]].sort((a, b) => a - b);
    const vMean = vArr.reduce((acc, x) => acc + x, 0) / vArr.length;
    const aMean = aArr.reduce((acc, x) => acc + x, 0) / aArr.length;
    return {
      day,
      volume_mean_cm3: Number(vMean.toFixed(2)),
      volume_lower_cm3: Number(percentile(vArr, 5).toFixed(2)),
      volume_upper_cm3: Number(percentile(vArr, 95).toFixed(2)),
      adc_mean: Number(aMean.toFixed(3)),
      adc_lower: Number(percentile(aArr, 5).toFixed(3)),
      adc_upper: Number(percentile(aArr, 95).toFixed(3)),
      drug_exposure: Number(nominal.exps[idx].toFixed(3)),
    };
  });

  const thresholdPct = -20.0;
  const rawProb = day56Changes.filter((c) => c <= thresholdPct).length / day56Changes.length;
  const meanChange = day56Changes.reduce((a, b) => a + b, 0) / day56Changes.length;
  const variance =
    day56Changes.reduce((a, b) => a + (b - meanChange) * (b - meanChange), 0) / day56Changes.length;
  const stdChange = Math.max(4.0, Math.sqrt(variance));
  const zScore = (thresholdPct - meanChange) / stdChange;
  let calibratedProb = 0.5 * rawProb + 0.5 * (1.0 / (1.0 + Math.exp(-1.45 * zScore)));
  if (hasConflict) {
    calibratedProb = 0.65 * calibratedProb + 0.35 * 0.5;
  }
  calibratedProb = clamp(calibratedProb, 0.02, 0.98);

  const separation = Math.abs(calibratedProb - 0.5) * 2.0;
  const uncPenalty = Math.min(0.85, totalStd * 2.7);
  const confidenceScore = clamp(0.65 * (1.0 - uncPenalty) + 0.35 * separation, 0.15, 0.97);

  const respCenter = 0.25 + 0.6 * calibratedProb;
  const nonRespCenter = 0.15 + 0.5 * (1.0 - calibratedProb);
  const curveWidth = 0.085 + 0.35 * totalStd;
  const densityCurve: DensityPoint[] = [];
  for (let k = 0; k <= 40; k++) {
    const x = k / 40;
    densityCurve.push({
      x: Number(x.toFixed(3)),
      responder_pdf: Number(gaussianPdf(x, respCenter, curveWidth).toFixed(4)),
      non_responder_pdf: Number(gaussianPdf(x, nonRespCenter, curveWidth * 1.05).toFixed(4)),
    });
  }

  const day14Idx = Math.min(2, trajectory.length - 1);
  const earlyAdcShiftPct =
    ((trajectory[day14Idx].adc_mean - baseline.adc_1e3_mm2_s) /
      Math.max(baseline.adc_1e3_mm2_s, 1e-4)) *
    100;

  let bioDay: number | null = null;
  let recistDay: number | null = null;
  for (const pt of trajectory) {
    const aPct = ((pt.adc_mean - baseline.adc_1e3_mm2_s) / Math.max(baseline.adc_1e3_mm2_s, 1e-4)) * 100;
    const vPct = ((pt.volume_mean_cm3 - baseline.tumor_volume_cm3) / Math.max(baseline.tumor_volume_cm3, 1e-4)) * 100;
    if (bioDay === null && aPct >= 10) bioDay = pt.day;
    if (recistDay === null && vPct <= -20) recistDay = pt.day;
  }
  let leadDays = 0;
  if (bioDay !== null && recistDay !== null && recistDay > bioDay) {
    leadDays = recistDay - bioDay;
  } else if (bioDay !== null && meanChange <= -15) {
    leadDays = Math.max(14, 42 - bioDay);
  }

  const predictedLabel =
    calibratedProb >= 0.62 ? "Responder" : calibratedProb <= 0.38 ? "Non-Responder" : "Indeterminate";

  // Domain drivers
  const mriScore = obsAdcShiftPct / 25 - obsVolShiftPct / 40;
  const txScore = (input.treatment.dose_intensity - 0.85) * 1.4 + (input.treatment.target_potency - 0.6) * 1.2;
  const physScore =
    ((input.physiology.egfr_ml_min - 70) / 50) * 0.45 +
    (input.physiology.hepatic_clearance_index - 0.85) * 0.5 -
    Math.max(0, input.physiology.nlr_ratio - 3.0) * 0.12;
  const molDriverScore =
    (input.molecular.biomarker_positivity - 0.5) * 1.1 +
    (input.molecular.ctdna_clearance_pct / 100) * 0.8 -
    (input.molecular.hypoxia_resistance_index - 0.3) * 1.1;

  const statusOf = (v: number): "favorable" | "neutral" | "unfavorable" =>
    v >= 0.2 ? "favorable" : v <= -0.2 ? "unfavorable" : "neutral";

  const domainDrivers: DomainDriver[] = [
    {
      domain: "Quantitative MRI (Longitudinal)",
      impact_score: Number(mriScore.toFixed(3)),
      status: statusOf(mriScore),
      summary: `Early ADC shift ${obsAdcShiftPct >= 0 ? "+" : ""}${obsAdcShiftPct.toFixed(1)}% | Volume shift ${obsVolShiftPct >= 0 ? "+" : ""}${obsVolShiftPct.toFixed(1)}% (${sortedPts.length} timepoint(s))`,
    },
    {
      domain: "Treatment Exposure",
      impact_score: Number(txScore.toFixed(3)),
      status: statusOf(txScore),
      summary: `${input.treatment.regimen_name} at ${input.treatment.dose_intensity.toFixed(2)}x dose intensity (q${input.treatment.schedule_interval_days}d)`,
    },
    {
      domain: "Patient Physiology",
      impact_score: Number(physScore.toFixed(3)),
      status: statusOf(physScore),
      summary: `eGFR ${input.physiology.egfr_ml_min.toFixed(0)} mL/min, Albumin ${input.physiology.albumin_g_dl.toFixed(1)} g/dL, ECOG ${input.physiology.ecog_status}, NLR ${input.physiology.nlr_ratio.toFixed(1)}`,
    },
    {
      domain: "Molecular / Pathology",
      impact_score: Number(molDriverScore.toFixed(3)),
      status: statusOf(molDriverScore),
      summary: `${input.molecular.subtype} | Ki-67 ${input.molecular.ki67_percent.toFixed(0)}% | ctDNA Δ ${input.molecular.ctdna_clearance_pct >= 0 ? "+" : ""}${input.molecular.ctdna_clearance_pct.toFixed(0)}% | Resistance ${input.molecular.hypoxia_resistance_index.toFixed(2)}`,
    },
  ];

  let action: DecisionAction;
  let headline: string;
  let rationale: string;
  let steps: string[];

  if (confidenceScore < 0.56 || completeness < 0.62 || (calibratedProb >= 0.38 && calibratedProb <= 0.62)) {
    action = "REQUEST_MORE_INFO";
    headline = "Request More Information — Indeterminate or High-Uncertainty Regime";
    rationale = `Predicted responder probability is ${Math.round(calibratedProb * 100)}% with calibration confidence ${Math.round(confidenceScore * 100)}% (epistemic std ${epistemicStd.toFixed(2)}, data completeness ${Math.round(completeness * 100)}%). Explicit uncertainty exceeds the threshold for autonomous treatment modification.`;
    steps = [
      "Acquire short-interval follow-up quantitative MRI (DWI/ADC + DCE Ktrans) within 7-10 days.",
      "Obtain paired ctDNA molecular clearance assay to disambiguate pseudo-progression vs. resistance.",
    ];
    if (input.mri.image_quality_score < 0.75) {
      steps.push("Repeat diffusion-weighted sequence with motion correction (current MRI quality is suboptimal).");
    }
  } else if (calibratedProb < 0.38) {
    action = "CONSIDER_DEFERRAL";
    headline = "Consider Deferral / Regimen Switch — Confident Early Non-Response";
    rationale = `Coupled model predicts low treatment response probability (${Math.round(calibratedProb * 100)}%) with ${Math.round(confidenceScore * 100)}% confidence. Projected Day-56 volume change is ${meanChange >= 0 ? "+" : ""}${meanChange.toFixed(1)}% with minimal early ADC response (${earlyAdcShiftPct >= 0 ? "+" : ""}${earlyAdcShiftPct.toFixed(1)}%).`;
    steps = [
      "Review alternative systemic regimen or targeted/combination trial options at tumor board.",
      "Assess organ reserve (eGFR, hepatic clearance) to avoid unnecessary cumulative toxicity.",
      "Confirm non-response trajectory with targeted molecular resistance profiling.",
    ];
  } else {
    action = "PROCEED";
    headline = "Proceed with Current Regimen — Confident Early Biological Response";
    rationale = `Coupled model predicts favorable response (${Math.round(calibratedProb * 100)}% probability) with ${Math.round(confidenceScore * 100)}% confidence. Early biological response indicators (ADC ${earlyAdcShiftPct >= 0 ? "+" : ""}${earlyAdcShiftPct.toFixed(1)}%, ctDNA Δ ${input.molecular.ctdna_clearance_pct >= 0 ? "+" : ""}${input.molecular.ctdna_clearance_pct.toFixed(0)}%) align with projected Day-56 tumor reduction (${meanChange >= 0 ? "+" : ""}${meanChange.toFixed(1)}%).`;
    steps = [
      `Proceed with scheduled ${input.treatment.regimen_name} cycles at ${input.treatment.dose_intensity.toFixed(2)}x intensity.`,
      "Monitor standard organ function labs prior to subsequent cycles.",
      `Validate morphological shrinkage at standard imaging follow-up (estimated ${leadDays} days earlier signal captured).`,
    ];
  }

  return {
    response: {
      responder_probability: Number(calibratedProb.toFixed(3)),
      predicted_label: predictedLabel,
      projected_day56_volume_change_pct: Number(meanChange.toFixed(1)),
      early_adc_shift_pct: Number(earlyAdcShiftPct.toFixed(1)),
      early_response_lead_days: leadDays,
      trajectory,
    },
    uncertainty: {
      confidence_score: Number(confidenceScore.toFixed(3)),
      epistemic_std: Number(epistemicStd.toFixed(4)),
      aleatoric_std: Number(aleatoricStd.toFixed(4)),
      total_std: Number(totalStd.toFixed(4)),
      responder_density_curve: densityCurve,
      data_completeness: completeness,
    },
    decision_support: {
      action,
      headline,
      rationale,
      recommended_next_steps: steps,
      domain_drivers: domainDrivers,
    },
    model_metadata: {
      model_version: "0.1.0-poc",
      stage: "Research Proof-of-Concept (Synthetic Simulation — Not Clinically Validated)",
      ode_parameters: {
        growth_rate_per_day: Number(growthRate.toFixed(4)),
        effective_kill_rate: Number(effectiveKill.toFixed(4)),
        pk_elimination_rate: Number(pkElim.toFixed(4)),
        resistance_factor: Number(resistance.toFixed(3)),
      },
    },
  };
}
