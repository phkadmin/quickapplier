import { PROFILE_TONE } from "../models.js";
import { nowIso, uuid } from "../utils.js";

export function createProfile(input) {
  return {
    profileId: uuid(),
    name: input.name,
    resumeFilePath: input.resumeFilePath || "",
    resumeText: input.resumeText || "",
    portfolioLinks: input.portfolioLinks || [],
    bioText: input.bioText || "",
    compensationLogic: {
      baseExpectation: input.compensationLogic?.baseExpectation ?? "open",
      geoMultiplier: input.compensationLogic?.geoMultiplier ?? 1,
      companyOverride: input.compensationLogic?.companyOverride,
      riskTolerance: input.compensationLogic?.riskTolerance ?? 50
    },
    tonePreference: input.tonePreference || PROFILE_TONE.STRATEGIC,
    createdAt: nowIso(),
    updatedAt: nowIso()
  };
}

export function updateProfile(existing, updates) {
  return {
    ...existing,
    ...updates,
    compensationLogic: {
      ...existing.compensationLogic,
      ...(updates.compensationLogic || {})
    },
    updatedAt: nowIso()
  };
}
