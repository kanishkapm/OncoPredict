# OncoPredict 🧬

> **Physics-Informed AI for Earlier and More Confident Prediction of Cancer Treatment Response**

[![Research PoC](https://img.shields.io/badge/stage-Research%20PoC-orange)](.)
[![Python 3.11+](https://img.shields.io/badge/python-3.11%2B-blue)](.)
[![React 18](https://img.shields.io/badge/React-18-61DAFB)](.)
[![PyTorch 2+](https://img.shields.io/badge/PyTorch-2%2B-EE4C2C)](.)
[![License: MIT](https://img.shields.io/badge/License-MIT-green)](LICENSE)

> ⚠️ **IMPORTANT DISCLAIMER**: This is an independent open-source **Research Proof-of-Concept** demonstrating physics-informed modeling concepts. All simulations use **synthetic data only**. This software has **not been clinically validated** and is **not intended for clinical use**. No patient data was used. This PoC was created to illustrate the technical approach described in the OncoPredict concept; it is not affiliated with or endorsed by the original inventors.

---

## Overview

**OncoPredict** investigates whether a coupled, physics-informed AI approach can provide earlier and more reliable prediction of cancer treatment response by integrating:

| Domain | Inputs |
|---|---|
| 🔬 Quantitative MRI (Longitudinal) | Tumor volume, ADC, K^trans across timepoints |
| 💊 Treatment Exposure | Regimen, dose intensity, schedule, PK dynamics |
| 🫀 Patient Physiology | eGFR, hepatic clearance, albumin, ECOG, NLR |
| 🧬 Molecular / Pathology | Tumor subtype, Ki-67, ctDNA clearance, resistance |

**Key outputs:**
- **Predicted Treatment Response** (Responder / Indeterminate / Non-Responder)
- **Explicit Uncertainty Estimation** (epistemic + aleatoric, MC ensemble)
- **Clinical Decision Support** (Proceed / Request More Info / Consider Deferral)

---

## Architecture

```
OncoPredict/
├── oncopredict/            # Python physics-informed engine
│   ├── schemas.py          # Typed multi-domain input/output schemas
│   ├── physics_model.py    # Coupled tumor-PK ODE + parameter derivation
│   ├── uncertainty.py      # Monte Carlo uncertainty quantification
│   ├── decision_support.py # 3-tier clinical decision triage
│   ├── simulator.py        # End-to-end prediction pipeline
│   ├── presets.py          # Synthetic clinical vignettes
│   └── pinn.py             # PyTorch Physics-Informed Neural Network prototype
│
├── backend/
│   └── app.py              # Flask REST API
│
├── frontend/               # React + TypeScript + Vite web UI
│   └── src/
│       ├── App.tsx          # 3-tab interactive workbench
│       ├── simulationEngine.ts  # Client-side TS mirror of the ODE engine
│       ├── components/Charts.tsx  # SVG MRI heatmap + trajectory charts
│       ├── types.ts         # TypeScript domain schemas
│       └── styles.css       # Medical-grade responsive UI styles
│
├── tests/
│   └── test_oncopredict.py # Unit + integration tests (6 scenarios)
└── requirements.txt
```

---

## The Physics-Informed ODE Model

The **coupled treatment-response ODE** integrates all 4 clinical domains:

```
dV/dt = r·V·(1 - V/K) - [k_eff·C(t) + λ_imm·C(t)]·V
dD/dt = r·0.85·D·(1-D) - [k_eff·1.45·C(t) + λ_imm·0.9]·D
ADC(t) ≈ ADC₀ · (1 + 0.65·(1 - D))
C(t)   = Σ_k DI · exp(-k_pk · (t - t_k))   [multi-cycle PK]
```

Where `D(t)` is intratumoral **cellular density**. The key innovation: cytotoxic cell-kill reduces density (raising ADC) **before** macroscopic volume shrinks — predicting response 14–28 days earlier than conventional RECIST imaging.

---

## Uncertainty Quantification

```
σ_total² = σ_epistemic² + σ_aleatoric²

σ_epistemic: driven by sparse MRI timepoints + imaging/ctDNA signal conflict
σ_aleatoric: inherent biological heterogeneity + MRI scan noise
Conflict detection: ADC↑ AND Volume↑ simultaneously → pseudo-progression flag
```

---

## Quick Start

### 1. Backend (Python Flask API)

```bash
# Install dependencies
pip install -r requirements.txt

# Run the Flask API (port 5050)
python backend/app.py
```

**API Endpoints:**

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | Health check |
| GET | `/api/presets` | List 4 synthetic clinical vignettes |
| POST | `/api/predict` | Run multi-domain prediction |
| POST | `/api/pinn-demo` | Train PyTorch PINN prototype |

### 2. Frontend (React + Vite)

```bash
cd frontend
npm install
npm run dev
# → http://localhost:5173
```

> The Vite dev server proxies `/api` calls to `http://127.0.0.1:5050` automatically.

### 3. Run Tests

```bash
python -m unittest discover -s tests -v
```

All 6 tests pass:
- `test_presets_present`
- `test_early_responder_proceeds_with_high_confidence`
- `test_primary_resistant_triggers_deferral`
- `test_sparse_and_conflict_increase_uncertainty_and_request_info`
- `test_pinn_training_reduces_loss`
- `test_flask_api_endpoints`

---

## Synthetic Clinical Vignettes

| Preset | Scenario | Expected Decision |
|--------|----------|-----------------|
| Early Biological Responder (HER2+) | ADC +24%, ctDNA −72%, volume stable | ✅ PROCEED |
| Pseudo-Progression | Volume +11% (edema) but ADC +16%, ctDNA −45% | ⚠️ REQUEST MORE INFO |
| Primary Resistant / Hypoxic | Flat ADC, volume +12%, resistance 0.78 | ❌ CONSIDER DEFERRAL |
| Sparse Baseline Imaging | Day-0 only, low scan quality | ⚠️ REQUEST MORE INFO |

---

## Current Stage

- Patent-pending technology framework and system design (by original inventors)
- **This PoC**: Independent open-source demonstration of physics-informed modeling concepts
- No clinical validation has been performed
- All data is synthetic / simulated

---

## License

MIT License — see [LICENSE](LICENSE)

---

*"Partner with us to develop, validate, and bring OncoPredict to clinical use for earlier, more personalized cancer care."*
