# Kamya Voice AI — Strategic Suggestions & Feature Improvements
**Last Updated: July 2026**

---

## Implemented Features ✅

These suggestions have already been built:

| Feature | Status | Location |
|---------|--------|----------|
| Bilingual fillers ("Hmm...", "Haan...") | ✅ Done | `ai/behavior-kernel.js` |
| Speculative first-word TTS preamble (<200ms) | ✅ Done | `BehaviorKernel.getPreamble()` |
| Backchanneling cues after 4s of user speech | ✅ Done | `BehaviorKernel.getBackchannelCue()` |
| Dynamic thinking delay by query complexity | ✅ Done | `BehaviorKernel.calculateThinkingDelay()` |
| Caller ID memory + returning caller recall | ✅ Done | `ai/memory.js` |
| Post-call SMS follow-up stub | ✅ Done | `MemoryEngine.sendFollowupSms()` |
| DTMF keypad tone tracking | ✅ Done | `telephony/session-manager.js` |
| Android SIM Gateway adapter | ✅ Done | `telephony/adapters/android.js` |
| Live Admin & Manager Dashboard | ✅ Done | `dashboard/admin-dashboard.html` |
| Live config updates without restart | ✅ Done | `ai/config-manager.js` |
| Per-turn latency analytics | ✅ Done | `analytics/collector.js` |

---

## Pending High-Impact Suggestions 🔲

### 1. 🔴 HIGH — Connect Real SMS API (2 hours)
**Current**: `sendFollowupSms()` only logs to console.
**Add**: Connect to Plivo SMS or Twilio:
```js
// In ai/memory.js sendFollowupSms():
const response = await fetch('https://api.plivo.com/v1/Account/{id}/Message/', {
  method: 'POST',
  headers: { Authorization: 'Basic ' + btoa(`${authId}:${authToken}`) },
  body: JSON.stringify({ src: FROM_NUMBER, dst: phoneNumber, text: messageText })
});
```
**Impact**: After every call, caller gets a WhatsApp/SMS with their health summary → huge "wow" moment.

---

### 2. 🔴 HIGH — Create `.env.example` (30 minutes)
**Problem**: New setup requires guessing env variable names.
**Add** `kamya/.env.example`:
```env
PLIVO_AUTH_ID=
PLIVO_AUTH_TOKEN=
PLIVO_FROM_NUMBER=
GROQ_API_KEY=
SARVAM_API_KEY=
DEEPGRAM_API_KEY=
KAMYA_ADMIN_TOKEN=kamya-admin-2024
KAMYA_PHONE_PORT=8001
```
**Impact**: Anyone can onboard in under 5 minutes.

---

### 3. 🟡 MEDIUM — Live Transcript WebSocket Feed (4 hours)
**Current**: Operator dashboard shows static placeholder transcript.
**Add**: Real-time `ws://` feed from `agent.js` pushing each STT result and AI reply as it streams.
```js
// In agent.js — broadcast to dashboard clients:
broadcastToDashboard({ type: 'transcript', role: 'user', text: sttResult, sessionId });
broadcastToDashboard({ type: 'transcript', role: 'agent', text: aiReply, sessionId });
```
**Impact**: Makes the operator dashboard feel dramatically live during investor demos.

---

### 4. 🟡 MEDIUM — Post-Call Auto Summarizer (2 hours)
**Current**: `generateCallSummary()` only uses first 150 chars of transcript.
**Add**: Call Groq/Gemini after call ends to generate structured summary:
```json
{
  "intent": "Diabetic diet plan query",
  "sentiment": "satisfied",
  "actionItems": ["Send meal plan PDF", "Call back in 3 days"],
  "summary": "Caller asked about low-glycemic meal options..."
}
```
Then auto-save to `caller_memory.json` — so next call Kamya says "Last time you asked about your diet plan…".

---

### 5. 🟡 MEDIUM — Comfort Noise During Thinking (1 hour)
**Current**: Digital silence while LLM generates response.
**Add**: Mix 5% volume ambient audio from `assets/community-cafe-noise.mp3` during `thinkingDelayMs` pause.
**Impact**: Eliminates unnatural "dead silence" that breaks the human illusion.

---

### 6. 🟢 LOW — JWT Admin Authentication (3 hours)
**Current**: Simple `Bearer kamya-admin-2024` static token.
**Upgrade**:
```js
// Generate short-lived JWT on login → verify on each request
const token = jwt.sign({ role: 'admin' }, JWT_SECRET, { expiresIn: '8h' });
```
Add a login page to the dashboard with username/password.

---

### 7. 🟢 LOW — Call Recording (Legal Disclosure Required)
**Add**: Stream PCM audio to `fs.WriteStream` per call session.
- Plays back recording in Admin Dashboard
- Used for quality monitoring
- Announcement: "This call may be recorded for quality purposes."

---

## Manager Demo Script 🎬

Use this exact flow when showing to your manager:

### Act 1 — The AI Answers (3 minutes)
1. Open Admin Dashboard on laptop (big screen)
2. Click **▶ Start Demo** — metrics appear live
3. Call your SIM from another phone
4. Kamya picks up in <500ms with: *"Haan, hello! Main Kamya hoon…"*
5. Have a natural conversation — show barge-in working

### Act 2 — The Manager Controls (2 minutes)
1. Go to **AI Config** tab → change emotion to "Empathic"
2. Drop speaking speed to 0.9× — say "Watch how Kamya slows down"
3. Update system prompt: "Today only discuss cardiology topics"
4. Next call — Kamya behaves exactly as configured

### Act 3 — The Intelligence (2 minutes)
1. Go to **Caller CRM** tab — show the caller's profile was auto-saved
2. Call again — Kamya says "Welcome back [Name]!"
3. Go to **Analytics** tab — show the exact latency breakdown

### Act 4 — The Follow-up (1 minute)
1. Go to **Live Calls** → Send Follow-up SMS
2. Show the SMS arriving on the caller's phone
3. Close: *"This entire stack runs on a single laptop. No cloud infra, no monthly per-minute fees."*

---

## Production Upgrade Path

| Area | Current | Production Upgrade | Effort |
|------|---------|-------------------|--------|
| Session Store | In-Memory `Map` | Redis + TTL | 1 day |
| Auth | Bearer Token | JWT + Login Page | 3 hours |
| STT Fallback | Deepgram only | Sarvam STT fallback | 4 hours |
| Call Recording | None | S3 / local file stream | 1 day |
| Multi-instance | Single server | Load balancer + shared Redis | 3 days |
| Monitoring | Dashboard only | Prometheus + Grafana | 2 days |
| CI/CD | None | GitHub Actions → Docker | 1 day |
