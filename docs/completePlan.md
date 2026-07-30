# Kamya Voice AI Platform — Master Plan & Blueprint
**Last Updated: July 2026 | Status: Phase 8 Complete, Phase 9 In Progress**

---

## System Overview

Kamya is a **real-time, bilingual (Hindi + English) Voice AI** that answers phone calls like a human. It uses a modular architecture separating telephony, media, AI intelligence, human behavior, call flow management, and operator analytics — each layer independently replaceable without touching the others.

---

## Architecture Diagram

```
╔══════════════════════════════════════════════════════════════════════╗
║                      CONTROL LAYER                                   ║
║   ┌──────────────────────┐    ┌─────────────────────────────────┐    ║
║   │  ⚡ Admin Dashboard   │    │    👁️ Operator Dashboard        │    ║
║   │  7 Tabs · REST API   │◄──►│  Live Transcripts · Controls    │    ║
║   └──────────┬───────────┘    └──────────────────────────────────┘   ║
║              │ Bearer Auth                                            ║
╚══════════════╪═══════════════════════════════════════════════════════╝
               │
╔══════════════▼═══════════════════════════════════════════════════════╗
║                    GATEWAY: phone-server.js                          ║
║    Admin REST API (16 endpoints) + Telephony Webhooks + WS Media     ║
╚══════╤════════════════════════════════════════════════════════╤══════╝
       │ Audio Stream (PCM/16kHz)           │ Config/Sessions/CRM
       │                                    │
╔══════▼══════════╗               ╔═════════▼═══════════════════════╗
║  TELEPHONY LAYER ║               ║        AI ENGINE                ║
║  📱 Plivo Cloud  ║               ║  ┌──────────────────────────┐  ║
║  🤖 Android SIM  ║               ║  │ 🧠 Behavior Kernel        │  ║
║  🏢 Asterisk PBX ║               ║  │ Fillers·Pacing·Emotion    │  ║
╚══════╤══════════╝               ║  └────────────┬─────────────┘  ║
       │                          ║               │                  ║
╔══════▼════════════════╗         ║  ┌────────────▼─────────────┐  ║
║    MEDIA ENGINE        ║         ║  │ 📋 Call Brain FSM         │  ║
║  🎙️ STT: Deepgram      ║─────────║  │ Greeting→Resolution       │  ║
║  🤖 LLM: Groq/Gemini   ║◄────────║  └────────────┬─────────────┘  ║
║  🔊 TTS: Sarvam/ElevenLabs║       ║               │                  ║
╚══════╤════════════════╝         ║  ┌────────────▼─────────────┐  ║
       │                          ║  │ 💾 Memory Engine (CRM)    │  ║
       │                          ║  │ Caller ID · History Recall │  ║
       │                          ║  └──────────────────────────┘  ║
       │                          ╚═════════════════════════════════╝
       │
╔══════▼═══════════════════════════════╗
║   STORAGE LAYER                      ║
║  📁 storage/admin_config.json        ║
║  👥 storage/caller_memory.json       ║
╚══════════════════════════════════════╝
```

---

## Phase-by-Phase Build Status

### ✅ Phase 1 — Core Voice Engine & Local Gateway (DONE)
- Real-time STT streaming via Deepgram Flux
- LLM reasoning via Groq (Llama-3.3-70b) + Gemini fallback
- Multi-provider TTS: Sarvam AI, ElevenLabs, Gemini Live TTS
- Bidirectional PCM 16kHz audio streaming + instant barge-in
- Browser voice test via `kamya.html`

### ✅ Phase 2 — Telephony & SIM Integration Layer (DONE)
- Telephony adapter interface (`telephony/adapters/`)
- Plivo cloud carrier adapter (production-ready)
- Asterisk on-premise PBX adapter (GSM dongle / SIM)
- Android SIM Gateway WebSocket adapter
- Inbound auto-answer (<500ms), outbound dialing, caller ID

### ✅ Phase 3 — Human Behavior Kernel (DONE)
- Bilingual fillers: "Hmm…", "Haan…", "Acha…", "Let me check…"
- Dynamic thinking delays (word-count adaptive, 150–500ms)
- Speaking speed multiplier (0.7×–1.5×, default 1.05×)
- Barge-in eagerness threshold (0.1–0.9, default 0.45)
- Emotion modes: warm / empathic / focused / curious
- Backchanneling cues after 4s of continuous user speech

### ✅ Phase 4 — Call Brain (FSM) (DONE)
| Stage | Trigger |
|-------|---------|
| Greeting | Call connected |
| Problem Understanding | User speaks |
| Clarification | Short/ambiguous input detected |
| Resolution | Problem clearly articulated |
| Confirmation | User says "thanks / okay / got it" |
| Closing | Call conclusion reached |

### ✅ Phase 5 — Caller Memory / CRM Engine (DONE)
- Caller ID-keyed profile storage (`caller_memory.json`)
- First-call vs returning-caller detection
- Last conversation summary recalled on next call
- Notes per caller with timestamps
- Memory prompt injection: "Welcome back! Last time we spoke about…"
- Async post-call SMS follow-up stub (Plivo SMS / WhatsApp ready)

### ✅ Phase 6 — Admin & Manager Control Dashboard (DONE)
A 7-tab web SPA served at `http://127.0.0.1:8001/admin`:

| Tab | What It Controls |
|-----|-----------------|
| 🏠 Overview | KPI stats, latency bars, server health, quick controls |
| 🧠 AI Config | LLM model, TTS voice, emotion, fillers, speed, delay |
| 📞 Live Calls | Active sessions, interrupt/hangup per call, SMS sender |
| 👥 Caller CRM | Search, edit, add, delete caller memory records |
| 📊 Analytics | STT/LLM/TTS latency breakdown, turn history table |
| 📡 Telephony | Adapter switch (Plivo/Asterisk/Android), auto-answer toggle |
| ⚙️ System | Token config, server status, quick-start commands |

### ✅ Phase 7 — Real-Time Telemetry & Analytics (DONE)
- Per-turn: STT latency, LLM latency, TTS latency, total E2E
- Barge-in / interruption rate tracking
- Rolling 500-turn history window
- REST API: `GET /api/kamya/admin/analytics`

### ✅ Phase 8 — Dynamic Config Manager (DONE)
- All AI settings (LLM model, TTS voice, speed, emotion, prompt override) updateable **live at runtime** via `PATCH /api/kamya/admin/config`
- No server restart required
- Config persisted to `storage/admin_config.json`

### 🔲 Phase 9 — Production Hardening (NEXT)
| Task | Priority |
|------|----------|
| Connect Plivo SMS API to `sendFollowupSms()` | HIGH |
| Add `.env` setup guide with all API keys | HIGH |
| JWT-signed admin auth (replace Bearer token) | MEDIUM |
| Redis session persistence for multi-instance | LOW |
| WhatsApp Business API integration | LOW |

---

## Complete File Map

```
d:/kamya/
├── docs/
│   ├── completePlan.md          ← This file: master blueprint
│   ├── nextstep.md              ← Immediate action checklist
│   ├── suggestions.md           ← Feature ideas & improvements
│   ├── bug.md                   ← Issue tracker
│   └── kamya_system_architecture.jpg  ← System diagram
│
└── kamya/
    ├── phone-server.js          ← Gateway + 16 Admin REST endpoints
    ├── start-local-calls.js     ← SSH tunnel + server launcher
    ├── agent.js                 ← AI call orchestrator (main brain)
    ├── telephony.js             ← Plivo webhook + WebSocket media
    ├── kamya.html               ← In-browser voice test UI
    ├── onboarding.html          ← User onboarding flow
    │
    ├── ai/
    │   ├── config-manager.js    ← Live runtime config (no restart)
    │   ├── behavior-kernel.js   ← Fillers, pacing, emotion, barge-in
    │   ├── planner.js           ← Call FSM state machine
    │   └── memory.js            ← Caller CRM + memory prompts
    │
    ├── media/
    │   └── audio.js             ← PCM resampler, RMS volume analyzer
    │
    ├── analytics/
    │   └── collector.js         ← Latency/turn metrics collector
    │
    ├── telephony/
    │   ├── session-manager.js   ← Active session tracking + DTMF
    │   └── adapters/
    │       ├── plivo.js         ← Plivo cloud SIP
    │       ├── asterisk.js      ← On-premise Asterisk / GSM dongle
    │       └── android.js       ← Android SIM WebSocket bridge
    │
    ├── dashboard/
    │   ├── admin-dashboard.html    ← Admin & Manager Control Center ⭐
    │   └── operator-dashboard.html ← Live operator monitoring view
    │
    ├── storage/                    ← Auto-created on first run
    │   ├── admin_config.json
    │   └── caller_memory.json
    │
    ├── tests/
    │   └── kamya-voice-agent.test.mjs  ← 27 unit tests (all passing)
    │
    └── System Instructions/         ← Kamya's base AI personality
```

---

## API Reference — Admin Endpoints

Base URL: `http://127.0.0.1:8001`
Auth: `Authorization: Bearer kamya-admin-2024`

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/kamya/admin/config` | Read live AI config |
| PATCH | `/api/kamya/admin/config` | Update config live (no restart) |
| POST | `/api/kamya/admin/config/reset` | Reset to defaults |
| GET | `/api/kamya/admin/sessions` | Active call sessions |
| POST | `/api/kamya/admin/sessions/:id/interrupt` | Force AI interrupt |
| POST | `/api/kamya/admin/sessions/:id/hangup` | Hang up call |
| GET | `/api/kamya/admin/analytics` | Telemetry summary |
| POST | `/api/kamya/admin/analytics/record` | Inject test metrics turn |
| GET | `/api/kamya/admin/callers` | All CRM records |
| GET | `/api/kamya/admin/callers/:number` | Single caller profile |
| PATCH | `/api/kamya/admin/callers/:number` | Update caller record |
| DELETE | `/api/kamya/admin/callers/:number` | Delete caller record |
| POST | `/api/kamya/admin/sms` | Send follow-up SMS |
| GET | `/api/kamya/admin/status` | Full system health |
| POST | `/api/kamya/admin/demo/start` | Start demo session |
| POST | `/api/kamya/admin/demo/stop` | Stop demo session |
| GET | `/admin` | Serve Admin Dashboard |
| GET | `/operator` | Serve Operator Dashboard |
| GET | `/healthz` | Server health ping |
