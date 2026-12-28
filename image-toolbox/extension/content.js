let enabled = true;
chrome.storage.local.get({enabled: true}).then(value => { enabled = value.enabled; });
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.enabled) enabled = changes.enabled.newValue ?? true;
});

let notice;
let timer;
function notify(message, success) {
  if (!notice) {
    notice = document.createElement('div');
    notice.setAttribute('role', 'status');
    Object.assign(notice.style, {position: 'fixed', bottom: '24px', right: '24px', zIndex: '2147483647', padding: '10px 16px', borderRadius: '10px', color: '#fff', font: '14px/1.5 system-ui, sans-serif', boxShadow: '0 3px 14px #0003', pointerEvents: 'none'});
    document.documentElement.appendChild(notice);
  }
  notice.textContent = message;
  notice.style.background = success ? '#16734a' : '#9b3131';
  notice.style.display = 'block';
  clearTimeout(timer);
  timer = setTimeout(() => { notice.style.display = 'none'; }, 2400);
}

async function imageAsPng(img) {
  const url = img.currentSrc || img.src;
  let blob;
  // A canvas can read already loaded same-origin images without another request.
  try {
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    if (!canvas.width || !canvas.height) throw new Error('图片尚未加载');
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    blob = await new Promise((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('转换失败')), 'image/png'));
    return blob;
  } catch (_) { /* Cross-origin images need the extension's fetch. */ }
  const response = await chrome.runtime.sendMessage({type: 'fetchImage', url});
  if (!response?.ok) throw new Error(response?.error || '无法读取图片');
  blob = await (await fetch(response.data)).blob();
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext('2d').drawImage(bitmap, 0, 0);
    return await new Promise((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('转换失败')), 'image/png'));
  } finally { bitmap.close(); }
}

function targetImage(event) {
  if (!enabled || !event.isTrusted || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return null;
  const img = event.composedPath().find(node => node instanceof HTMLImageElement);
  if (!img || !(img.currentSrc || img.src) || img.naturalWidth < 2) return null;
  if (event.composedPath().some(node => node instanceof HTMLElement && (node.isContentEditable || /^(INPUT|TEXTAREA)$/.test(node.tagName)))) return null;
  return img;
}

function copyFromClick(event, img) {
  event.preventDefault();
  event.stopImmediatePropagation();
  try {
    // Start clipboard access during the click gesture, even if loading takes time.
    const png = imageAsPng(img);
    png.catch(() => {});
    const item = new ClipboardItem({'image/png': png});
    navigator.clipboard.write([item]).then(() => notify('Copied · 图片已复制', true)).catch(() => { png.catch(() => {}); notify('Copy failed · 复制失败，请检查剪贴板权限', false); });
  } catch (_) { notify('Clipboard unavailable · 此页面无法访问剪贴板', false); }
}

document.addEventListener('click', event => {
  if (event.button !== 0) return;
  const img = targetImage(event);
  if (img) copyFromClick(event, img);
}, true);

document.addEventListener('mousedown', event => {
  if (event.button !== 1 && event.button !== 2) return;
  const img = targetImage(event);
  if (img) copyFromClick(event, img);
}, true);

for (const type of ['auxclick', 'contextmenu']) {
  document.addEventListener(type, event => {
    if (!targetImage(event)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
}
