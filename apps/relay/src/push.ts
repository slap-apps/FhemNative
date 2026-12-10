// Web Push from the Worker with WebCrypto only: the payload encrypted for the browser (RFC 8291, aes128gcm) and the
// request signed with the relay's VAPID key (RFC 8292). The payload is already end-to-end sealed by FHEM's module;
// this is the push services' own encryption on top. `encrypt` takes a fixed salt and key pair for RFC 8291's example.

const enc = new TextEncoder();

export const base64url = {
	encode: (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', ''),
	decode: (text: string) => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0)),
};

function concat(...parts: (Uint8Array | number[])[]) {
	const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
	let at = 0;
	for (const part of parts) {
		out.set(part, at);
		at += part.length;
	}
	return out;
}

async function hmac(key: Uint8Array, data: Uint8Array) {
	const imported = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
	return new Uint8Array(await crypto.subtle.sign('HMAC', imported, data));
}

/** RFC 8291: the message body for one subscription (header ‖ ciphertext), a single record */
export async function encrypt(payload: Uint8Array, uaPublic: Uint8Array, authSecret: Uint8Array, fixed?: { salt: Uint8Array, keys: CryptoKeyPair }) {
	const salt = fixed?.salt ?? crypto.getRandomValues(new Uint8Array(16));
	const keys = fixed?.keys ?? ((await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair);
	const asPublic = new Uint8Array((await crypto.subtle.exportKey('raw', keys.publicKey)) as ArrayBuffer);
	const ua = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
	// `public` as WebCrypto names it (the Workers types call it $public)
	const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: ua } as unknown as SubtleCryptoDeriveKeyAlgorithm, keys.privateKey, 256));

	const prkKey = await hmac(authSecret, ecdh);
	const ikm = await hmac(prkKey, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic, [1]));
	const prk = await hmac(salt, ikm);
	const cek = (await hmac(prk, concat(enc.encode('Content-Encoding: aes128gcm\0'), [1]))).subarray(0, 16);
	const nonce = (await hmac(prk, concat(enc.encode('Content-Encoding: nonce\0'), [1]))).subarray(0, 12);

	const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
	// one record: the payload, then the last-record delimiter 2
	const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(payload, [2])));
	// salt ‖ record size 4096 ‖ key id length 65 ‖ the server's public key
	return concat(salt, [0, 0, 0x10, 0], [65], asPublic, ciphertext);
}

/** RFC 8292: `vapid t=<JWT>, k=<public key>`, the JWT for the push service's origin, valid for 12 hours */
export async function vapid(endpoint: string, publicKey: string, privateKey: string, subject: string) {
	const pub = base64url.decode(publicKey);
	const jwk = { kty: 'EC', crv: 'P-256', d: privateKey, x: base64url.encode(pub.subarray(1, 33)), y: base64url.encode(pub.subarray(33, 65)) };
	const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
	const part = (value: unknown) => base64url.encode(enc.encode(JSON.stringify(value)));
	const unsigned = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })}`;
	// WebCrypto signs as r ‖ s, which is what JWS wants
	const signature = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(unsigned)));
	return `vapid t=${unsigned}.${base64url.encode(signature)}, k=${publicKey}`;
}

// the browsers' push services: a subscription pointing anywhere else is never called (users write their own rows)
const pushHosts = [/^fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/, /(^|\.)push\.apple\.com$/];
export const isPushService = (endpoint: string) => {
	try {
		const url = new URL(endpoint);
		return url.protocol === 'https:' && pushHosts.some((host) => host.test(url.hostname));
	} catch {
		return false;
	}
};

/** sends one push; the push service's status (404 and 410: the subscription is gone) */
export async function sendPush(
	subscription: { endpoint: string, p256dh: string, auth: string },
	payload: Uint8Array,
	keys: { publicKey: string, privateKey: string, subject: string },
) {
	const body = await encrypt(payload, base64url.decode(subscription.p256dh), base64url.decode(subscription.auth));
	const response = await fetch(subscription.endpoint, {
		method: 'POST',
		headers: {
			authorization: await vapid(subscription.endpoint, keys.publicKey, keys.privateKey, keys.subject),
			'content-encoding': 'aes128gcm',
			'content-type': 'application/octet-stream',
			ttl: '86400',
			urgency: 'high',
		},
		body,
	});
	return response.status;
}
