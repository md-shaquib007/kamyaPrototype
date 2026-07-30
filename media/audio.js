"use strict";

const PLIVO_SAMPLE_RATE = 16000;

/**
 * Normalizes incoming audio payload from various types to Buffer
 */
function normalizeBinaryAudio(payload) {
  if (Buffer.isBuffer(payload)) return payload;
  if (payload instanceof ArrayBuffer) return Buffer.from(payload);
  if (ArrayBuffer.isView(payload)) {
    return Buffer.from(payload.buffer, payload.byteOffset, payload.byteLength);
  }
  if (typeof payload === "string") {
    const clean = payload.trim();
    return clean ? Buffer.from(clean, "base64") : Buffer.alloc(0);
  }
  return Buffer.alloc(0);
}

/**
 * Resamples 16-bit LE PCM audio from inputRate to outputRate using linear interpolation.
 */
function resamplePcm16Le(buffer, inputRate, outputRate = PLIVO_SAMPLE_RATE) {
  const audio = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer || []);
  const sourceLength = Math.floor(audio.length / 2);
  if (!sourceLength) return Buffer.alloc(0);
  if (Number(inputRate) === outputRate) return audio.subarray(0, sourceLength * 2);
  const targetLength = Math.max(1, Math.floor((sourceLength * outputRate) / Number(inputRate || outputRate)));
  const output = Buffer.allocUnsafe(targetLength * 2);
  for (let index = 0; index < targetLength; index += 1) {
    const position = (index * Number(inputRate)) / outputRate;
    const left = Math.min(sourceLength - 1, Math.floor(position));
    const right = Math.min(sourceLength - 1, left + 1);
    const fraction = position - left;
    const sample = Math.round(
      audio.readInt16LE(left * 2) * (1 - fraction) +
      audio.readInt16LE(right * 2) * fraction
    );
    output.writeInt16LE(Math.max(-32768, Math.min(32767, sample)), index * 2);
  }
  return output;
}

/**
 * Cleans text for speech output by removing markdown, control characters, and excess whitespace.
 */
function cleanSpokenText(value) {
  return String(value || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[*_#>`~]/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Extracts completed sentence fragments for progressive streaming TTS.
 */
function extractReadySpeech(buffer, flush = false) {
  const text = String(buffer || "");
  const parts = [];
  let cursor = 0;
  const boundary = /[.!?।](?=\s|$)/g;
  let match;
  while ((match = boundary.exec(text))) {
    const candidate = cleanSpokenText(text.slice(cursor, match.index + match[0].length));
    if (candidate) parts.push(candidate);
    cursor = match.index + match[0].length;
  }
  let remainder = text.slice(cursor);
  if (flush && cleanSpokenText(remainder)) {
    parts.push(cleanSpokenText(remainder));
    remainder = "";
  }
  return { parts, remainder };
}

/**
 * Calculates RMS volume amplitude of 16-bit PCM audio.
 */
function calculateRms(buffer) {
  const pcm = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer || []);
  const sampleCount = Math.floor(pcm.length / 2);
  if (!sampleCount) return 0;
  let sum = 0;
  for (let i = 0; i < sampleCount; i++) {
    const sample = pcm.readInt16LE(i * 2);
    sum += sample * sample;
  }
  return Math.sqrt(sum / sampleCount);
}

module.exports = {
  PLIVO_SAMPLE_RATE,
  normalizeBinaryAudio,
  resamplePcm16Le,
  cleanSpokenText,
  extractReadySpeech,
  calculateRms,
};
