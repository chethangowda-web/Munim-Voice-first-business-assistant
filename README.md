# Munim — Voice-First Kirana Credit Book

**India Runs on Voice** · Built for the **Scaler × Wispr Flow Hackathon** with **Sarvam AI**.

Munim is a two-way, voice-first kirana (*udhaar*) ledger and business assistant:
- **Shopkeeper (Phone 1):** Dictates sales (`Cash + UPI + Udhaar`), live self-corrections (`"90... nahi, 95"`), SKU corrections (`"Monaco, not Parle-G"`), inventory updates (`"10 kilo rice stock add maadu"`), shop expenses, and voice queries (`"aaj ka hisab summary"`).
- **Customer (Phone 2):** Opens a WhatsApp share link / QR code (`/promise/:token`) and speaks their repayment promise (`"Sunday ko 300 de dunga"`), closing the credit loop in real time via Server-Sent Events (SSE).
- **Deterministic Code:** All arithmetic (`cash + upi + credit === total`), stock deductions, and `"kal"` tense/date disambiguations run in deterministic JavaScript, never in an LLM.
- **11 Indian Languages (Sarvam AI + Wispr Flow):** Supports `hi-IN`, `kn-IN`, `ta-IN`, `te-IN`, `bn-IN`, `mr-IN`, `gu-IN`, `ml-IN`, `pa-IN`, `od-IN`, and `en-IN` via Sarvam Saaras STT, Sarvam Translate, and Sarvam Bulbul TTS, plus exportable Wispr Flow Dictionary CSV.

## Quick Start

```bash
npm install
npm --prefix client install
cp .env.example .env   # Add your SARVAM_API_KEY
npm run build:client
npm test
npm start
```
