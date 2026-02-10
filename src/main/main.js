import path from "node:path";
import { app, BrowserWindow } from "electron";
import { fileURLToPath } from "node:url";
import { registerIpc } from "./ipc.js";
import { LocalEncryptedStore } from "../core/services/storage.js";
import { AppController } from "../core/appController.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let mainWindow;
let controller;

function createMainWindow() {
  const devServerUrl = process.env.VITE_DEV_SERVER_URL;

  mainWindow = new BrowserWindow({
    width: 1500,
    height: 980,
    minWidth: 1200,
    minHeight: 760,
    title: "Career Application Agent",
    backgroundColor: "#0f1114",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: true,
      preload: path.join(__dirname, "preload.js")
    }
  });

  if (devServerUrl) {
    mainWindow.loadURL(devServerUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, "../renderer-react/dist/index.html"));
  }

  mainWindow.webContents.once("did-finish-load", () => {
    mainWindow.webContents.send("state:updated", controller.getSnapshot());
  });

  controller.subscribe((snapshot) => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      return;
    }
    mainWindow.webContents.send("state:updated", snapshot);
  });

  controller.onAutomation((event) => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      return;
    }
    mainWindow.webContents.send("automation:event", event);
  });
}

app.whenReady().then(() => {
  const baseDir = path.join(app.getPath("userData"), "career-application-agent");
  const store = new LocalEncryptedStore(baseDir);
  controller = new AppController(store);
  registerIpc(controller);
  createMainWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
