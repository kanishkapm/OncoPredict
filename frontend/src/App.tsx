import React, { useCallback, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Atom,
  BookOpen,
  CheckCircle,
  ChevronRight,
  Dna,
  FlaskConical,
  Heart,
  Info,
  Layers,
  RefreshCw,
  Scan,
  TrendingUp,
  Users,
  XCircle,
  Zap,
} from "lucide-react";
import {
  LongitudinalTrajectoryChart,
  SpatialMRIHeatmap,
  UncertaintyDensityChart,
} from "./components/Charts";
import { SYNTHETIC_PRESETS, runClientPrediction } from "./simulationEngine";
import {
  DecisionAction,
  LongitudinalMRI,
  MolecularPathology,
  MRITimepoint,
  PatientInputPayload,
  PatientPhysiology,
  PredictionResult,
  TreatmentExposure,
} from "./types";
import "./styles.css";

type Tab = "workbench" | "architecture" | "about";
type TrajectoryMetric = "volume" | "adc";

const ACTION_META: Record<DecisionAction, { icon: React.ReactNode; color: string; label: string }> = {
  PROCEED: { icon: <CheckCircle size={18} />, color: "#059669", label: "PROCEED" },
  REQUEST_MORE_INFO: { icon: <Info size={18} />, color: "#d97706", label: "REQUEST MORE INFO" },
  CONSIDER_DEFERRAL: { icon: <XCircle size={18} />, color: "#dc2626", label: "CONSIDER DEFERRAL" },
};

function mkMRI(timepoints: MRITimepoint[], quality: number): LongitudinalMRI {
  return { timepoints, image_quality_score: quality };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>("workbench");
  const [selectedPresetId, setSelectedPresetId] = useState<string>("early_responder");
  const [trajectoryMetric, setTrajectoryMetric] = useState<TrajectoryMetric>("volume");

  // Derive initial state from default preset
  const defaultPreset = SYNTHETIC_PRESETS.find((p) => p.id === "early_responder")!;
  const [input, setInput] = useState<PatientInputPayload>(defaultPreset);
  const [result, setResult] = useState<PredictionResult>(() =>
    runClientPrediction(defaultPreset)
  );
  const [running, setRunning] = useState(false);

  const runPrediction = useCallback((payload: PatientInputPayload) => {
    setRunning(true);
    setTimeout(() => {
      setResult(runClientPrediction(payload));
      setRunning(false);
    }, 240); // small deliberate delay for UX
  }, []);

  const loadPreset = (presetId: string) => {
    const p = SYNTHETIC_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    setSelectedPresetId(presetId);
    setInput(p);
    runPrediction(p);
  };

  const patchTreatment = (patch: Partial<TreatmentExposure>) => {
    const updated = { ...input, treatment: { ...input.treatment, ...patch } };
    setInput(updated);
    runPrediction(updated);
  };
  const patchPhysiology = (patch: Partial<PatientPhysiology>) => {
    const updated = { ...input, physiology: { ...input.physiology, ...patch } };
    setInput(updated);
    runPrediction(updated);
  };
  const patchMolecular = (patch: Partial<MolecularPathology>) => {
    const updated = { ...input, molecular: { ...input.molecular, ...patch } };
    setInput(updated);
    runPrediction(updated);
  };
  const patchMRIQuality = (quality: number) => {
    const updated = { ...input, mri: mkMRI(input.mri.timepoints, quality) };
    setInput(updated);
    runPrediction(updated);
  };
  const patchMRITimepoint = (idx: number, field: keyof MRITimepoint, value: number) => {
    const tps = input.mri.timepoints.map((tp, i) => (i === idx ? { ...tp, [field]: value } : tp));
    const updated = { ...input, mri: mkMRI(tps, input.mri.image_quality_score) };
    setInput(updated);
    runPrediction(updated);
  };

  const { response, uncertainty, decision_support, model_metadata } = result;
  const actionMeta = ACTION_META[decision_support.action];
  const pct = Math.round(response.responder_probability * 100);
  const confPct = Math.round(uncertainty.confidence_score * 100);

  return (
    <div className="app-shell">
      {/* ━━━━ HERO HEADER ━━━━ */}
      <header className="hero-header">
        <div className="hero-inner">
          <div className="brand-row">
            <h1 className="brand-title">
              <span>Onco</span>Predict
            </h1>
            <div className="brand-divider" />
            <p className="brand-subtitle">
              Physics-Informed AI for Earlier and More Confident Prediction of Cancer Treatment Response
            </p>
          </div>
          <div className="header-status-group">
            <span className="pill-badge live">
              <Activity size={12} /> Live PoC
            </span>
            <span className="pill-badge">
              <FlaskConical size={12} /> Research Pre-Clinical
            </span>
            <span className="pill-badge">
              <Atom size={12} /> v{model_metadata.model_version}
            </span>
          </div>
        </div>
      </header>

      {/* ━━━━ NAV ━━━━ */}
      <nav className="nav-bar">
        <div className="nav-inner">
          <div className="nav-tabs">
            {(
              [
                ["workbench", <Zap size={15} />, "Prediction Workbench"],
                ["architecture", <Layers size={15} />, "Architecture & Model"],
                ["about", <BookOpen size={15} />, "About & Collaboration"],
              ] as [Tab, React.ReactNode, string][]
            ).map(([id, icon, label]) => (
              <button
                key={id}
                className={`nav-tab ${activeTab === id ? "active" : ""}`}
                onClick={() => setActiveTab(id)}
              >
                {icon} {label}
              </button>
            ))}
          </div>
          <span className="disclaimer-chip">⚠ Synthetic Simulation — Not Clinically Validated</span>
        </div>
      </nav>

      {/* ━━━━ WORKBENCH TAB ━━━━ */}
      {activeTab === "workbench" && (
        <main className="main-container">
          {/* Preset strip */}
          <div className="preset-strip">
            {SYNTHETIC_PRESETS.map((p) => (
              <button
                key={p.id}
                className={`preset-card ${selectedPresetId === p.id ? "selected" : ""}`}
                onClick={() => loadPreset(p.id)}
              >
                <div className="preset-title">{p.name}</div>
                <span className="preset-badge">{p.badge}</span>
                <p className="preset-desc">{p.description}</p>
              </button>
            ))}
          </div>

          <div className="workbench-grid">
            {/* ── LEFT: Multi-domain input controls ── */}
            <aside>
              <div className="panel-card">
                <div className="panel-header">
                  <h2 className="panel-title">
                    <Scan size={16} /> Multi-Domain Input
                  </h2>
                  <button className="btn-secondary" onClick={() => loadPreset(selectedPresetId)}>
                    <RefreshCw size={13} /> Reset
                  </button>
                </div>

                <div className="domain-stack">
                  {/* Domain 1: MRI */}
                  <div className="domain-box">
                    <h3 className="domain-box-title">
                      <Scan size={14} /> D1 · Longitudinal Quantitative MRI
                    </h3>
                    <div className="mri-tp-list">
                      <div className="mri-tp-row" style={{ fontWeight: 700, fontSize: "0.72rem", color: "var(--slate-500)" }}>
                        <span>Day</span><span>Vol (cm³)</span><span>ADC</span><span>Ktrans</span>
                      </div>
                      {input.mri.timepoints.map((tp, i) => (
                        <div key={i} className="mri-tp-row">
                          <span className="mri-day-tag">D{tp.day}</span>
                          <input type="number" value={tp.tumor_volume_cm3} step="0.5" min="0.5"
                            onChange={(e) => patchMRITimepoint(i, "tumor_volume_cm3", parseFloat(e.target.value) || tp.tumor_volume_cm3)} />
                          <input type="number" value={tp.adc_1e3_mm2_s} step="0.01" min="0.3" max="2.5"
                            onChange={(e) => patchMRITimepoint(i, "adc_1e3_mm2_s", parseFloat(e.target.value) || tp.adc_1e3_mm2_s)} />
                          <input type="number" value={tp.ktrans_min_inv} step="0.01" min="0.0" max="0.8"
                            onChange={(e) => patchMRITimepoint(i, "ktrans_min_inv", parseFloat(e.target.value) || tp.ktrans_min_inv)} />
                        </div>
                      ))}
                    </div>
                    <div className="control-item" style={{ marginTop: 10 }}>
                      <label className="control-label">
                        <span>Image Quality Score</span>
                        <span className="control-value">{input.mri.image_quality_score.toFixed(2)}</span>
                      </label>
                      <input type="range" min="0.2" max="1.0" step="0.01"
                        value={input.mri.image_quality_score}
                        onChange={(e) => patchMRIQuality(parseFloat(e.target.value))} />
                    </div>
                  </div>

                  {/* Domain 2: Treatment */}
                  <div className="domain-box">
                    <h3 className="domain-box-title">
                      <FlaskConical size={14} /> D2 · Treatment Exposure
                    </h3>
                    <div className="control-grid">
                      <div className="control-item full">
                        <label className="control-label"><span>Regimen</span></label>
                        <select value={input.treatment.regimen_name}
                          onChange={(e) => patchTreatment({ regimen_name: e.target.value })}>
                          <option>HER2-Targeted + Taxane</option>
                          <option>PD-1 Checkpoint + Chemo</option>
                          <option>Standard Cytotoxic Doublet</option>
                          <option>Neoadjuvant Chemo-Immunotherapy</option>
                          <option>VEGFR + mTOR Inhibitor</option>
                          <option>CDK4/6 Inhibitor + Endocrine</option>
                        </select>
                      </div>
                      <div className="control-item">
                        <label className="control-label">
                          <span>Dose Intensity</span>
                          <span className="control-value">{input.treatment.dose_intensity.toFixed(2)}x</span>
                        </label>
                        <input type="range" min="0.4" max="1.3" step="0.01"
                          value={input.treatment.dose_intensity}
                          onChange={(e) => patchTreatment({ dose_intensity: parseFloat(e.target.value) })} />
                      </div>
                      <div className="control-item">
                        <label className="control-label">
                          <span>Target Potency</span>
                          <span className="control-value">{input.treatment.target_potency.toFixed(2)}</span>
                        </label>
                        <input type="range" min="0.2" max="1.0" step="0.01"
                          value={input.treatment.target_potency}
                          onChange={(e) => patchTreatment({ target_potency: parseFloat(e.target.value) })} />
                      </div>
                      <div className="control-item">
                        <label className="control-label">
                          <span>Schedule (days)</span>
                          <span className="control-value">q{input.treatment.schedule_interval_days}d</span>
                        </label>
                        <select value={input.treatment.schedule_interval_days}
                          onChange={(e) => patchTreatment({ schedule_interval_days: parseInt(e.target.value) })}>
                          <option value={7}>q1w (7d)</option>
                          <option value={14}>q2w (14d)</option>
                          <option value={21}>q3w (21d)</option>
                        </select>
                      </div>
                      <div className="control-item">
                        <label className="control-label">
                          <span>Cycles done</span>
                          <span className="control-value">{input.treatment.cycles_completed}</span>
                        </label>
                        <input type="range" min="1" max="4" step="1"
                          value={input.treatment.cycles_completed}
                          onChange={(e) => patchTreatment({ cycles_completed: parseInt(e.target.value) })} />
                      </div>
                    </div>
                  </div>

                  {/* Domain 3: Physiology */}
                  <div className="domain-box">
                    <h3 className="domain-box-title">
                      <Heart size={14} /> D3 · Patient Physiology
                    </h3>
                    <div className="control-grid">
                      <div className="control-item">
                        <label className="control-label">
                          <span>eGFR (mL/min)</span>
                          <span className="control-value">{input.physiology.egfr_ml_min.toFixed(0)}</span>
                        </label>
                        <input type="range" min="15" max="120" step="1"
                          value={input.physiology.egfr_ml_min}
                          onChange={(e) => patchPhysiology({ egfr_ml_min: parseFloat(e.target.value) })} />
                      </div>
                      <div className="control-item">
                        <label className="control-label">
                          <span>Hepatic CI</span>
                          <span className="control-value">{input.physiology.hepatic_clearance_index.toFixed(2)}</span>
                        </label>
                        <input type="range" min="0.3" max="1.2" step="0.01"
                          value={input.physiology.hepatic_clearance_index}
                          onChange={(e) => patchPhysiology({ hepatic_clearance_index: parseFloat(e.target.value) })} />
                      </div>
                      <div className="control-item">
                        <label className="control-label">
                          <span>Albumin (g/dL)</span>
                          <span className="control-value">{input.physiology.albumin_g_dl.toFixed(1)}</span>
                        </label>
                        <input type="range" min="2.0" max="5.0" step="0.1"
                          value={input.physiology.albumin_g_dl}
                          onChange={(e) => patchPhysiology({ albumin_g_dl: parseFloat(e.target.value) })} />
                      </div>
                      <div className="control-item">
                        <label className="control-label">
                          <span>NLR</span>
                          <span className="control-value">{input.physiology.nlr_ratio.toFixed(1)}</span>
                        </label>
                        <input type="range" min="1.0" max="10.0" step="0.1"
                          value={input.physiology.nlr_ratio}
                          onChange={(e) => patchPhysiology({ nlr_ratio: parseFloat(e.target.value) })} />
                      </div>
                      <div className="control-item full">
                        <label className="control-label">
                          <span>ECOG Status</span>
                          <span className="control-value">{input.physiology.ecog_status}</span>
                        </label>
                        <input type="range" min="0" max="2" step="1"
                          value={input.physiology.ecog_status}
                          onChange={(e) => patchPhysiology({ ecog_status: parseInt(e.target.value) })} />
                      </div>
                    </div>
                  </div>

                  {/* Domain 4: Molecular */}
                  <div className="domain-box">
                    <h3 className="domain-box-title">
                      <Dna size={14} /> D4 · Molecular / Pathology
                    </h3>
                    <div className="control-grid">
                      <div className="control-item full">
                        <label className="control-label"><span>Tumor Subtype</span></label>
                        <select value={input.molecular.subtype}
                          onChange={(e) => patchMolecular({ subtype: e.target.value })}>
                          <option>HER2-Enriched</option>
                          <option>Triple-Negative</option>
                          <option>Luminal A</option>
                          <option>Luminal B</option>
                          <option>Basal-Like / Hypoxic</option>
                        </select>
                      </div>
                      <div className="control-item">
                        <label className="control-label">
                          <span>Ki-67 (%)</span>
                          <span className="control-value">{input.molecular.ki67_percent.toFixed(0)}%</span>
                        </label>
                        <input type="range" min="5" max="90" step="1"
                          value={input.molecular.ki67_percent}
                          onChange={(e) => patchMolecular({ ki67_percent: parseFloat(e.target.value) })} />
                      </div>
                      <div className="control-item">
                        <label className="control-label">
                          <span>ctDNA Δ (%)</span>
                          <span className="control-value">{input.molecular.ctdna_clearance_pct >= 0 ? "+" : ""}{input.molecular.ctdna_clearance_pct.toFixed(0)}%</span>
                        </label>
                        <input type="range" min="-20" max="100" step="1"
                          value={input.molecular.ctdna_clearance_pct}
                          onChange={(e) => patchMolecular({ ctdna_clearance_pct: parseFloat(e.target.value) })} />
                      </div>
                      <div className="control-item">
                        <label className="control-label">
                          <span>Biomarker+</span>
                          <span className="control-value">{(input.molecular.biomarker_positivity * 100).toFixed(0)}%</span>
                        </label>
                        <input type="range" min="0" max="1" step="0.01"
                          value={input.molecular.biomarker_positivity}
                          onChange={(e) => patchMolecular({ biomarker_positivity: parseFloat(e.target.value) })} />
                      </div>
                      <div className="control-item">
                        <label className="control-label">
                          <span>Resistance Idx</span>
                          <span className="control-value">{input.molecular.hypoxia_resistance_index.toFixed(2)}</span>
                        </label>
                        <input type="range" min="0" max="1" step="0.01"
                          value={input.molecular.hypoxia_resistance_index}
                          onChange={(e) => patchMolecular({ hypoxia_resistance_index: parseFloat(e.target.value) })} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </aside>

            {/* ── RIGHT: Outputs ── */}
            <div className="outputs-stack">
              {/* KPI row */}
              <div className="kpi-row">
                <div className="kpi-box">
                  <div className="kpi-label">Response Probability</div>
                  <div className="kpi-val" style={{ color: pct >= 62 ? "#059669" : pct <= 38 ? "#dc2626" : "#d97706" }}>
                    {pct}%
                  </div>
                  <div style={{ fontSize: "0.73rem", color: "var(--slate-500)", marginTop: 2 }}>
                    {response.predicted_label}
                  </div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-label">Confidence</div>
                  <div className="kpi-val">{confPct}%</div>
                  <div style={{ fontSize: "0.73rem", color: "var(--slate-500)", marginTop: 2 }}>
                    Data complete {Math.round(uncertainty.data_completeness * 100)}%
                  </div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-label">Day-56 Volume Δ</div>
                  <div className="kpi-val" style={{ color: response.projected_day56_volume_change_pct < 0 ? "#059669" : "#dc2626" }}>
                    {response.projected_day56_volume_change_pct >= 0 ? "+" : ""}{response.projected_day56_volume_change_pct}%
                  </div>
                  <div style={{ fontSize: "0.73rem", color: "var(--slate-500)", marginTop: 2 }}>Projected change</div>
                </div>
                <div className="kpi-box">
                  <div className="kpi-label">Biological Lead</div>
                  <div className="kpi-val" style={{ color: response.early_response_lead_days > 0 ? "#0284c7" : "var(--slate-900)" }}>
                    {response.early_response_lead_days > 0 ? `+${response.early_response_lead_days}d` : "—"}
                  </div>
                  <div style={{ fontSize: "0.73rem", color: "var(--slate-500)", marginTop: 2 }}>vs RECIST signal</div>
                </div>
              </div>

              {/* Spatial MRI + Decision Banner */}
              <div className="panel-card">
                <div className="response-split">
                  <SpatialMRIHeatmap
                    responderProb={response.responder_probability}
                    earlyAdcShiftPct={response.early_adc_shift_pct}
                    baselineVolume={input.mri.timepoints[0]?.tumor_volume_cm3 ?? 20}
                  />
                  <div>
                    <div
                      className={`decision-banner ${decision_support.action}`}
                      style={{ borderColor: actionMeta.color }}
                    >
                      <div className="decision-headline" style={{ color: actionMeta.color, display: "flex", alignItems: "center", gap: 7 }}>
                        {actionMeta.icon}
                        {actionMeta.label}
                        {running && <span style={{ marginLeft: 8 }}><RefreshCw size={13} style={{ animation: "spin 0.9s linear infinite" }} /></span>}
                      </div>
                      <p className="decision-rationale">{decision_support.rationale}</p>
                    </div>
                    <ul className="steps-list">
                      {decision_support.recommended_next_steps.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ul>
                    <div style={{ fontSize: "0.72rem", color: "var(--slate-500)", marginTop: 6 }}>
                      ψ-ODE params — k_eff: {model_metadata.ode_parameters.effective_kill_rate.toFixed(3)} |
                      λ_res: {model_metadata.ode_parameters.resistance_factor.toFixed(3)} |
                      ADC shift: {response.early_adc_shift_pct >= 0 ? "+" : ""}{response.early_adc_shift_pct.toFixed(1)}%
                    </div>
                  </div>
                </div>
              </div>

              {/* Longitudinal trajectory chart */}
              <div className="panel-card">
                <div className="panel-header">
                  <h2 className="panel-title"><TrendingUp size={15} /> Longitudinal Trajectory</h2>
                  <div className="toggle-pills">
                    <button className={`toggle-pill ${trajectoryMetric === "volume" ? "active" : ""}`}
                      onClick={() => setTrajectoryMetric("volume")}>Volume</button>
                    <button className={`toggle-pill ${trajectoryMetric === "adc" ? "active" : ""}`}
                      onClick={() => setTrajectoryMetric("adc")}>ADC</button>
                  </div>
                </div>
                <LongitudinalTrajectoryChart trajectory={response.trajectory} metric={trajectoryMetric} />
              </div>

              {/* Uncertainty + Domain Drivers */}
              <div className="two-col-outputs">
                <div className="panel-card">
                  <h2 className="panel-title" style={{ marginBottom: 10 }}>
                    <AlertTriangle size={15} style={{ color: "#d97706" }} /> Uncertainty Quantification
                  </h2>
                  <UncertaintyDensityChart curve={uncertainty.responder_density_curve} />
                  <div className="uncertainty-metrics">
                    {[
                      ["Epistemic σ", uncertainty.epistemic_std.toFixed(3)],
                      ["Aleatoric σ", uncertainty.aleatoric_std.toFixed(3)],
                      ["Total σ", uncertainty.total_std.toFixed(3)],
                    ].map(([label, val]) => (
                      <div key={label} className="unc-chip">
                        <span>{label}</span>
                        <strong>{val}</strong>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="panel-card">
                  <h2 className="panel-title" style={{ marginBottom: 10 }}>
                    <Layers size={15} /> Domain Attribution
                  </h2>
                  <div className="drivers-grid">
                    {decision_support.domain_drivers.map((d) => (
                      <div key={d.domain} className="driver-item">
                        <div className="driver-top">
                          <span style={{ fontSize: "0.76rem" }}>{d.domain.split("(")[0].trim()}</span>
                          <span className={`status-tag ${d.status}`}>{d.status}</span>
                        </div>
                        <p className="driver-summary">{d.summary}</p>
                        <div style={{ fontSize: "0.7rem", color: "var(--slate-500)", marginTop: 3, fontFamily: "JetBrains Mono, monospace" }}>
                          impact: {d.impact_score >= 0 ? "+" : ""}{d.impact_score.toFixed(3)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </main>
      )}

      {/* ━━━━ ARCHITECTURE TAB ━━━━ */}
      {activeTab === "architecture" && (
        <main className="main-container">
          <div className="showcase-grid">
            <div className="panel-card">
              <div className="info-banner-head bg-blue">Physics-Informed ODE Engine</div>
              <p style={{ fontSize: "0.84rem", lineHeight: 1.5, color: "var(--slate-700)" }}>
                The <strong>coupled treatment-response model</strong> integrates 4 clinical domains into a 2D biophysical ODE
                system capturing tumor volume V(t) and cellular density D(t) jointly. The key innovation is that
                the <em>early ADC rise</em> (cytotoxic cell-packing reduction) precedes macroscopic volume
                shrinkage by 14–28 days.
              </p>
              <div className="equation-box">
                dV/dt = r·V·(1 - V/K) - [k_eff·C(t) + λ_imm·C(t)]·V{"\n"}
                dD/dt = r·0.85·D·(1-D) - [k_eff·1.45·C(t) + λ_imm·0.9]·D{"\n"}
                ADC(t) ≈ ADC₀ · (1 + 0.65·(1 - D)){"\n"}
                C(t) = Σ_k DI · exp(-k_pk · (t - t_k))   [multi-cycle PK]
              </div>
            </div>

            <div className="panel-card">
              <div className="info-banner-head bg-teal">Explicit Uncertainty Quantification</div>
              <p style={{ fontSize: "0.84rem", lineHeight: 1.5, color: "var(--slate-700)" }}>
                Monte Carlo parameter ensembles separate <strong>epistemic uncertainty</strong> (sparse imaging,
                conflicting signals, missing ctDNA) from <strong>aleatoric uncertainty</strong> (biological heterogeneity,
                MRI measurement noise). Pseudo-progression is detected when ADC ↑ &amp; volume ↑ simultaneously,
                widening prediction bounds.
              </p>
              <div className="uncertainty-metrics">
                {[
                  ["σ_epistemic", "Parameter uncertainty from sparse imaging or domain conflict"],
                  ["σ_aleatoric", "Inherent biological + scan noise (MRI quality modulated)"],
                  ["Confidence", "High when |p - 0.5| is large and uncertainty is low"],
                ].map(([label, desc]) => (
                  <div key={label as string} className="unc-chip" style={{ textAlign: "left" }}>
                    <strong>{label as string}</strong>
                    <span style={{ marginTop: 3 }}>{desc as string}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="panel-card">
              <div className="info-banner-head bg-violet">PyTorch PINN Prototype</div>
              <p style={{ fontSize: "0.84rem", lineHeight: 1.5, color: "var(--slate-700)" }}>
                A Physics-Informed Neural Network (PINN) uses <strong>autograd ODE residuals</strong> as a physics
                regularizer alongside sparse early MRI data loss. MC-Dropout at inference time provides Bayesian
                epistemic uncertainty without full ensemble retraining.
              </p>
              <div className="equation-box">
                L_total = L_data + λ·‖dV̂/dt - ODE_rhs(V̂, C)‖²{"\n"}
                L_data = MSE( V̂(t_obs) , V_obs ){"\n"}
                MC-Dropout: σ_epistemic ≈ Var[ V̂(T) | MC samples ]
              </div>
            </div>
          </div>

          <div className="panel-card" style={{ marginBottom: 20 }}>
            <h2 className="panel-title" style={{ marginBottom: 14 }}><Layers size={15} /> Multi-Domain Coupling Architecture</h2>
            <div className="roadmap-row">
              {[
                ["qMRI (DWI/DCE)", "Volume · ADC · K^trans · Longitudinal Δ"],
                ["Treatment PK", "Dose · Regimen · Schedule · Multi-cycle C(t)"],
                ["Physiology", "eGFR · Hepatic · Albumin · ECOG · NLR"],
                ["Molecular", "Subtype · Ki-67 · ctDNA · Resistance"],
                ["OncoPredict\nCoupled Model", "Response · Uncertainty · Decision"],
              ].map(([title, detail], i) => (
                <div key={i} className="roadmap-step" style={i === 4 ? { background: "#dbeafe", borderColor: "#93c5fd", color: "#1e3a8a" } : {}}>
                  <div style={{ fontWeight: 800, marginBottom: 5 }}>{title}</div>
                  <div style={{ fontWeight: 400, fontSize: "0.72rem", color: "var(--slate-600)" }}>{detail}</div>
                  {i < 4 && <ChevronRight size={16} style={{ display: "none" }} />}
                </div>
              ))}
            </div>
          </div>

          <div className="panel-card">
            <h2 className="panel-title" style={{ marginBottom: 14 }}><TrendingUp size={15} /> Key Innovations vs. Conventional Imaging Approaches</h2>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
              {[
                { icon: <Zap size={20} color="#0ea5e9" />, title: "Earlier Response Signal", body: "Early ADC biological shift (D7–14) predicts response 2–4 weeks before RECIST-visible volume shrinkage." },
                { icon: <Activity size={20} color="#059669" />, title: "Explicit Confidence", body: "Every prediction includes quantified epistemic + aleatoric uncertainty guiding clinician trust and triage." },
                { icon: <Layers size={20} color="#7c3aed" />, title: "Multi-Domain Integration", body: "Imaging, pharmacokinetics, organ physiology, and molecular biomarkers are mechanistically coupled." },
              ].map((item) => (
                <div key={item.title} style={{ background: "#f8fafc", border: "1px solid var(--slate-200)", borderRadius: 10, padding: "14px 14px" }}>
                  <div style={{ marginBottom: 8 }}>{item.icon}</div>
                  <div style={{ fontWeight: 700, fontSize: "0.9rem", marginBottom: 6 }}>{item.title}</div>
                  <p style={{ fontSize: "0.82rem", color: "var(--slate-600)", margin: 0, lineHeight: 1.4 }}>{item.body}</p>
                </div>
              ))}
            </div>
          </div>
        </main>
      )}

      {/* ━━━━ ABOUT TAB ━━━━ */}
      {activeTab === "about" && (
        <main className="main-container">
          <div className="panel-card" style={{ marginBottom: 20, background: "linear-gradient(130deg, var(--navy-950), var(--navy-800))", color: "#fff", border: "none" }}>
            <h2 style={{ margin: "0 0 10px", fontSize: "1.2rem", color: "#7dd3fc" }}>
              <Users size={18} style={{ verticalAlign: "middle", marginRight: 8 }} />
              The Opportunity
            </h2>
            <p style={{ fontSize: "0.9rem", lineHeight: 1.55, color: "#bfdbfe", margin: 0 }}>
              Biological response to therapy can occur earlier than conventional imaging changes.
              <strong style={{ color: "#fff" }}> OncoPredict</strong> investigates whether an integrated, physics-informed
              AI approach can provide earlier and more reliable prediction of treatment response to help personalize cancer care.
            </p>
          </div>

          <div className="panel-card" style={{ marginBottom: 20 }}>
            <h2 className="panel-title" style={{ marginBottom: 14 }}><CheckCircle size={15} color="#059669" /> Potential Benefits</h2>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              {[
                "Earlier insight into treatment effectiveness",
                "Greater confidence through uncertainty estimation",
                "Support for more personalized treatment decisions",
                "Potential to improve outcomes and reduce unnecessary toxicity",
              ].map((b) => (
                <div key={b} style={{ display: "flex", gap: 10, alignItems: "flex-start", background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 10, padding: "10px 12px", fontSize: "0.84rem", color: "#065f46" }}>
                  <CheckCircle size={15} color="#059669" style={{ marginTop: 1, flexShrink: 0 }} /> {b}
                </div>
              ))}
            </div>
          </div>

          <div className="leadership-grid" style={{ marginBottom: 20 }}>
            {[
              {
                name: "Meir Silver, Ph.D.",
                role: "CTO / Co-Inventor",
                bg: "#eff6ff",
                border: "#bfdbfe",
                desc: "Key inventor and principal technical/domain expert; medical-imaging and device expertise; technology architecture; requirements; implementation guidance; and technical review.",
              },
              {
                name: "Alex G. Lee, Ph.D., J.D.",
                role: "CSO / CIPO / Co-Inventor",
                bg: "#f5f3ff",
                border: "#ddd6fe",
                desc: "U.S. patent attorney and strategy/IP lead; patent and IP strategy; technology and product strategy; collaboration structure; commercialization strategy; patent portfolio development; and continuing strategic/IP support.",
              },
            ].map((p) => (
              <div key={p.name} className="panel-card" style={{ background: p.bg, borderColor: p.border }}>
                <div style={{ fontWeight: 800, fontSize: "1.0rem", marginBottom: 2 }}>{p.name}</div>
                <div style={{ fontSize: "0.8rem", color: "var(--teal-600)", fontWeight: 600, marginBottom: 8 }}>{p.role}</div>
                <p style={{ fontSize: "0.82rem", color: "var(--slate-700)", lineHeight: 1.45, margin: 0 }}>{p.desc}</p>
              </div>
            ))}
          </div>

          <div className="panel-card">
            <h2 className="panel-title" style={{ marginBottom: 10 }}><Users size={15} /> Collaboration & Sponsorship Opportunity</h2>
            <p style={{ fontSize: "0.86rem", color: "var(--slate-700)", marginBottom: 14 }}>
              We are seeking development and clinical partners and sponsors to jointly advance OncoPredict from concept
              to a clinically validated product.
            </p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 8 }}>
              {[
                "Implementation & Development",
                "Data Access & Validation",
                "Clinical Evaluation",
                "Regulatory & Productiozation (SaMD)",
                "Commercialization & Clinical Adoption",
              ].map((s) => (
                <div key={s} className="roadmap-step" style={{ fontSize: "0.75rem" }}>{s}</div>
              ))}
            </div>
            <div style={{ marginTop: 14, padding: "12px 14px", background: "#ecfdf5", borderRadius: 10, border: "1px solid #a7f3d0", fontSize: "0.84rem", color: "#065f46" }}>
              <strong>Current Stage:</strong> Patent-pending technology framework and system design. Supported by the inventors' technical
              and domain expertise. No software prototype, proof of concept (PoC), or product-specific clinical validation has yet been
              completed. <em>This PoC web application is an independent open-source demonstration of the physics-informed modeling concepts.</em>
            </div>
          </div>
        </main>
      )}

      {/* ━━━━ FOOTER ━━━━ */}
      <footer className="footer-cta">
        <div className="footer-inner">
          <div>
            <div style={{ fontWeight: 700, fontSize: "1.05rem", marginBottom: 4 }}>
              🤝 Let's Explore Collaboration
            </div>
            <p style={{ margin: 0, fontSize: "0.83rem", color: "#bfdbfe" }}>
              Partner with us to develop, validate, and bring OncoPredict to clinical use for earlier, more personalized cancer care.
            </p>
          </div>
          <span className="pill-badge" style={{ color: "#fca5a5", borderColor: "#fca5a5" }}>
            ⚠ Research PoC · Synthetic Simulation Only · Not for Clinical Use
          </span>
        </div>
      </footer>
    </div>
  );
}
