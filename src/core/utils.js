import crypto from "node:crypto";

export function nowIso() {
  return new Date().toISOString();
}

export function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

export function uuid() {
  return crypto.randomUUID();
}

export function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

export function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

export function normalizeText(text = "") {
  return String(text).toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

export function inferAtsType(url = "") {
  const lower = String(url).toLowerCase();
  if (lower.includes("workday")) {
    return "Workday";
  }
  if (lower.includes("greenhouse")) {
    return "Greenhouse";
  }
  if (lower.includes("lever")) {
    return "Lever";
  }
  return "Unknown";
}

export function weightedAverage(parts) {
  let totalWeight = 0;
  let weighted = 0;
  for (const part of parts) {
    totalWeight += part.weight;
    weighted += part.value * part.weight;
  }
  if (!totalWeight) {
    return 0;
  }
  return Math.round(weighted / totalWeight);
}
