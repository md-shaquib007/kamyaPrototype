"use strict";

/**
 * Analytics Collector — Tracks latency metrics (STT, LLM, TTS), call duration,
 * interruption frequency, and conversational metrics.
 */
class AnalyticsCollector {
  constructor() {
    this.metricsHistory = [];
  }

  recordTurn({ sessionId, sttMs, llmMs, ttsMs, interrupted, wordCount }) {
    const entry = {
      sessionId,
      timestamp: Date.now(),
      sttMs: Number(sttMs || 0),
      llmMs: Number(llmMs || 0),
      ttsMs: Number(ttsMs || 0),
      totalLatencyMs: Number(sttMs || 0) + Number(llmMs || 0) + Number(ttsMs || 0),
      interrupted: Boolean(interrupted),
      wordCount: Number(wordCount || 0),
    };
    this.metricsHistory.push(entry);
    if (this.metricsHistory.length > 500) this.metricsHistory.shift();
    return entry;
  }

  getSummary() {
    if (!this.metricsHistory.length) {
      return { totalTurns: 0, avgSTT: 0, avgLLM: 0, avgTTS: 0, avgLatency: 0, interruptionRate: 0 };
    }
    const totalTurns = this.metricsHistory.length;
    const sumSTT = this.metricsHistory.reduce((acc, m) => acc + m.sttMs, 0);
    const sumLLM = this.metricsHistory.reduce((acc, m) => acc + m.llmMs, 0);
    const sumTTS = this.metricsHistory.reduce((acc, m) => acc + m.ttsMs, 0);
    const sumTotal = this.metricsHistory.reduce((acc, m) => acc + m.totalLatencyMs, 0);
    const interruptions = this.metricsHistory.filter((m) => m.interrupted).length;

    return {
      totalTurns,
      avgSTT: Math.round(sumSTT / totalTurns),
      avgLLM: Math.round(sumLLM / totalTurns),
      avgTTS: Math.round(sumTTS / totalTurns),
      avgLatency: Math.round(sumTotal / totalTurns),
      interruptionRate: Number((interruptions / totalTurns).toFixed(2)),
    };
  }
}

module.exports = AnalyticsCollector;
