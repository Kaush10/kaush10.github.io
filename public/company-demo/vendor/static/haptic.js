const ios = () => typeof navigator !== 'undefined' && (/iPad|iPhone|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const silent = () => false;
export const haptic = Object.freeze({ effect: silent, light: silent, success: silent, error: silent, supported: false });
const wired = new WeakMap();
export function wireHaptics(doc = globalThis.document, { supported = ios } = {}) {
    if (!doc?.addEventListener || !supported())
        return () => { };
    if (wired.has(doc))
        return wired.get(doc);
    let off, stopped = false;
    const stop = () => { stopped = true; off?.(); wired.delete(doc); };
    wired.set(doc, stop);
    import('./haptic-native.js').then(({ installNativeHaptics }) => {
        if (!stopped)
            off = installNativeHaptics(doc);
    }).catch(() => { wired.delete(doc); });
    return stop;
}
