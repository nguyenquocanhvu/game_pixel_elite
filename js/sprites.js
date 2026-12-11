const COLORS = {
  grass: '#4f9b52', path: '#bd9a62', water: '#348fc2', flower: '#57a85b', tree: '#276343', house: '#c87955'
};

export function drawTile(ctx, type, x, y, size, time, tx, ty) {
  ctx.fillStyle = COLORS[type] ?? COLORS.grass;
  ctx.fillRect(Math.floor(x), Math.floor(y), size, size);
  if (type === 'water') {
    ctx.fillStyle = '#79d4e5';
    const wave = (Math.floor(time * 3 + tx + ty) % 4) * 6;
    ctx.fillRect(x + 5 + wave % 16, y + 9, 8, 2);
    ctx.fillRect(x + 17 - wave % 12, y + 23, 7, 2);
  } else if (type === 'tree') {
    ctx.fillStyle = '#184b39'; ctx.fillRect(x + 4, y + 4, 24, 21);
    ctx.fillStyle = '#347b4a'; ctx.fillRect(x + 8, y + 2, 16, 20);
    ctx.fillStyle = '#795438'; ctx.fillRect(x + 13, y + 22, 7, 10);
  } else if (type === 'flower') {
    ctx.fillStyle = '#f9d56e'; ctx.fillRect(x + 8, y + 10, 4, 4); ctx.fillRect(x + 22, y + 22, 4, 4);
    ctx.fillStyle = '#f38ba8'; ctx.fillRect(x + 7, y + 9, 2, 2); ctx.fillRect(x + 21, y + 21, 2, 2);
  } else if (type === 'house') {
    ctx.fillStyle = '#873f46'; ctx.fillRect(x + 3, y + 3, 26, 10);
    ctx.fillStyle = '#f4c38b'; ctx.fillRect(x + 6, y + 12, 20, 17);
    ctx.fillStyle = '#75452e'; ctx.fillRect(x + 14, y + 20, 5, 9);
  } else {
    ctx.fillStyle = type === 'path' ? '#d2b37b' : '#64ad58';
    const offset = (tx * 7 + ty * 11) % 17;
    ctx.fillRect(x + offset, y + 7, 2, 2);
    ctx.fillRect(x + (offset + 14) % 28, y + 22, 2, 2);
  }
}

export function drawPlayer(ctx, x, y, player, time) {
  const bob = player.moving ? Math.sin(time * 14) * 1.5 : 0;
  const px = Math.round(x - 8);
  const py = Math.round(y - 12 + bob);
  ctx.fillStyle = '#172033'; ctx.fillRect(px + 3, py + 19, 11, 5);
  ctx.fillStyle = '#e8b28a'; ctx.fillRect(px + 4, py + 2, 9, 9);
  ctx.fillStyle = '#4b2f3e'; ctx.fillRect(px + 3, py, 11, 4);
  ctx.fillStyle = '#4576d0'; ctx.fillRect(px + 2, py + 11, 13, 9);
  ctx.fillStyle = '#f2d45c'; ctx.fillRect(px + 7, py + 11, 3, 7);
  ctx.fillStyle = '#27324d'; ctx.fillRect(px + 3, py + 20, 4, 4); ctx.fillRect(px + 11, py + 20, 4, 4);
}

export function drawCharacter(ctx, x, y, color, time) {
  const bob = Math.sin(time * 3 + x) * 1;
  ctx.fillStyle = '#172033'; ctx.fillRect(x - 6, y + 8 + bob, 12, 4);
  ctx.fillStyle = '#e8b28a'; ctx.fillRect(x - 5, y - 8 + bob, 10, 9);
  ctx.fillStyle = color; ctx.fillRect(x - 7, y + 1 + bob, 14, 9);
  ctx.fillStyle = '#27324d'; ctx.fillRect(x - 5, y + 10 + bob, 4, 4); ctx.fillRect(x + 2, y + 10 + bob, 4, 4);
}
