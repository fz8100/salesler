export {};

chrome.runtime.onInstalled.addListener((details) => {
  const manifest = chrome.runtime.getManifest();
  console.log(`Salesler extension v${manifest.version} installed (${details.reason})`);
});
