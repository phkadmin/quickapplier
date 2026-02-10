import { MEMORY_CONFIDENCE } from "../models.js";
import { nowIso, uuid } from "../utils.js";

export function createMemoryEntry(input) {
  return {
    memoryId: uuid(),
    sourceQuestion: input.sourceQuestion,
    answerText: input.answerText,
    tags: input.tags || [],
    associatedProfiles: input.associatedProfiles || [],
    confidenceFlag: input.confidenceFlag || MEMORY_CONFIDENCE.MEDIUM,
    createdAt: nowIso(),
    lastUsedAt: null,
    usageCount: 0
  };
}

export function findReusableMemory(entries, question, profileId) {
  const q = String(question || "").toLowerCase();
  return entries
    .filter((entry) => entry.confidenceFlag !== MEMORY_CONFIDENCE.ASK_EVERY_TIME)
    .filter((entry) => !profileId || entry.associatedProfiles.includes(profileId))
    .filter((entry) => q.includes(entry.sourceQuestion.toLowerCase()) || entry.sourceQuestion.toLowerCase().includes(q))
    .sort((a, b) => b.usageCount - a.usageCount || (b.lastUsedAt || "").localeCompare(a.lastUsedAt || ""))[0] || null;
}

export function markMemoryUsed(entry) {
  return {
    ...entry,
    lastUsedAt: nowIso(),
    usageCount: Number(entry.usageCount || 0) + 1
  };
}
