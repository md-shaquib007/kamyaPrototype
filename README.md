# Kamya Voice AI Platform
**Bilingual Hindi/English Voice AI for Phone Calls**

> Kamya answers real phone calls with a human-sounding voice, remembers callers, and can be controlled live by admins — all from a single Node.js server.

---

## Quick Start

```powershell
# 1. Install dependencies
cd d:\kamya\kamya
npm install

# 2. Copy and fill in your API keys
copy .env.example .env
# Edit .env with: PLIVO_AUTH_ID, GROQ_API_KEY, SARVAM_API_KEY, DEEPGRAM_API_KEY

# 3. Start the server
node phone-server.js

# 4. Open Admin Dashboard
# http://127.0.0.1:8001/admin   (Token: kamya-admin-2024)

# 5. Start with tunnel for real SIM calls
node start-local-calls.js
```

---

## Architecture

![Kamya System Architecture](./kamya_architecture.jpg)

---

## What It Can Do

| Capability | Status |
|-----------|--------|
| Answer calls from Plivo / Android SIM / Asterisk | ✅ |
| Bilingual voice (Hindi + English fillers) | ✅ |
| <500ms auto-answer | ✅ |
| Barge-in interruption (caller can cut Kamya off) | ✅ |
| Call Flow FSM (Greeting → Problem → Resolution → Closing) | ✅ |
| Caller memory — recalls past conversations | ✅ |
| Admin dashboard — live config, CRM, analytics | ✅ |
| Live telemetry (STT / LLM / TTS latency per turn) | ✅ |
| Follow-up SMS post-call | 🔲 (stub — needs Plivo SMS API key) |
| Live transcript in operator dashboard | 🔲 (WebSocket feed — in progress) |

---

## Dashboard URLs

| URL | Purpose |
|-----|---------|
| `http://127.0.0.1:8001/admin` | Admin & Manager Control Center |
| `http://127.0.0.1:8001/operator` | Live Operator Dashboard |
| `kamya.html` (open directly) | In-browser voice test |

---

## Docs

| File | Contents |
|------|----------|
| [completePlan.md](./completePlan.md) | Full architecture, all 9 phases, API reference, file map |
| [nextstep.md](./nextstep.md) | Immediate action checklist, demo readiness checklist |
| [suggestions.md](./suggestions.md) | Feature ideas, manager demo script, upgrade path |
| [bug.md](./bug.md) | Active issues, known limitations, resolved fixes |

---

## Required API Keys

| Service | Used For | Get Key |
|---------|---------|---------|
| **Plivo** | Phone calls (inbound/outbound) | plivo.com |
| **Groq** | LLM (Llama 3.3 70B) — free tier | console.groq.com |
| **Sarvam AI** | Hindi/English TTS voice | sarvam.ai |
| **Deepgram** | Real-time speech-to-text | deepgram.com |

---

*Built as a prototype to prove the concept. Telephony layer is fully swappable — the AI stays unchanged whether the call comes from Plivo, a SIM card, or Asterisk.*
