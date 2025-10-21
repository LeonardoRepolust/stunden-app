import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("api", {
  getConfig: () => ipcRenderer.invoke("cfg:get"),
  readHistory: () => ipcRenderer.invoke("history:read"),
  writeHistory: (content) => ipcRenderer.invoke("history:write", content),
  listPSP: () => ipcRenderer.invoke("psp:list"),
  readPSP: (id) => ipcRenderer.invoke("psp:read", id),
  saveCSV: (filename, content) =>
    ipcRenderer.invoke("csv:save", filename, content),
  onHistoryChanged: (cb) => ipcRenderer.on("fs:historyChanged", cb),
  checkUpdates: () => ipcRenderer.invoke("updater:checkNow"),
  onUpdaterStatus: (cb) =>
    ipcRenderer.on("updater:status", (_e, msg) => cb(msg)),
  onUpdaterError: (cb) => ipcRenderer.on("updater:error", (_e, err) => cb(err)),
});
``;
