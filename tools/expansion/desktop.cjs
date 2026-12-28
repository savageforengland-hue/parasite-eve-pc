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
  const { desktopCapturer, ipcMain } = require("electron");
  const request = require("./bridge.cjs").createBridge(
    path.join(app.getPath("home"), ".pe-studio-live"),
  );
  ipcMain.handle("game:launch", async (event) => {
    if (event.senderFrame !== win.webContents.mainFrame)
      throw Error("Unknown window");
    try {
      return await require("./game-launch.cjs").launchBundledGame(
        path.join(path.dirname(app.getPath("exe")), "Game"),
        app.getPath("home"),
      );
    } catch (e) {
      return { error: e.message };
    }
  });
  ipcMain.handle("game:install", async (event, files) => {
    if (event.senderFrame !== win.webContents.mainFrame)
      throw Error("Unknown window");
    try {
      const { response } = await dialog.showMessageBox(win, {
        type: "question",
        message: "Install this project’s game content?",
        detail:
          "Existing Studio-Content is saved as a backup inside the Game folder. In the game, enable All mods under F1 > Manage mods and restart if needed.",
        buttons: ["Cancel", "Install"],
        defaultId: 1,
        cancelId: 0,
      });
      if (response !== 1) return { cancelled: true };
      return await require("./native-install.cjs").installGameContent(
        path.join(path.dirname(app.getPath("exe")), "Game"),
        files,
      );
    } catch (e) {
      return { error: e.message };
    }
  });
  ipcMain.handle("live:request", async (event, action, args) => {
    if (event.senderFrame !== win.webContents.mainFrame)
      throw Error("Unknown window");
    try {
      return { lines: await request(action, args) };
    } catch (e) {
      return { error: e.message };
    }
  });
  ses.setDisplayMediaRequestHandler(async (req, done) => {
    try {
      if (!req.userGesture || req.frame !== win.webContents.mainFrame)
        return done({});
      let sources = await desktopCapturer.getSources({
        types: ["window"],
        thumbnailSize: { width: 0, height: 0 },
      });
      let games = sources.filter(
        (x) => /parasite[ _-]*eve/i.test(x.name) && x.name !== win.getTitle(),
      );
      if (!games.length) {
        await dialog.showMessageBox(win, {
          message: "Open the Parasite Eve game window first.",
          detail: "Keep the game visible in windowed mode.",
        });
        return done({});
      }
      let { response } = await dialog.showMessageBox(win, {
        message: "Choose the game window to show in Studio",
        detail:
          "Video stays on this computer. Disc scenes are loaded separately from your game copy.",
        buttons: ["Cancel", ...games.map((x) => x.name)],
        cancelId: 0,
        defaultId: 0,
      });
      done(response ? { video: games[response - 1] } : {});
    } catch {
      done({});
    }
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
          command("Recover draft…", "CmdOrCtrl+Shift+O", "Drafts"),
          command("Export project ZIP…", "CmdOrCtrl+Shift+E", "Export ZIP"),
          { type: "separator" },
          { role: "quit" },
        ],
      },
      { role: "editMenu" },
      {
        label: "View",
        submenu: [
          command("Find tools and rooms…", "CmdOrCtrl+K", "Find"),
          { type: "separator" },
          { role: "resetZoom" },
          { role: "zoomIn" },
          { role: "zoomOut" },
          { role: "togglefullscreen" },
        ],
      },
      {
        label: "Test",
        submenu: [
          command("Game content…", "CmdOrCtrl+Shift+G", "Game content"),
          command("Play campaign", "F5", "▶ Playtest"),
          command("Stop", "Escape", "Stop test"),
        ],
      },
    ]),
  );
  win.loadFile(path.join(__dirname, "ExpansionStudio.html"));
});
app.on("window-all-closed", () => app.quit());
