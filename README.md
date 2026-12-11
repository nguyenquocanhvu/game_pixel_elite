# Pixel World — 2.5D Open World Edition

Pixel World is a browser-based 2.5D pixel-art adventure. Its isometric-style world and animated 2D sprites create a sense of depth while the game runs in the browser using Canvas and vanilla JavaScript.

Explore a large world, gather resources, farm, fish, craft, complete quests, and meet NPCs. The game also includes combat, dungeons, an inventory and hotbar, companion bots, and an in-game asset browser.

## Run locally

No build step or package installation is required. Serve the repository from a local HTTP server, then open `index.html`. For example:

```sh
python3 -m http.server 8000
```

Visit <http://localhost:8000>.

## Controls

- **WASD**: move
- **E / Space**: act or interact
- **K**: attack
- **R**: aim
- **1–8**: select hotbar slot
- **I**: open bag
- **Q**: show quests
- **B**: open bots
- **Esc**: menu

Touch controls are also available on mobile.

## Assets

Image assets and atlas metadata are in `assets/`. Their indexes are `assets/asset_manifest.json` and `assets/atlas_manifest.json`; asset browser and loading code are in `js/assets.js` and `js/asset_browser.js`.

## Atlas measurement

The atlas inventory tool measures exact non-transparent frame bounds, checks source dimensions, frame counts, and packed-atlas overlaps, and regenerates the runtime frame-crop manifest:

```sh
python3 -m pip install -r tools/requirements.txt
python3 tools/measure_atlas.py
```

The generated report is written to `reports/atlas_measurements.json`, runtime crops to `assets/atlas_frame_crops.js`, and measured trim/pivot metadata to `assets/entity_sprite_metadata.json`.

Open `tools/sprite-auditor.html` in a browser to audit all source sprite sheets and packed atlas images with Canvas 2D. When hosted, use **Audit project assets**; with `file://`, load `assets/entity_sprite_metadata.json` and select the `assets/` folder. The browser utility exports refreshed frame metadata and a source-image audit report.
