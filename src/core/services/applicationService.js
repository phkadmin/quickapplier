import { APPLICATION_STATES, PLAN_LIMITS } from "../models.js";
import { inferAtsType, nowIso, todayKey, uuid } from "../utils.js";

export function createApplication(input) {
  return {
    applicationId: uuid(),
    company: input.company || "Unknown Company",
    role: input.role || "Unknown Role",
    jobUrl: input.jobUrl,
    jobDescription: input.jobDescription || "",
    atsType: inferAtsType(input.jobUrl),
    assignedProfileId: input.assignedProfileId,
    state: APPLICATION_STATES.QUEUED,
    matchScore: 0,
    matchReasons: [],
    createdAt: nowIso(),
    updatedAt: nowIso(),
    lastCheckpoint: "queued",
    transitionLog: [],
    snapshots: {
      preview: null,
      submission: null
    }
  };
}

export function reorderApplications(applications, orderedIds) {
  const byId = new Map(applications.map((app) => [app.applicationId, app]));
  const sorted = [];
  for (const id of orderedIds) {
    if (byId.has(id)) {
      sorted.push(byId.get(id));
      byId.delete(id);
    }
  }
  for (const app of byId.values()) {
    sorted.push(app);
  }
  return sorted;
}

export function getDailyCap(state) {
  if (state.settings.dailyCapOverride && Number(state.settings.dailyCapOverride) > 0) {
    return Number(state.settings.dailyCapOverride);
  }
  return PLAN_LIMITS[state.plan] || PLAN_LIMITS.pro;
}

export function submittedToday(state) {
  const key = todayKey();
  return Number(state.analytics.dailySubmissions[key] || 0);
}

export function incrementDailySubmission(state) {
  const key = todayKey();
  const prev = Number(state.analytics.dailySubmissions[key] || 0);
  state.analytics.dailySubmissions[key] = prev + 1;
}
