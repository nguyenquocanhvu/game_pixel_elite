export function drawDungeon(ctx, canvas, camera, time) {
  ctx.fillStyle = '#202a35'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  const tile = 32;
  const offsetX = -((camera.x % tile) + tile) % tile;
  const offsetY = -((camera.y % tile) + tile) % tile;
  for (let y = -1; y < canvas.height / tile + 1; y++) {
    for (let x = -1; x < canvas.width / tile + 1; x++) {
      const px = offsetX + x * tile;
      const py = offsetY + y * tile;
      ctx.fillStyle = (x + y) % 2 ? '#3d4548' : '#343c40';
      ctx.fillRect(px, py, tile, tile);
      ctx.fillStyle = '#59605b';
      if ((x * 13 + y * 7) % 5 === 0) ctx.fillRect(px + 7, py + 8, 3, 3);
    }
  }
  ctx.fillStyle = '#d7c58a'; ctx.font = '18px monospace'; ctx.textAlign = 'center';
  ctx.fillText('MOSSY DUNGEON - press D to leave', canvas.width / 2, 42);
  ctx.fillStyle = '#82c77b';
  const glow = 0.35 + Math.sin(time * 2) * 0.12;
  ctx.globalAlpha = glow;
  ctx.beginPath(); ctx.arc(canvas.width / 2, canvas.height / 2 + 70, 38, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#e7d79d'; ctx.fillRect(canvas.width / 2 - 5, canvas.height / 2 + 60, 10, 20);
}
