// Runtime platform questions (CLAUDE.md: one bundle, every platform; never branch on build flags).
// The web bundle has no npm dependency on Capacitor; inside the apps it talks to the bridge Capacitor injects.

/** True inside the iOS or Android app. */
export const isNative = () => !!globalThis.Capacitor?.isNativePlatform?.();

/** 'ios' | 'android' | 'web' */
export const os = () => globalThis.Capacitor?.getPlatform?.() ?? 'web';

/** A coarse pointer: phones and tablets. */
export const isTouch = () => !!globalThis.matchMedia?.('(pointer: coarse)').matches;

/** A phone: a coarse pointer on a small screen (its shorter side under 600 CSS pixels). */
export const isPhone = () => isTouch() && Math.min(globalThis.screen?.width ?? 1e4, globalThis.screen?.height ?? 1e4) < 600;

/** The player asked the OS for less motion. */
export const reducedMotion = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** A Capacitor plugin by name, or null on the web. */
export const plugin = (name) => globalThis.Capacitor?.Plugins?.[name] ?? null;

/**
 * Calls fn(active) when the app goes to the background or comes back.
 * @param {(active: boolean) => void} fn
 * @returns {() => void} unsubscribe
 */
export function onAppState(fn) {
  const app = plugin('App');
  if (app?.addListener) {
    const handle = app.addListener('appStateChange', ({ isActive }) => fn(isActive));
    return () => handle?.remove?.();
  }
  const listener = () => fn(document.visibilityState === 'visible');
  document.addEventListener('visibilitychange', listener);
  return () => document.removeEventListener('visibilitychange', listener);
}

/** Classes on <html> for CSS: data-platform, touch. */
export function initPlatform() {
  const html = document.documentElement;
  html.dataset.platform = os();
  html.classList.toggle('touch', isTouch());
}

/**
 * Shares a text file from the apps (an exported zoo): the `Filesystem` plugin writes it to the cache and the `Share`
 * plugin opens the share sheet, where Save to Files keeps it.
 * @param {{ text: string, filename: string }} o
 */
export async function shareText({ text, filename }) {
  const fs = plugin('Filesystem');
  const share = plugin('Share');
  if (!fs || !share) return false;
  const { uri } = await fs.writeFile({ path: filename, data: text, directory: 'CACHE', encoding: 'utf8' });
  await share.share({ title: filename, files: [uri] });
  return true;
}

/** A data URL as a Blob. */
function blobOf(dataUrl) {
  const [head, body] = dataUrl.split(',');
  const type = /data:([^;]+)/.exec(head)?.[1] ?? 'application/octet-stream';
  const bytes = atob(body);
  const out = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) out[i] = bytes.charCodeAt(i);
  return new Blob([out], { type });
}

/** Downloads a data URL as a file (the web's way to save a photo). */
export function downloadDataUrl(dataUrl, filename) {
  const url = URL.createObjectURL(blobOf(dataUrl));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Shares a picture (PRD §14: photo mode). Inside the apps: the native share sheet (the `Filesystem` plugin writes the
 * picture to the cache, the `Share` plugin shares it). On the web: the browser's share sheet when it can share files
 * (phones), else a download.
 * @param {{ dataUrl: string, filename: string, title?: string, text?: string }} o
 * @returns {Promise<'shared' | 'downloaded' | 'cancelled'>}
 */
export async function sharePicture({ dataUrl, filename, title = '', text = '' }) {
  try {
    const fs = plugin('Filesystem');
    const share = plugin('Share');
    if (isNative() && fs && share) {
      const { uri } = await fs.writeFile({ path: filename, data: dataUrl.split(',')[1], directory: 'CACHE' });
      await share.share({ title, text, files: [uri] });
      return 'shared';
    }
    const file = new File([blobOf(dataUrl)], filename, { type: blobOf(dataUrl).type });
    if (globalThis.navigator?.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title, text });
      return 'shared';
    }
  } catch (e) {
    // The player closed the share sheet.
    if (/** @type {Error} */ (e)?.name === 'AbortError') return 'cancelled';
  }
  downloadDataUrl(dataUrl, filename);
  return 'downloaded';
}
