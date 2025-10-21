import { app, BrowserWindow, ipcMain, dialog } from "electron";
import pkg from "electron-updater";
import path from "path";
import fs from "fs";
import os from "os";
import chokidar from "chokidar";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const { autoUpdater } = pkg;

// === Fester Root-Pfad wie gewünscht ===
const ROOT_DIR = "C:\\Users\\repolust\\Desktop\\repolust\\leoStunden";
const HISTORY_PATH = path.join(ROOT_DIR, "history");
const PSP_RE = /^psp_elements_(\d{2}_\d{3})$/i;

// === Fenster ===
let win;
function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 900,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      sandbox: false,
    },
  });
  win.removeMenu();
  win.loadFile(path.join(__dirname, "public", "index.html"));
}

// === Auto-Update ===
function setupAutoUpdate() {
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on("update-available", () =>
    win?.webContents.send("updater:status", "Update verfügbar - lade…")
  );
  autoUpdater.on("update-downloaded", () =>
    win?.webContents.send(
      "updater:status",
      "Update geladen - wird beim Beenden installiert."
    )
  );
  autoUpdater.on("error", (e) =>
    win?.webContents.send("updater:error", String(e))
  );

  // beim Start + alle 6h prüfen
  autoUpdater.checkForUpdatesAndNotify().catch(() => {});
  setInterval(
    () => autoUpdater.checkForUpdates().catch(() => {}),
    6 * 60 * 60 * 1000
  );
}

// === I/O Utilities ===
function ensureRoot() {
  if (!fs.existsSync(ROOT_DIR)) {
    fs.mkdirSync(ROOT_DIR, { recursive: true });
  }
  if (!fs.existsSync(HISTORY_PATH)) {
    fs.writeFileSync(HISTORY_PATH, "", "utf8");
  }
}
function listPSPFiles() {
  const out = {};
  const entries = fs.readdirSync(ROOT_DIR, { withFileTypes: true });
  for (const e of entries) {
    if (e.isFile()) {
      const m = e.name.match(PSP_RE);
      if (m) {
        out[m[1]] = path.join(ROOT_DIR, e.name); // id -> full path
      }
    }
  }
  return out;
}
function readFileSafe(p) {
  try {
    return fs.readFileSync(p, "utf8");
  } catch {
    return "";
  }
}
function writeFileSafe(p, content) {
  fs.writeFileSync(p, content, "utf8");
}

// === Watcher ===
let historyWatcher = null;
function watchHistory() {
  historyWatcher?.close();
  historyWatcher = chokidar.watch(HISTORY_PATH, { ignoreInitial: true });
  historyWatcher.on("change", () => {
    win?.webContents.send("fs:historyChanged");
  });
}

// === IPC API ===
ipcMain.handle("cfg:get", async () => ({
  root: ROOT_DIR,
  history: HISTORY_PATH,
  psp: Object.keys(listPSPFiles()), // ids
}));

ipcMain.handle("history:read", async () => {
  ensureRoot();
  return readFileSafe(HISTORY_PATH);
});

ipcMain.handle("history:write", async (_e, content) => {
  ensureRoot();
  writeFileSafe(HISTORY_PATH, content);
  return { ok: true };
});

ipcMain.handle("psp:list", async () => {
  return Object.keys(listPSPFiles()); // ids
});

ipcMain.handle("psp:read", async (_e, id) => {
  const files = listPSPFiles();
  const full = files[id];
  if (!full) return { error: "PSP Datei nicht gefunden: " + id };
  const txt = readFileSafe(full);
  return { id, txt };
});

ipcMain.handle("csv:save", async (_e, filename, content) => {
  try {
    ensureRoot();
    const full = path.join(ROOT_DIR, filename);
    writeFileSafe(full, content);
    return { ok: true, path: full };
  } catch (e) {
    return { error: String(e) };
  }
});

ipcMain.handle("updater:checkNow", async () => {
  try {
    await autoUpdater.checkForUpdatesAndNotify();
    return { ok: true };
  } catch (e) {
    return { error: String(e) };
  }
});

// === App Lifecycle ===
app.whenReady().then(() => {
  ensureRoot();
  createWindow();
  setupAutoUpdate();
  watchHistory();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});
app.on("window-all-closed", () => {
  historyWatcher?.close();
  if (process.platform !== "darwin") app.quit();
});
