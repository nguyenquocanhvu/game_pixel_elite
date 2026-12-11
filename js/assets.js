export async function loadAssets() {
  const response = await fetch('./assets/asset_manifest.json');
  if (!response.ok) throw new Error(`Could not load asset manifest (${response.status}).`);
  const manifest = await response.json();
  if (!Array.isArray(manifest.assets)) throw new TypeError('Asset manifest must contain an assets array.');
  const loaded = new Map();
  await Promise.all(manifest.assets.map(async (asset) => {
    if (!asset.path || typeof asset.path !== 'string') throw new TypeError('Each asset needs a relative path.');
    const image = new Image();
    image.src = `./assets/${asset.path}`;
    await image.decode();
    loaded.set(asset.id ?? asset.path, image);
  }));
  return loaded;
}
