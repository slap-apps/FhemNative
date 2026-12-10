import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { cipher, kdf, openPush, randomBytes, relaySession, sealPush } from './relay-crypto';

// The TypeScript side against its Perl twin (fhem/FHEM/FhemNativeCrypto.pm), run through `perl` with core modules
// only, as FHEM has them: both must give the same bytes and open what the other sealed.
const lib = fileURLToPath(new URL('../../../fhem/FHEM', import.meta.url));
const hasPerl = spawnSync('perl', ['-MDigest::SHA', '-MJSON::PP', '-e', '1']).status === 0;

const hex = (value: Uint8Array) => Buffer.from(value).toString('hex');
const unhex = (value: string) => new Uint8Array(Buffer.from(value, 'hex'));
const flip = (value: Uint8Array, at: number) => value.map((byte, i) => (i === at ? byte ^ 1 : byte));

// runs a list of operations in Perl; values in and out are hex, `text` goes in as a (wide) Perl string
const driver = String.raw`
	use strict; use warnings; use JSON::PP; use FhemNativeCrypto;
	my $h = sub { defined $_[0] ? unpack('H*', $_[0]) : undef };
	my $b = sub { pack('H*', $_[0] // '') };
	my @out;
	for my $op (@{ decode_json(do { local $/; <STDIN> }) }) {
		my $t = $op->{op};
		my $key = $b->($op->{key});
		if ($t eq 'kdf') { push @out, $h->(FhemNativeCrypto::kdf($key, $op->{label}, map { $b->($_) } @{ $op->{parts} })) }
		elsif ($t eq 'seal') {
			my $plain = exists $op->{text} ? $op->{text} : exists $op->{number} ? $op->{number} + 0 : $b->($op->{plain});
			push @out, $h->(FhemNativeCrypto::seal(FhemNativeCrypto::cipher($key), $b->($op->{nonce}), $plain, $b->($op->{aad})));
		}
		elsif ($t eq 'unseal') { push @out, $h->(FhemNativeCrypto::unseal(FhemNativeCrypto::cipher($key), $b->($op->{nonce}), $b->($op->{sealed}), $b->($op->{aad}))) }
		elsif ($t eq 'session') {
			my $s = FhemNativeCrypto::session($key, $b->($op->{app}), $b->($op->{fhem}), $op->{side});
			push @out, {
				opened => [map { $h->(FhemNativeCrypto::session_unseal($s, $b->($_))) } @{ $op->{frames} }],
				sealed => [map { $h->(FhemNativeCrypto::session_seal($s, $b->($_))) } @{ $op->{send} }],
			};
		}
		elsif ($t eq 'push') { push @out, $h->(FhemNativeCrypto::seal_push($key, $b->($op->{plain}), exists $op->{nonce} ? $b->($op->{nonce}) : undef)) }
	}
	print encode_json(\@out);
`;
function perl<T = unknown>(ops: Record<string, unknown>[]): T[] {
	const run = spawnSync('perl', ['-I', lib, '-e', driver], { input: JSON.stringify(ops), encoding: 'utf8' });
	if (run.status !== 0) throw new Error(run.stderr);
	return JSON.parse(run.stdout);
}

const key = unhex('000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f');
const nonce = unhex('a0a1a2a3a4a5a6a7a8a9aaabacadaeaf');

describe.skipIf(!hasPerl)('relay crypto, TypeScript and Perl', () => {
	it('derives the same keys', () => {
		const cases = [
			{ label: 'enc', parts: [] },
			{ label: 'fhemnative/1 app>fhem', parts: [nonce, randomBytes(16)] },
			{ label: '', parts: [new Uint8Array(), randomBytes(100)] },
		];
		const theirs = perl(cases.map((c) => ({ op: 'kdf', key: hex(key), label: c.label, parts: c.parts.map(hex) })));
		expect(theirs).toEqual(cases.map((c) => hex(kdf(key, c.label, ...c.parts))));
	});

	it('seals the same bytes and opens what the other sealed', () => {
		const plains = [0, 1, 31, 32, 33, 100, 4096].map((n) => randomBytes(n));
		const aad = randomBytes(5);
		const ours = plains.map((p) => cipher(key).seal(nonce, p, aad));
		expect(perl(plains.map((p) => ({ op: 'seal', key: hex(key), nonce: hex(nonce), plain: hex(p), aad: hex(aad) })))).toEqual(ours.map(hex));
		expect(perl(ours.map((s) => ({ op: 'unseal', key: hex(key), nonce: hex(nonce), sealed: hex(s), aad: hex(aad) })))).toEqual(plains.map(hex));
	});

	it('treats text as UTF-8 and numbers as their digits', () => {
		const text = 'Wohnzimmer – Licht 💡 an';
		const [fromText, fromNumber] = perl([
			{ op: 'seal', key: hex(key), nonce: hex(nonce), text },
			{ op: 'seal', key: hex(key), nonce: hex(nonce), number: 42 },
		]);
		expect(fromText).toBe(hex(cipher(key).seal(nonce, text)));
		expect(fromNumber).toBe(hex(cipher(key).seal(nonce, '42')));
	});

	it('refuses changed bytes, another nonce or aad, on both sides', () => {
		const plain = randomBytes(50), sealed = cipher(key).seal(nonce, plain, unhex('01'));
		const bad = [
			{ nonce, sealed: flip(sealed, 0), aad: unhex('01') },
			{ nonce, sealed: flip(sealed, sealed.length - 1), aad: unhex('01') },
			{ nonce, sealed: sealed.subarray(1), aad: unhex('01') },
			{ nonce, sealed, aad: unhex('02') },
			{ nonce: flip(nonce, 3), sealed, aad: unhex('01') },
			{ nonce, sealed: sealed.subarray(0, 15), aad: unhex('01') },
		];
		for (const c of bad) expect(cipher(key).unseal(c.nonce, c.sealed, c.aad)).toBeNull();
		expect(perl(bad.map((c) => ({ op: 'unseal', key: hex(key), nonce: hex(c.nonce), sealed: hex(c.sealed), aad: hex(c.aad) })))).toEqual(bad.map(() => null));
		expect(cipher(randomBytes(32)).unseal(nonce, sealed, unhex('01'))).toBeNull();
	});

	it('runs a session between the app and FHEM', () => {
		const app = randomBytes(16), fhem = randomBytes(16);
		const phone = relaySession(key, app, fhem, 'app');
		const requests = ['{"cmd":"jsonlist2"}', 'set Licht on', ''];
		const frames = requests.map((r) => phone.seal(r));
		const replies = [randomBytes(3000), randomBytes(1)];
		const [result] = perl<{ opened: string[], sealed: string[] }>([
			{ op: 'session', key: hex(key), app: hex(app), fhem: hex(fhem), side: 'fhem', frames: frames.map(hex), send: replies.map(hex) },
		]);
		expect(result!.opened).toEqual(requests.map((r) => hex(new TextEncoder().encode(r))));
		expect(result!.sealed.map((f) => phone.unseal(unhex(f))).map((p) => p && hex(p))).toEqual(replies.map(hex));
	});

	it('refuses replayed, skipped, reflected and foreign frames', () => {
		const app = randomBytes(16), fhem = randomBytes(16);
		const sender = relaySession(key, app, fhem, 'fhem');
		const [first, second, third] = ['a', 'b', 'c'].map((m) => sender.seal(m));

		const phone = relaySession(key, app, fhem, 'app');
		expect(phone.unseal(first!)).not.toBeNull();
		expect(phone.unseal(first!)).toBeNull();
		// after one refused frame the session stays shut, even for the frame that was next
		expect(phone.unseal(second!)).toBeNull();
		const skipping = relaySession(key, app, fhem, 'app');
		expect(skipping.unseal(second!)).toBeNull();
		// the phone's own frame sent back to it
		expect(relaySession(key, app, fhem, 'app').unseal(relaySession(key, app, fhem, 'app').seal('x'))).toBeNull();
		// a frame of another connection (FHEM's nonce differs), or with a changed counter
		expect(relaySession(key, app, randomBytes(16), 'app').unseal(first!)).toBeNull();
		expect(relaySession(key, app, fhem, 'app').unseal(flip(first!, 7))).toBeNull();
		expect(relaySession(key, app, fhem, 'app').unseal(third!)).toBeNull();

		// in Perl too: the second frame before the first is refused, and after that the first as well
		const sending = relaySession(key, app, fhem, 'app');
		const [x, y] = [sending.seal('x'), sending.seal('y')];
		const [result, fine] = perl<{ opened: (string | null)[] }>([
			{ op: 'session', key: hex(key), app: hex(app), fhem: hex(fhem), side: 'fhem', frames: [y, x].map((f) => hex(f!)), send: [] },
			{ op: 'session', key: hex(key), app: hex(app), fhem: hex(fhem), side: 'fhem', frames: [x, first, y].map((f) => hex(f!)), send: [] },
		]);
		expect(result!.opened).toEqual([null, null]);
		expect(fine!.opened).toEqual([hex(new TextEncoder().encode('x')), null, null]);
	});

	it('refuses keys that are not 32 bytes and nonces that are not 16', () => {
		expect(() => relaySession(new Uint8Array(), nonce, nonce, 'app')).toThrow();
		expect(() => relaySession(key.subarray(1), nonce, nonce, 'app')).toThrow();
		expect(() => relaySession(key, nonce.subarray(1), nonce, 'app')).toThrow();
		expect(() => sealPush(new Uint8Array(), 'x')).toThrow();
		const run = spawnSync('perl', ['-I', lib, '-MFhemNativeCrypto', '-e', String.raw`
			my $k = "k" x 32 ;  my $n = "n" x 16;
			print join ",", map { defined $_ ? "ok" : "undef" }
				FhemNativeCrypto::session(undef, $n, $n, "fhem"), FhemNativeCrypto::session("", $n, $n, "fhem"),
				FhemNativeCrypto::session("k" x 31, $n, $n, "fhem"), FhemNativeCrypto::session($k, "n" x 15, $n, "fhem"),
				FhemNativeCrypto::seal_push(undef, "x", $n), FhemNativeCrypto::session($k, $n, $n, "fhem")`], { encoding: 'utf8' });
		expect(run.stdout).toBe('undef,undef,undef,undef,undef,ok');
	});

	it('seals push messages that the app opens', () => {
		const plain = new TextEncoder().encode('{"title":"Haustür","body":"offen"}');
		const [fixed, random] = perl<string>([
			{ op: 'push', key: hex(key), plain: hex(plain), nonce: hex(nonce) },
			{ op: 'push', key: hex(key), plain: hex(plain) },
		]);
		expect(fixed).toBe(hex(sealPush(key, plain, nonce)));
		expect(random).not.toBe(fixed);
		expect(hex(openPush(key, unhex(random!))!)).toBe(hex(plain));
		expect(openPush(randomBytes(32), unhex(random!))).toBeNull();
	});
});

describe('relay crypto format', () => {
	// pinned: these bytes go between released apps and installed modules, so a change here breaks pairing
	it('stays as released', () => {
		expect(hex(cipher(key).seal(nonce, 'FhemNative', unhex('01')))).toBe('a7eafcd4425a8fe96f3b396eb61c79a0b8437218d0fc89914c6a');
		expect(hex(relaySession(key, nonce, nonce, 'app').seal('hello'))).toBe('000000000000000095cee1690c1191f3708b6f15c7e4e0ab352c12cf27');
	});
});
