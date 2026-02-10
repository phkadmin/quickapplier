import { nowIso, uuid } from "../utils.js";

export function appendAudit(state, entry) {
  const log = {
    id: uuid(),
    timestamp: nowIso(),
    ...entry
  };
  state.auditLog = [...state.auditLog, log];
  return log;
}

export function appendEvent(state, event) {
  const normalized = {
    id: uuid(),
    at: nowIso(),
    ...event
  };
  state.analytics.events = [...state.analytics.events, normalized];
  return normalized;
}
