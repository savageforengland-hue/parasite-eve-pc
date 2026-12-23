const { ipcRenderer, contextBridge } = require("electron");
contextBridge.exposeInMainWorld("studioDesktop", {
  onSave: (f) => ipcRenderer.on("saved", (_, state) => f(state)),
});
ipcRenderer.on("command", (_, action) =>
  Array.from(document.querySelectorAll("button"))
    .find((b) => b.textContent === action)
    ?.click(),
);
