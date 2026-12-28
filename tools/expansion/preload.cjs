const { ipcRenderer, contextBridge } = require("electron");
contextBridge.exposeInMainWorld("studioDesktop", {
  onSave: (f) => ipcRenderer.on("saved", (_, state) => f(state)),
  installGameContent: (files) => ipcRenderer.invoke("game:install", files),
  launchGame: () => ipcRenderer.invoke("game:launch"),
});
ipcRenderer.on("command", (_, action) => {
  const menu=document.querySelector("nav details.drop[open]");
  if(action==="Stop test"&&menu){menu.open=false;menu.querySelector("summary").focus();return;}
  const modal=document.querySelector("dialog[open]");
  if(modal){if(action==="Stop test")modal.close();return;}
  Array.from(document.querySelectorAll("#app header button,#app nav button,#play button"))
    .find(b=>b.dataset.command===action||b.textContent===action)?.click();
});
contextBridge.exposeInMainWorld("sceneControls", {
  request: (action, args) => ipcRenderer.invoke("live:request", action, args),
});
