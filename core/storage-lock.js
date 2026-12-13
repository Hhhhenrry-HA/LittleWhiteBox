import { createIdentifier } from '../shared/common/identifier.js';
import { throwIfSignalAborted, waitForAbortableDelay } from '../shared/common/abort-utils.js';

// LAN HTTP pages lack Web Locks. Acquire a short lease in one IndexedDB
// transaction, then do network I/O outside the transaction. A closed tab
// cannot leave a permanent lock behind.
const LEASE_MS = 30000;

function openLocks() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open('lwb-storage-locks', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('leases');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

function changeLease(db, key, owner, release) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction('leases', 'readwrite');
        const store = transaction.objectStore('leases');
        const request = store.get(key);
        let expires = 0;
        request.onsuccess = () => {
            if (release) {
                if (request.result?.owner === owner) store.delete(key);
            } else if (!request.result || request.result.expires <= Date.now()) {
                expires = Date.now() + LEASE_MS;
                store.put({ owner, expires }, key);
            }
        };
        transaction.oncomplete = () => resolve(expires);
        transaction.onabort = () => reject(transaction.error);
    });
}

export async function withStorageLock(filename, signal, update) {
    const locks = globalThis.navigator?.locks;
    if (locks) return locks.request(`lwb:storage:${filename}`, { signal }, () => update());
    const owner = createIdentifier();
    const db = await openLocks();
    let expires;
    try {
        do {
            throwIfSignalAborted(signal);
            expires = await changeLease(db, filename, owner, false);
            if (!expires) await waitForAbortableDelay(100, signal);
        } while (!expires);
        return await update(expires);
    } finally {
        if (expires) {
            try { await changeLease(db, filename, owner, true); }
            catch (error) { console.warn('[ServerStorage] 保存锁将自动过期', error); }
        }
        db.close();
    }
}
