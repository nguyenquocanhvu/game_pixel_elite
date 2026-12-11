# Pixel Elite

A small, dependency-free browser game starter built with Canvas and ES modules. The current build includes a procedurally drawn village, movement, NPC interactions, fishing, a dungeon scene, and a simple asset browser. Art is drawn in code until image assets are added.

## Run

Serve this directory with any static HTTP server (ES modules and `fetch` need an HTTP origin), then open `index.html`. For example:

```sh
python3 -m http.server 8000
```

Open <http://localhost:8000>.

## Controls

- **WASD / arrow keys**: move
- **E**: talk to the nearest villager
- **F**: fish when standing near water; press again when a bite is ready
- **Q**: enter or leave the dungeon
- **B**: open or close the asset catalog
- **M**: toggle sound

## Assets

Place image files in `assets/` and list their relative paths in `assets/asset_manifest.json`. The runtime uses generated pixel art by default, so the game remains playable when the manifest is empty.
