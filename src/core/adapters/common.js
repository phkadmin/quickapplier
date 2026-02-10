import { ATS_STATUS } from "../models.js";

const SAFE_FIELD_ALLOWLIST = [
  "first_name",
  "last_name",
  "email",
  "phone",
  "linkedin",
  "portfolio",
  "website",
  "location",
  "authorized_to_work",
  "sponsorship_needed",
  "compensation",
  "resume_upload",
  "eeo_gender",
  "eeo_race",
  "eeo_veteran",
  "eeo_disability"
];

export function isSafeField(fieldKey) {
  return SAFE_FIELD_ALLOWLIST.includes(fieldKey);
}

export function detectDrift(expected = {}, observed = {}) {
  const reasons = [];
  if (expected.requiredFieldCount && observed.requiredFieldCount && observed.requiredFieldCount < expected.requiredFieldCount - 2) {
    reasons.push("Required field count unexpectedly low.");
  }
  if (expected.stepCount && observed.stepCount && observed.stepCount !== expected.stepCount) {
    reasons.push("Step count changed from known adapter baseline.");
  }
  if (expected.submitSelector && !observed.submitSelectorFound) {
    reasons.push("Expected submit action was not detected.");
  }
  return {
    driftDetected: reasons.length > 0,
    reasons
  };
}

export function buildAdapterMetadata(key, status = ATS_STATUS.FULLY_SUPPORTED) {
  return {
    key,
    status,
    updatedAt: new Date().toISOString()
  };
}
