const DB = 'kaushos-device-files', STORE = 'files';
const open = (db = globalThis.indexedDB) => new Promise((resolve, reject) => {
    if (!db)
        return reject(Error('This browser cannot keep files on the device.'));
    const request = db.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || Error('This browser cannot keep files on the device.'));
});
const run = async (mode, work) => {
    const db = await open();
    try {
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE, mode), store = tx.objectStore(STORE), request = work(store);
            let value;
            request.onsuccess = () => { value = request.result; };
            tx.oncomplete = () => resolve(value);
            tx.onerror = tx.onabort = () => reject(tx.error || Error('The file could not be kept on this device.'));
        });
    }
    finally {
        db.close();
    }
};
export async function keepFile(file) {
    const key = `file:${crypto.randomUUID()}`;
    await run('readwrite', store => store.put(file, key));
    return key;
}
export const readFile = key => run('readonly', store => store.get(key));
export const dropFile = key => run('readwrite', store => store.delete(key)).catch(() => { });
