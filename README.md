# Munim — Voice-First Kirana Credit Book

> **India Runs on Voice** · Built for the **Scaler × Wispr Flow Hackathon** with **Sarvam AI**

**Munim** is a two-way, voice-first kirana (*udhaar*) credit book and business assistant. Unlike one-way ledger apps where shopkeepers must type entries and customers ignore passive text reminders, Munim runs on voice at **both ends**: the shopkeeper dictates sales, inventory, expenses, and reminders, and the customer closes the loop by speaking their repayment promise on a second phone.

---

## Key Features

- **Smart Voice Ledger (Zero-Typing):** Dictate messy Hinglish/English/regional sales with live self-corrections (`"Raju ko 2 kilo cheeni, 90... nahi, 95 rupaye, 30 cash, 25 upi, baaki udhaar"`).
- **Deterministic Accounting (AI Never Does Math):** Code strictly validates `cash + upi + credit === total` and appends immutable debits/credits to `ledger_entries` instead of overwriting balances.
- **Two-Phone Voice Repayment Promise Loop:** Send a WhatsApp share link / QR code (`[MOCKED]` via `wa.me`); the customer opens `/promise/:token` on Phone 2 and speaks `"Sunday ko 300 de dunga"`. Relative dates like `"kal"` are disambiguated by verb tense.
- **Voice Inventory Management:** Dictate `"10 kilo rice stock add maadu"` (Kannada + Hinglish) to update stock, auto-deduct on sales, and trigger **Low Stock** alerts.
- **Daily Business Summary:** Real-time breakdown of Revenue, Cash In, UPI In, Credit (*Udhaar*), and Expenses with one-tap spoken read-back.
- **Wispr Flow Dictionary & Mishear Memory:** Spoken SKU corrections (`"Monaco, not Parle-G"`) are logged and exported as a custom **Wispr Flow Dictionary CSV** (`/api/dictionary.csv`), tracking **Plain vs. Dictionary-Primed Accuracy**.
- **11 Indian Languages via Sarvam AI:** Supports `hi-IN`, `kn-IN`, `ta-IN`, `te-IN`, `bn-IN`, `mr-IN`, `gu-IN`, `ml-IN`, `pa-IN`, `od-IN`, and `en-IN` using Sarvam **Saaras STT**, **Translate**, and **Bulbul TTS** (with browser Web Speech fallback).
- **Mobile-First UI & Notification Center:** Native mobile-app layout with animated charts, bottom dock navigation, slide-up Notification Drawer, unread badges, and non-blocking live toasts.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 18, Vite, Tailwind CSS |
| **Backend (Production)** | Python, FastAPI, SQLAlchemy, Pydantic |
| **Backend (Local Demo)** | Node.js, Express, Server-Sent Events (SSE) |
| **Database & Auth** | PostgreSQL (Supabase) with 11 tables + Supabase Auth (JWT) |
| **Voice & AI** | Wispr Flow (dictation), Sarvam AI (`saaras:v4`, `bulbul:v3`, `translate`), deterministic Hinglish/Kannada parser |
| **Deployment** | Vercel (Frontend) + Render (FastAPI Backend) |

---

## Project Structure

```text
├── client/                     # React + Vite + Tailwind CSS mobile-first UI
│   ├── src/
│   │   ├── App.jsx             # Main mobile app shell, tabs, voice flow & notifications
│   │   ├── components/         # Header, Khata, Inventory, NotificationDrawer, Charts, Phone 2 Promise UI
│   │   ├── voiceAiBridge.js    # Voice intent parser bridge
│   │   └── tts.js              # Sarvam Bulbul TTS + browser speechSynthesis fallback
│   └── vercel.json             # Vercel SPA rewrite config
├── munim-backend/              # Production Python + FastAPI backend
│   ├── app/
│   │   ├── main.py             # FastAPI app entrypoint & lifespan
│   │   ├── config.py           # Pydantic settings (.env)
│   │   ├── api/                # 8 routers: auth, customers, transactions, ledger, inventory, promises, disputes, analytics
│   │   ├── services/           # ai_extraction, validation, accounting, reminder, voice
│   │   ├── models/             # 11 SQLAlchemy ORM tables
│   │   ├── schemas/            # Pydantic request/response schemas
│   │   └── database/           # SQLAlchemy engine & session management
│   ├── supabase/schema.sql     # PostgreSQL schema for Supabase
│   ├── tests/test_api.py       # FastAPI pytest suite
│   └── requirements.txt
├── src/                        # Node.js + Express local demo server & core engine
├── tests/                      # Node native test runner suite (core + API)
├── docs/                       # RULES.md, PRD.md, TRD.md, IMPLEMENTATION_PLAN.md
└── render.yaml                 # Render deployment blueprint for FastAPI
```

---

## Getting Started

### 1. Environment Variables
Copy the example env files and add your keys (never commit `.env` files):

```bash
cp .env.example .env
cp munim-backend/.env.example munim-backend/.env
```

Set `SARVAM_API_KEY` (and `DATABASE_URL` / `SUPABASE_*` for Supabase PostgreSQL).

### 2. Run the Frontend + Express Local Server
```bash
npm install
npm --prefix client install
npm run build:client
npm test
npm start
```
The app runs at **http://localhost:3002**.

### 3. Run the Production FastAPI Backend
```bash
cd munim-backend
python -m venv .venv
# Windows: .venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
pytest tests/test_api.py -v
uvicorn app.main:app --reload --port 8000
```
API docs are available at **http://localhost:8000/docs**.

---

## Testing

- **FastAPI Backend (`pytest`):**
  ```bash
  munim-backend/.venv/Scripts/python.exe -m pytest munim-backend/tests/test_api.py -v
  ```
- **Core Engine & Express API (`node --test`):**
  ```bash
  npm test
  ```

---

## Hackathon Ground Rules Followed
- **0 Typed Characters / 100% Voice Share** tracked live on screen.
- **Deterministic Arithmetic:** LLMs/parsers never compute totals or balances.
- **Explicit Mocks:** WhatsApp sharing uses standard `wa.me` share links and is labeled `[MOCKED]` in the UI.
- **Backend-Only Secrets:** API keys are stored strictly in `.env` and never exposed in the web dashboard.
