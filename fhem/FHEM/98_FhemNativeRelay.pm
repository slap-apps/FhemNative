# FhemNative remote access and push (FhemNative Plus), https://fhemnative.de
#
# Keeps one outbound websocket to FhemNative's relay, so the app reaches this FHEM from anywhere without open ports,
# DynDNS or certificates. Everything between the app and this module is end-to-end encrypted (FhemNativeCrypto.pm);
# the relay only passes on bytes it can't read. For each app that connects, the module opens a websocket to the local
# FHEMWEB and passes the messages both ways: the app talks to FHEMWEB as it does at home, with FHEMWEB's own login and
# permissions. The app sets the module up while connected at home (update, reload, define, set ... pair <code>,
# get ... key).
#
# Pairing: the app gets a single-use pairing code for this instance from FhemNative and hands it over with
# `set <name> pair <code>`. The module makes its own relay secret and end-to-end key, and claims the code with its
# first connection (header X-FhemNative-Pairing): from then on the relay knows the instance by that secret. The app
# reads the key with `get <name> key`. No secret goes on a command line, as FHEM logs those at verbose 5; a logged
# code is spent seconds later.
#
# Between the module and the relay, binary websocket messages: type (1 byte), channel (u32), payload.
#   relay -> module: 1 OPEN  ch app-nonce(16)    an app connected
#                    2 DATA  ch frame            a sealed frame from that app
#                    3 CLOSE ch                  the app left
#   module -> relay: 5 HELLO 0  version          first message on every connection; the relay sends nothing before it
#                    1 OPEN  ch fhem-nonce(16)   the answer to OPEN; both sides now derive the session keys
#                    2 DATA  ch frame            a sealed frame to that app
#                    3 CLOSE ch                  closed here (FHEMWEB left, a bad frame, silence, too many apps)
#                    4 PUSH  0  message          a sealed push message for all of the owner's devices
#                    6 PUSHTO 0 n ids message   the same for some of them: n (1 byte) push subscriptions' ids (16 bytes
#                                                each, the relay delivers only to those), then the sealed message
# Inside a channel the app's first frame is the connect request, JSON {"path":"?XHR=1&inform=...","auth":"Basic ..."}
# (printable ASCII only: the app percent-encodes), the module's first frame the answer, {"ok":1} or {"error":"..."};
# after that each frame is one websocket message. An empty frame is a heartbeat, sent by both sides every 15 s: a
# channel without a valid frame for 45 s is closed (so the relay can't hold back a command and deliver it later), and
# one whose first frame doesn't arrive within 10 s too.
#
# Push: the attribute pushRules holds the rules the app makes (JSON: [{"id","device","reading","when","value","title",
# "text","to"}], when: any, eq, ne, gt, lt; to: the ids of the push subscriptions to notify, none for all), and the module
# watches the events itself (NotifyFn), so the rules work while no app is open and device names never reach the relay. A rule fires when its condition starts to hold (any: on every
# change), at most every 10 s; title and text may use {value}, {device}, {reading}. `set ... push` stays for notify/DOIF.
package main;

use strict;
use warnings;
use HttpUtils;
use FhemNativeCrypto;
use Digest::SHA qw(sha1_base64);
use IO::Socket::INET;
use JSON::PP ();
use MIME::Base64;
use Time::HiRes qw(gettimeofday);

my $FNR_RELAY    = 'wss://relay.fhemnative.de';
my $FNR_VERSION  = '1';
my $FNR_CHANNELS = 16;                # apps at the same time
my $FNR_MAXMSG   = 8 * 1024 * 1024;   # largest message taken from the relay or FHEMWEB
my $FNR_MAXBUF   = 16 * 1024 * 1024;  # more waiting to be written: the other side is stuck, close
my $FNR_PING     = 45;                # seconds between pings; the relay is gone after three without an answer
my $FNR_BEAT     = 15;                # heartbeat on each channel
my $FNR_IDLE     = 45;                # a channel without a valid frame this long is closed
my $FNR_AUTH     = 10;                # time for an app's first frame
my %FNR_OP = (open => 1, data => 2, close => 3, push => 4, hello => 5, pushto => 6);
# the apps' channels per device, outside the device's hash: `list` prints nested hashes, and these hold session keys
my %FNR_channels;

sub FhemNativeRelay_Initialize {
    my ($hash) = @_;
    # FHEM's reload (after an update) loads this file again, not the crypto it uses: load that again too
    delete $INC{'FhemNativeCrypto.pm'};
    require FhemNativeCrypto;
    $hash->{DefFn}    = 'FhemNativeRelay_Define';
    $hash->{UndefFn}  = 'FhemNativeRelay_Undef';
    $hash->{DeleteFn} = 'FhemNativeRelay_Delete';
    $hash->{SetFn}    = 'FhemNativeRelay_Set';
    $hash->{GetFn}    = 'FhemNativeRelay_Get';
    $hash->{AttrFn}   = 'FhemNativeRelay_Attr';
    $hash->{ReadFn}   = 'FhemNativeRelay_Read';
    $hash->{NotifyFn} = 'FhemNativeRelay_Notify';
    $hash->{AttrList} = 'disable:0,1 fhemweb relayUrl pushRules:textField-long ' . $readingFnAttributes;
}

sub FhemNativeRelay_Channels { $FNR_channels{"$_[0]"} //= {} }

# ---- definition and settings ---------------------------------------------------------------------------------------

sub FhemNativeRelay_Define {
    my ($hash, $def) = @_;
    my (undef, undef, $instance) = split /\s+/, $def;
    return 'Usage: define <name> FhemNativeRelay <instance id>' if !$instance || $instance !~ /\A[A-Za-z0-9_-]{8,64}\z/;
    # keys and nonces come from there; without it (FHEM on Windows) the module can't be safe
    return 'FhemNativeRelay needs /dev/urandom, which this system lacks' if !-r '/dev/urandom';
    # two devices with one instance share the stored keys: deleting one would pull them from under the other
    my ($other) = grep { $_ ne $hash->{NAME} && ($defs{$_}{TYPE} // '') eq 'FhemNativeRelay' && ($defs{$_}{INSTANCE} // '') eq $instance } keys %defs;
    return "$other already uses instance $instance" if $other;
    $hash->{INSTANCE} = $instance;
    FhemNativeRelay_Rules($hash, undef);
    FhemNativeRelay_Start($hash) if $init_done;
    InternalTimer(gettimeofday() + 1, 'FhemNativeRelay_Start', $hash) if !$init_done;
    return undef;
}

sub FhemNativeRelay_Undef {
    my ($hash) = @_;
    FhemNativeRelay_Disconnect($hash);
    RemoveInternalTimer($hash);
    delete $FNR_channels{"$hash"};
    return undef;
}

# deleted for good (not on shutdown or rereadcfg): the pairing goes too
sub FhemNativeRelay_Delete {
    my ($hash) = @_;
    setKeyValue("FhemNativeRelay_$hash->{INSTANCE}_$_", undef) for qw(secret key pairing);
    return undef;
}

sub FhemNativeRelay_Attr {
    my ($cmd, $name, $attr, $value) = @_;
    my $hash = $defs{$name};
    return FhemNativeRelay_Rules($hash, $cmd eq 'set' ? $value : undef) if $attr eq 'pushRules';
    # plain ws:// only for a development relay on this machine or in the home network: it carries the relay secret
    return "$name: relayUrl must be wss://<host>, or ws:// to a local address"
        if $attr eq 'relayUrl' && $cmd eq 'set'
        && $value !~ m{\A(?:wss://[A-Za-z0-9.-]+|ws://(?:localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+))(?::\d{1,5})?\z};
    return undef if !$init_done || ($attr ne 'disable' && $attr ne 'relayUrl');
    # after FHEM stored the attribute
    InternalTimer(gettimeofday(), sub { FhemNativeRelay_Disconnect($hash); FhemNativeRelay_Start($hash) }, undef);
    return undef;
}

sub FhemNativeRelay_Stored { (getKeyValue("FhemNativeRelay_$_[0]->{INSTANCE}_$_[1]"))[1] }

# the end-to-end key, 32 bytes, or undef: never anything else (an empty key would still "work")
sub FhemNativeRelay_Key {
    my ($hash) = @_;
    my $key = FhemNativeRelay_Stored($hash, 'key');
    $key = defined $key ? FhemNativeRelay_Unbase64($key) : undef;
    return defined $key && length $key == 32 ? $key : undef;
}

sub FhemNativeRelay_Unbase64 {
    my ($value) = @_;
    $value =~ tr{-_}{+/};
    return decode_base64($value . '=' x ((4 - length($value) % 4) % 4));
}

sub FhemNativeRelay_Set {
    my ($hash, $name, $cmd, @args) = @_;
    my $usage = 'Unknown argument ' . ($cmd // '') . ', choose one of pair push reconnect:noArg unpair:noArg';
    return $usage if !defined $cmd || $cmd eq '?';

    if ($cmd eq 'pair') {
        my ($code) = @args;
        return 'Usage: set <name> pair <pairing code>' if !$code || $code !~ /\A[A-Za-z0-9_-]{16,128}\z/;
        # a new pairing gets a new secret and key: devices paired before have to be added again
        my ($secret, $key) = eval { map { encode_base64(FhemNativeCrypto::random_bytes(32), '') =~ tr{+/=}{-_}dr } 1 .. 2 };
        return "$name: $@" if !$key;
        setKeyValue("FhemNativeRelay_$hash->{INSTANCE}_secret", $secret);
        setKeyValue("FhemNativeRelay_$hash->{INSTANCE}_key", $key);
        setKeyValue("FhemNativeRelay_$hash->{INSTANCE}_pairing", $code);
        FhemNativeRelay_Disconnect($hash);
        FhemNativeRelay_Start($hash);
        return undef;
    }
    if ($cmd eq 'unpair') {
        FhemNativeRelay_Delete($hash);
        FhemNativeRelay_Disconnect($hash);
        readingsSingleUpdate($hash, 'state', 'unpaired', 1);
        return undef;
    }
    if ($cmd eq 'reconnect') {
        FhemNativeRelay_Disconnect($hash);
        FhemNativeRelay_Start($hash);
        return undef;
    }
    if ($cmd eq 'push') {
        # set <name> push "<title>" "<text>", or only a text
        my $text = join ' ', @args;
        return 'Usage: set <name> push "<title>" "<text>"' if $text !~ /\S/;
        my ($title, $body) = $text =~ /^"([^"]*)"\s+"?(.*?)"?\s*$/s ? ($1, $2) : ('FHEM', $text =~ s/^"(.*)"$/$1/sr);
        return FhemNativeRelay_Push($hash, $title, $body);
    }
    return $usage;
}

# a push message to the owner's devices (or those of $to, push subscription ids), sealed end to end; undef when sent,
# else why not
sub FhemNativeRelay_Push {
    my ($hash, $title, $body, $to) = @_;
    my $name = $hash->{NAME};
    # characters for JSON: FHEM without unicode encoding hands over UTF-8 bytes
    ($title, $body) = map { my $v = $_ // ''; utf8::is_utf8($v) ? $v : Encode::decode('UTF-8', $v) } $title, $body;
    # the relay takes 2 kB sealed; a notification shows far less
    ($title, $body) = (substr($title, 0, 100), substr($body, 0, 500));
    my $key = FhemNativeRelay_Key($hash);
    return "$name is not paired" if !$key;
    return "$name is not connected to the relay" if !$hash->{CONNECTED};
    my $message = JSON::PP->new->utf8->canonical->encode({ title => $title, body => $body, time => int(time) });
    my $sealed = eval { FhemNativeCrypto::seal_push($key, $message) };
    return "$name: " . ($@ || 'no key') if !defined $sealed;
    my @to = @{ $to // [] };
    if (@to) {
        FhemNativeRelay_SendRelay($hash, $FNR_OP{pushto}, 0, pack('C', scalar @to) . join('', map { pack('H32', s/-//gr) } @to) . $sealed);
    } else {
        FhemNativeRelay_SendRelay($hash, $FNR_OP{push}, 0, $sealed);
    }
    return undef;
}

# ---- push rules ----------------------------------------------------------------------------------------------------

# takes pushRules (JSON, or undef for none): checked, kept parsed, and only the rules' devices are watched
sub FhemNativeRelay_Rules {
    my ($hash, $value) = @_;
    my @rules;
    if (defined $value && $value =~ /\S/) {
        my $json = utf8::is_utf8($value) ? Encode::encode('UTF-8', $value) : $value;
        my $parsed = eval { JSON::PP->new->utf8->decode($json) };
        return "pushRules: not JSON ($@)" if ref $parsed ne 'ARRAY';
        return 'pushRules: at most 50 rules' if @$parsed > 50;
        for my $rule (@$parsed) {
            return 'pushRules: each rule needs id, device, reading, when, title'
                if ref $rule ne 'HASH' || grep { !defined $rule->{$_} || ref $rule->{$_} } qw(id device reading when title);
            return "pushRules: unknown condition $rule->{when}" if $rule->{when} !~ /\A(?:any|eq|ne|gt|lt)\z/;
            return "pushRules: $rule->{when} needs a value" if $rule->{when} ne 'any' && !defined $rule->{value};
            return 'pushRules: to is a list of up to 20 push subscription ids'
                if defined $rule->{to} && (ref $rule->{to} ne 'ARRAY' || @{ $rule->{to} } > 20
                    || grep { !defined || ref || !/\A[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}\z/i } @{ $rule->{to} });
        }
        @rules = @$parsed;
    }
    $hash->{'.rules'} = \@rules;
    $hash->{'.matched'} = {};
    # its own name when there are no rules: no other device's events at all
    my %devices = map { $_->{device} => 1 } @rules;
    setNotifyDev($hash, %devices ? join(',', sort keys %devices) : $hash->{NAME});
    return undef;
}

sub FhemNativeRelay_Number { ($_[0] // '') =~ /(-?\d+(?:[.,]\d+)?)/ ? ($1 =~ tr/,/./r) + 0 : undef }

sub FhemNativeRelay_Holds {
    my ($rule, $value) = @_;
    my $when = $rule->{when};
    return 1 if $when eq 'any';
    return $value eq $rule->{value} if $when eq 'eq';
    return $value ne $rule->{value} if $when eq 'ne';
    my ($have, $limit) = (FhemNativeRelay_Number($value), FhemNativeRelay_Number($rule->{value}));
    return 0 if !defined $have || !defined $limit;
    return $when eq 'gt' ? $have > $limit : $have < $limit;
}

sub FhemNativeRelay_Notify {
    my ($hash, $dev) = @_;
    my $rules = $hash->{'.rules'} or return;
    my @mine = grep { $_->{device} eq $dev->{NAME} } @$rules or return;
    return if IsDisabled($hash->{NAME});
    for my $event (@{ deviceEvents($dev, 1) // [] }) {
        next if !defined $event;
        my ($reading, $value) = $event =~ /\A([^:\s]+):\s?(.*)\z/s ? ($1, $2) : ('state', $event);
        for my $rule (grep { $_->{reading} eq $reading } @mine) {
            # a condition fires when it starts to hold, not again while it keeps holding (any: every change)
            my $holds = FhemNativeRelay_Holds($rule, $value);
            my $was = $hash->{'.matched'}{ $rule->{id} };
            $hash->{'.matched'}{ $rule->{id} } = $holds;
            next if !$holds || ($was && $rule->{when} ne 'any');
            next if time - ($hash->{'.fired'}{ $rule->{id} } // 0) < 10;
            $hash->{'.fired'}{ $rule->{id} } = time;
            my %fill = (value => $value, device => $dev->{NAME}, reading => $reading);
            my $error = FhemNativeRelay_Push($hash, (map { ($_ // '') =~ s/\{(value|device|reading)\}/$fill{$1}/gr } $rule->{title}, $rule->{text}), $rule->{to});
            Log3 $hash->{NAME}, 4, "$hash->{NAME}: push rule $rule->{id}: $error" if $error;
        }
    }
    return undef;
}

sub FhemNativeRelay_Get {
    my ($hash, $name, $cmd) = @_;
    return 'Unknown argument ' . ($cmd // '') . ', choose one of key:noArg' if !defined $cmd || $cmd ne 'key';
    # for another device of the owner while it is at home: whoever can run commands here controls FHEM anyway
    return FhemNativeRelay_Stored($hash, 'key') // "$name is not paired";
}

# ---- the link to the relay -----------------------------------------------------------------------------------------

sub FhemNativeRelay_Start {
    my ($hash) = @_;
    my $name = $hash->{NAME};
    RemoveInternalTimer($hash, 'FhemNativeRelay_Start');
    return readingsSingleUpdate($hash, 'state', 'disabled', 1) if IsDisabled($name);
    my $secret = FhemNativeRelay_Stored($hash, 'secret');
    my $pairing = FhemNativeRelay_Stored($hash, 'pairing');
    return readingsSingleUpdate($hash, 'state', 'unpaired', 1) if !$secret || !FhemNativeRelay_Key($hash);
    return if $hash->{CD} || $hash->{CONNECTING};

    (my $url = AttrVal($name, 'relayUrl', $FNR_RELAY)) =~ s{^ws}{http};
    my ($host) = $url =~ m{^https?://([^/:]+)};
    my $wskey = eval { encode_base64(FhemNativeCrypto::random_bytes(16), '') };
    if (!$wskey) {
        Log3 $name, 2, "$name: $@";
        return FhemNativeRelay_Retry($hash);
    }
    # a connection attempt belongs to this generation; Disconnect starts a new one, so a late answer is dropped
    my $gen = ++$hash->{'.gen'};
    $hash->{CONNECTING} = 1;
    readingsSingleUpdate($hash, 'state', 'connecting', 1);
    HttpUtils_NonblockingGet({
        url             => "$url/v1/fhem/$hash->{INSTANCE}",
        timeout         => 15,
        keepalive       => 1,
        httpversion     => '1.1',
        NAME            => $name,
        hideurl         => 1,
        # HttpUtils logs request headers one level above this: never, as they carry the secret
        loglevel        => 5,
        # a redirect would carry the secret elsewhere
        ignoreredirects => 1,
        header          => {
            Connection              => 'Upgrade',
            Upgrade                 => 'websocket',
            'Sec-WebSocket-Version' => 13,
            'Sec-WebSocket-Key'     => $wskey,
            Authorization           => "Bearer $secret",
            $pairing ? ('X-FhemNative-Pairing' => $pairing) : (),
        },
        # the instance secret goes in this request: only to the real relay. Certificate chain and host name, the
        # latter forced (older IO::Socket::SSL check it only when told, and skip it without a name)
        sslargs  => { SSL_verify_mode => 1, SSL_verifycn_scheme => 'http', SSL_verifycn_name => $host, SSL_hostname => $host },
        callback => sub { FhemNativeRelay_Opened($hash, $gen, $wskey, $pairing, @_) },
    });
}

sub FhemNativeRelay_Opened {
    my ($hash, $gen, $wskey, $pairing, $param, $err) = @_;
    my $name = $hash->{NAME};
    # deleted, disconnected (pair, unpair, reconnect, attribute) or disabled while connecting
    if (!$defs{$name} || $defs{$name} != $hash || $gen != ($hash->{'.gen'} // 0) || IsDisabled($name)) {
        close($param->{conn}) if $param->{conn};
        return;
    }
    delete $hash->{CONNECTING};
    my $code = $param->{code} // 0;
    my $accept = ($param->{httpheader} // '') =~ /^Sec-WebSocket-Accept:\s*(\S+)/mi ? $1 : '';
    if ($err || $code != 101 || $accept ne sha1_base64($wskey . '258EAFA5-E914-47DA-95CA-C5AB0DC85B11') . '=') {
        close($param->{conn}) if $param->{conn};
        # 401: the pairing is gone (unpaired in the app) or its code was spent or expired; 402: no FhemNative Plus;
        # then try only now and then
        my $why = $err || ($code == 401 ? ($pairing ? 'pairing code invalid or expired' : 'not paired') : $code == 402 ? 'no FhemNative Plus' : "HTTP $code");
        Log3 $name, 3, "$name: relay: $why";
        readingsBeginUpdate($hash);
        readingsBulkUpdate($hash, 'state', $code == 401 ? 'unpaired' : 'disconnected');
        readingsBulkUpdate($hash, 'lastError', $why);
        readingsEndUpdate($hash, 1);
        return FhemNativeRelay_Retry($hash, $code == 401 || $code == 402 ? 3600 : undef);
    }

    # the code is spent: the relay knows this instance by its secret now
    setKeyValue("FhemNativeRelay_$hash->{INSTANCE}_pairing", undef) if $pairing && ($pairing eq (FhemNativeRelay_Stored($hash, 'pairing') // ''));
    $hash->{CD} = $param->{conn};
    $hash->{FD} = $param->{conn}->fileno();
    $hash->{SSL} = 1 if $param->{protocol} eq 'https';
    $hash->{CONNECTED} = 1;
    $hash->{'.buf'} = '';
    $hash->{'.alive'} = time;
    $selectlist{$name} = $hash;
    Log3 $name, 4, "$name: connected to the relay";
    readingsSingleUpdate($hash, 'state', 'connected', 1);
    # first: HttpUtils drops whatever arrives with the 101, so the relay waits for this before it sends anything
    FhemNativeRelay_SendRelay($hash, $FNR_OP{hello}, 0, $FNR_VERSION);
    InternalTimer(gettimeofday() + $FNR_PING, 'FhemNativeRelay_Ping', $hash);
    InternalTimer(gettimeofday() + 5, 'FhemNativeRelay_Tick', $hash);
}

sub FhemNativeRelay_Retry {
    my ($hash, $wait) = @_;
    # 5 s, doubling up to 5 min while the relay can't be reached; a valid frame from the relay starts over
    $hash->{'.wait'} = $wait // ($hash->{'.wait'} ? ($hash->{'.wait'} * 2 > 300 ? 300 : $hash->{'.wait'} * 2) : 5);
    InternalTimer(gettimeofday() + $hash->{'.wait'}, 'FhemNativeRelay_Start', $hash);
}

sub FhemNativeRelay_Ping {
    my ($hash) = @_;
    return if !$hash->{CONNECTED};
    if (time - $hash->{'.alive'} > 3 * $FNR_PING) {
        Log3 $hash->{NAME}, 3, "$hash->{NAME}: the relay stopped answering";
        FhemNativeRelay_Disconnect($hash);
        return FhemNativeRelay_Retry($hash);
    }
    FhemNativeRelay_Write($hash, FhemNativeRelay_Frame(9, '', 1));
    InternalTimer(gettimeofday() + $FNR_PING, 'FhemNativeRelay_Ping', $hash) if $hash->{CONNECTED};
}

# the channels' clocks: an app's first frame within FNR_AUTH, then a valid frame every FNR_IDLE; a heartbeat to each
sub FhemNativeRelay_Tick {
    my ($hash) = @_;
    return if !$hash->{CONNECTED};
    my $now = time;
    my $channels = FhemNativeRelay_Channels($hash);
    for my $channel (keys %$channels) {
        my $ch = $channels->{$channel} or next;
        if ($ch->{authed} ? $now - $ch->{last} > $FNR_IDLE : $now - $ch->{opened} > $FNR_AUTH) {
            FhemNativeRelay_CloseChannel($hash, $channel);
            next;
        }
        FhemNativeRelay_ToApp($hash, $channel, '') if $ch->{authed} && $now - ($ch->{beat} // 0) >= $FNR_BEAT;
    }
    InternalTimer(gettimeofday() + 5, 'FhemNativeRelay_Tick', $hash) if $hash->{CONNECTED};
}

sub FhemNativeRelay_Disconnect {
    my ($hash) = @_;
    my $name = $hash->{NAME};
    FhemNativeRelay_CloseChannel($hash, $_, 1) for keys %{ FhemNativeRelay_Channels($hash) };
    RemoveInternalTimer($hash, $_) for qw(FhemNativeRelay_Ping FhemNativeRelay_Tick);
    if ($hash->{CD}) {
        delete $selectlist{$name};
        close($hash->{CD});
    }
    # an attempt still under way is dropped when it answers
    $hash->{'.gen'}++;
    delete @$hash{qw(CD FD SSL CONNECTED CONNECTING .buf .WRITEBUFFER)};
    readingsSingleUpdate($hash, 'state', 'disconnected', 1) if ReadingsVal($name, 'state', '') eq 'connected';
}

sub FhemNativeRelay_Read {
    my ($hash) = @_;
    my $len = sysread($hash->{CD}, my $buf, 65536);
    return if !defined $len && $!{EWOULDBLOCK};
    if (!$len) {
        Log3 $hash->{NAME}, 3, "$hash->{NAME}: the relay closed the connection";
        FhemNativeRelay_Disconnect($hash);
        return FhemNativeRelay_Retry($hash);
    }
    $hash->{'.buf'} .= $buf;
    $hash->{'.alive'} = time;
    while (my ($op, $payload) = FhemNativeRelay_Unframe(\$hash->{'.buf'})) {
        if ($op < 0 || $op == 8) {
            Log3 $hash->{NAME}, $op < 0 ? 2 : 4, "$hash->{NAME}: " . ($op < 0 ? 'bad message from the relay' : 'the relay closed the connection');
            FhemNativeRelay_Disconnect($hash);
            return FhemNativeRelay_Retry($hash);
        }
        $hash->{'.wait'} = 0;
        FhemNativeRelay_Write($hash, FhemNativeRelay_Frame(10, $payload, 1)) if $op == 9;
        FhemNativeRelay_FromRelay($hash, $payload) if $op == 2;
        return if !$hash->{CD};
    }
}

# everything to the relay goes through here: a relay that doesn't take what it gets is dropped
sub FhemNativeRelay_Write {
    my ($hash, $bytes) = @_;
    return if !$hash->{CONNECTED};
    if (length($hash->{'.WRITEBUFFER'} // '') > $FNR_MAXBUF) {
        Log3 $hash->{NAME}, 2, "$hash->{NAME}: the relay doesn't take the data, reconnecting";
        FhemNativeRelay_Disconnect($hash);
        return FhemNativeRelay_Retry($hash);
    }
    addToWritebuffer($hash, $bytes, undef, 1);
}

sub FhemNativeRelay_SendRelay {
    my ($hash, $type, $channel, $payload) = @_;
    FhemNativeRelay_Write($hash, FhemNativeRelay_Frame(2, pack('CN', $type, $channel) . ($payload // ''), 1));
}

# ---- the apps' channels --------------------------------------------------------------------------------------------

sub FhemNativeRelay_FromRelay {
    my ($hash, $message) = @_;
    return if length $message < 5;
    my ($type, $channel) = unpack('CN', $message);
    my $payload = substr($message, 5);
    my $channels = FhemNativeRelay_Channels($hash);
    my $ch = $channels->{$channel};

    if ($type == $FNR_OP{open}) {
        return if $ch || length $payload != 16;
        return FhemNativeRelay_SendRelay($hash, $FNR_OP{close}, $channel) if keys %$channels >= $FNR_CHANNELS;
        # no key, no channel: a session never runs on anything but the stored 32-byte key
        my $key = FhemNativeRelay_Key($hash);
        my $nonce = $key && eval { FhemNativeCrypto::random_bytes(16) };
        my $session = $nonce && FhemNativeCrypto::session($key, $payload, $nonce, 'fhem');
        if (!$session) {
            Log3 $hash->{NAME}, 2, "$hash->{NAME}: can't open a channel: " . ($key ? $@ || 'no session' : 'the key is missing');
            return FhemNativeRelay_SendRelay($hash, $FNR_OP{close}, $channel);
        }
        $channels->{$channel} = { session => $session, opened => time };
        FhemNativeRelay_SendRelay($hash, $FNR_OP{open}, $channel, $nonce);
        FhemNativeRelay_Clients($hash);
    }
    elsif ($type == $FNR_OP{data} && $ch) {
        my $plain = FhemNativeCrypto::session_unseal($ch->{session}, $payload);
        return FhemNativeRelay_CloseChannel($hash, $channel) if !defined $plain;
        $ch->{authed} = 1;
        $ch->{last} = time;
        return if $plain eq '';    # a heartbeat
        return FhemNativeRelay_WriteLocal($ch->{local}, FhemNativeRelay_Frame(1, $plain, 1)) if $ch->{local} && $ch->{local}{open};
        # a message before FHEMWEB answered: the app has to wait for {"ok":1}
        return FhemNativeRelay_CloseChannel($hash, $channel) if $ch->{local};
        FhemNativeRelay_OpenLocal($hash, $channel, $plain);
    }
    elsif ($type == $FNR_OP{close} && $ch) {
        FhemNativeRelay_CloseChannel($hash, $channel, 1);
    }
}

# without an event: an app connecting doesn't write to the logs
sub FhemNativeRelay_Clients {
    my ($hash) = @_;
    readingsSingleUpdate($hash, 'clients', scalar keys %{ FhemNativeRelay_Channels($hash) }, 0);
}

# sealed to the app on this channel
sub FhemNativeRelay_ToApp {
    my ($hash, $channel, $plain) = @_;
    my $ch = FhemNativeRelay_Channels($hash)->{$channel} or return;
    $ch->{beat} = time;
    FhemNativeRelay_SendRelay($hash, $FNR_OP{data}, $channel, FhemNativeCrypto::session_seal($ch->{session}, $plain));
}

# $quiet: the relay knows already (it sent CLOSE, or the link is gone)
sub FhemNativeRelay_CloseChannel {
    my ($hash, $channel, $quiet) = @_;
    my $ch = delete FhemNativeRelay_Channels($hash)->{$channel} or return;
    if (my $local = $ch->{local}) {
        RemoveInternalTimer($local);
        delete $selectlist{ $local->{key} };
        close($local->{CD}) if $local->{CD};
        delete $local->{CD};
    }
    FhemNativeRelay_SendRelay($hash, $FNR_OP{close}, $channel) if !$quiet;
    FhemNativeRelay_Clients($hash);
}

# the FHEMWEB the apps reach: attribute fhemweb, else WEB. Never a guess: another FHEMWEB may be one on localhost
# without a login of its own, behind a reverse proxy that does the login
sub FhemNativeRelay_Web {
    my ($hash) = @_;
    my $web = AttrVal($hash->{NAME}, 'fhemweb', 'WEB');
    my $d = $defs{$web};
    return $d && $d->{TYPE} eq 'FHEMWEB' && !$d->{TEMPORARY} && $d->{PORT} ? $web : undef;
}

sub FhemNativeRelay_OpenLocal {
    my ($hash, $channel, $request) = @_;
    my $answer = sub { FhemNativeRelay_ToApp($hash, $channel, JSON::PP::encode_json($_[0])) };
    my $req = eval { JSON::PP::decode_json($request) };
    my $path = ref $req eq 'HASH' && defined $req->{path} ? "$req->{path}" : '';
    my $auth = ref $req eq 'HASH' && defined $req->{auth} ? "$req->{auth}" : '';
    # printable ASCII only: anything else could break the request or end in a wide character
    if ($path !~ /\A\?[\x21-\x7e]*\z/ || $auth !~ /\A[\x20-\x7e]*\z/) {
        $answer->({ error => 'bad request' });
        return FhemNativeRelay_CloseChannel($hash, $channel);
    }
    my $web = FhemNativeRelay_Web($hash);
    if (!$web) {
        $answer->({ error => 'no FHEMWEB (attribute fhemweb)' });
        return FhemNativeRelay_CloseChannel($hash, $channel);
    }
    my ($port) = $defs{$web}{PORT} =~ /(\d+)$/;
    my $https = AttrVal($web, 'HTTPS', 0);
    my $wskey = eval { encode_base64(FhemNativeCrypto::random_bytes(16), '') };
    my $sock = $wskey && IO::Socket::INET->new(PeerAddr => '127.0.0.1', PeerPort => $port, Proto => 'tcp', Timeout => 3);
    if ($sock && $https) {
        require IO::Socket::SSL;
        # this FHEM's own certificate, usually self-signed; the connection doesn't leave the machine
        $sock = IO::Socket::SSL->start_SSL($sock, SSL_verify_mode => 0, Timeout => 3) || undef;
    }
    my $webname = AttrVal($web, 'webname', 'fhem');
    my $sent = $sock && eval {
        syswrite($sock, "GET /$webname$path HTTP/1.1\r\nHost: 127.0.0.1:$port\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
            . "Sec-WebSocket-Key: $wskey\r\nSec-WebSocket-Version: 13\r\nUser-Agent: FhemNativeRelay\r\n"
            . ($auth ne '' ? "Authorization: $auth\r\n" : '') . "\r\n");
    };
    if (!$sent) {
        close($sock) if $sock;
        $answer->({ error => "can't reach $web" });
        return FhemNativeRelay_CloseChannel($hash, $channel);
    }
    $sock->blocking(0);

    my $local = {
        NAME    => "$hash->{NAME}:$channel",
        key     => "$hash->{NAME}.$channel",
        CD      => $sock,
        FD      => $sock->fileno(),
        SSL     => $https ? 1 : undef,
        buf     => '',
        relay   => $hash,
        channel => $channel,
        accept  => sha1_base64($wskey . '258EAFA5-E914-47DA-95CA-C5AB0DC85B11') . '=',
    };
    $local->{directReadFn} = sub { FhemNativeRelay_ReadLocal($local) };
    FhemNativeRelay_Channels($hash)->{$channel}{local} = $local;
    $selectlist{ $local->{key} } = $local;
    InternalTimer(gettimeofday() + 10, sub {
        return if $local->{open} || !FhemNativeRelay_Channels($hash)->{$channel};
        $answer->({ error => "$web didn't answer" });
        FhemNativeRelay_CloseChannel($hash, $channel);
    }, $local);
}

sub FhemNativeRelay_WriteLocal {
    my ($local, $bytes) = @_;
    return FhemNativeRelay_CloseChannel($local->{relay}, $local->{channel}) if length($local->{'.WRITEBUFFER'} // '') > $FNR_MAXBUF;
    addToWritebuffer($local, $bytes, undef, 1);
}

sub FhemNativeRelay_ReadLocal {
    my ($local) = @_;
    my ($hash, $channel) = @$local{qw(relay channel)};
    my $len = sysread($local->{CD}, my $buf, 65536);
    return if !defined $len && $!{EWOULDBLOCK};
    return FhemNativeRelay_CloseChannel($hash, $channel) if !$len;
    $local->{buf} .= $buf;

    if (!$local->{open}) {
        return if $local->{buf} !~ /^(.*?)\r\n\r\n/s;
        my $head = $1;
        $local->{buf} = substr($local->{buf}, length($head) + 4);
        my ($code) = $head =~ m{^HTTP/1\.\d (\d+)};
        my $accept = $head =~ /^Sec-WebSocket-Accept:\s*(\S+)/mi ? $1 : '';
        if (($code // 0) != 101 || $accept ne $local->{accept}) {
            FhemNativeRelay_ToApp($hash, $channel, JSON::PP::encode_json({ error => 'HTTP ' . ($code // '?'), status => int($code // 0) }));
            return FhemNativeRelay_CloseChannel($hash, $channel);
        }
        $local->{open} = 1;
        RemoveInternalTimer($local);
        FhemNativeRelay_ToApp($hash, $channel, JSON::PP::encode_json({ ok => 1 }));
    }
    while (my ($op, $payload) = FhemNativeRelay_Unframe(\$local->{buf})) {
        return FhemNativeRelay_CloseChannel($hash, $channel) if $op < 0 || $op == 8;
        FhemNativeRelay_WriteLocal($local, FhemNativeRelay_Frame(10, $payload, 1)) if $op == 9;
        # FHEMWEB's messages are never empty; an empty one would read as a heartbeat
        FhemNativeRelay_ToApp($hash, $channel, $payload) if ($op == 1 || $op == 2) && $payload ne '';
        return if !FhemNativeRelay_Channels($hash)->{$channel};
    }
}

# ---- websocket frames (RFC 6455), shared by both links -------------------------------------------------------------

# a whole message in one frame; a client masks what it sends
sub FhemNativeRelay_Frame {
    my ($op, $payload, $masked) = @_;
    my $len = length $payload;
    my $m = $masked ? 0x80 : 0;
    my $head = pack('C', 0x80 | $op)
        . ($len < 126 ? pack('C', $m | $len) : $len < 65536 ? pack('Cn', $m | 126, $len) : pack('CNN', $m | 127, 0, $len));
    return $head . $payload if !$masked;
    my $mask = pack('N', int(rand(4294967296)));
    # the mask repeated over the payload; one string ^ is much faster than byte by byte
    return $head . $mask . (('' . $payload) ^ substr($mask x (int($len / 4) + 1), 0, $len));
}

# takes the next whole frame from the buffer: (opcode, payload), nothing while it is incomplete, (-1) for a frame
# this module doesn't take (fragmented, a control frame over 125 bytes, or larger than FNR_MAXMSG); continuation is
# never sent by FHEMWEB or the relay
sub FhemNativeRelay_Unframe {
    my ($buf) = @_;
    return if length $$buf < 2;
    my ($b0, $b1) = unpack('CC', $$buf);
    my ($op, $len, $at) = ($b0 & 0x0f, $b1 & 0x7f, 2);
    return (-1) if !($b0 & 0x80) || $op == 0 || ($op >= 8 && $len > 125);
    if ($len == 126) {
        return if length $$buf < 4;
        $len = unpack('n', substr($$buf, 2, 2));
        $at = 4;
    }
    elsif ($len == 127) {
        return if length $$buf < 10;
        my ($hi, $lo) = unpack('NN', substr($$buf, 2, 8));
        return (-1) if $hi;
        ($len, $at) = ($lo, 10);
    }
    return (-1) if $len > $FNR_MAXMSG;
    my $mask = '';
    if ($b1 & 0x80) {
        return if length $$buf < $at + 4;
        $mask = substr($$buf, $at, 4);
        $at += 4;
    }
    return if length $$buf < $at + $len;
    my $payload = substr($$buf, $at, $len);
    substr($$buf, 0, $at + $len) = '';
    $payload ^= substr($mask x (int($len / 4) + 1), 0, $len) if $mask;
    return ($op, $payload);
}

1;

=pod
=item helper
=item summary    remote access and push notifications for the FhemNative app
=item summary_DE Fernzugriff und Push-Benachrichtigungen für die FhemNative-App
=begin html

<a id="FhemNativeRelay"></a>
<h3>FhemNativeRelay</h3>
<ul>
  Remote access and push notifications for the FhemNative app (FhemNative Plus, <a href="https://fhemnative.de">fhemnative.de</a>).
  The module keeps an outbound connection to FhemNative's relay; the app reaches FHEMWEB through it from anywhere,
  without open ports. Everything is end-to-end encrypted between the app and this module.<br>
  The app sets it up while it is connected at home: there is nothing to configure by hand.
  <br><br>
  <a id="FhemNativeRelay-define"></a>
  <b>Define</b> <ul><code>define &lt;name&gt; FhemNativeRelay &lt;instance id&gt;</code></ul><br>
  <a id="FhemNativeRelay-set"></a>
  <b>Set</b>
  <ul>
    <li><code>push "&lt;title&gt;" "&lt;text&gt;"</code>: a notification on the owner's devices, e.g. in a notify:
      <code>define door_push notify door:open set fhemnative_relay push "Door" "The front door is open"</code></li>
    <li><code>reconnect</code></li>
    <li><code>pair &lt;pairing code&gt;</code>, <code>unpair</code>: used by the app</li>
  </ul><br>
  <a id="FhemNativeRelay-get"></a>
  <b>Get</b> <ul><li><code>key</code>: the pairing key, used by the app to add another device</li></ul><br>
  <a id="FhemNativeRelay-attr"></a>
  <b>Attributes</b>
  <ul>
    <li><a id="FhemNativeRelay-attr-fhemweb"></a>fhemweb: the FHEMWEB device the app reaches (default WEB)</li>
    <li><a id="FhemNativeRelay-attr-relayUrl"></a>relayUrl: default wss://relay.fhemnative.de</li>
    <li><a id="FhemNativeRelay-attr-pushRules"></a>pushRules: the push notifications made in the app (JSON). A rule
      fires when its condition starts to hold: <code>[{"id":"1","device":"door","reading":"state","when":"eq","value":"open","title":"Door","text":"is {value}"}]</code>;
      when: any, eq, ne, gt, lt; to (optional): the ids of the push subscriptions (devices) to notify, else all</li>
    <li><a href="#disable">disable</a></li>
  </ul>
</ul>

=end html
=cut
