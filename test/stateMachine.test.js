import test from "node:test";
import assert from "node:assert/strict";
import { APPLICATION_STATES } from "../src/core/models.js";
import { canTransition, transitionApplication } from "../src/core/stateMachine.js";

const T = APPLICATION_STATES;

test("valid transition works", () => {
  const app = {
    applicationId: "a1",
    state: T.QUEUED,
    lastCheckpoint: "queued"
  };
  assert.equal(canTransition(T.QUEUED, T.IN_PROGRESS), true);
  const next = transitionApplication(app, T.IN_PROGRESS, { checkpoint: "start" });
  assert.equal(next.state, T.IN_PROGRESS);
  assert.equal(next.lastCheckpoint, "start");
  assert.equal(next.transitionLog.length, 1);
});

test("invalid transition throws", () => {
  const app = {
    applicationId: "a2",
    state: T.QUEUED,
    lastCheckpoint: "queued"
  };
  assert.throws(() => transitionApplication(app, T.SUBMITTED_CONFIRMED), /Invalid state transition/);
});
