export const PLAN_LIMITS = {
  pro: 20,
  power: 50
};

export const APPLICATION_STATES = {
  QUEUED: "Queued",
  IN_PROGRESS: "InProgress",
  PAUSED_USER: "Paused_User",
  PAUSED_SYSTEM: "Paused_System",
  SUBMITTED_UNCONFIRMED: "Submitted_Unconfirmed",
  SUBMITTED_CONFIRMED: "Submitted_Confirmed",
  FAILED_RECOVERABLE: "Failed_Recoverable",
  FAILED_MANUAL: "Failed_Manual",
  ABANDONED: "Abandoned"
};

export const ATS_STATUS = {
  FULLY_SUPPORTED: "Fully Supported",
  DEGRADED: "Degraded",
  UNSUPPORTED: "Temporarily Unsupported"
};

export const ATS_TYPE = {
  WORKDAY: "Workday",
  GREENHOUSE: "Greenhouse",
  LEVER: "Lever",
  UNKNOWN: "Unknown"
};

export const HITL_REASON = {
  FREE_TEXT: "free_text_prompt",
  UNRECOGNIZED_FIELD: "unrecognized_field",
  CONDITIONAL_AMBIGUITY: "conditional_ambiguity",
  MATCH_GUARDRAIL: "match_guardrail"
};

export const MEMORY_CONFIDENCE = {
  HIGH: "high",
  MEDIUM: "medium",
  LOW: "low",
  ASK_EVERY_TIME: "ask_every_time"
};

export const PROFILE_TONE = {
  EXECUTIVE: "executive",
  STRATEGIC: "strategic",
  TECHNICAL: "technical",
  CONCISE: "concise"
};

export function createDefaultState() {
  return {
    version: 1,
    createdAt: new Date().toISOString(),
    plan: "pro",
    postHireMode: false,
    settings: {
      previewBeforeSubmit: true,
      theme: "system",
      memoryReuse: "allow",
      eeoDefault: "prefer_not_to_say",
      dailyCapOverride: null
    },
    adapters: {
      workday: { key: "workday.apply.v1", status: ATS_STATUS.FULLY_SUPPORTED },
      greenhouse: { key: "greenhouse.form.v1", status: ATS_STATUS.FULLY_SUPPORTED },
      lever: { key: "lever.form.v1", status: ATS_STATUS.FULLY_SUPPORTED }
    },
    profiles: [],
    memoryEntries: [],
    applications: [],
    analytics: {
      sessions: [],
      events: [],
      dailySubmissions: {}
    },
    auditLog: [],
    runtime: {
      activeApplicationId: null,
      hitl: null,
      previewGate: null,
      lastError: null
    }
  };
}
