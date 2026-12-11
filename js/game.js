import { createWorld, drawWorld, isBlocked, isWater } from './worldmap.js';
import { drawPlayer } from './sprites.js';
import { createBots, drawBots, nearestBot, updateBots } from './bot.js';
import { createFishing, updateFishing, useFishing } from './fishing.js';
import { drawDungeon } from './dungeon.js';
import { createAudio } from './audio.js';
import { loadAssets } from './assets.js';
import { toggleAssetBrowser } from './asset_browser.js';

const canvas = document.querySelector('#game');
const ctx = canvas.getContext('2d');
const status = document.querySelector('#status');
if (!ctx || !status) throw new Error('Canvas or status element is unavailable.');
ctx.imageSmoothingEnabled = false;

const TILE = 32;
const world = createWorld();
const player = { x: 8 * TILE, y: 8 * TILE, speed: 150, direction: 'down', moving: false };
const bots = createBots();
const fishing = createFishing();
const audio = createAudio();
const keys = new Set();
const game = { world, player, bots, fishing, area: 'village', message: 'Explore the village!', messageUntil: 0, time: 0 };

function say(message, duration = 2600) {
  game.message = message;
  game.messageUntil = performance.now() + duration;
  status.textContent = message;
}

function movePlayer(dx, dy) {
  const nextX = player.x + dx;
  const nextY = player.y + dy;
  const radius = 9;
  if (!isBlocked(world, nextX + Math.sign(dx) * radius, player.y, game.area)) player.x = nextX;
  if (!isBlocked(world, player.x, nextY + Math.sign(dy) * radius, game.area)) player.y = nextY;
}

function interact() {
  const bot = nearestBot(player, bots);
  if (bot && Math.hypot(bot.x - player.x, bot.y - player.y) < TILE * 1.5) {
    say(`${bot.name}: ${bot.line}`);
    audio.play(660, 0.06);
  } else {
    say('No one is close enough to talk to.');
  }
}

function handleKey(key) {
  if (key === 'e') interact();
  if (key === 'f') {
    if (game.area !== 'village') return say('There is no water down here.');
    const nearWater = isWater(world, player.x, player.y) || [
      [TILE, 0], [-TILE, 0], [0, TILE], [0, -TILE]
    ].some(([dx, dy]) => isWater(world, player.x + dx, player.y + dy));
    if (!nearWater) return say('Find the lake before fishing.');
    const result = useFishing(fishing, performance.now());
    say(result.message);
    if (result.caught) audio.play(880, 0.12);
  }
  if (key === 'd') {
    game.area = game.area === 'village' ? 'dungeon' : 'village';
    game.fishing.active = false;
    say(game.area === 'dungeon' ? 'You entered the mossy dungeon.' : 'You returned to the village.');
  }
  if (key === 'b') toggleAssetBrowser();
  if (key === 'm') say(audio.toggle() ? 'Sound enabled.' : 'Sound muted.');
}

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  if (!keys.has(key)) handleKey(key);
  keys.add(key);
});
window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());

function update(dt, now) {
  let dx = 0;
  let dy = 0;
  if (keys.has('arrowleft') || keys.has('a')) dx -= 1;
  if (keys.has('arrowright') || keys.has('d') && game.area !== 'village') dx += 1;
  if (keys.has('arrowup') || keys.has('w')) dy -= 1;
  if (keys.has('arrowdown') || keys.has('s')) dy += 1;
  if (keys.has('d') && game.area === 'village') dx = 0;
  const magnitude = Math.hypot(dx, dy) || 1;
  player.moving = dx !== 0 || dy !== 0;
  if (player.moving) {
    if (Math.abs(dx) > Math.abs(dy)) player.direction = dx < 0 ? 'left' : 'right';
    else player.direction = dy < 0 ? 'up' : 'down';
    movePlayer(dx / magnitude * player.speed * dt, dy / magnitude * player.speed * dt);
  }
  if (game.area === 'village') updateBots(bots, dt, world);
  updateFishing(fishing, now);
  if (game.messageUntil < now) status.textContent = `Area: ${game.area} · ${Math.floor(player.x / TILE)}, ${Math.floor(player.y / TILE)}`;
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const camera = { x: player.x - canvas.width / 2, y: player.y - canvas.height / 2 };
  if (game.area === 'dungeon') drawDungeon(ctx, canvas, camera, game.time);
  else {
    drawWorld(ctx, canvas, world, camera, game.time);
    drawBots(ctx, bots, camera, game.time);
  }
  drawPlayer(ctx, canvas.width / 2, canvas.height / 2, player, game.time);
  if (fishing.active) {
    ctx.fillStyle = '#0f172acc';
    ctx.fillRect(canvas.width / 2 - 150, 18, 300, 46);
    ctx.fillStyle = '#fef3c7';
    ctx.font = '16px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(fishing.ready ? 'BITE! Press F to reel in!' : 'Waiting for a bite...', canvas.width / 2, 47);
  }
}

let previous = performance.now();
function frame(now) {
  const dt = Math.min((now - previous) / 1000, 0.05);
  previous = now;
  game.time = now / 1000;
  update(dt, now);
  render();
  requestAnimationFrame(frame);
}

loadAssets().catch((error) => console.error('Asset loading failed:', error));
say('Explore the village!');
requestAnimationFrame(frame);
