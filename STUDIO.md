# Modular desktop workspace

Clone the branch with Git. A GitHub source ZIP omits the companion projects.

```sh
git clone --branch studio/modular https://github.com/savageforengland-hue/parasite-eve-pc.git
cd parasite-eve-pc
python studio.py setup
python studio.py
```

Use Python 3.9+, Git and the [port build prerequisites](README.md). The menu runs commands from the checkout. Setup downloads pinned sources. The first configure can download additional build dependencies. No AI service is involved.

## Choose a build

| Profile | What you get |
| --- | --- |
| addons | [Import add-ons #410](https://github.com/khasinski/parasite-eve-pc/pull/410), GLB import, built-in source readers and the room prototype |
| models | Same base with world import disabled |
| re-play | [RE-Play #283](https://github.com/khasinski/parasite-eve-pc/pull/283), including the experimental RE2 room runtime and its own PsyZ revision |

```sh
python studio.py re-play build
python studio.py re-play launch
```

Substitute another profile name to switch builds. Use F1 → Import with your own supported discs. Each build uses its own build/studio subdirectory and sets PE_CONFIG_HOME to studio-data under the profile name. Back up studio-data before deleting a checkout. The two upstream changes conflict in the host and import code. They run separately. A module compiled for one may be incompatible with the other.

## Companion tools

* Run `python studio.py package` with Zig, sh and Unix utilities to build the [RE and Dino Crisis reader](companions/resident-evil) and install it under studio-data/addons/mods. This replaces the previous resident-evil.pemod there. Check pe_mods.log after launching addons. The reader is experimental and overlaps built-in readers.
* Use `python studio.py layeredfs init-tree --bin "path/to/disc.bin" --disc 1` then `python studio.py layeredfs sync --disc 1`. Paths are relative to the checkout. Both default to studio-data/addons. The [LayeredFS](companions/layeredfs) tooling targets v0.12. Its native sector cache hook is not wired into this branch. See its README for virtual disc export and limitations.
* Run `python studio.py save` with Cargo for the save editor. Use `python studio.py lighting --help` for Lighting Lab, `python studio.py language --help` for translation checks and `python studio.py replay --help` for the separate battle replay harness. Lighting Lab has [additional requirements](tools/lighting-editor/README.md).
* Use `python studio.py addons check` for the add-on's synthetic host tests and `python studio.py re-play check` for card and settings tests. Replace check with test for the larger host suites. Both need the normal port build dependencies. Models supports configure, build and launch.

This branch coordinates existing tools. It does not yet implement a visual field, script, model or audio editor. No retail data is included. Review [upstream licensing](LICENSE.md) and each companion's terms before redistributing builds.
