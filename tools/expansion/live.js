// Both capture paths require an explicit window choice. Video never enters a draft until capture.
export function liveScene({
  left,
  mid,
  right,
  $,
  row,
  h,
  hint,
  btn,
  cleanup,
  tip,
  capture,
  card,
}) {
  let video,
    stream,
    closed = false,
    timer,
    polling = false,
    loading = false,
    activeMap,
    player;
  const bridge = window.sceneControls;
  h(left, "Game window");
  const start = btn(
    left,
    "Connect video",
    async () => {
      if (stream) return;
      try {
        const feed = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: 30, max: 60 } },
          audio: false,
        });
        if (closed) {
          feed.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = feed;
        video.srcObject = feed;
        feed.getVideoTracks()[0].onended = stop;
        await video.play();
        start.disabled = true;

        preview.hidden = true;
        video.hidden = false;
      } catch (e) {
        stop();
        tip(
          "Video unavailable. Choose a visible game window and allow screen recording.",
        );
      }
    },
    "primary",
  );
  function stop() {
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    video.srcObject = null;
    video.hidden = true;
    preview.hidden = false;
    start.disabled = false;
  }
  btn(left, "Disconnect video", stop);
  btn(left, "Open current map", () => capture(activeMap)).disabled = !bridge;
  hint(
    left,
    "Read the current room, then open its original camera views from your mounted game disc.",
  );
  h(left, "Game controls");
  hint(
    left,
    bridge
      ? "Run the port with Start-Live or python studio.py addons live. Load a save and enter free movement."
      : "Use the desktop app for position and room controls. Video works in supported browsers.",
  );
  const bar = row(mid);
  $("h2", bar, "Live scene", "grow");
  const indicator = $("i", bar, "Local only");
  video = $("video", mid);
  video.muted = true;
  video.playsInline = true;
  video.hidden = true;
  video.style.cssText =
    "width:100%;max-height:58vh;background:black;border-radius:10px";
  const preview = card(mid);
  preview.style.cssText =
    "align-content:center;justify-items:center;aspect-ratio:16/9;background:radial-gradient(ellipse at center,#203d42,#10171d);text-align:center;padding:32px";
  $("strong", preview, "Waiting for the game window");
  hint(
    preview,
    "Open the PC port in windowed mode, then choose Connect video.",
  );
  const status = hint(mid, "Video and game controls connect separately.");
  const actors = card(mid);
  function input(label, min, max, init) {
    let n = $("input", $("label", right, label));
    n.type = "number";
    n.min = min;
    n.max = max;
    n.value = init;
    return n;
  }
  h(right, "Running game");
  const map = input("Map number", 1, 437, 1);
  let jump = btn(right, "Change room", () => {
    if (
      confirm(
        "Transfer the running game to map " +
          map.value +
          "? Use a separate test save.",
      )
    )
      return request("warp", [map.valueAsNumber]);
  });
  h(right, "Player position");
  const x = input("X · raw 16.16", -2147483648, 2147483647, ""),
    z = input("Z · raw 16.16", -2147483648, 2147483647, ""),
    yaw = input("Facing · 0 to 4095", 0, 4095, 0);
  let copy = btn(right, "Use current position", () => {
    if (player) {
      x.value = player.x;
      z.value = player.z;
    }
  });
  let place = btn(
    right,
    "Move player",
    () =>
      request("place", [x.valueAsNumber, z.valueAsNumber, yaw.valueAsNumber]),
    "primary",
  );
  hint(
    right,
    "These controls change the current session. They do not rewrite room files. Use a test save.",
  );
  function lock() {
    jump.disabled = place.disabled = copy.disabled = true;
    player = null;
  }
  lock();
  async function request(action, args = []) {
    if (!bridge || loading || closed) return;
    loading = true;
    indicator.textContent = "Reading…";
    try {
      const { lines, error } = await bridge.request(action, args);
      if (closed) return;
      if (error) throw Error(error);
      if (lines.some((x) => x.startsWith("err")))
        throw Error(lines.join(" · "));
      if (action !== "inspect") {
        status.textContent = lines[0];
        lock();
        indicator.textContent = "Applied";
        return;
      }
      const info = lines[0],
        matches = [
          ...lines[1].matchAll(
            /(\d+):(\d+)\.(\d+)(\*?)@(-?\d+),(-?\d+),f[0-9A-F]+/g,
          ),
        ];
      activeMap = Number(info.match(/map=(\d+)/)?.[1]) || null;
      let free = info.includes("free=1");
      status.textContent = info.replace("ok room ", "");
      indicator.textContent = free ? "Free movement" : "Reading only";
      actors.replaceChildren();
      h(actors, "Scene actors · " + matches.length);
      lock();
      for (let [, idx, type, sub, isPlayer, px, pz] of matches) {
        let line = row(actors);
        line.style.marginBottom = "8px";
        $(
          "span",
          line,
          isPlayer ? "Player" : "Actor " + idx + " · " + type + "." + sub,
          "grow",
        );
        $("small", line, "X " + px + "   Z " + pz);
        if (isPlayer) player = { x: px, z: pz };
        else if (free)
          btn(line, "Move near", () => request("near", [Number(idx)]));
      }
      jump.disabled = !free;
      copy.disabled = !player;
      place.disabled = !free || !player;
    } catch (e) {
      status.textContent = e.message;
      indicator.textContent = "Disconnected";
      actors.replaceChildren();
      activeMap = null;
      lock();
      polling = false;
      auto.textContent = "Follow actors";
    } finally {
      loading = false;
    }
  }
  const read = btn(left, "Read current room", () => request("inspect"));
  const auto = btn(left, "Follow actors", () => {
    polling = !polling;
    auto.textContent = polling ? "Pause tracking" : "Follow actors";
    if (polling) request("inspect");
  });
  read.disabled = auto.disabled = !bridge;
  timer = setInterval(() => {
    if (polling && !loading) request("inspect");
  }, 1200);
  cleanup.push(() => {
    closed = true;
    clearInterval(timer);
    stop();
  });
}
