const { ipcRenderer, contextBridge } = require("electron");
contextBridge.exposeInMainWorld("studioDesktop", {
  onSave: (f) => ipcRenderer.on("saved", (_, state) => f(state)),
  installGameContent: (files) => ipcRenderer.invoke("game:install", files),
  launchGame: () => ipcRenderer.invoke("game:launch"),
});
ipcRenderer.on("command", (_, action) =>
  Array.from(document.querySelectorAll("button"))
    .find((b) => b.textContent === action)
    ?.click(),
);
contextBridge.exposeInMainWorld("sceneControls", {
  request: (action, args) => ipcRenderer.invoke("live:request", action, args),
});
