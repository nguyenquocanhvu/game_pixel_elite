# Pixel World — Open World Edition

A browser-based pixel-art open-world game with a large explorable map, player combat, quests, NPCs, fishing, crafting, an inventory and hotbar, and an asset browser. It uses Canvas and vanilla JavaScript; no package installation is required.

## Run locally

Serve the repository from a local HTTP server, then open `index.html`. For example:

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
