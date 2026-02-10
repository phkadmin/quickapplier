const api = window.careerAgent;

let state = null;
let automationEvents = [];

const viewMeta = {
  queue: {
    title: "Application Queue",
    subtitle: "Automation is visible, interruptible, and overridable."
  },
  profiles: {
    title: "Profiles",
    subtitle: "Role-specific identity with resume, portfolio, bio, and compensation logic."
  },
  memory: {
    title: "Memory",
    subtitle: "Reusable answers with user-governed confidence and profile scope."
  },
  analytics: {
    title: "Analytics",
    subtitle: "Submission velocity, HITL load, and system reliability signals."
  },
  settings: {
    title: "Settings",
    subtitle: "No dark patterns. Transparent defaults and explicit controls."
  }
};

async function call(name, payload) {
  const result = await api.invoke(name, payload);
  if (!result.ok) {
    throw new Error(result.error || "Unexpected error");
  }
  return result.data;
}

function bindNavigation() {
  document.querySelectorAll(".nav-item").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".nav-item").forEach((item) => item.classList.remove("active"));
      button.classList.add("active");
      const view = button.dataset.view;
      document.querySelectorAll(".view").forEach((panel) => panel.classList.remove("active"));
      document.getElementById(`view-${view}`).classList.add("active");
      document.getElementById("viewTitle").textContent = viewMeta[view].title;
      document.getElementById("viewSubtitle").textContent = viewMeta[view].subtitle;
    });
  });
}

function formatDate(iso) {
  if (!iso) {
    return "-";
  }
  const d = new Date(iso);
  return d.toLocaleString();
}

function statePillClass(value) {
  if (value.includes("InProgress")) return "in-progress";
  if (value.includes("Paused")) return "paused";
  if (value.includes("Submitted")) return "submitted";
  return "";
}

function short(text, length = 120) {
  const s = String(text || "");
  if (s.length <= length) return s;
  return `${s.slice(0, length - 3)}...`;
}

function applyTheme(theme) {
  document.documentElement.style.colorScheme = theme === "system" ? "light dark" : theme;
}

function renderTopbar() {
  document.getElementById("planBadge").textContent = `Plan: ${String(state.plan || "pro").toUpperCase()}`;
  document.getElementById("dailyCapBadge").textContent = `Daily cap: ${state.derived.submittedToday}/${state.derived.dailyCap}`;
  document.getElementById("postHireToggle").checked = Boolean(state.postHireMode);
  applyTheme(state.settings.theme || "system");
}

function renderProfileSelect() {
  const select = document.getElementById("applicationProfileSelect");
  select.innerHTML = "";
  if (!state.profiles.length) {
    const option = document.createElement("option");
    option.textContent = "Create a profile first";
    option.value = "";
    select.append(option);
    select.disabled = true;
    return;
  }

  select.disabled = false;
  state.profiles.forEach((profile) => {
    const option = document.createElement("option");
    option.value = profile.profileId;
    option.textContent = profile.name;
    select.append(option);
  });
}

function renderQueue() {
  const list = document.getElementById("queueList");
  list.innerHTML = "";
  const apps = [...state.applications];

  if (!apps.length) {
    list.innerHTML = "<div class='event-row muted'>No applications queued yet.</div>";
    return;
  }

  apps.forEach((app, index) => {
    const row = document.createElement("article");
    row.className = "queue-row";
    row.innerHTML = `
      <div>
        <h4>${app.company} - ${app.role}</h4>
        <div class="meta">
          <span>${app.atsType}</span>
          <span>Profile: ${state.profiles.find((p) => p.profileId === app.assignedProfileId)?.name || "Unknown"}</span>
          <span>Match: ${app.matchScore || 0}%</span>
          <span class="state-pill ${statePillClass(app.state)}">${app.state}</span>
        </div>
        <div class="meta">
          <span>URL: ${short(app.jobUrl, 80)}</span>
          <span>Updated: ${formatDate(app.updatedAt)}</span>
        </div>
      </div>
      <div class="actions">
        <button class="btn secondary" data-action="open" data-id="${app.applicationId}">Open</button>
        ${app.state === "Queued" || app.state === "Failed_Recoverable" ? `<button class="btn primary" data-action="start" data-id="${app.applicationId}">Start</button>` : ""}
        ${app.state === "InProgress" ? `<button class="btn warn" data-action="pause" data-id="${app.applicationId}">Pause</button>` : ""}
        ${(app.state === "Paused_User" || app.state === "Paused_System") ? `<button class="btn primary" data-action="resume" data-id="${app.applicationId}">Resume</button>` : ""}
        ${(app.state !== "Submitted_Confirmed" && app.state !== "Abandoned") ? `<button class="btn secondary" data-action="abandon" data-id="${app.applicationId}">Abandon</button>` : ""}
        ${app.state === "Queued" ? `<button class="btn secondary" data-action="up" data-id="${app.applicationId}" data-index="${index}">Up</button>` : ""}
        ${app.state === "Queued" ? `<button class="btn secondary" data-action="down" data-id="${app.applicationId}" data-index="${index}">Down</button>` : ""}
        ${app.state === "Queued" || app.state === "Abandoned" || app.state === "Failed_Manual" ? `<button class="btn danger" data-action="remove" data-id="${app.applicationId}">Remove</button>` : ""}
      </div>
    `;
    list.append(row);
  });

  const activeId = state.runtime.activeApplicationId;
  const active = activeId ? state.applications.find((app) => app.applicationId === activeId) : null;
  const summary = document.getElementById("executionSummary");
  if (!active) {
    summary.className = "execution-summary muted";
    summary.textContent = "No active application.";
  } else {
    summary.className = "execution-summary";
    summary.textContent = `Running: ${active.company} - ${active.role} (${active.atsType})`;
  }
}

function renderProfiles() {
  const list = document.getElementById("profilesList");
  list.innerHTML = "";
  if (!state.profiles.length) {
    list.innerHTML = "<div class='event-row muted'>No profiles created.</div>";
    return;
  }

  state.profiles.forEach((profile) => {
    const card = document.createElement("div");
    card.className = "event-row";
    card.innerHTML = `
      <strong>${profile.name}</strong>
      <div class="meta">
        <span>Tone: ${profile.tonePreference}</span>
        <span>Portfolio links: ${(profile.portfolioLinks || []).length}</span>
        <span>Updated: ${formatDate(profile.updatedAt)}</span>
      </div>
      <div class="meta">
        <span>Resume: ${short(profile.resumeFilePath || "Not set", 60)}</span>
      </div>
      <button class="btn danger" data-profile-delete="${profile.profileId}">Delete</button>
    `;
    list.append(card);
  });
}

function renderMemory() {
  const list = document.getElementById("memoryList");
  list.innerHTML = "";
  if (!state.memoryEntries.length) {
    list.innerHTML = "<div class='event-row muted'>No saved answers yet.</div>";
    return;
  }

  state.memoryEntries.forEach((entry) => {
    const card = document.createElement("div");
    card.className = "event-row";
    card.innerHTML = `
      <strong>${short(entry.sourceQuestion, 90)}</strong>
      <div class="meta">
        <span>Confidence: ${entry.confidenceFlag}</span>
        <span>Usage: ${entry.usageCount}</span>
        <span>Last used: ${entry.lastUsedAt ? formatDate(entry.lastUsedAt) : "Never"}</span>
      </div>
      <div>${short(entry.answerText, 220)}</div>
      <button class="btn danger" data-memory-delete="${entry.memoryId}">Delete</button>
    `;
    list.append(card);
  });
}

function renderAnalytics() {
  const cards = document.getElementById("analyticsCards");
  const d = state.derived;
  cards.innerHTML = `
    <article class="metric-card"><div>Applications</div><div class="value">${d.totalApplications}</div></article>
    <article class="metric-card"><div>Submitted</div><div class="value">${d.totalSubmitted}</div></article>
    <article class="metric-card"><div>Time to first application</div><div class="value">${d.ttfaMinutes == null ? "-" : `${d.ttfaMinutes}m`}</div></article>
    <article class="metric-card"><div>HITL pauses</div><div class="value">${d.hitlCount}</div></article>
  `;

  const events = document.getElementById("eventsList");
  events.innerHTML = "";
  [...state.analytics.events].reverse().slice(0, 100).forEach((event) => {
    const row = document.createElement("div");
    row.className = "event-row";
    row.textContent = `${formatDate(event.at)} - ${event.type}`;
    events.append(row);
  });

  const audit = document.getElementById("auditList");
  audit.innerHTML = "";
  [...state.auditLog].reverse().slice(0, 100).forEach((item) => {
    const row = document.createElement("div");
    row.className = "event-row";
    row.textContent = `${formatDate(item.timestamp)} - ${item.type} (${item.applicationId || "n/a"})`;
    audit.append(row);
  });
}

function renderSettings() {
  const form = document.getElementById("settingsForm");
  form.elements.previewBeforeSubmit.checked = Boolean(state.settings.previewBeforeSubmit);
  form.elements.plan.value = state.plan;
  form.elements.theme.value = state.settings.theme || "system";
  form.elements.eeoDefault.value = state.settings.eeoDefault || "prefer_not_to_say";
  form.elements.dailyCapOverride.value = state.settings.dailyCapOverride || "";
}

function renderAutomationLog() {
  const log = document.getElementById("automationLog");
  log.innerHTML = "";
  automationEvents.slice(-50).reverse().forEach((entry) => {
    const row = document.createElement("div");
    row.className = "event-row";
    row.textContent = `${formatDate(entry.at)} - ${entry.message}`;
    log.append(row);
  });
}

function setBrowserToActive() {
  const webview = document.getElementById("atsBrowser");
  const active = state.runtime.activeApplicationId
    ? state.applications.find((app) => app.applicationId === state.runtime.activeApplicationId)
    : null;
  if (active && active.jobUrl && webview.getAttribute("src") !== active.jobUrl) {
    webview.setAttribute("src", active.jobUrl);
  }
}

function openModal(html) {
  document.getElementById("modalContent").innerHTML = html;
  document.getElementById("modalBackdrop").classList.remove("hidden");
}

function closeModal() {
  document.getElementById("modalBackdrop").classList.add("hidden");
  document.getElementById("modalContent").innerHTML = "";
}

function renderRuntimeModal() {
  const gate = state.runtime.previewGate;
  const hitl = state.runtime.hitl;

  if (gate) {
    const p = gate.preview;
    openModal(`
      <h3>Preview Before Submit</h3>
      <p class="muted">Nothing has been submitted yet. Review all values below.</p>
      <div class="preview-grid">
        <div class="event-row"><strong>Company/Role</strong><div>${p.company} - ${p.role}</div></div>
        <div class="event-row"><strong>ATS</strong><div>${p.atsType}</div></div>
        <div class="event-row"><strong>Match score</strong><div>${p.matchScore}%</div></div>
        <div class="event-row"><strong>Resume</strong><div>${short(p.resume, 120)}</div></div>
        <div class="event-row"><strong>Compensation</strong><div>${p.compensation}</div></div>
        <div class="event-row"><strong>EEO</strong><div>${p.eeoValue}</div></div>
      </div>
      <div class="event-row mt-lg">
        <strong>Long-form answers</strong>
        <pre>${JSON.stringify(p.longFormAnswers || {}, null, 2)}</pre>
      </div>
      <label class="mt-lg">
        Confirmation
        <input id="previewConfirmText" placeholder="I confirm this application reflects my intent." />
      </label>
      <div class="actions mt-lg">
        <button class="btn secondary" data-modal-action="close">Cancel</button>
        <button class="btn success" data-modal-action="confirm-preview" data-id="${gate.applicationId}">Confirm & Continue</button>
      </div>
    `);
    return;
  }

  if (hitl) {
    if (hitl.kind === "guardrail") {
      openModal(`
        <h3>Match Guardrail</h3>
        <p>This application scored <strong>${hitl.details.score}%</strong>, below the 40% warning threshold.</p>
        <div class="event-row">
          <strong>Reason codes</strong>
          <ul>${(hitl.details.reasons || []).map((reason) => `<li>${reason}</li>`).join("")}</ul>
        </div>
        <p class="muted">Continue only if this application still reflects your intent.</p>
        <div class="actions mt-lg">
          <button class="btn secondary" data-modal-action="close">Review Later</button>
          <button class="btn danger" data-modal-action="guardrail-cancel" data-id="${hitl.applicationId}">Abandon</button>
          <button class="btn primary" data-modal-action="guardrail-proceed" data-id="${hitl.applicationId}">Proceed Anyway</button>
        </div>
      `);
      return;
    }

    if (hitl.kind === "auth") {
      openModal(`
        <h3>Authentication Required</h3>
        <p>${hitl.question}</p>
        <p class="muted">No credentials are collected or stored by this app.</p>
        <div class="actions mt-lg">
          <button class="btn secondary" data-modal-action="close">Close</button>
          <button class="btn primary" data-modal-action="resume" data-id="${hitl.applicationId}">Resume</button>
        </div>
      `);
      return;
    }

    openModal(`
      <h3>Input Needed</h3>
      <p>${hitl.question}</p>
      ${hitl.constraints?.maxChars ? `<p class="muted">Max characters: ${hitl.constraints.maxChars}</p>` : ""}
      <label>
        Your answer
        <textarea id="hitlAnswer" rows="7"></textarea>
      </label>
      <label class="toggle-inline">
        <input type="checkbox" id="hitlSaveMemory" />
        <span>Save this answer to Memory</span>
      </label>
      <label>
        Confidence
        <select id="hitlConfidence">
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
          <option value="ask_every_time">Ask every time</option>
        </select>
      </label>
      <div class="actions mt-lg">
        <button class="btn secondary" data-modal-action="close">Cancel</button>
        <button class="btn primary" data-modal-action="submit-hitl" data-id="${hitl.applicationId}">Submit Response</button>
      </div>
    `);
    return;
  }

  closeModal();
}

function renderAll() {
  if (!state) return;
  renderTopbar();
  renderProfileSelect();
  renderQueue();
  renderProfiles();
  renderMemory();
  renderAnalytics();
  renderSettings();
  renderAutomationLog();
  setBrowserToActive();
  renderRuntimeModal();
}

function pushAutomation(message) {
  automationEvents.push({
    at: new Date().toISOString(),
    message
  });
  automationEvents = automationEvents.slice(-200);
  renderAutomationLog();
}

function bindForms() {
  document.getElementById("profileForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const fd = new FormData(event.target);
    const baseRaw = String(fd.get("baseExpectation") || "").trim();
    let baseExpectation = "open";
    if (baseRaw && baseRaw.toLowerCase() !== "open") {
      baseExpectation = Number(baseRaw);
    }

    try {
      await call("createProfile", {
        name: String(fd.get("name") || "").trim(),
        resumeFilePath: String(fd.get("resumeFilePath") || "").trim(),
        resumeText: String(fd.get("resumeText") || "").trim(),
        portfolioLinks: String(fd.get("portfolioLinks") || "").split(",").map((v) => v.trim()).filter(Boolean),
        bioText: String(fd.get("bioText") || "").trim(),
        tonePreference: String(fd.get("tonePreference") || "strategic"),
        compensationLogic: {
          baseExpectation,
          geoMultiplier: Number(fd.get("geoMultiplier") || 1),
          riskTolerance: Number(fd.get("riskTolerance") || 50)
        }
      });
      event.target.reset();
      document.getElementById("resumeFilePath").value = "";
    } catch (error) {
      alert(error.message);
    }
  });

  document.getElementById("applicationForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const fd = new FormData(event.target);
    try {
      await call("addApplication", {
        company: String(fd.get("company") || "").trim(),
        role: String(fd.get("role") || "").trim(),
        jobUrl: String(fd.get("jobUrl") || "").trim(),
        jobDescription: String(fd.get("jobDescription") || "").trim(),
        assignedProfileId: String(fd.get("assignedProfileId") || "")
      });
      event.target.reset();
    } catch (error) {
      alert(error.message);
    }
  });

  document.getElementById("memoryForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const fd = new FormData(event.target);
    try {
      await call("createMemory", {
        sourceQuestion: String(fd.get("sourceQuestion") || "").trim(),
        answerText: String(fd.get("answerText") || "").trim(),
        tags: String(fd.get("tags") || "").split(",").map((v) => v.trim()).filter(Boolean),
        confidenceFlag: String(fd.get("confidenceFlag") || "medium")
      });
      event.target.reset();
    } catch (error) {
      alert(error.message);
    }
  });

  document.getElementById("settingsForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const fd = new FormData(event.target);
    try {
      await call("setPlan", { plan: String(fd.get("plan") || "pro") });
      await call("updateSettings", {
        previewBeforeSubmit: fd.get("previewBeforeSubmit") === "on",
        theme: String(fd.get("theme") || "system"),
        eeoDefault: String(fd.get("eeoDefault") || "prefer_not_to_say"),
        dailyCapOverride: String(fd.get("dailyCapOverride") || "").trim() ? Number(fd.get("dailyCapOverride")) : null
      });
    } catch (error) {
      alert(error.message);
    }
  });

  document.getElementById("postHireToggle").addEventListener("change", async (event) => {
    try {
      await call("setPostHire", { value: event.target.checked });
    } catch (error) {
      alert(error.message);
    }
  });

  document.getElementById("resumePicker").addEventListener("click", async () => {
    try {
      const path = await call("openFileDialog", {});
      if (path) {
        document.getElementById("resumeFilePath").value = path;
      }
    } catch (error) {
      alert(error.message);
    }
  });
}

function bindDelegatedActions() {
  document.getElementById("queueList").addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const action = button.dataset.action;
    const id = button.dataset.id;

    try {
      if (action === "open") {
        const app = state.applications.find((item) => item.applicationId === id);
        if (app?.jobUrl) {
          document.getElementById("atsBrowser").setAttribute("src", app.jobUrl);
        }
        return;
      }
      if (action === "start") {
        await call("startApplication", { applicationId: id });
      }
      if (action === "pause") {
        await call("pauseApplication", { applicationId: id });
      }
      if (action === "resume") {
        await call("resumeApplication", { applicationId: id });
      }
      if (action === "abandon") {
        await call("abandonApplication", { applicationId: id });
      }
      if (action === "remove") {
        await call("removeApplication", { applicationId: id });
      }
      if (action === "up" || action === "down") {
        const queueOnly = state.applications.filter((app) => app.state === "Queued").map((app) => app.applicationId);
        const idx = queueOnly.indexOf(id);
        if (idx < 0) return;
        const swap = action === "up" ? idx - 1 : idx + 1;
        if (swap < 0 || swap >= queueOnly.length) return;
        [queueOnly[idx], queueOnly[swap]] = [queueOnly[swap], queueOnly[idx]];

        const orderedIds = [
          ...queueOnly,
          ...state.applications.filter((app) => app.state !== "Queued").map((app) => app.applicationId)
        ];
        await call("reorderApplications", { orderedIds });
      }
    } catch (error) {
      alert(error.message);
    }
  });

  document.getElementById("profilesList").addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-profile-delete]");
    if (!button) return;
    try {
      await call("deleteProfile", { profileId: button.dataset.profileDelete });
    } catch (error) {
      alert(error.message);
    }
  });

  document.getElementById("memoryList").addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-memory-delete]");
    if (!button) return;
    try {
      await call("deleteMemory", { memoryId: button.dataset.memoryDelete });
    } catch (error) {
      alert(error.message);
    }
  });

  document.getElementById("modalContent").addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-modal-action]");
    if (!button) return;
    const action = button.dataset.modalAction;
    const id = button.dataset.id;

    try {
      if (action === "close") {
        closeModal();
        return;
      }
      if (action === "guardrail-cancel") {
        await call("resolveGuardrail", { applicationId: id, proceed: false });
      }
      if (action === "guardrail-proceed") {
        await call("resolveGuardrail", { applicationId: id, proceed: true });
      }
      if (action === "submit-hitl") {
        const answerText = document.getElementById("hitlAnswer")?.value || "";
        const saveToMemory = document.getElementById("hitlSaveMemory")?.checked || false;
        const confidenceFlag = document.getElementById("hitlConfidence")?.value || "medium";
        await call("submitHitl", { applicationId: id, answerText, saveToMemory, confidenceFlag });
      }
      if (action === "confirm-preview") {
        const confirmationText = document.getElementById("previewConfirmText")?.value || "";
        await call("confirmPreview", { applicationId: id, confirmationText });
      }
      if (action === "resume") {
        await call("resumeApplication", { applicationId: id });
      }
    } catch (error) {
      alert(error.message);
    }
  });
}

async function initialize() {
  bindNavigation();
  bindForms();
  bindDelegatedActions();

  api.subscribe("stateUpdated", (snapshot) => {
    state = snapshot;
    renderAll();
  });

  api.subscribe("automationEvent", (event) => {
    if (event.type === "execution_tick") {
      const label = event.step?.label || event.label || "Automation step";
      pushAutomation(label);
      return;
    }
    if (event.type === "submission_confirmed") {
      pushAutomation("Submission confirmed.");
      return;
    }
    if (event.type === "paused_guardrail") {
      pushAutomation("Paused for match-score guardrail review.");
      return;
    }
    if (event.type === "execution_error") {
      pushAutomation(`Execution error: ${event.message}`);
      return;
    }
    pushAutomation(event.type);
  });

  state = await call("getState", {});
  renderAll();
}

initialize().catch((error) => {
  alert(error.message);
});
