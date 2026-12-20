const providers = new Map();
const listeners = new Set();
export const refreshJaneSubject = () => { for (const listener of listeners)
    listener(); };
export function onJaneSubjectChanged(listener) { listeners.add(listener); return () => listeners.delete(listener); }
export function provideJaneSubject(read, route = globalThis.companyDemoLocation?.pathname) {
    const provider = { read, route };
    providers.set(route, provider);
    return () => { if (providers.get(route) === provider) {
        providers.delete(route);
        refreshJaneSubject();
    } };
}
export function currentJaneSubject() {
    const current = providers.get(globalThis.companyDemoLocation?.pathname);
    if (!current)
        return null;
    const value = current.read();
    return value ? structuredClone(value) : null;
}
