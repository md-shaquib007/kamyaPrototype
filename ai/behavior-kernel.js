"use strict";

/**
 * Behavior Kernel — Manages conversational dynamics, human timing, fillers,
 * speaking tempo, eagerness thresholds, and dynamic pauses.
 */
class BehaviorKernel {
  constructor(options = {}) {
    this.mode = options.mode || "bilingual"; // 'bilingual' or 'english'
    this.state = {
      emotion: "warm",          // 'warm', 'empathic', 'focused', 'curious'
      energy: 0.8,              // 0.0 (calm) to 1.0 (energetic)
      speakingSpeed: 1.05,       // speech rate multiplier
      patience: 0.9,             // tolerance before prompting
      confidence: 0.95,
      eagernessThreshold: 0.45, // barge-in sensitivity
      thinkingDelayMs: 250,      // simulated human thinking pause
    };

    // Human conversational fillers (Bilingual Hindi/English as specified)
    this.fillers = {
      thinking: [
        "Hmm...",
        "Haan...",
        "Let me see...",
        "Acha...",
        "Right...",
        "Ek second...",
      ],
      acknowledgment: [
        "Sahi hai.",
        "I understand.",
        "Achha, got it.",
        "Hmm, okay.",
        "Haan, bilkul.",
      ],
      clarification: [
        "Kya aap thoda aur bata sakte hain?",
        "Could you tell me a bit more about that?",
        "Hmm, so you mean...",
      ],
    };
  }

  /**
   * Selects a random natural filler word for thinking or acknowledgment pauses.
   */
  getFiller(type = "thinking") {
    const list = this.fillers[type] || this.fillers.thinking;
    const index = Math.floor(Math.random() * list.length);
    return list[index];
  }

  /**
   * Computes human response latency based on conversation energy and query complexity.
   */
  calculateThinkingDelay(text = "") {
    const wordCount = String(text).split(/\s+/).length;
    const baseDelay = this.state.thinkingDelayMs;
    // Add subtle variation per query complexity (15ms per word up to max 500ms)
    const dynamicPause = Math.min(500, Math.max(100, baseDelay + wordCount * 15));
    return dynamicPause;
  }

  /**
   * Adjusts behavior state dynamically based on user sentiment or interruptions.
   */
  updateContext({ interrupted, sentiment, urgency }) {
    if (interrupted) {
      // Lower eagerness threshold to avoid talk-over
      this.state.eagernessThreshold = Math.max(0.3, this.state.eagernessThreshold - 0.05);
      this.state.thinkingDelayMs = Math.max(150, this.state.thinkingDelayMs - 50);
    }
    if (sentiment === "confused" || sentiment === "frustrated") {
      this.state.emotion = "empathic";
      this.state.speakingSpeed = 0.95; // speak slower and clearer
      this.state.patience = 1.0;
    } else if (urgency === "high") {
      this.state.energy = 0.95;
      this.state.speakingSpeed = 1.15;
    }
  }

  /**
   * Generates a sub-200ms preamble text phrase for instant speech start.
   */
  getPreamble(text = "") {
    const clean = String(text || "").toLowerCase();
    if (clean.includes("hello") || clean.includes("hi") || clean.includes("namaste")) {
      return "Haan hello!";
    }
    if (clean.includes("why") || clean.includes("kaise") || clean.includes("what")) {
      return "Achha, let me check that...";
    }
    return this.getFiller("thinking");
  }

  /**
   * Determines if backchanneling cue ("mm-hmm", "haan") should trigger during long user speech.
   */
  getBackchannelCue(speakingDurationMs = 0) {
    if (speakingDurationMs > 4000) {
      const cues = ["Mm-hmm...", "Haan...", "Right...", "Achha..."];
      return cues[Math.floor(Math.random() * cues.length)];
    }
    return null;
  }

  /**
   * Formats LLM prompt instruction with current behavior state.
   */
  getBehaviorSystemInstruction() {
    return `[BEHAVIOR STATE: Emotion=${this.state.emotion}, Energy=${this.state.energy}, Pace=${this.state.speakingSpeed}]
Speak in a warm, natural human tone. Keep sentences short and conversational suitable for a phone call. Avoid robot-like bulleted lists.`;
  }
}

module.exports = BehaviorKernel;
