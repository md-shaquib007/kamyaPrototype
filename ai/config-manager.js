"use strict";

const fs = require("fs");
const path = require("path");

const CONFIG_FILE = path.join(__dirname, "..", "storage", "admin_config.json");

/**
 * ConfigManager — Manages live runtime configuration for AI behavior,
 * telephony settings, LLM models, TTS providers, and system prompt instructions.
 */
class ConfigManager {
  constructor(filePath = CONFIG_FILE) {
    this.filePath = filePath;
    this.config = {
      // AI & Model Settings
      llmModel: process.env.KAMYA_LLM_MODEL || "llama-3.3-70b-versatile",
      ttsProvider: process.env.KAMYA_TTS_PROVIDER || "sarvam", // 'sarvam', 'elevenlabs', 'gemini'
      ttsVoice: process.env.KAMYA_TTS_VOICE || "priya",
      
      // Behavior Kernel Settings
      fillerMode: "bilingual", // 'bilingual', 'english', 'hindi'
      thinkingDelayMs: 250,
      speakingSpeed: 1.05,
      eagernessThreshold: 0.45,
      emotion: "warm",
      
      // Telephony & Gateway Settings
      activeAdapter: "plivo", // 'plivo', 'asterisk', 'android'
      simForwardingNumber: process.env.PLIVO_FROM_NUMBER || "+919876543210",
      autoAnswer: true,
      dtmfEnabled: true,

      // Custom System Instruction Overrides
      systemPromptOverride: "",
      updatedAt: Date.now(),
    };
    this._load();
  }

  _load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, "utf8");
        const data = JSON.parse(raw);
        this.config = { ...this.config, ...data };
      }
    } catch {}
  }

  _save() {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(this.filePath, JSON.stringify(this.config, null, 2), "utf8");
    } catch {}
  }

  getConfig() {
    return { ...this.config };
  }

  updateConfig(updates = {}) {
    this.config = {
      ...this.config,
      ...updates,
      updatedAt: Date.now(),
    };
    this._save();
    return this.getConfig();
  }
}

module.exports = ConfigManager;
