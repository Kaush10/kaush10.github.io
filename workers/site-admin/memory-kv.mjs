import { SiteAccess } from "./src/access.mjs";

export function memoryKV() {
  const store = new Map();
  return {
    async list({ prefix, limit }) {
      const keys = [...store.keys()].filter(key => key.startsWith(prefix)).map(name => ({ name }));
      return { keys: keys.slice(0, limit), list_complete: keys.length <= limit };
    },
    async get(keys, { type }) {
      if (type !== "json") throw new Error("Expected JSON");
      const read = key => JSON.parse(store.get(key)?.value ?? null);
      return Array.isArray(keys) ? new Map(keys.map(key => [key, read(key)])) : read(keys);
    },
    async put(key, value, options) {
      store.set(key, { value, ...options });
    },
    async delete(key) {
      store.delete(key);
    },
    async getWithMetadata(key, type) {
      if (type !== "stream") throw new Error("Expected stream");
      const record = store.get(key);
      return record ? { ...record, value: new Response(record.value).body } : { value: null };
    },
  };
}

export function memoryEnv(options = {}) {
  const env = { SITE_CONTENT: memoryKV(), ADMIN_SECRET: crypto.randomUUID(), ...options };
  const records = new Map();
  let pending = Promise.resolve();
  const coordinator = new SiteAccess({
    storage: {
      get: key => structuredClone(records.get(key)),
      getAlarm: () => records.get("alarm") ?? null,
      delete: key => records.delete(key),
      list: ({ prefix, limit }) => new Map([...records.keys()].filter(key => key.startsWith(prefix))
        .sort().slice(0, limit).map(key => [key, structuredClone(records.get(key))])),
      setAlarm: time => records.set("alarm", time),
      put: (key, value) => records.set(key, structuredClone(value)),
    },
    blockConcurrencyWhile(task) {
      pending = pending.then(task, task);
      return pending;
    },
  }, env);
  return { ...env, SITE_ACCESS: { getByName: () => coordinator } };
}
