// A VAPID key pair for the relay's web push (apps/relay), one per environment:
//   node tools/vapid-keys.mjs
// The public key goes into apps/relay/wrangler.jsonc (VAPID_PUBLIC_KEY of that environment) and into the app, which
// subscribes with it; the private key only into the Worker's secrets:
//   cd apps/relay && pnpm wrangler secret put VAPID_PRIVATE_KEY [--env production]
// The private key is printed here only; it is never written to a file.
const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const publicKey = Buffer.from(await crypto.subtle.exportKey('raw', pair.publicKey)).toString('base64url');
const { d } = await crypto.subtle.exportKey('jwk', pair.privateKey);
console.log(`VAPID_PUBLIC_KEY  ${publicKey}\nVAPID_PRIVATE_KEY ${d}`);
