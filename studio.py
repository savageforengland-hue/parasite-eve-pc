"""Interactive launcher for the independent desktop toolchains."""
from pathlib import Path
import argparse
import os
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parent
COMP = ROOT / "companions"
ADDON = COMP / "resident-evil"
PLAY = COMP / "re-play"
LAYER = COMP / "layeredfs"
PROFILES = {
    "addons": (ROOT, ["-DPE_IMPORT_WORLD=ON", f"-DPE_TEST_ADDON_SOURCE={ADDON}"]),
    "re-play": (PLAY, ["-DPE_RE_PLAY=ON"]),
    "models": (ROOT, ["-DPE_IMPORT_WORLD=OFF", "-DPE_TEST_ADDON_SOURCE="]),
}
TOOLS = {
    "layeredfs": [sys.executable, LAYER / "tools/pe_layeredfs_tool.py"],
    "lighting": [sys.executable, ROOT / "tools/lighting-editor/serve.py"],
    "save": ["cargo", "run", "--manifest-path", ROOT / "save-editor/Cargo.toml", "--"],
    "replay": [sys.executable, ROOT / "tools/ex_pe_replay.py"],
    "language": [sys.executable, ROOT / "localization/check_translations.py"],
    "package": ["sh", ADDON / "build.sh"],
}

def run(*args):
    subprocess.run(args, cwd=ROOT, check=True)

def profile(name, action):
    src, flags = PROFILES[name]
    out = ROOT / "build/studio" / name
    if not (src / "third_party/psyz/psyz/CMakeLists.txt").is_file() or (
        name == "addons" and not (ADDON / "build.sh").exists()
    ):
        raise SystemExit("Run python studio.py setup first.")
    if action in ("launch", "live"):
        candidates = [out / prefix / exe for prefix in ("", "RelWithDebInfo")
                      for exe in ("parasite-eve-pc", "parasite-eve-pc.exe",
                                  "Parasite Eve.app/Contents/MacOS/Parasite Eve")]
        binary = next((p for p in candidates if p.is_file()), None)
        if not binary:
            raise SystemExit(f"Build {name} first.")
        home = ROOT / "studio-data" / name
        home.mkdir(parents=True, exist_ok=True)
        env = dict(os.environ, PE_CONFIG_HOME=str(home))
        if action == "live":
            live = Path.home() / ".pe-studio-live"
            live.mkdir(exist_ok=True, mode=0o700)
            env["PE_DEBUG_CONTROL"] = str(live)
        cache = home / "mods/layeredfs/override_cache.bin"
        if name == "addons" and cache.is_file():
            env["PE_STUDIO_CACHE"] = str(cache)
        subprocess.run([str(binary)], cwd=binary.parent, check=True,
                       env=env)
        return
    run("cmake", "-S", src, "-B", out, "-DPE_MODS=ON", "-DBUILD_TESTING=ON",
        "-DCMAKE_BUILD_TYPE=RelWithDebInfo", *flags)
    if action == "configure":
        return
    if action == "check" and name == "re-play":
        run("cmake", "--build", out, "--config", "RelWithDebInfo", "--target",
            "test-re-card", "test-re-config")
        run("ctest", "--test-dir", out, "-C", "RelWithDebInfo", "--output-on-failure",
            "--no-tests=error", "-R", "^mod-re-(card|config)$")
        return
    if action == "check" and name == "addons":
        run(*TOOLS["package"])
        reader = ROOT / "build/studio/reader"
        run("cmake", "-S", ADDON, "-B", reader)
        run("cmake", "--build", reader, "--config", "Release")
        run("ctest", "--test-dir", reader, "-C", "Release", "--output-on-failure")
        return
    if action == "build":
        run("cmake", "--build", out, "--config", "RelWithDebInfo", "--target", "parasite-eve-pc")
        return
    if name == "addons":
        run(*TOOLS["package"])
        prefix = "addon"
        cases = "import re1 re3 re3-enemy dc1 seq xa mdec rdt"
    elif name == "re-play":
        prefix = "re"
        cases = "battle crowd esp session route"
    else:
        raise SystemExit("Use build for the models profile.")
    tests = [f"mod-{prefix}-{case}" for case in cases.split()]
    run("cmake", "--build", out, "--config", "RelWithDebInfo", "--target",
        *["test-" + test for test in tests])
    run("ctest", "--test-dir", out, "-C", "RelWithDebInfo", "--output-on-failure",
        "--no-tests=error", "-R", "^(" + "|".join(tests) + ")$")

def main():
    choices = ["editor", "setup", *PROFILES, *TOOLS]
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("module", choices=choices)
    parser.add_argument("args", nargs=argparse.REMAINDER)
    argv = sys.argv[1:]
    if not argv:
        for i, label in enumerate(choices, 1):
            print(f"{i:2}  {label}")
        value = input("Choose a number or press Enter to exit > ").strip()
        if not value:
            return
        if value not in map(str, range(1, len(choices)+1)):
            parser.error("Unknown selection")
        argv = [choices[int(value)-1]]
        if argv[0] in PROFILES:
            argv.append(input("configure / build / launch / live / check / test [configure] > ") or "configure")
        elif argv[0] in ("layeredfs", "replay", "lighting", "language"):
            argv.append("--help")
    opts = parser.parse_args(argv)
    if opts.module == "editor":
        import webbrowser
        webbrowser.open((ROOT / "tools/expansion/ExpansionStudio.html").as_uri())
    elif opts.module == "setup":
        update = ["submodule", "update", "--init", "--depth", "1"]
        run("git", *update, "companions", "third_party/psyz")
        run("git", "-C", PLAY, *update, "third_party/psyz")
        for src in (ROOT, PLAY):
            run("git", "-C", src / "third_party/psyz", *update, "external/SDL")
    elif opts.module in PROFILES:
        if opts.args not in ([], ["configure"], ["build"], ["launch"], ["live"], ["check"], ["test"]):
            parser.error("Choose configure, build, launch, live, check or test")
        profile(opts.module, next(iter(opts.args), "configure"))
    else:
        if opts.module == "layeredfs":
            home = ROOT / "studio-data/addons"
            home.mkdir(parents=True, exist_ok=True)
            if opts.args and opts.args[0] in ("init-tree", "sync") and not any(
                a == "--root" or a.startswith("--root=") for a in opts.args
            ):
                opts.args.extend(["--root", str(home)])
            os.environ["PE_CONFIG_HOME"] = str(home)
        run(*TOOLS[opts.module], *opts.args)
        if opts.module == "package":
            target = ROOT / "studio-data/addons/mods"
            target.mkdir(parents=True, exist_ok=True)
            shutil.copy2(ADDON / "build/resident-evil.pemod", target)

if __name__ == "__main__":
    try:
        main()
    except (OSError, subprocess.CalledProcessError) as exc:
        sys.exit(str(exc))
