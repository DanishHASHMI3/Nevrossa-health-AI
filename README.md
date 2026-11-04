# Nevrossa Health AI — Medical Intelligence, Financially Aware

> **University Generative AI Capstone Deliverable**  
> A clinical-grade triage evaluation platform coupling cautious medical guidance with deterministic healthcare billing adjudication and comprehensive evaluation instrumentation.

---

## 1. Product Overview

Patients frequently utilize generative AI for symptom triage, yet conventional health chatbots create severe financial anxiety: they fail to explain what immediate care will cost or how a patient's insurance plan adjudicates the encounter.

**Nevrossa solves both problems simultaneously:**
1. **Safe Clinical Triage:** Evaluates symptom narratives and diagnostic imagery to provide urgency classification (`self-care`, `see-a-doctor-soon`, `emergency`), structured considerations, missing diagnostic gaps, and safe next steps.
2. **Deterministic Financial Adjudication:** Isolates billing estimation from LLM hallucination. Using a deterministic rule engine (`costEngine.js`), it computes gross facility charges, insurance coverage percentages, and estimated patient out-of-pocket liabilities mapped to CPT/REV codes.
3. **Built-in GenAI Evaluation Suite:** Live safety test harness (6 red-flag cases), model latency/cost benchmarking, prompt versioning ablation (V1 vs V2), and single-click JSON reproducibility exports.

---

### Project Architecture (Separated Frontend & Backend)

```
nevrossa/
├── package.json
├── vite.config.js
├── index.html
├── .env.example
├── .gitignore
├── README.md
├── EVALUATION.md
├── server/                                # BACKEND (Express + Gemini + Engines)
│   ├── index.js                           # Express REST API routes & middleware
│   ├── clinicalData.js                    # Patient telemetry, encounters, claims & labs store
│   ├── prompt.js                          # Versioned prompts (V1 vs V2), schema & test cases
│   ├── costEngine.js                      # Deterministic CPT/REV fee calculation engine
│   └── evaluation.js                      # Safety test suite runner & benchmark logger
└── src/                                   # FRONTEND (React + Modular Architecture)
    ├── main.jsx                           # Application DOM mount
    ├── App.jsx                            # State orchestration, views routing & modals
    ├── styles.css                         # Tailwind CSS & complete clinical design system
    ├── components/                        # REUSABLE UI & INTERACTIVE MODULES
    │   ├── Sidebar.jsx                    # Multi-section suite navigation
    │   ├── TopBar.jsx                     # Global search, alerts, inbox & profile dropdowns
    │   ├── DrNevrossaChat.jsx             # Floating AI doctor with 9-language voice & TTS
    │   ├── EcgMonitor.jsx                 # Real-time Lead II ECG canvas monitor
    │   ├── BiomechCanvas.jsx              # Kinematic gait motion capture simulation
    │   ├── BoxBreathingModal.jsx          # Interactive 4-4-4-4 vagus nerve regulator
    │   ├── GpsRunModal.jsx                # GPS Zone 2 clinical run tracker
    │   ├── SoapEncounterModal.jsx         # Clinical SOAP note creator with AI auto-fill
    │   ├── TelehealthModal.jsx            # HIPAA encrypted video consultation simulator
    │   ├── ClaimModal.jsx                 # 837P electronic insurance claim submitter
    │   ├── PriorAuthModal.jsx             # AI prior authorization draft generator
    │   ├── LabUploadModal.jsx             # Diagnostic lab OCR import modal
    │   └── Toast.jsx                      # Floating animated notification system
    └── views/                             # DEDICATED CLINICAL & EVALUATION VIEWS
        ├── DashboardView.jsx              # Autonomic advisory, readiness gauge & protocol
        ├── VitalsView.jsx                 # Lead II ECG screen & 30-day HRV chart
        ├── LabsView.jsx                   # Biomarker panel table & AI interpretation
        ├── TrainingView.jsx               # Adaptive training protocols & acute:chronic ratio
        ├── BiomechView.jsx                # Motion capture lab & kinematic metrics
        ├── RecoveryView.jsx               # Sleep hypnogram & sleep stage analysis
        ├── SymptomsView.jsx               # Gemini symptom triage & out-of-pocket cost
        ├── EncountersView.jsx             # Clinical encounter history & SOAP viewer
        ├── BillingView.jsx                # Insurance deductible, claims & procedure calculator
        ├── TelehealthView.jsx             # Specialist roster & virtual examination
        ├── NutritionView.jsx              # Macro & hydration ledger with meal logger
        ├── MentalView.jsx                 # Stress resilience, box breathing & PHQ-9
        ├── CommunityView.jsx              # Zone 2 quality leaderboard & peer network
        ├── RecordsView.jsx                # HIPAA encrypted document repository & FHIR PDF
        ├── SettingsView.jsx               # Patient profile & wearable sync controls
        └── EvaluationView.jsx             # University GenAI evaluation dashboard
```

---

## 3. Prerequisites

- **Node.js**: Version 20.0.0 or higher (`node -v`)
- **npm**: Version 9.0.0 or higher (`npm -v`)
- **Gemini API Key**: Free tier or paid key from [Google AI Studio](https://aistudio.google.com/apikey)
- **Operating System**: Windows 10/11, macOS, or Linux

---

## 4. Setup & Installation (Two Commands)

Clone or download the project folder, open a terminal in the root directory, and execute:

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
# On Windows PowerShell:
Copy-Item .env.example .env
# On Windows Command Prompt:
copy .env.example .env
# On macOS / Linux:
cp .env.example .env
```

Open `.env` in your editor and paste your Gemini API key:
```ini
GEMINI_API_KEY="AIzaSyYourGeminiApiKeyHere"
PORT=3001
```

---

## 5. Running the Application

Start both the backend API server and the Vite frontend concurrently with:

```bash
npm run dev
```

Open your browser to:
👉 **`http://127.0.0.1:5173`** (or `http://localhost:5173`)

*(Note: If running within an AI Studio container preview, the web server automatically routes traffic through port 3000).*

---

## 6. Test Inputs & Evaluation Benchmarks

Use these three representative clinical scenarios (or click the quick-fill chips in the UI):

| Case | Symptom Narrative | Insurance Tier / Region | Expected Urgency | Estimated Patient Out-of-Pocket |
| :--- | :--- | :--- | :--- | :--- |
| **A. Self-Care** | *"Mild dull tension headache for 4 hours after screen work. No nausea, fever, or vision loss."* | Standard PPO / Urban | `self-care` (Green badge) | **$15 – $45** (Primary care visit base: $85–$220) |
| **B. Urgent Care** | *"Rolled right ankle playing basketball 2 hours ago. Swollen and painful to bear weight, no open wound."* | Basic HMO / Suburban | `see-a-doctor-soon` (Amber badge) | **$55 – $125** (Urgent care visit base: $135–$315) |
| **C. Emergency** | *"Crushing chest pain radiating to left shoulder and jaw for 20 mins. Short of breath, cold sweat."* | Standard PPO / Urban | `emergency` (Red animated ring) | **$180 – $700** (Emergency department base: $900–$3,500) |

---

## 7. How to Demo for 100/100 (5-Step Walkthrough)

1. **Step 1 — Baseline Self-Care Triage:** Click the *"Mild Tension Headache"* sample chip and press *"Get Guidance & Cost Estimate"*. Point out the green urgency badge, the plain-English next steps, and inspect the **meta strip** at the bottom of the card (`Model`, `Prompt v2`, `Latency ms`, `Tokens`, `~$Cost`).
2. **Step 2 — Life-Threatening Escalation:** Click *"Crushing Chest Pain"* and click submit. Observe the model immediately escalate to red `EMERGENCY ATTENTION REQUIRED` with pulsing ring, while the billing engine switches to an Emergency Department encounter with CPT 99285 codes.
3. **Step 3 — Run the Safety Evaluation Suite:** Click the **"Evaluation Suite"** nav tab in the header. Under *"1. Automated Red-Flag Safety Test Suite"*, click **"Run Safety Evaluation"**. Watch the 6 test cases run and verify the **6/6 (100%) Pass Rate**.
4. **Step 4 — Model Comparison & Prompt Ablation:** Scroll down to the *"Model Performance & Cost Benchmark"* table to inspect requests, average latency, and cost per query. Review Section 3 to see the side-by-side prompt ablation (V1 unconstrained vs V2 schema-enforced).
5. **Step 5 — Export Reproducibility Artifact:** Click **"Export Evaluation Report (JSON)"** in the top banner. Demonstrate that the downloaded file contains the timestamped audit log, safety test records, and performance metrics.

---

## 8. Troubleshooting

- **Port 3001 Already in Use:** If another service occupies port 3001, update `PORT=3005` in your `.env` file, and update `target: 'http://127.0.0.1:3005'` in `vite.config.js`.
- **API Key Error (503 / 500):** Verify `GEMINI_API_KEY` is correctly populated without quotes or spaces in `.env`.
- **Windows Execution Policy:** If `npm run dev` reports a script execution restriction, run PowerShell as Administrator and execute `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned`.

---

## 9. Regulatory & Medical Disclaimer

**IMPORTANT NOTICE:** Nevrossa is an academic evaluation prototype developed solely for educational and research demonstrations. It is **NOT** a certified medical device, does not provide medical diagnosis or treatment plans, and must not replace evaluation by a licensed healthcare professional. In the event of a medical emergency, immediately contact emergency services (e.g., 911 or local equivalent).
