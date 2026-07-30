import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const kamya = require("../agent.js");
const geminiTts = require("../../gemini-tts-service.js");
const html = fs.readFileSync(new URL("../kamya.html", import.meta.url), "utf8");
const onboardingHtml = fs.readFileSync(new URL("../onboarding.html", import.meta.url), "utf8");
const prompt = fs.readFileSync(
  new URL("../System Instructions/Kamya Health Coach - System Prompt.txt", import.meta.url),
  "utf8"
);
const server = fs.readFileSync(new URL("../../server.js", import.meta.url), "utf8");

test("Kamya uses production Llama 3.3 70B by default", () => {
  assert.equal(kamya.KAMYA_LLM_MODEL, "llama-3.3-70b-versatile");
});

test("Kamya Flux URL uses the v2 multilingual low-latency contract", () => {
  const url = new URL(kamya.createKamyaFluxUrl());
  assert.equal(url.origin + url.pathname, "wss://api.deepgram.com/v2/listen");
  assert.equal(url.searchParams.get("model"), "flux-general-multi");
  assert.equal(url.searchParams.get("encoding"), "linear16");
  assert.equal(url.searchParams.get("sample_rate"), "16000");
  assert.deepEqual(url.searchParams.getAll("language_hint"), ["en", "hi"]);
  assert.equal(url.searchParams.get("eot_threshold"), "0.7");
  assert.equal(url.searchParams.get("eager_eot_threshold"), "0.45");
  assert.equal(kamya.KAMYA_CHUNK_SAMPLES, 1280);
  assert.equal(kamya.KAMYA_CHUNK_BYTES, 2560);
});

test("Kamya Sarvam option uses persistent Bulbul v3 PCM with female Priya", () => {
  const url = new URL(kamya.createKamyaSarvamTtsUrl());
  const config = kamya.createKamyaSarvamTtsConfig();
  assert.equal(url.origin + url.pathname, "wss://api.sarvam.ai/text-to-speech/ws");
  assert.equal(url.searchParams.get("model"), "bulbul:v3");
  assert.equal(url.searchParams.get("send_completion_event"), "true");
  assert.equal(kamya.KAMYA_SARVAM_TTS_MODEL, "bulbul:v3");
  assert.equal(kamya.KAMYA_SARVAM_TTS_VOICE, "priya");
  assert.equal(config.type, "config");
  assert.equal(config.data.model, "bulbul:v3");
  assert.equal(config.data.speaker, "priya");
  assert.equal(config.data.target_language_code, "hi-IN");
  assert.equal(config.data.output_audio_codec, "linear16");
  assert.equal(config.data.speech_sample_rate, "24000");
  assert.equal(config.data.min_buffer_size, 30);
  assert.equal(config.data.temperature, 1);
  assert.equal(kamya.normalizeKamyaTtsProvider("sarvam"), "sarvam");
  assert.equal(kamya.normalizeKamyaTtsProvider("anything-else"), "gemini");
});

test("Kamya ElevenLabs option uses free-compatible female Bella with highest-quality v3 PCM", () => {
  const url = new URL(kamya.createKamyaElevenLabsTtsUrl());
  const request = kamya.createKamyaElevenLabsTtsRequest("Hi, how was your day?");
  assert.equal(
    url.origin + url.pathname,
    "https://api.elevenlabs.io/v1/text-to-speech/EXAVITQu4vr4xnSDxMaL/stream"
  );
  assert.equal(url.searchParams.get("output_format"), "pcm_24000");
  assert.equal(kamya.KAMYA_ELEVENLABS_TTS_MODEL, "eleven_v3");
  assert.equal(kamya.KAMYA_ELEVENLABS_TTS_VOICE, "EXAVITQu4vr4xnSDxMaL");
  assert.equal(kamya.KAMYA_ELEVENLABS_TTS_SAMPLE_RATE, 24000);
  assert.equal(request.model_id, "eleven_v3");
  assert.equal(request.voice_settings.stability, 0.5);
  assert.equal(request.voice_settings.similarity_boost, 0.85);
  assert.equal(request.voice_settings.use_speaker_boost, true);
  assert.equal(request.voice_settings.speed, 1.05);
  assert.equal(kamya.normalizeKamyaTtsProvider("elevenlabs"), "elevenlabs");
});

test("speech segmenter releases complete sentences without losing remainder", () => {
  assert.deepEqual(
    kamya.extractReadySpeech("That makes sense. What time do you sleep"),
    { parts: ["That makes sense."], remainder: " What time do you sleep" }
  );
  assert.deepEqual(
    kamya.extractReadySpeech("What time do you sleep", true),
    { parts: ["What time do you sleep"], remainder: "" }
  );
  assert.equal(
    kamya.cleanSpokenText("Achha!\n\nTell me about breakfast."),
    "Achha!\n\nTell me about breakfast."
  );
});

test("Kamya page captures raw mono audio and supports barge-in", () => {
  assert.match(html, /channel:\s*"kamya"/);
  assert.match(html, /echoCancellation:\s*true/);
  assert.match(html, /noiseSuppression:\s*false/);
  assert.match(html, /autoGainControl:\s*false/);
  assert.match(html, /chunkSamples\s*=\s*1280/);
  assert.match(html, /socket\.on\("kamya\.interrupt"/);
  assert.match(html, /stopPlayback\(\)/);
  assert.doesNotMatch(html, /live-tutor-demo|saarthiLiveTutor/i);
});

test("Kamya keeps Gemini in-browser and uses Sarvam for phone calls", () => {
  assert.doesNotMatch(html, /name="tts-provider"/);
  assert.doesNotMatch(html, /Sarvam Bulbul|ElevenLabs v3/);
  assert.match(html, /socket\.emit\("kamya\.start", \{ ttsProvider: "gemini", profile: getHealthProfile\(\) \}\)/);
  const source = fs.readFileSync(new URL("../agent.js", import.meta.url), "utf8");
  assert.match(source, /payload\.callMode === "telephony"/);
  assert.match(source, /state\.callMode === "telephony"\s*\?\s*"sarvam"/);
});

test("Kamya motile reacts to the actual TTS PCM playback signal", () => {
  assert.match(html, /id="motile-wrap"/);
  assert.match(html, /id="motile"/);
  assert.match(html, /voiceAnalyser = audioContext\.createAnalyser\(\)/);
  assert.match(html, /voiceAnalyser\.getFloatTimeDomainData\(voiceWaveform\)/);
  assert.match(html, /Math\.sqrt\(sumSquares \/ voiceWaveform\.length\)/);
  assert.match(html, /source\.connect\(voiceAnalyser \|\| context\.destination\)/);
  assert.match(html, /playbackSources\.size/);
  assert.match(html, /call\.classList\.toggle\("voice-active", playbackActive\)/);
  assert.match(html, /revisionAtCompletion === speechPlaybackRevision/);
  assert.match(html, /requestAnimationFrame\(animateMotile\)/);
  assert.match(html, /--voice-level/);
  assert.match(html, /prefers-reduced-motion: reduce/);
});

test("Kamya idle surface provides a single interactive browser Connect control", () => {
  assert.match(html, /\.controls:has\(#start:not\(\[hidden\]\)\)/);
  assert.match(html, /\.status\s*\{[\s\S]*clip: rect\(0, 0, 0, 0\)/);
  assert.match(html, /class="control primary" id="start" type="button"[\s\S]*<span>Connect<\/span>/);
  assert.match(html, /class="connect-arrow"/);
  assert.match(html, /updateConnectInteraction/);
  assert.match(html, /--connect-rotate-x/);
  assert.match(html, /connectArrowPulse/);
  assert.doesNotMatch(html, /id="phone-number"/);
  assert.doesNotMatch(html, /id="phone-call"/);
  assert.doesNotMatch(html, /class="dialer"/);
  assert.doesNotMatch(html, /\/api\/kamya\/calls/);
});

test("Kamya loops the supplied cafe BGM from first TTS audio until the call ends", () => {
  assert.match(html, /new Audio\("\/kamya\/assets\/community-cafe-noise\.mp3"\)/);
  assert.match(html, /speechBgm\.loop = true/);
  assert.match(html, /speechBgm\.volume = 0\.6/);
  assert.match(html, /function startSpeechBgm\(\)/);
  assert.match(html, /function stopSpeechBgm\(\)/);
  assert.match(html, /socket\.on\("kamya\.audio\.start"[\s\S]*startSpeechBgm\(\)/);
  assert.match(html, /function endCall\(\)[\s\S]*stopPlayback\(\);\s*stopSpeechBgm\(\)/);
  assert.match(html, /payload\.state === "ended"\) stopSpeechBgm\(\)/);
  assert.doesNotMatch(html, /socket\.on\("kamya\.response\.done"[\s\S]{0,100}stopSpeechBgm/);
});

test("Kamya call controls use accessible microphone and hang-up icons", () => {
  assert.match(html, /id="mute"[\s\S]*aria-label="Mute microphone"[\s\S]*data-muted="false"/);
  assert.match(html, /class="mic-wave"/);
  assert.match(html, /class="mic-off"/);
  assert.match(html, /id="end"[\s\S]*aria-label="End call"/);
  assert.match(html, /M6 6l12 12M18 6 6 18/);
  assert.match(html, /muteButton\.dataset\.muted = String\(muted\)/);
  assert.doesNotMatch(html, /muteButton\.textContent/);
  assert.doesNotMatch(html, /startButton\.textContent = "Start again"/);
});

test("Kamya live microphone waveform responds to captured PCM energy", () => {
  assert.match(html, /const micWaveBars = \[\.\.\.muteButton\.querySelectorAll\("\.mic-wave span"\)\]/);
  assert.match(html, /const rms = Math\.sqrt\(energy \/ Math\.max\(1, samples\.length\)\)/);
  assert.match(html, /micInputLevel = Math\.max\(rms, micInputLevel \* \.72\)/);
  assert.match(html, /displayedMicLevel = micActive \? Math\.min\(1, micInputLevel \* 9\) : 0/);
  assert.match(html, /displayedMicLevel \* 27\.6/);
  assert.match(html, /bar\.style\.height/);
});

test("the only assistant response action is speak with friendly delivery", () => {
  const source = fs.readFileSync(new URL("../agent.js", import.meta.url), "utf8");
  assert.match(source, /type:\s*"speak"/);
  assert.match(source, /style:\s*"friendly"/);
  assert.match(source, /voiceTag:\s*"friendly"/);
  assert.doesNotMatch(source, /type:\s*"(?:draw|write|highlight|ask|plan)"/);
});

test("Kamya uses the smooth female Despina voice with a restrained prompt", () => {
  const request = geminiTts.buildGeminiTtsRequest({
    type: "speak",
    text: "Tell me what your mornings usually look like.",
    voice: "Despina",
    promptProfile: "kamya",
    studentLanguage: "Hinglish",
  });
  assert.equal(request.voice, "Despina");
  assert.equal(request.style, "friendly");
  assert.equal(request.geminiAudioTag, "[fast]");
  assert.match(request.prompt, /mature Indian woman/i);
  assert.match(request.prompt, /nutrition and health-coaching conversation/i);
  assert.match(request.prompt, /190 to 205 words per minute/i);
  assert.match(request.prompt, /flow through commas/i);
  assert.match(request.prompt, /no extra hesitations/i);
  assert.match(request.prompt, /never use a slow wellness-app/i);
  assert.match(request.prompt, /never slow, sleepy, meditative, chirpy, sales-like/i);
  assert.match(request.prompt, /natural contemporary Indian accent/i);
  assert.match(request.prompt, /Code-switch fluidly/i);
  assert.match(request.prompt, /Speak the supplied line exactly once/i);
  assert.match(request.prompt, /Questions sound gently curious/i);
  assert.match(request.prompt, /sensitive replies slightly softer/i);
  assert.match(request.prompt, /Never pronounce punctuation/i);
  assert.doesNotMatch(request.prompt, /classroom-like/i);
});

test("Kamya has a separate prompt and Socket.IO channel", () => {
  assert.match(prompt, /AI health coach/i);
  assert.match(prompt, /Hinglish/i);
  assert.match(prompt, /Har message mein SIRF EK sawaal/i);
  assert.match(prompt, /fixed, sequential script/i);
  assert.match(prompt, /personalised plan/i);
  assert.match(prompt, /Medical diagnosis kabhi mat do/i);
  assert.match(prompt, /Serious symptoms pe doctor/i);
  assert.match(prompt, /NO robotic acknowledgments/i);
  assert.match(server, /channel === "kamya"/);
  assert.match(server, /startKamyaSocketIo\(ioSocket\)/);
});

test("Kamya onboarding collects one profile field per step with interactive dials", () => {
  assert.equal((onboardingHtml.match(/class="step(?: active)?"/g) || []).length, 6);
  assert.match(onboardingHtml, /data-step="name"/);
  assert.match(onboardingHtml, /data-step="gender"/);
  assert.match(onboardingHtml, /data-step="age"[\s\S]*data-dial="age"/);
  assert.match(onboardingHtml, /data-step="weight"[\s\S]*data-dial="weight"/);
  assert.match(onboardingHtml, /data-step="height"[\s\S]*data-dial="height"/);
  assert.match(onboardingHtml, /data-step="focus"/);
  assert.equal((onboardingHtml.match(/<button class="focus-choice"[^>]+data-focus="/g) || []).length, 6);
  assert.match(onboardingHtml, /url\("\/kamya\/assets\/health-focus-sprite\.webp"\)/);
  assert.match(onboardingHtml, /Weight Loss/);
  assert.match(onboardingHtml, /PCOS &amp; Periods/);
  assert.match(onboardingHtml, /Hair Fall/);
  assert.match(onboardingHtml, /Acne &amp; Pimples/);
  assert.match(onboardingHtml, /Mental Health/);
  assert.match(onboardingHtml, /Sexual Wellness/);
  assert.match(onboardingHtml, /role="slider"/);
  assert.match(onboardingHtml, /data-height-unit="ft"/);
  assert.match(onboardingHtml, /pointerdown/);
  assert.match(onboardingHtml, /ArrowLeft/);
});

test("Kamya onboarding persists the profile and gates first-time browser sessions", () => {
  assert.match(onboardingHtml, /kamyaHealthProfile:v1/);
  assert.match(onboardingHtml, /name:\s*""[\s\S]*gender:\s*""[\s\S]*age:\s*25[\s\S]*weightKg:\s*65[\s\S]*heightCm:\s*170[\s\S]*focus:\s*""/);
  assert.match(onboardingHtml, /localStorage\.setItem\(STORAGE_KEY/);
  assert.match(onboardingHtml, /location\.assign\("\/kamya\/kamya\.html\?onboarded=1"\)/);
  assert.match(html, /localStorage\.getItem\("kamyaHealthProfile:v1"\)/);
  assert.match(html, /location\.replace\("\/kamya\/onboarding\.html"\)/);
  assert.match(html, /profile:\s*getHealthProfile\(\)/);
  assert.match(fs.readFileSync(new URL("../agent.js", import.meta.url), "utf8"), /VERIFIED APP ONBOARDING PROFILE/);
  assert.match(fs.readFileSync(new URL("../agent.js", import.meta.url), "utf8"), /do not ask for these same basic profile details again/i);
});

test("Kamya sends the verified onboarding context to Llama immediately on connect", () => {
  const agent = fs.readFileSync(new URL("../agent.js", import.meta.url), "utf8");
  assert.equal(
    kamya.buildKamyaProfileContext({
      name: "Riya",
      gender: "Female",
      age: 28,
      weightKg: 64,
      heightCm: 167,
      focus: "Weight Loss",
    }),
    "You are talking to Riya, a 28 year old Female. Riya's weight is 64 kg and is heighted 167 cm, and has a goal to fight the problem of Weight Loss.",
  );
  assert.match(agent, /VERIFIED APP ONBOARDING PROFILE/);
  assert.match(agent, /role:\s*systemEvent \? "system" : "user"/);
  assert.match(agent, /The user has just connected\. Begin the conversation immediately\./);
  assert.match(agent, /\{ systemEvent: true, turnKey: "connect" \}/);
  assert.doesNotMatch(agent, /Aap kahaan se hain, aur kya karte hain\?/);
});

test("Kamya onboarding keeps the active question free of call-screen decoration", () => {
  assert.doesNotMatch(onboardingHtml, /class="aura"/);
  assert.doesNotMatch(onboardingHtml, /Opening Kamya/);
  assert.match(onboardingHtml, /location\.assign\("\/kamya\/kamya\.html\?onboarded=1"\)/);
});
