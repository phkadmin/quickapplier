import { ipcMain, dialog } from "electron";

function guard(handler) {
  return async (_event, payload) => {
    try {
      return { ok: true, data: await handler(payload) };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  };
}

export function registerIpc(controller) {
  ipcMain.handle("state:get", guard(() => controller.getSnapshot()));

  ipcMain.handle("profile:create", guard((payload) => controller.createProfile(payload)));
  ipcMain.handle("profile:update", guard(({ profileId, updates }) => controller.updateProfile(profileId, updates)));
  ipcMain.handle("profile:delete", guard(({ profileId }) => controller.deleteProfile(profileId)));

  ipcMain.handle("memory:create", guard((payload) => controller.addMemoryEntry(payload)));
  ipcMain.handle("memory:update", guard(({ memoryId, updates }) => controller.updateMemoryEntry(memoryId, updates)));
  ipcMain.handle("memory:delete", guard(({ memoryId }) => controller.deleteMemoryEntry(memoryId)));

  ipcMain.handle("application:add", guard((payload) => controller.addApplication(payload)));
  ipcMain.handle("application:extract", guard((payload) => controller.extractApplicationMetadata(payload)));
  ipcMain.handle("application:remove", guard(({ applicationId }) => controller.removeApplication(applicationId)));
  ipcMain.handle("application:reorder", guard(({ orderedIds }) => controller.reorderQueue(orderedIds)));
  ipcMain.handle("application:start", guard(({ applicationId }) => controller.startApplication(applicationId)));
  ipcMain.handle("application:pause", guard(({ applicationId }) => controller.pauseApplication(applicationId)));
  ipcMain.handle("application:resume", guard(({ applicationId }) => controller.resumeApplication(applicationId)));
  ipcMain.handle("application:abandon", guard(({ applicationId }) => controller.abandonApplication(applicationId)));

  ipcMain.handle("guardrail:resolve", guard(({ applicationId, proceed }) => controller.resolveGuardrail(applicationId, proceed)));
  ipcMain.handle("hitl:submit", guard((payload) => controller.submitHitlResponse(payload)));
  ipcMain.handle("preview:confirm", guard(({ applicationId, confirmationText }) => controller.confirmPreview(applicationId, confirmationText)));

  ipcMain.handle("settings:update", guard((payload) => controller.setSettings(payload)));
  ipcMain.handle("plan:set", guard(({ plan }) => controller.setPlan(plan)));
  ipcMain.handle("posthire:set", guard(({ value }) => controller.markOfferAccepted(value)));

  ipcMain.handle("dialog:open-file", guard(async () => {
    const result = await dialog.showOpenDialog({
      properties: ["openFile"],
      filters: [
        { name: "Documents", extensions: ["pdf", "doc", "docx", "txt"] },
        { name: "All Files", extensions: ["*"] }
      ]
    });
    if (result.canceled || !result.filePaths.length) {
      return null;
    }
    return result.filePaths[0];
  }));
}
