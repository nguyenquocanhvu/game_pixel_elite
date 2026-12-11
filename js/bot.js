import { drawCharacter } from './sprites.js';

export function createBots() {
  return [
    { name: 'Mira the fisher', line: 'The lake is full of silverfin today.', x: 17 * 32, y: 12 * 32, color: '#d785aa', homeX: 17 * 32, homeY: 12 * 32, phase: 0 },
    { name: 'Tomas the keeper', line: 'The old dungeon is quiet... for now.', x: 20 * 32, y: 10 * 32, color: '#d6a649', homeX: 20 * 32, homeY: 10 * 32, phase: 1 }
  ];
}

export function updateBots(bots, dt, world) {
  for (const bot of bots) {
    bot.phase += dt;
    bot.x = bot.homeX + Math.sin(bot.phase * 0.55) * 13;
    bot.y = bot.homeY + Math.cos(bot.phase * 0.7) * 7;
  }
}

export function drawBots(ctx, bots, camera, time) {
  for (const bot of bots) {
    const x = bot.x - camera.x;
    const y = bot.y - camera.y;
    drawCharacter(ctx, x, y, bot.color, time);
    ctx.font = '11px monospace'; ctx.textAlign = 'center';
    ctx.fillStyle = '#0f172acc'; ctx.fillRect(x - 44, y - 29, 88, 16);
    ctx.fillStyle = '#fff'; ctx.fillText(bot.name, x, y - 17);
  }
}

export function nearestBot(player, bots) {
  return bots.reduce((closest, bot) => Math.hypot(bot.x - player.x, bot.y - player.y) < Math.hypot(closest.x - player.x, closest.y - player.y) ? bot : closest, bots[0]);
}
