import { getAdapterByAtsType } from "./adapters/index.js";
import { APPLICATION_STATES, HITL_REASON, MEMORY_CONFIDENCE } from "./models.js";
import { transitionApplication } from "./stateMachine.js";
import { deepClone, nowIso } from "./utils.js";
import { appendAudit, appendEvent } from "./services/auditService.js";
import { createApplication, getDailyCap, incrementDailySubmission, reorderApplications, submittedToday } from "./services/applicationService.js";
import { computeCompensation } from "./services/compensationService.js";
import { createMemoryEntry, findReusableMemory } from "./services/memoryService.js";
import { createProfile, updateProfile } from "./services/profileService.js";
import { computeMatchScore } from "./services/scoringService.js";
import { extractJobMetadataFromUrl } from "./services/jobMetadataService.js";

const T = APPLICATION_STATES;

export class AppController {
  constructor(store) {
    this.store = store;
    this.state = this.store.load();
    this.subscribers = new Set();
    this.automationSubscribers = new Set();
    this.runContexts = new Map();
    this.runTimers = new Map();
  }

  subscribe(listener) {
    this.subscribers.add(listener);
    listener(this.getSnapshot());
    return () => this.subscribers.delete(listener);
  }

  onAutomation(listener) {
    this.automationSubscribers.add(listener);
    return () => this.automationSubscribers.delete(listener);
  }

  emitAutomation(event) {
    for (const listener of this.automationSubscribers) {
      listener(event);
    }
  }

  persistAndBroadcast() {
    this.store.save(this.state);
    const snap = this.getSnapshot();
    for (const listener of this.subscribers) {
      listener(snap);
    }
  }

  getSnapshot() {
    return deepClone({
      ...this.state,
      derived: this.computeDerivedMetrics()
    });
  }

  computeDerivedMetrics() {
    const confirmed = this.state.applications.filter((app) => app.state === T.SUBMITTED_CONFIRMED);
    const firstCreated = this.state.applications.map((app) => app.createdAt).sort()[0];
    const firstSubmitted = confirmed.map((app) => app.updatedAt).sort()[0];
    const ttfaMinutes = firstCreated && firstSubmitted
      ? Math.round((Date.parse(firstSubmitted) - Date.parse(firstCreated)) / 60000)
      : null;

    const stateBreakdown = {};
    for (const app of this.state.applications) {
      stateBreakdown[app.state] = Number(stateBreakdown[app.state] || 0) + 1;
    }

    const memoryReuseCount = this.state.memoryEntries.reduce((acc, entry) => acc + Number(entry.usageCount || 0), 0);
    const hitlCount = this.state.analytics.events.filter((event) => event.type === "hitl_pause").length;

    return {
      dailyCap: getDailyCap(this.state),
      submittedToday: submittedToday(this.state),
      ttfaMinutes,
      totalApplications: this.state.applications.length,
      totalSubmitted: confirmed.length,
      hitlCount,
      memoryReuseCount,
      stateBreakdown
    };
  }

  getProfile(profileId) {
    return this.state.profiles.find((profile) => profile.profileId === profileId) || null;
  }

  getApplication(appId) {
    return this.state.applications.find((app) => app.applicationId === appId) || null;
  }

  replaceApplication(nextApp) {
    this.state.applications = this.state.applications.map((app) => (
      app.applicationId === nextApp.applicationId ? nextApp : app
    ));
  }

  transitionApplicationById(applicationId, nextState, metadata = {}) {
    const application = this.getApplication(applicationId);
    if (!application) {
      throw new Error("Application not found.");
    }
    const next = transitionApplication(application, nextState, metadata);
    this.replaceApplication(next);
    appendEvent(this.state, {
      type: "application_state_transition",
      applicationId,
      from: application.state,
      to: nextState,
      reason: metadata.reason || "state_update"
    });
    return next;
  }

  setRuntimePatch(patch) {
    this.state.runtime = {
      ...this.state.runtime,
      ...patch
    };
  }

  ensureSingleActive() {
    if (this.state.runtime.activeApplicationId) {
      throw new Error("Only one active application can run at a time.");
    }
  }

  createProfile(input) {
    const profile = createProfile(input);
    this.state.profiles.push(profile);
    appendEvent(this.state, { type: "profile_created", profileId: profile.profileId });
    this.persistAndBroadcast();
    return profile;
  }

  updateProfile(profileId, updates) {
    const current = this.getProfile(profileId);
    if (!current) {
      throw new Error("Profile not found.");
    }
    const updated = updateProfile(current, updates);
    this.state.profiles = this.state.profiles.map((profile) => (
      profile.profileId === profileId ? updated : profile
    ));
    appendEvent(this.state, { type: "profile_updated", profileId });
    this.persistAndBroadcast();
    return updated;
  }

  deleteProfile(profileId) {
    if (this.state.applications.some((app) => app.assignedProfileId === profileId && app.state === T.IN_PROGRESS)) {
      throw new Error("Cannot delete profile used by active application.");
    }
    this.state.profiles = this.state.profiles.filter((profile) => profile.profileId !== profileId);
    appendEvent(this.state, { type: "profile_deleted", profileId });
    this.persistAndBroadcast();
  }

  addMemoryEntry(input) {
    const entry = createMemoryEntry(input);
    this.state.memoryEntries.push(entry);
    appendEvent(this.state, { type: "memory_entry_created", memoryId: entry.memoryId });
    this.persistAndBroadcast();
    return entry;
  }

  async extractApplicationMetadata(input) {
    if (!input?.jobUrl) {
      throw new Error("Application URL is required.");
    }
    return extractJobMetadataFromUrl(input.jobUrl);
  }

  updateMemoryEntry(memoryId, updates) {
    const found = this.state.memoryEntries.find((entry) => entry.memoryId === memoryId);
    if (!found) {
      throw new Error("Memory entry not found.");
    }
    this.state.memoryEntries = this.state.memoryEntries.map((entry) => (
      entry.memoryId === memoryId ? { ...entry, ...updates } : entry
    ));
    appendEvent(this.state, { type: "memory_entry_updated", memoryId });
    this.persistAndBroadcast();
  }

  deleteMemoryEntry(memoryId) {
    this.state.memoryEntries = this.state.memoryEntries.filter((entry) => entry.memoryId !== memoryId);
    appendEvent(this.state, { type: "memory_entry_deleted", memoryId });
    this.persistAndBroadcast();
  }

  async addApplication(input) {
    const profile = this.getProfile(input.assignedProfileId);
    if (!profile) {
      throw new Error("Assigned profile is required.");
    }

    let normalizedInput = {
      ...input
    };

    const missingMetadata = !input.company || !input.role || !input.jobDescription;
    if (missingMetadata && input.jobUrl) {
      const extracted = await extractJobMetadataFromUrl(input.jobUrl);
      normalizedInput = {
        ...extracted,
        ...input,
        company: input.company || extracted.company,
        role: input.role || extracted.role,
        jobDescription: input.jobDescription || extracted.jobDescription
      };
    }

    const application = createApplication(normalizedInput);
    this.state.applications.push(application);
    appendEvent(this.state, {
      type: "application_added_to_queue",
      applicationId: application.applicationId,
      atsType: application.atsType
    });
    this.persistAndBroadcast();
    return application;
  }

  removeApplication(applicationId) {
    const app = this.getApplication(applicationId);
    if (!app) {
      return;
    }
    if (this.state.runtime.activeApplicationId === applicationId) {
      throw new Error("Cannot remove active application.");
    }
    this.state.applications = this.state.applications.filter((item) => item.applicationId !== applicationId);
    appendEvent(this.state, { type: "application_removed", applicationId });
    this.persistAndBroadcast();
  }

  reorderQueue(orderedIds) {
    this.state.applications = reorderApplications(this.state.applications, orderedIds);
    appendEvent(this.state, { type: "queue_reordered" });
    this.persistAndBroadcast();
  }

  setPlan(plan) {
    if (!["pro", "power"].includes(plan)) {
      throw new Error("Invalid plan.");
    }
    this.state.plan = plan;
    appendEvent(this.state, { type: "plan_updated", plan });
    this.persistAndBroadcast();
  }

  setSettings(nextSettings) {
    this.state.settings = {
      ...this.state.settings,
      ...nextSettings
    };
    appendEvent(this.state, { type: "settings_updated" });
    this.persistAndBroadcast();
  }

  markOfferAccepted(value) {
    this.state.postHireMode = Boolean(value);
    if (this.state.postHireMode) {
      const activeId = this.state.runtime.activeApplicationId;
      if (activeId) {
        this.clearRun(activeId);
      }
      this.setRuntimePatch({
        activeApplicationId: null,
        hitl: null,
        previewGate: null
      });
      appendEvent(this.state, { type: "post_hire_mode_enabled" });
    } else {
      appendEvent(this.state, { type: "post_hire_mode_disabled" });
    }
    this.persistAndBroadcast();
  }

  startApplication(applicationId) {
    if (this.state.postHireMode) {
      throw new Error("Post-hire mode is enabled. Disable it to continue automation.");
    }
    this.ensureSingleActive();

    const app = this.getApplication(applicationId);
    if (!app) {
      throw new Error("Application not found.");
    }
    if (![T.QUEUED, T.FAILED_RECOVERABLE].includes(app.state)) {
      throw new Error("Only queued or recoverable applications can be started.");
    }

    const cap = getDailyCap(this.state);
    const todaysCount = submittedToday(this.state);
    if (todaysCount >= cap) {
      throw new Error(`Daily cap reached (${cap}).`);
    }

    const profile = this.getProfile(app.assignedProfileId);
    if (!profile) {
      throw new Error("Assigned profile not found.");
    }

    const score = computeMatchScore({
      jobDescription: app.jobDescription || `${app.company} ${app.role}`,
      profile
    });

    const withScore = {
      ...app,
      matchScore: score.score,
      matchReasons: score.reasons,
      updatedAt: nowIso()
    };
    this.replaceApplication(withScore);

    let transitioned = withScore;
    if (app.state === T.QUEUED) {
      transitioned = this.transitionApplicationById(applicationId, T.IN_PROGRESS, {
        reason: "execution_started",
        checkpoint: "start"
      });
    } else if (app.state === T.FAILED_RECOVERABLE) {
      transitioned = this.transitionApplicationById(applicationId, T.IN_PROGRESS, {
        reason: "retry_started",
        checkpoint: "retry_start"
      });
    }

    const adapter = getAdapterByAtsType(transitioned.atsType);
    if (!adapter) {
      const failed = this.transitionApplicationById(applicationId, T.FAILED_MANUAL, {
        reason: "unsupported_ats",
        checkpoint: "adapter_missing"
      });
      appendEvent(this.state, { type: "adapter_missing", applicationId });
      this.persistAndBroadcast();
      return failed;
    }

    this.setRuntimePatch({ activeApplicationId: applicationId });

    this.runContexts.set(applicationId, {
      applicationId,
      adapterKey: adapter.key,
      steps: adapter.buildSteps(transitioned),
      stepIndex: 0,
      answers: {},
      startedAt: nowIso()
    });

    appendEvent(this.state, {
      type: "execution_started",
      applicationId,
      adapter: adapter.key
    });

    if (score.score < 40) {
      this.transitionApplicationById(applicationId, T.PAUSED_USER, {
        reason: "match_guardrail",
        checkpoint: "guardrail_pause"
      });
      this.setRuntimePatch({
        hitl: {
          applicationId,
          kind: "guardrail",
          reason: HITL_REASON.MATCH_GUARDRAIL,
          question: "This application has a match score below 40. Continue anyway?",
          details: {
            score: score.score,
            reasons: score.reasons
          }
        }
      });
      appendEvent(this.state, { type: "guardrail_pause", applicationId, score: score.score });
      this.persistAndBroadcast();
      this.emitAutomation({ type: "paused_guardrail", applicationId, score: score.score, reasons: score.reasons });
      return this.getApplication(applicationId);
    }

    this.persistAndBroadcast();
    this.emitAutomation({ type: "execution_tick", applicationId, label: "Execution started" });
    this.scheduleNext(applicationId, 300);
    return this.getApplication(applicationId);
  }

  resolveGuardrail(applicationId, proceed) {
    const hitl = this.state.runtime.hitl;
    if (!hitl || hitl.applicationId !== applicationId || hitl.kind !== "guardrail") {
      throw new Error("No guardrail confirmation pending for this application.");
    }

    if (!proceed) {
      this.transitionApplicationById(applicationId, T.ABANDONED, {
        reason: "guardrail_cancelled",
        checkpoint: "abandoned_by_guardrail"
      });
      this.setRuntimePatch({ activeApplicationId: null, hitl: null });
      this.clearRun(applicationId);
      appendEvent(this.state, { type: "guardrail_cancelled", applicationId });
      this.persistAndBroadcast();
      return;
    }

    this.transitionApplicationById(applicationId, T.IN_PROGRESS, {
      reason: "guardrail_override",
      checkpoint: "guardrail_override"
    });
    this.setRuntimePatch({ hitl: null });
    appendEvent(this.state, { type: "guardrail_override", applicationId });
    this.persistAndBroadcast();
    this.scheduleNext(applicationId, 250);
  }

  pauseApplication(applicationId, reason = "user_pause") {
    const app = this.getApplication(applicationId);
    if (!app || app.state !== T.IN_PROGRESS) {
      throw new Error("Only in-progress applications can be paused.");
    }
    this.transitionApplicationById(applicationId, T.PAUSED_USER, {
      reason,
      checkpoint: "paused_manually"
    });
    this.cancelTimer(applicationId);
    appendEvent(this.state, { type: "application_paused", applicationId, reason });
    this.persistAndBroadcast();
  }

  resumeApplication(applicationId) {
    const app = this.getApplication(applicationId);
    if (!app || ![T.PAUSED_USER, T.PAUSED_SYSTEM].includes(app.state)) {
      throw new Error("Application is not paused.");
    }
    if (this.state.runtime.hitl && this.state.runtime.hitl.applicationId === applicationId) {
      if (this.state.runtime.hitl.kind !== "auth") {
        throw new Error("Resolve pending HITL item before resuming.");
      }
      this.setRuntimePatch({ hitl: null });
    }
    if (this.state.runtime.previewGate && this.state.runtime.previewGate.applicationId === applicationId) {
      throw new Error("Confirm preview gate before resuming.");
    }
    this.transitionApplicationById(applicationId, T.IN_PROGRESS, {
      reason: "manual_resume",
      checkpoint: "manual_resume"
    });
    appendEvent(this.state, { type: "application_resumed", applicationId });
    this.persistAndBroadcast();
    this.scheduleNext(applicationId, 250);
  }

  abandonApplication(applicationId) {
    const app = this.getApplication(applicationId);
    if (!app) {
      return;
    }
    if ([T.SUBMITTED_CONFIRMED, T.FAILED_MANUAL, T.ABANDONED].includes(app.state)) {
      return;
    }
    if (app.state === T.QUEUED) {
      this.transitionApplicationById(applicationId, T.ABANDONED, { reason: "abandoned_by_user", checkpoint: "abandoned" });
    } else if ([T.IN_PROGRESS, T.PAUSED_USER, T.PAUSED_SYSTEM, T.FAILED_RECOVERABLE].includes(app.state)) {
      this.transitionApplicationById(applicationId, T.ABANDONED, { reason: "abandoned_by_user", checkpoint: "abandoned" });
    }

    if (this.state.runtime.activeApplicationId === applicationId) {
      this.setRuntimePatch({ activeApplicationId: null, hitl: null, previewGate: null });
      this.clearRun(applicationId);
    }

    appendEvent(this.state, { type: "application_abandoned", applicationId });
    this.persistAndBroadcast();
  }

  submitHitlResponse(payload) {
    const {
      applicationId,
      answerText,
      saveToMemory = false,
      confidenceFlag = MEMORY_CONFIDENCE.MEDIUM
    } = payload;

    const runtimeHitl = this.state.runtime.hitl;
    if (!runtimeHitl || runtimeHitl.applicationId !== applicationId || runtimeHitl.kind !== "question") {
      throw new Error("No pending HITL question for this application.");
    }

    const context = this.runContexts.get(applicationId);
    if (!context) {
      throw new Error("Run context not found.");
    }

    const app = this.getApplication(applicationId);
    const profile = this.getProfile(app.assignedProfileId);
    const refined = this.refineAnswer(answerText, profile?.tonePreference);

    context.answers[runtimeHitl.stepId] = refined;

    appendAudit(this.state, {
      type: "hitl_response_submitted",
      applicationId,
      sourceQuestion: runtimeHitl.question,
      answerPreview: refined.slice(0, 160)
    });

    if (saveToMemory) {
      const memory = createMemoryEntry({
        sourceQuestion: runtimeHitl.question,
        answerText: refined,
        tags: runtimeHitl.tags || [],
        associatedProfiles: profile ? [profile.profileId] : [],
        confidenceFlag
      });
      this.state.memoryEntries.push(memory);
      appendEvent(this.state, { type: "memory_saved_from_hitl", applicationId, memoryId: memory.memoryId });
    }

    this.transitionApplicationById(applicationId, T.IN_PROGRESS, {
      reason: "hitl_resolved",
      checkpoint: `hitl_resolved:${runtimeHitl.stepId}`
    });

    this.setRuntimePatch({ hitl: null });
    context.stepIndex += 1;

    appendEvent(this.state, { type: "hitl_resolved", applicationId });
    this.persistAndBroadcast();
    this.scheduleNext(applicationId, 250);
  }

  confirmPreview(applicationId, confirmationText) {
    const gate = this.state.runtime.previewGate;
    if (!gate || gate.applicationId !== applicationId) {
      throw new Error("No preview gate is pending.");
    }
    if (!String(confirmationText || "").trim()) {
      throw new Error("Confirmation text is required.");
    }

    const context = this.runContexts.get(applicationId);
    if (!context) {
      throw new Error("Run context not found.");
    }

    const app = this.getApplication(applicationId);
    const updated = {
      ...app,
      snapshots: {
        ...(app.snapshots || {}),
        preview: {
          ...gate.preview,
          confirmedAt: nowIso(),
          confirmationText
        }
      },
      updatedAt: nowIso()
    };
    this.replaceApplication(updated);

    this.transitionApplicationById(applicationId, T.IN_PROGRESS, {
      reason: "preview_confirmed",
      checkpoint: "preview_confirmed"
    });

    this.setRuntimePatch({ previewGate: null });
    context.stepIndex += 1;

    appendEvent(this.state, { type: "preview_confirmed", applicationId });
    this.persistAndBroadcast();
    this.scheduleNext(applicationId, 250);
  }

  scheduleNext(applicationId, delayMs) {
    this.cancelTimer(applicationId);
    const timer = setTimeout(() => {
      try {
        this.executeNextStep(applicationId);
      } catch (error) {
        this.failRun(applicationId, error);
      }
    }, delayMs);
    this.runTimers.set(applicationId, timer);
  }

  cancelTimer(applicationId) {
    const timer = this.runTimers.get(applicationId);
    if (timer) {
      clearTimeout(timer);
      this.runTimers.delete(applicationId);
    }
  }

  clearRun(applicationId) {
    this.cancelTimer(applicationId);
    this.runContexts.delete(applicationId);
  }

  executeNextStep(applicationId) {
    const context = this.runContexts.get(applicationId);
    if (!context) {
      return;
    }

    const app = this.getApplication(applicationId);
    if (!app || app.state !== T.IN_PROGRESS) {
      return;
    }

    const step = context.steps[context.stepIndex];
    if (!step) {
      this.completeRunAsSystemFailure(applicationId, "No submit step found.");
      return;
    }

    const adapter = getAdapterByAtsType(app.atsType);
    if (!adapter) {
      this.completeRunAsSystemFailure(applicationId, "Adapter unavailable.");
      return;
    }

    this.emitAutomation({ type: "execution_tick", applicationId, step });

    if (step.type === "auth_check") {
      if (adapter.requiresAuth(app.jobUrl)) {
        this.transitionApplicationById(applicationId, T.PAUSED_USER, {
          reason: "auth_required",
          checkpoint: "auth_pause"
        });
        this.setRuntimePatch({
          hitl: {
            applicationId,
            kind: "auth",
            reason: "auth_required",
            question: "Authenticate in the embedded browser, then click Resume.",
            details: { atsType: app.atsType }
          }
        });
        appendEvent(this.state, { type: "auth_pause", applicationId });
        this.persistAndBroadcast();
        return;
      }
      context.stepIndex += 1;
      this.persistAndBroadcast();
      this.scheduleNext(applicationId, 200);
      return;
    }

    if (step.type === "fill") {
      const profile = this.getProfile(app.assignedProfileId);
      const memoryCandidate = findReusableMemory(this.state.memoryEntries, step.label, profile?.profileId);
      let source = step.source;
      if (memoryCandidate) {
        source = "memory";
        const index = this.state.memoryEntries.findIndex((entry) => entry.memoryId === memoryCandidate.memoryId);
        if (index >= 0) {
          this.state.memoryEntries[index] = {
            ...this.state.memoryEntries[index],
            usageCount: Number(this.state.memoryEntries[index].usageCount || 0) + 1,
            lastUsedAt: nowIso()
          };
        }
      }

      appendAudit(this.state, {
        type: "field_filled",
        applicationId,
        field: step.fieldKey,
        source
      });
      appendEvent(this.state, {
        type: "field_filled",
        applicationId,
        field: step.fieldKey,
        source
      });

      context.stepIndex += 1;
      this.persistAndBroadcast();
      this.scheduleNext(applicationId, 250);
      return;
    }

    if (step.type === "hitl") {
      this.transitionApplicationById(applicationId, T.PAUSED_USER, {
        reason: step.reason || HITL_REASON.FREE_TEXT,
        checkpoint: `hitl:${step.id}`
      });
      this.setRuntimePatch({
        hitl: {
          applicationId,
          kind: "question",
          stepId: step.id,
          reason: step.reason || HITL_REASON.FREE_TEXT,
          question: step.question,
          constraints: step.constraints || {},
          tags: ["long-form", app.atsType.toLowerCase()]
        }
      });
      appendEvent(this.state, { type: "hitl_pause", applicationId, stepId: step.id });
      this.persistAndBroadcast();
      return;
    }

    if (step.type === "preview") {
      const previewEnabled = this.state.settings.previewBeforeSubmit !== false;
      if (previewEnabled) {
        const profile = this.getProfile(app.assignedProfileId);
        const preview = {
          applicationId,
          company: app.company,
          role: app.role,
          atsType: app.atsType,
          matchScore: app.matchScore,
          resume: profile?.resumeFilePath || "(not set)",
          portfolioLinks: profile?.portfolioLinks || [],
          compensation: computeCompensation(profile?.compensationLogic, { company: app.company }),
          longFormAnswers: context.answers,
          eeoValue: this.state.settings.eeoDefault
        };
        this.transitionApplicationById(applicationId, T.PAUSED_USER, {
          reason: "preview_required",
          checkpoint: "preview_pause"
        });
        this.setRuntimePatch({ previewGate: { applicationId, preview } });
        appendEvent(this.state, { type: "preview_gate", applicationId });
        this.persistAndBroadcast();
        return;
      }
      context.stepIndex += 1;
      this.persistAndBroadcast();
      this.scheduleNext(applicationId, 200);
      return;
    }

    if (step.type === "submit") {
      this.transitionApplicationById(applicationId, T.SUBMITTED_UNCONFIRMED, {
        reason: "submit_triggered",
        checkpoint: "submitted_unconfirmed"
      });

      const current = this.getApplication(applicationId);
      const withSubmission = {
        ...current,
        snapshots: {
          ...(current.snapshots || {}),
          submission: {
            submittedAt: nowIso(),
            adapterKey: context.adapterKey,
            answers: context.answers
          }
        },
        updatedAt: nowIso()
      };
      this.replaceApplication(withSubmission);

      appendAudit(this.state, {
        type: "submission_attempt",
        applicationId,
        adapterKey: context.adapterKey,
        matchScore: current.matchScore
      });

      incrementDailySubmission(this.state);
      appendEvent(this.state, { type: "submission_attempted", applicationId });
      this.persistAndBroadcast();

      this.scheduleConfirmation(applicationId);
      return;
    }

    this.completeRunAsSystemFailure(applicationId, `Unknown step type: ${step.type}`);
  }

  scheduleConfirmation(applicationId) {
    this.cancelTimer(applicationId);
    const timer = setTimeout(() => {
      const app = this.getApplication(applicationId);
      if (!app || app.state !== T.SUBMITTED_UNCONFIRMED) {
        return;
      }
      this.transitionApplicationById(applicationId, T.SUBMITTED_CONFIRMED, {
        reason: "confirmation_detected",
        checkpoint: "submitted_confirmed"
      });
      this.setRuntimePatch({
        activeApplicationId: null,
        hitl: null,
        previewGate: null
      });
      this.clearRun(applicationId);
      appendEvent(this.state, { type: "submission_confirmed", applicationId });
      this.persistAndBroadcast();
      this.emitAutomation({ type: "submission_confirmed", applicationId });
    }, 600);
    this.runTimers.set(applicationId, timer);
  }

  completeRunAsSystemFailure(applicationId, message) {
    this.transitionApplicationById(applicationId, T.FAILED_RECOVERABLE, {
      reason: "system_failure",
      checkpoint: "failed_recoverable"
    });
    this.setRuntimePatch({
      activeApplicationId: null,
      hitl: null,
      previewGate: null,
      lastError: message
    });
    this.clearRun(applicationId);
    appendEvent(this.state, { type: "execution_failed", applicationId, message });
    this.persistAndBroadcast();
  }

  failRun(applicationId, error) {
    const message = error instanceof Error ? error.message : String(error);
    this.completeRunAsSystemFailure(applicationId, message);
    this.emitAutomation({ type: "execution_error", applicationId, message });
  }

  refineAnswer(answerText, tonePreference) {
    const clean = String(answerText || "").trim();
    if (!clean) {
      return "";
    }
    if (tonePreference === "concise") {
      return clean.length > 300 ? `${clean.slice(0, 297)}...` : clean;
    }
    if (tonePreference === "executive") {
      return `${clean} I focus on measurable outcomes and cross-functional execution.`;
    }
    if (tonePreference === "technical") {
      return `${clean} I can also provide specific implementation details if helpful.`;
    }
    return clean;
  }
}
