async function updateBadge(enabled) {
  await chrome.action.setBadgeText({text: enabled ? 'ON' : 'OFF'});
  await chrome.action.setBadgeBackgroundColor({color: enabled ? '#16734a' : '#666666'});
  await chrome.action.setTitle({title: enabled ? 'Click Copy ON · 点击关闭' : 'Click Copy OFF · 点击开启'});
}

async function refreshBadge() {
  const {enabled = true} = await chrome.storage.local.get('enabled');
  await updateBadge(enabled);
}
chrome.runtime.onInstalled.addListener(refreshBadge);
chrome.runtime.onStartup.addListener(refreshBadge);
chrome.action.onClicked.addListener(async () => {
  const {enabled = true} = await chrome.storage.local.get('enabled');
  await chrome.storage.local.set({enabled: !enabled});
  await updateBadge(!enabled);
});

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.type !== 'fetchImage' || !sender.tab) return;
  (async () => {
    try {
      const url = new URL(message.url);
      if (!['https:', 'http:'].includes(url.protocol)) throw new Error('不支持的图片地址');
      const response = await fetch(url.href, {credentials: 'omit'});
      if (!response.ok) throw new Error('图片下载失败');
      const blob = await response.blob();
      if (blob.size > 25 * 1024 * 1024) throw new Error('图片超过 25 MB');
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = '';
      for (let i = 0; i < bytes.length; i += 8192) {
        binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
      }
      respond({ok: true, data: `data:${blob.type || 'application/octet-stream'};base64,${btoa(binary)}`});
    } catch (error) { respond({ok: false, error: error.message}); }
  })();
  return true;
});
