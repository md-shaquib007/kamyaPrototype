# Kamya — Issue Log & Bug Tracker
**Last Updated: July 2026**

---

## Active Issues

| ID | Severity | Module | Description | Status | Fix Location |
|----|----------|--------|-------------|--------|-------------|
| BUG-001 | 🟢 Resolved | Media Engine | Sample rate mismatch: Sarvam TTS outputs 24kHz, Plivo stream expects 16kHz | ✅ Fixed | `media/audio.js` — PCM resampler |
| BUG-002 | 🟡 Open | Tunnel | `localhost.run` SSH tunnel can timeout after network hiccup; no auto-reconnect yet | Open | Add reconnect loop in `start-local-calls.js` |
| BUG-003 | 🟡 Open | AI Engine | TTS audio buffer not fully flushed on rapid barge-in — caller hears brief clipped word | Open | `behavior-kernel.js` interrupt hook needs `clearBuffer()` call |
| BUG-004 | 🟢 Resolved | Memory | Indian phone numbers without +91 prefix not normalized correctly | ✅ Fixed | `normalizeE164()` in `memory.js` strips spaces/dashes |
| BUG-005 | 🟢 Resolved | Admin API | CORS headers missing on OPTIONS preflight — dashboard couldn't call API from file:// | ✅ Fixed | `phone-server.js` CORS preflight handler |
| BUG-006 | 🟡 Open | Operator Dashboard | Transcript shows static placeholder — not wired to real WebSocket feed from `agent.js` | Open | Needs `broadcastToDashboard()` emitter in agent.js |
| BUG-007 | 🟢 Resolved | Tests | Unit tests failed when `ws` and `undici` were missing | ✅ Fixed | `npm install` + try-catch guards in test files |
| BUG-008 | 🔴 Critical | SMS | `sendFollowupSms()` only logs to console — no real SMS sent | Open | Connect Plivo SMS API (see `suggestions.md` #1) |

---

## Known Limitations (By Design for Prototype)

| Item | Limitation | Production Fix |
|------|-----------|---------------|
| Session Storage | In-memory `Map` — lost on server restart | Redis with TTL persistence |
| Admin Auth | Static Bearer token | JWT with login page |
| Analytics | In-memory only (last 500 turns) | Time-series DB (InfluxDB / Postgres) |
| Call Recording | Not implemented | S3-backed audio file stream |
| Multi-call | Single Node.js process | Cluster mode / horizontal scaling |
| Live Transcripts | Static in operator dashboard | Real WebSocket push from `agent.js` |

---

## Resolved Issues Archive

| ID | What Was Fixed | When |
|----|---------------|------|
| BUG-001 | PCM resampler added in `media/audio.js` | Phase 2 |
| BUG-004 | E.164 normalization for `+91` Indian numbers | Phase 5 |
| BUG-005 | CORS preflight handler in `phone-server.js` | Phase 6 |
| BUG-007 | `npm install ws undici` + test guard blocks | Phase 3 |
| Legacy | Plivo Answer XML: `bidirectional="true"` + `keepCallAlive="true"` verified | Phase 1 |
| Legacy | Barge-in flush: `kamya.interrupt` signal triggers instant socket flush | Phase 1 |
