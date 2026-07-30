"use strict";

const fs = require("fs");
const path = require("path");

const MEMORY_FILE = path.join(__dirname, "..", "storage", "caller_memory.json");

/**
 * Caller Memory Engine — Stores caller profiles, past conversation summaries,
 * user preferences, and follow-up promises keyed by phone number.
 */
class MemoryEngine {
  constructor(filePath = MEMORY_FILE) {
    this.filePath = filePath;
    this.store = new Map();
    this._load();
  }

  _load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, "utf8");
        const data = JSON.parse(raw);
        for (const [key, value] of Object.entries(data)) {
          this.store.set(key, value);
        }
      }
    } catch {
      // Fall back to in-memory store if disk read fails
    }
  }

  _save() {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const data = Object.fromEntries(this.store.entries());
      fs.writeFileSync(this.filePath, JSON.stringify(data, null, 2), "utf8");
    } catch {}
  }

  /**
   * Retrieves caller history and preferences by Caller ID / phone number.
   */
  getCallerMemory(phoneNumber) {
    if (!phoneNumber) return null;
    const cleanNumber = String(phoneNumber).replace(/[\s()-]/g, "");
    return this.store.get(cleanNumber) || {
      phoneNumber: cleanNumber,
      firstSeen: Date.now(),
      lastSeen: Date.now(),
      callCount: 0,
      name: "",
      preferences: {},
      lastSummary: "",
      notes: [],
    };
  }

  /**
   * Updates caller memory after a call session ends.
   */
  updateCallerMemory(phoneNumber, updates = {}) {
    if (!phoneNumber) return;
    const existing = this.getCallerMemory(phoneNumber);
    const updated = {
      ...existing,
      ...updates,
      lastSeen: Date.now(),
      callCount: existing.callCount + 1,
    };
    if (updates.note) {
      updated.notes = [...(existing.notes || []), { text: updates.note, timestamp: Date.now() }];
    }
    const cleanNumber = String(phoneNumber).replace(/[\s()-]/g, "");
    this.store.set(cleanNumber, updated);
    this._save();
    return updated;
  }

  /**
   * Generates a concise summary from conversation history array.
   */
  generateCallSummary(history = []) {
    const userMessages = history.filter((m) => m.role === "user").map((m) => m.content);
    if (!userMessages.length) return "Brief check-in call with no major issues raised.";
    const topics = userMessages.join(" ").slice(0, 150);
    return `Discussed: ${topics}...`;
  }

  /**
   * Stub for sending SMS or WhatsApp follow-up messages after a call.
   */
  async sendFollowupSms(phoneNumber, messageText) {
    if (!phoneNumber || !messageText) return false;
    // Log follow-up attempt (can be hooked to Twilio / Plivo SMS / WhatsApp Business API)
    console.log(`[kamya-sms] Sent follow-up to ${phoneNumber}: "${messageText.slice(0, 80)}..."`);
    return { success: true, recipient: phoneNumber, sentAt: Date.now() };
  }

  /**
   * Formats prompt memory string for returning callers.
   */
  getMemoryPromptContext(phoneNumber) {
    const memory = this.getCallerMemory(phoneNumber);
    if (!memory || memory.callCount <= 0) return "";
    
    const parts = [`This is a returning caller (${memory.phoneNumber}) who has called ${memory.callCount} time(s) before.`];
    if (memory.name) parts.push(`Caller Name: ${memory.name}.`);
    if (memory.lastSummary) parts.push(`Last Conversation Summary: "${memory.lastSummary}".`);
    if (memory.notes && memory.notes.length) {
      const latestNote = memory.notes[memory.notes.length - 1].text;
      parts.push(`Recent Note: "${latestNote}".`);
    }
    return `[CALLER MEMORY: ${parts.join(" ")}]`;
  }
}

module.exports = MemoryEngine;
