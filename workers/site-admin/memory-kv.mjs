export function memoryKV() {
  const store = new Map();
  return {
    async get(keys, { type }) {
      if (type !== "json") throw new Error("Expected JSON");
      return new Map(keys.map(key => [key, JSON.parse(store.get(key)?.value ?? null)]));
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
