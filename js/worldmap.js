import { drawTile } from './sprites.js';

export const TILE_SIZE = 32;
const WIDTH = 48;
const HEIGHT = 36;

function randomAt(x, y) {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

export function createWorld() {
  const tiles = Array.from({ length: HEIGHT }, (_, y) => Array.from({ length: WIDTH }, (_, x) => {
    if (x === 0 || y === 0 || x === WIDTH - 1 || y === HEIGHT - 1) return 'tree';
    if (x >= 25 && x <= 30 && y >= 12 && y <= 18) return 'water';
    if ((x >= 8 && x <= 18 && y >= 7 && y <= 15) || (x >= 32 && x <= 39 && y >= 21 && y <= 28)) return 'path';
    if (randomAt(x, y) > 0.94) return 'flower';
    if (randomAt(x + 33, y - 11) > 0.94) return 'tree';
    return 'grass';
  }));
  for (let x = 9; x < 15; x++) tiles[10][x] = 'path';
  for (let y = 8; y < 15; y++) tiles[y][12] = 'path';
  tiles[9][12] = 'house';
  tiles[9][13] = 'house';
  return { tiles, width: WIDTH, height: HEIGHT };
}

export function tileAt(world, x, y) {
  const tx = Math.floor(x / TILE_SIZE);
  const ty = Math.floor(y / TILE_SIZE);
  return world.tiles[ty]?.[tx] ?? 'tree';
}

export function isWater(world, x, y) { return tileAt(world, x, y) === 'water'; }
export function isBlocked(world, x, y, area = 'village') {
  if (area === 'dungeon') return x < 0 || y < 0 || x > 800 || y > 520;
  return ['water', 'tree', 'house'].includes(tileAt(world, x, y));
}

export function drawWorld(ctx, canvas, world, camera, time) {
  const startX = Math.max(0, Math.floor(camera.x / TILE_SIZE));
  const startY = Math.max(0, Math.floor(camera.y / TILE_SIZE));
  const endX = Math.min(world.width, Math.ceil((camera.x + canvas.width) / TILE_SIZE) + 1);
  const endY = Math.min(world.height, Math.ceil((camera.y + canvas.height) / TILE_SIZE) + 1);
  for (let y = startY; y < endY; y++) {
    for (let x = startX; x < endX; x++) {
      drawTile(ctx, world.tiles[y][x], x * TILE_SIZE - camera.x, y * TILE_SIZE - camera.y, TILE_SIZE, time, x, y);
    }
  }
}
