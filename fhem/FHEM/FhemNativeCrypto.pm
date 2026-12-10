# FhemNative: end-to-end encryption between the app and the relay module (98_FhemNativeRelay.pm), so the relay in
# between only passes on bytes it can't read. The twin of packages/fhem/src/relay-crypto.ts, which explains the scheme
# and whose tests run this file too: both must stay byte for byte the same. Core Perl only (Digest::SHA), so nothing
# has to be installed next to FHEM.
package FhemNativeCrypto;

use strict;
use warnings;
# loaded again on every reload of the relay module (98_FhemNativeRelay.pm)
no warnings 'redefine';
use Digest::SHA qw(hmac_sha256);

my $VERSION = 'fhemnative/1';
my $TAG     = 16;

sub _bytes {
    my ($value) = @_;
    utf8::encode($value) if utf8::is_utf8($value);
    return $value;
}

# a key derived from $key for one purpose: HMAC-SHA256 over the length-prefixed label and parts
sub kdf {
    my ($key, $label, @parts) = @_;
    return hmac_sha256(join('', map { pack('N', length $_) . $_ } _bytes($label), @parts), $key);
}

# random bytes from the system's CSPRNG; dies where there is none, rather than using Perl's rand
sub random_bytes {
    my ($length) = @_;
    open(my $fh, '<:raw', '/dev/urandom') or die "FhemNativeCrypto: no /dev/urandom: $!";
    my $read = read($fh, my $out, $length);
    close $fh;
    die 'FhemNativeCrypto: short read from /dev/urandom' unless defined $read && $read == $length;
    return $out;
}

sub _equal {
    my ($a, $b) = @_;
    return 0 unless length $a == length $b;
    my $diff = 0;
    $diff |= ord(substr $a, $_, 1) ^ ord(substr $b, $_, 1) for 0 .. length($a) - 1;
    return $diff == 0;
}

# the cipher for one key: [encryption key, MAC key]
sub cipher {
    my ($key) = @_;
    return [kdf($key, 'enc'), kdf($key, 'mac')];
}

sub _stream {
    my ($c, $nonce, $data) = @_;
    my $blocks = int((length($data) + 31) / 32);
    my $pad = join '', map { hmac_sha256($nonce . pack('N', $_), $c->[0]) } 0 .. $blocks - 1;
    # '' . : a fresh string, so ^ works on the bytes even if $data was once used as a number
    return ('' . $data) ^ substr($pad, 0, length $data);
}

sub _tag {
    my ($c, $nonce, $aad, $data) = @_;
    return substr(hmac_sha256(pack('N', length $aad) . $aad . $nonce . $data, $c->[1]), 0, $TAG);
}

sub seal {
    my ($c, $nonce, $plaintext, $aad) = @_;
    $aad //= '';
    my $data = _stream($c, $nonce, _bytes($plaintext));
    return $data . _tag($c, $nonce, $aad, $data);
}

# the plaintext, or undef when the sealed bytes were changed or belong to another key, nonce or aad
sub unseal {
    my ($c, $nonce, $sealed, $aad) = @_;
    $aad //= '';
    return undef if length $sealed < $TAG;
    my $data = substr($sealed, 0, -$TAG);
    return undef unless _equal(_tag($c, $nonce, $aad, $data), substr($sealed, -$TAG));
    return _stream($c, $nonce, $data);
}

# a frame's counter as the 16-byte nonce: u64 big-endian (as two u32, for Perls without 64-bit integers), then zeros
sub _counter_nonce {
    my ($seq) = @_;
    return pack('NN', int($seq / 4294967296), $seq % 4294967296) . ("\0" x 8);
}

sub _key_ok { defined $_[0] && length $_[0] == 32 }

# one connection's encryption for $side ('app' or 'fhem'), from the 16 random bytes each side sent at the start;
# undef for a key that isn't 32 bytes (an empty one would still "work" and protect nothing) or wrong nonces
sub session {
    my ($key, $app_nonce, $fhem_nonce, $side) = @_;
    return undef unless _key_ok($key) && length($app_nonce // '') == 16 && length($fhem_nonce // '') == 16;
    my $to_fhem = cipher(kdf($key, "$VERSION app>fhem", $app_nonce, $fhem_nonce));
    my $to_app  = cipher(kdf($key, "$VERSION fhem>app", $app_nonce, $fhem_nonce));
    my ($send, $receive) = $side eq 'app' ? ($to_fhem, $to_app) : ($to_app, $to_fhem);
    return { send => $send, receive => $receive, sent => 0, received => 0 };
}

# the next frame: counter . sealed
sub session_seal {
    my ($s, $plaintext) = @_;
    my $nonce = _counter_nonce($s->{sent}++);
    return substr($nonce, 0, 8) . seal($s->{send}, $nonce, $plaintext);
}

# the plaintext of the next expected frame, or undef: then the connection is not to be trusted any more, and every
# later frame is refused too
sub session_unseal {
    my ($s, $frame) = @_;
    return undef if $s->{failed};
    my $nonce = _counter_nonce($s->{received});
    my $plaintext = length $frame >= 8 && _equal(substr($frame, 0, 8), substr($nonce, 0, 8))
        ? unseal($s->{receive}, $nonce, substr($frame, 8)) : undef;
    if (defined $plaintext) { $s->{received}++ } else { $s->{failed} = 1 }
    return $plaintext;
}

# a push message: nonce . sealed, opened by the app's service worker; undef for a key that isn't 32 bytes
sub seal_push {
    my ($key, $plaintext, $nonce) = @_;
    return undef unless _key_ok($key);
    $nonce //= random_bytes(16);
    return $nonce . seal(cipher(kdf($key, "$VERSION push")), $nonce, $plaintext);
}

1;
