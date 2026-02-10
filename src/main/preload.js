import { contextBridge, ipcRenderer } from "electron";

const channels = {
  invoke: {
    getState: "state:get",
    createProfile: "profile:create",
    updateProfile: "profile:update",
    deleteProfile: "profile:delete",
    createMemory: "memory:create",
    updateMemory: "memory:update",
    deleteMemory: "memory:delete",
    addApplication: "application:add",
    extractApplication: "application:extract",
    removeApplication: "application:remove",
    reorderApplications: "application:reorder",
    startApplication: "application:start",
    pauseApplication: "application:pause",
    resumeApplication: "application:resume",
    abandonApplication: "application:abandon",
    resolveGuardrail: "guardrail:resolve",
    submitHitl: "hitl:submit",
    confirmPreview: "preview:confirm",
    updateSettings: "settings:update",
    setPlan: "plan:set",
    setPostHire: "posthire:set",
    openFileDialog: "dialog:open-file"
  },
  push: {
    stateUpdated: "state:updated",
    automationEvent: "automation:event"
  }
};

async function invoke(name, payload) {
  const channel = channels.invoke[name];
  if (!channel) {
    throw new Error(`Unknown IPC call: ${name}`);
  }
  return ipcRenderer.invoke(channel, payload);
}

function subscribe(channelName, callback) {
  const channel = channels.push[channelName];
  if (!channel) {
    throw new Error(`Unknown subscription channel: ${channelName}`);
  }

  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld("careerAgent", {
  invoke,
  subscribe
});
