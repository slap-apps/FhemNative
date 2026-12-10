// What the service worker needs for push and can't read from localStorage: the end-to-end key per FHEM instance (the app
// writes it whenever remote access changes, see usePush), and the nonces of pushes already shown, so one sent again is
// dropped. IndexedDB, which both the app and the worker reach.
const DB = 'fhemnative-push';

function open(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const request = indexedDB.open(DB, 1);
		request.onupgradeneeded = () => {
			request.result.createObjectStore('keys');
			request.result.createObjectStore('seen');
		};
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
}

async function run<T>(store: 'keys' | 'seen', mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
	const db = await open();
	try {
		return await new Promise<T>((resolve, reject) => {
			const request = work(db.transaction(store, mode).objectStore(store));
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(request.error);
		});
	} finally {
		db.close();
	}
}

/** the instance's key, as `get … key` gives it (base64url) */
export const putPushKey = (instance: string, key: string) => run('keys', 'readwrite', (s) => s.put(key, instance));
export const dropPushKey = (instance: string) => run('keys', 'readwrite', (s) => s.delete(instance));
export const pushKeyOf = (instance: string) => run<string | undefined>('keys', 'readonly', (s) => s.get(instance));

/** whether a push with this nonce was shown already; remembers it (the last 200) */
export async function seenPush(nonce: string): Promise<boolean> {
	if (await run<number | undefined>('seen', 'readonly', (s) => s.get(nonce))) return true;
	await run('seen', 'readwrite', (s) => s.put(Date.now(), nonce));
	const keys = await run<IDBValidKey[]>('seen', 'readonly', (s) => s.getAllKeys());
	if (keys.length > 200) {
		const times = await run<number[]>('seen', 'readonly', (s) => s.getAll());
		const oldest = keys.map((k, i) => [k, times[i]!] as const).sort((a, b) => a[1] - b[1]).slice(0, keys.length - 200);
		for (const [k] of oldest) await run('seen', 'readwrite', (s) => s.delete(k));
	}
	return false;
}
