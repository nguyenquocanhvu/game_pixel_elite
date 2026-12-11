import { assetCatalog } from './asset_catalog.js';

const browser = document.querySelector('#asset-browser');
if (!browser) throw new Error('Asset browser element is missing.');

browser.innerHTML = `<h2>Asset catalog</h2><p>Drop artwork into the matching <code>assets/</code> folder and register it in the manifests.</p><ul>${assetCatalog.map((asset) => `<li><strong>${asset.name}</strong> <code>${asset.category}/</code><br>${asset.description}</li>`).join('')}</ul><p>Press <kbd>B</kbd> to close.</p>`;

export function toggleAssetBrowser() {
  browser.classList.toggle('visible');
}
