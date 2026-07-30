# Kamya — Next Steps Checklist
**Last Updated: July 2026**

---

## ✅ Completed Phases

### Architecture & Modules
- [x] `ai/behavior-kernel.js` — bilingual fillers, pacing, preambles, backchanneling
- [x] `ai/planner.js` — FSM Call Brain (Greeting → Closing)
- [x] `ai/memory.js` — Caller CRM, history recall, follow-up SMS stubs
- [x] `ai/config-manager.js` — Live runtime config engine (no restart)
- [x] `media/audio.js` — PCM resampler, RMS volume analyzer
- [x] `analytics/collector.js` — Per-turn latency + barge-in metrics
- [x] `telephony/session-manager.js` — Active session tracking + DTMF
- [x] `telephony/adapters/plivo.js` — Plivo cloud SIP adapter
- [x] `telephony/adapters/asterisk.js` — Asterisk PBX adapter
- [x] `telephony/adapters/android.js` — Android SIM WebSocket bridge

### Server & API
- [x] `phone-server.js` — 16 Admin REST endpoints (config, sessions, CRM, analytics, SMS, demo)
- [x] Bearer token auth for all admin routes
- [x] CORS headers for standalone dashboard use
- [x] `GET /admin` and `GET /operator` dashboard serving
- [x] Demo session seeding (`POST /api/kamya/admin/demo/start`)

### Dashboards
- [x] `dashboard/admin-dashboard.html` — 7-tab Admin & Manager Control Center
- [x] `dashboard/operator-dashboard.html` — Live operator monitoring view
- [x] 27/27 unit tests passing

---

## 🔲 Immediate Next Steps (Do These In Order)

### Step 1 — Set Up Your `.env` File ⚡ (30 minutes)
Create `kamya/.env` with your real API keys:

```env
# Telephony
PLIVO_AUTH_ID=your_auth_id_here
PLIVO_AUTH_TOKEN=your_auth_token_here
PLIVO_FROM_NUMBER=+91XXXXXXXXXX

# AI & Speech
GROQ_API_KEY=your_groq_key_here
SARVAM_API_KEY=your_sarvam_key_here
DEEPGRAM_API_KEY=your_deepgram_key_here

# Admin Security
KAMYA_ADMIN_TOKEN=kamya-admin-2024
```

### Step 2 — Run Local Server & Test Dashboard (20 minutes)
```powershell
# Terminal 1 — Start gateway
cd d:\kamya
node kamya/phone-server.js

# Browser — Open admin dashboard
# http://127.0.0.1:8001/admin
# Token: kamya-admin-2024

# Click "▶ Start Demo" to see live metrics
```

### Step 3 — Test Browser Voice Call (15 minutes)
```powershell
# Open kamya.html directly in browser (no server needed)
# Say something → Kamya responds with bilingual voice
```

### Step 4 — Live SIM Call Test (30 minutes)
```powershell
# Terminal — Start full tunnel + server
node kamya/start-local-calls.js

# On mobile: Dial *21*<Plivo_Number># to forward your SIM
# Call your personal number → Kamya auto-answers in <500ms
```

### Step 5 — Manager Demo Rehearsal (1 hour)
Use the Demo Script in `docs/suggestions.md`:
1. Show Kamya answering a live call from SIM
2. Open Admin Dashboard on a second screen — show live metrics
3. Update emotion from "warm" → "empathic" live via AI Config tab
4. Show caller memory recall on second call
5. Send a post-call SMS follow-up

---

## 🔲 Medium-Term Tasks (After Demo)

| Priority | Task | Effort |
|----------|------|--------|
| HIGH | Connect Plivo SMS API to `sendFollowupSms()` in `memory.js` | 2 hours |
| HIGH | Write `.env.example` with all required keys + setup guide | 30 min |
| MEDIUM | Add JWT-based admin auth (replace Bearer token) | 3 hours |
| MEDIUM | Live WebSocket transcript feed to operator dashboard | 4 hours |
| MEDIUM | Post-call LLM auto-summarizer → write to `caller_memory.json` | 2 hours |
| LOW | WhatsApp Business API integration | 1 day |
| LOW | Redis session persistence for multi-server deployment | 1 day |

---

## 🔲 Demo Readiness Checklist

Before showing to manager, verify:
- [ ] `.env` file present with valid API keys
- [ ] `node kamya/phone-server.js` starts without errors
- [ ] `http://127.0.0.1:8001/admin` opens and shows dashboard
- [ ] Demo session starts (click ▶ Start Demo) — metrics appear
- [ ] At least one real voice test via `kamya.html` passes
- [ ] Tunnel ready for SIM test: `node kamya/start-local-calls.js`
