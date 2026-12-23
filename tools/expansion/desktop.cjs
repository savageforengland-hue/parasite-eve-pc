const { app, BrowserWindow, Menu, dialog, session } = require("electron");
const path = require("node:path");
app.setName("Expansion Studio");
app.whenReady().then(() => {
  const ses = session.defaultSession;
  ses.webRequest.onBeforeRequest(
    { urls: ["http://*/*", "https://*/*", "ws://*/*", "wss://*/*"] },
    (_, done) => done({ cancel: true }),
  );
  ses.setPermissionRequestHandler((_, __, done) => done(false));
  const win = new BrowserWindow({
    width: 1400,
    height: 940,
    minWidth: 840,
    minHeight: 640,
    backgroundColor: "#101418",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      sandbox: true,
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (event) => event.preventDefault());
  win.webContents.on("will-prevent-unload", (event) => {
    if (
      dialog.showMessageBoxSync(win, {
        type: "question",
        message: "Discard unsaved project changes?",
        buttons: ["Keep editing", "Discard"],
        cancelId: 0,
      }) === 1
    )
      event.preventDefault();
  });
  ses.on("will-download", (_, item) => {
    const filename = item.getFilename();
    item.setSaveDialogOptions({
      title: "Save to this computer",
      defaultPath: path.join(app.getPath("documents"), path.basename(filename)),
      filters: [
        { name: "Studio file", extensions: [path.extname(filename).slice(1)] },
      ],
    });
    item.on("done", (_, state) => win.webContents.send("saved", state));
  });
  const command = (label, accelerator, action) => ({
    label,
    accelerator,
    click: () => win.webContents.send("command", action),
  });
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: "Project",
        submenu: [
          command("New", "CmdOrCtrl+N", "New"),
          command("Open…", "CmdOrCtrl+O", "Open"),
          command("Save as…", "CmdOrCtrl+S", "Save"),
          command("Export ZIP…", "CmdOrCtrl+Shift+E", "Export ZIP"),
          { type: "separator" },
          { role: "quit" },
        ],
      },
      { role: "editMenu" },
      {
        label: "View",
        submenu: [
          { role: "resetZoom" },
          { role: "zoomIn" },
          { role: "zoomOut" },
          { role: "togglefullscreen" },
        ],
      },
      {
        label: "Test",
        submenu: [
          command("Play campaign", "F5", "▶ Playtest"),
          command("Stop", "Escape", "Stop test"),
        ],
      },
    ]),
  );
  win.loadFile(path.join(__dirname, "ExpansionStudio.html"));
});
app.on("window-all-closed", () => app.quit());
