import { hmac } from '@noble/hashes/hmac';
import { sha256 } from '@noble/hashes/sha2';

/**
 * End-to-end encryption between the app and FHEM's relay module (98_FhemNativeRelay.pm), so the relay in between only
 * passes on bytes it can't read. Its twin in Perl is fhem/FHEM/FhemNativeCrypto.pm and must stay byte for byte the
 * same (relay-crypto.test.ts runs both). Built only from HMAC-SHA256, because that is what core Perl has:
 *
 * - `kdf(key, label, ...parts)`: HMAC-SHA256 over the label and parts, each prefixed with its length.
 * - Cipher (`seal` / `unseal`): HMAC-SHA256 as a PRF in counter mode, encrypt-then-MAC. The keystream's block i is
 *   HMAC(kdf(key, 'enc'), nonce ‖ u32(i)); the tag is the first 16 bytes of HMAC(kdf(key, 'mac'), u32(|aad|) ‖ aad ‖
 *   nonce ‖ ciphertext). Sealed = ciphertext ‖ tag. A nonce must never repeat under one key.
 * - Session: the 32-byte pairing key stays fixed; each connection derives its own keys from a random nonce of each
 *   side (the app's in its hello, FHEM's in the answer), one key per direction. Frames carry a counter (u64, the
 *   nonce), and the receiver takes only the next one, so frames can't be replayed, reordered, reflected or moved to
 *   another connection.
 * - Push: one message from FHEM without a connection, under kdf(key, 'push') with a random nonce in front.
 */

const VERSION = 'fhemnative/1';
const TAG = 16;
const enc = new TextEncoder();

const u32 = (n: number) => new Uint8Array([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
const concat = (...parts: Uint8Array[]) => {
	const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
	let at = 0;
	for (const part of parts) {
		out.set(part, at);
		at += part.length;
	}
	return out;
};
const bytes = (value: Uint8Array | string) => (typeof value === 'string' ? enc.encode(value) : value);

/** a key derived from `key` for one purpose: HMAC-SHA256 over the length-prefixed label and parts */
export function kdf(key: Uint8Array, label: string, ...parts: Uint8Array[]) {
	const mac = hmac.create(sha256, key);
	for (const part of [enc.encode(label), ...parts]) mac.update(u32(part.length)).update(part);
	return mac.digest();
}

/** random bytes from the platform's CSPRNG, for keys and nonces */
export const randomBytes = (length: number) => crypto.getRandomValues(new Uint8Array(length));

function equal(a: Uint8Array, b: Uint8Array) {
	if (a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
	return diff === 0;
}

/** the cipher for one key; the two HMAC keys are prepared once, each block clones them */
export function cipher(key: Uint8Array) {
	const encMac = hmac.create(sha256, kdf(key, 'enc'));
	const macMac = hmac.create(sha256, kdf(key, 'mac'));
	const stream = (nonce: Uint8Array, data: Uint8Array) => {
		const out = new Uint8Array(data.length);
		for (let block = 0, at = 0; at < data.length; block++, at += 32) {
			const pad = encMac.clone().update(nonce).update(u32(block)).digest();
			for (let i = 0; i < 32 && at + i < data.length; i++) out[at + i] = data[at + i]! ^ pad[i]!;
		}
		return out;
	};
	const tag = (nonce: Uint8Array, aad: Uint8Array, data: Uint8Array) => macMac.clone().update(u32(aad.length)).update(aad).update(nonce).update(data).digest().subarray(0, TAG);
	return {
		seal(nonce: Uint8Array, plaintext: Uint8Array | string, aad = new Uint8Array()) {
			const data = stream(nonce, bytes(plaintext));
			return concat(data, tag(nonce, aad, data));
		},
		/** the plaintext, or null when the sealed bytes were changed or belong to another key, nonce or aad */
		unseal(nonce: Uint8Array, sealed: Uint8Array, aad = new Uint8Array()) {
			if (sealed.length < TAG) return null;
			const data = sealed.subarray(0, sealed.length - TAG);
			return equal(tag(nonce, aad, data), sealed.subarray(sealed.length - TAG)) ? stream(nonce, data) : null;
		},
	};
}

/** a frame's counter as the 16-byte nonce: u64 big-endian, then zeros */
function counterNonce(seq: number) {
	const nonce = new Uint8Array(16);
	new DataView(nonce.buffer).setBigUint64(0, BigInt(seq));
	return nonce;
}

/** refuses a key that isn't 32 bytes: an empty or short one would still "work" and protect nothing */
function checkKey(key: Uint8Array) {
	if (key.length !== 32) throw new Error('relay key must be 32 bytes');
}

/**
 * One connection's encryption, for the app's side or FHEM's (the module's twin). `appNonce` and `fhemNonce` are the
 * 16 random bytes each side sent at the start. `seal` gives the next frame (counter ‖ sealed), `unseal` the plaintext
 * of the next expected frame, or null: then the connection is not to be trusted any more, every later frame is
 * refused too, and it gets closed.
 */
export function relaySession(key: Uint8Array, appNonce: Uint8Array, fhemNonce: Uint8Array, side: 'app' | 'fhem') {
	checkKey(key);
	if (appNonce.length !== 16 || fhemNonce.length !== 16) throw new Error('relay nonces must be 16 bytes');
	const toFhem = cipher(kdf(key, `${VERSION} app>fhem`, appNonce, fhemNonce));
	const toApp = cipher(kdf(key, `${VERSION} fhem>app`, appNonce, fhemNonce));
	const [send, receive] = side === 'app' ? [toFhem, toApp] : [toApp, toFhem];
	let sent = 0, received = 0, failed = false;
	return {
		seal(plaintext: Uint8Array | string) {
			const nonce = counterNonce(sent++);
			return concat(nonce.subarray(0, 8), send.seal(nonce, plaintext));
		},
		unseal(frame: Uint8Array) {
			if (failed) return null;
			const nonce = counterNonce(received);
			const plaintext = frame.length >= 8 && equal(frame.subarray(0, 8), nonce.subarray(0, 8)) ? receive.unseal(nonce, frame.subarray(8)) : null;
			if (plaintext) received++;
			else failed = true;
			return plaintext;
		},
	};
}

/** a push message as FHEM's module seals it: nonce ‖ sealed; the service worker opens it with `openPush` */
export function sealPush(key: Uint8Array, plaintext: Uint8Array | string, nonce = randomBytes(16)) {
	checkKey(key);
	return concat(nonce, cipher(kdf(key, `${VERSION} push`)).seal(nonce, plaintext));
}
export function openPush(key: Uint8Array, message: Uint8Array) {
	checkKey(key);
	if (message.length < 16) return null;
	return cipher(kdf(key, `${VERSION} push`)).unseal(message.subarray(0, 16), message.subarray(16));
}
