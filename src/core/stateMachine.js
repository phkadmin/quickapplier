import { APPLICATION_STATES } from "./models.js";

const T = APPLICATION_STATES;

const transitions = {
  [T.QUEUED]: [T.IN_PROGRESS, T.ABANDONED],
  [T.IN_PROGRESS]: [T.PAUSED_USER, T.PAUSED_SYSTEM, T.SUBMITTED_UNCONFIRMED, T.FAILED_RECOVERABLE, T.FAILED_MANUAL, T.ABANDONED],
  [T.PAUSED_USER]: [T.IN_PROGRESS, T.ABANDONED, T.FAILED_MANUAL],
  [T.PAUSED_SYSTEM]: [T.IN_PROGRESS, T.ABANDONED, T.FAILED_MANUAL],
  [T.SUBMITTED_UNCONFIRMED]: [T.SUBMITTED_CONFIRMED, T.FAILED_RECOVERABLE],
  [T.SUBMITTED_CONFIRMED]: [],
  [T.FAILED_RECOVERABLE]: [T.IN_PROGRESS, T.ABANDONED, T.FAILED_MANUAL],
  [T.FAILED_MANUAL]: [],
  [T.ABANDONED]: []
};

export function canTransition(from, to) {
  return (transitions[from] || []).includes(to);
}

export function transitionApplication(application, nextState, metadata = {}) {
  if (!canTransition(application.state, nextState)) {
    throw new Error(`Invalid state transition ${application.state} -> ${nextState}`);
  }

  return {
    ...application,
    state: nextState,
    lastCheckpoint: metadata.checkpoint || application.lastCheckpoint,
    updatedAt: new Date().toISOString(),
    transitionLog: [
      ...(application.transitionLog || []),
      {
        from: application.state,
        to: nextState,
        at: new Date().toISOString(),
        reason: metadata.reason || "state_update"
      }
    ]
  };
}
