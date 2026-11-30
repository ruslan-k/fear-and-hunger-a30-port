# Fear & Hunger for Miyoo A30 (SpruceOS)

A working port of Fear & Hunger (RPG Maker MV, 1.4.1) for the Miyoo A30, running on a custom armhf build of [quixjs](https://github.com/lowlevel-1989/quixjs) 0.3.0.

## Status

| Subsystem | State |
|---|---|
| Launch from the SpruceOS ports menu | working |
| Full-screen rotated rendering | working |
| Controls (D-pad, face buttons, Start/Select) | working |
| Audio | working |
| Quit with a long press of the physical Menu button | working |
| Memory | runs within the A30's RAM, no OOM observed |

The runner reaches the title screen, starts a new game and runs the game at the configured 30 fps target.

## Performance

The A30's Mali-400 MP GPU is used for presentation and WebGL (no software rasterizer). Measured on the overclock profile (CPU 1.344 GHz, `performance` governor), from quixjs's own per-minute perf log:

| Internal resolution | FPS | Frames over 50 ms |
|---|---|---|
| 816x624 (upstream RPG Maker MV size) | 15.1 / 17.8 / 18.7 / 22.8 | 369 / 453 / 732 / 284 per minute |
| 640x480 (native A30 panel) | 27.0 / 29.5 | 12 / 12 per minute |

`[game] width/height = 640/480` sets the startup window, not the MV render resolution. Install `mods/` next to `port.toml`: the `a30-render-480p` startup script uses PIXI's backing scale to render into 627×480 on the 640×480 panel, keeping MV's 816×624 logical viewport. For stock rendering, remove both `a30-render-480p` from `[game] mods` and `js/a30-render-480p.js` from `[scripts] includes`, then restart. If `quixjs-settings.toml` has a saved mod list it overrides `[game] mods`.

`[engine] js_memory` is set to 96 MB. It is a JavaScriptCore GC-policy hint (`JSC_forceRAMSize`), not a hard RSS cap. In a controlled 184-second A/B on the overclock profile, 96 MB reduced peak swap from 151 MB to 67 MB, swap-out from ~203 MiB to ~80 MiB and D-state samples from 29 to 18 out of 90, without a reproducible FPS regression. The old value is kept as `port.toml.bak-js128` on the device.

## Repository contents

- `runtime/quixjs.armhf` — prebuilt armhf runner (glibc 2.23, armv7, static JavaScriptCore). MD5: `2051213716ec3d764cd92bd684d29380`. This is the exact binary used on the device.
- `launcher/Fear and Hunger.sh` — launcher, installed into `A30PORTS/`.
- `launcher/gamecontrollerdb.txt` — SDL controller mapping for the A30 pad.
- `port/port.toml` — quixjs game configuration with the A30 install path and 640×480 window.
- `mods/a30-render-480p/` — startup script for the 627×480 render buffer.
- `patches/quixjs-a30.patch` — two source changes: full-screen rotated presentation with `QUIX_ROT`, direct reading of the A30's physical buttons from `/dev/input/event3`, and a glibc 2.23 fallback for JavaScriptCore.
- `build/build_quixjs_a30.sh` — reproducible armhf cross-build script.
- `fonts/DejaVuSans-Bold.ttf` — font for the launcher menu.
- `LICENSE` — GPL-3.0, inherited from quixjs.

## Installation

1. Copy `launcher/Fear and Hunger.sh` to `/mnt/SDCARD/Roms/A30PORTS/` and make it executable (`chmod +x`).
2. Create `/mnt/SDCARD/Roms/A30PORTS/fearandhunger/`.
3. Copy `runtime/quixjs.armhf`, `port/port.toml`, `mods/`, `launcher/gamecontrollerdb.txt` and `fonts/DejaVuSans-Bold.ttf` into that directory. Make the runner executable (`chmod +x quixjs.armhf`).
4. Put the game files in `/mnt/SDCARD/Roms/A30PORTS/fearandhunger/gamedata/www/` — the `www/` folder from Fear & Hunger 1.4.1 for Windows (DRM-free from itch.io). `Game.exe` and `.dll` files are not needed.
5. Start the port from the SpruceOS ports menu.

The runner reads its settings from `port.toml` next to it and writes `log.txt` in the same directory.

## Controls

D-pad moves the cursor and the player; A confirms, B and X cancel; Y sends the `C` key used by the game's menu; Start sends Enter; Select sends Escape. Hold the physical Menu button for about one second to exit cleanly to SpruceOS.

The A30's physical buttons are keyboard events on `/dev/input/event3`; they are not carried by the virtual SDL gamepad. The patch reads that device directly and feeds the events to quixjs, which is why no helper such as gptokeyb is needed (the firmware only ships an aarch64 build of it).

## Build

The prebuilt runner is built from quixjs 0.3.0 with `build/build_quixjs_a30.sh`. Run it in an amd64 Debian/Ubuntu container with network access. It downloads the public A30 buildroot toolchain (glibc 2.23), builds JavaScriptCore/ICU/libc++ against that sysroot, applies `patches/quixjs-a30.patch`, and cross-compiles the runner with clang. The stock armhf cross toolchains link against a newer glibc and the resulting binary will not start on the A30.

QuixJS is GPL-3.0; JavaScriptCore, ICU, tomlc17, stb_vorbis, nestegg and PixiJS keep their own licenses (see upstream `runtime/thirdparty` and the release licenses).

## Experimental A30 low-memory build

The `a30-low-memory` changes target the existing 0.3.0 engine and preserve game
assets, 640x480, controls, audio, saves and the JSC 96 MiB policy. The checked-in
ARM executable is still the previous device-tested baseline, **not** a rebuilt
low-memory executable. Build a candidate before evaluating the changes.

- Fall back to a conservative estimate from MemFree and part of clean caches
  on old kernels without MemAvailable; never add SwapCached to free RAM.
- Reclaim redundant CPU copies of uploaded images under pressure, down to
  32 KiB each (previously 128 KiB); keep 2D and non-reloadable Blob images.
- Limit the background worker's completed queue to two results, reducing
  transient decoded-asset accumulation while the main thread is busy.
- Skip redundant SDL RGBA conversion when the decoded format and modifiers
  already match. Preserve color-keyed and converted image paths.
- Explicit 112 MiB low-memory threshold, with the existing 96 MiB JSC hint;
  upstream full-GC backoff remains unchanged.

Build in the same amd64 Debian/Ubuntu environment as above:

```sh
QUIXJS_OUT="$PWD/runtime/quixjs.lowmem.armhf" JOBS=8 bash build/build_quixjs_a30.sh
```

The build runs host-side parser fixture tests after applying both patches.
Copy the candidate next to the old executable, along with the updated launcher
and port.toml. Do not overwrite the original executable until testing passes.
From an A30 shell (in the fearandhunger folder):

```sh
QUIXJS_BIN=./quixjs.lowmem.armhf QUIXJS_LOG=lowmem.log sh "../Fear and Hunger.sh"
```

For a baseline use `QUIXJS_BIN=./quixjs.armhf QUIXJS_LOG=baseline.log` with the
same launcher. Test the same save, map route, battle and menu transitions for
at least five minutes, with the same governor and swap setup. Compare VmRSS,
VmHWM, VmSwap, pswpin/pswpout deltas, frame times and the `[memory]` lines.
Check for missing textures, increased re-decodes, long GC pauses and save/load
regressions. The 112 MiB threshold is a tuning starting point, not a hard
memory limit. No measured savings or FPS claim is made before device testing.

To collect memory statistics during each run, copy `tests/sample_memory.sh`
to the device and run it in a second shell with the runner's actual PID:

```sh
sh sample_memory.sh PID 1 > lowmem.tsv
```

The sampler exits with the process, does not change swap or drop caches, and
reports missing kernel fields as NA. Compare the peak VmHWM and VmSwap, plus
last-minus-first pswpin/pswpout (system-wide page counts) with the baseline.
For further A/B experiments only, try `JSC_forceRAMSize=83886080` (80 MiB) or
`JSC_forceRAMSize=67108864` (64 MiB) before the launcher. Do not make either the
default without checking GC pauses and FPS: the existing 96 MiB setting has
better device evidence. The build defaults to writing `runtime/quixjs.lowmem.armhf`
so it cannot accidentally overwrite the baseline.

### Phase 2: asset memory

Backports inspired by [QuixJS 0.7.0](https://github.com/lowlevel-1989/quixjs/tree/18edfd3fc737c8551da02466bf42866c7ccaf819) and [PMJS](https://github.com/bbbreaddd/pmjs/tree/43846e84e16e4d2cc0781d30a90beb8b21045249). The ImageCache hook is independently implemented.

Default candidate: `eager_image_release = true` releases reloadable CPU copies after GPU upload, retaining Canvas2D sources and non-reloadable Blobs. ImageCache is capped at 4 million pixels (~15.3 MiB RGBA equivalent, not all texture RAM), rechecked after loading and trimmed after 60 seconds idle; pending/reserved entries and scene-owned Bitmaps are not explicitly destroyed. Clearing an image source also invalidates pending decoding jobs.

The experimental `mods/a30-tile-atlases/` script drops one unused 2048×2048 RGBA tile atlas (16 MiB of texture allocations) for stock Fear & Hunger 1.4.1. All 60 stock tilesets fit in three atlases; keep the stock four-atlas setup for custom packs with more than twelve sheets per tileset. To roll back, remove `a30-tile-atlases` from `[game] mods` and `js/a30-tile-atlases.js` from `[scripts] includes` and restart. Run `node tests/test_tile_atlases.cjs /path/to/www` with the original game files. This lowers the graphics memory budget; it does not disable system swap. Compare `VmSwap` and swap I/O over the same route from a fresh launch.

Opt-in `lazy_images = true` reads ordinary PNG headers before first-use decoding, excluding encrypted files and Blobs. This partial backport decodes synchronously at first use, can cause stalls and delays detecting corrupt PNGs, so is off by default. Disable eager release and comment out the ImageCache hook separately for A/B testing. Original assets remain unchanged. Host test: `node tests/test_asset_hooks.cjs`. ARM rebuild and device validation remain necessary; the checked-in baseline binary is untouched.

### Phase 3: optional RPG Maker MV backports

Adapted the 0.7.0 source to the 0.3.0 hook API: indexed pathfinding (local tile index and source checks), updated pure parallel-event interpreter, unnecessary map-to-map screenshot suppression, and a 50% TerraxLighting mask. Original upstream comments and attribution retained. All are OFF by default in port.toml, since these can affect gameplay/plugin behavior, transitions or lighting. Enable separately and compare the same route and save. For the Terrax experiment replace the existing createLightmask hook rather than creating a duplicate TOML key. The mask uses about one quarter of the original pixel storage; this does not imply a 75% reduction in total RAM. No ASTC, palette shaders, asset downscaling or Node/V8 port in this phase; those need separate GLES2 compatibility work. No on-device measurements yet.
