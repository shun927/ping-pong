# Runtime architecture

Concept correction / separation I (2026-10-18): the user wants clear lateral
sound positions and confusion through their relationship with light. Do not
centralize the sound for listening comfort. G stays adopted; inward H is now
preserved history (old rendered WAVs are now in the recovery ZIP; rendering code remains).
G/I are the main settings choices. I (SEPARATION) keeps G's paddle pan at 0.82
and widens only the opposite table pan from 0.38 to 0.62. All gain/EQ/decay,
room responses, motion and force coupling are the G settings. Equal-power
panning preserves direct energy; no new foreground, room or source is added.
The comparison switch retains the selected phase and expressive offset; it
does not choose a new light condition. `audit/verify-separation-audio.cjs`
checks matching paddle positions, a more lateral opposite rebound in either
direction, direct power, room equality, timing, energy, mute and headroom at
tempo/pitch extremes. `audit/verify-rally-comparison-ui.cjs` also tests version
switches with SPLIT and a -60 ms expressive offset. G remains default.

Adopted G / preserved placement H (2026-10-18): the user selected G (BOUNCE).
Startup/reset select G; original 250/400 ms and long G examples are preserved
in `output/audio/archive/pingpong-bounce-v1*.wav`. G/I are the main choices;
A–F/H remain under the archive disclosure. H (PLACEMENT) uses the complete G
source, flow profile, force-dependent bounce, paddle attack curve, depth EQ,
level/decay and room settings. Only direct pan magnitude changes: paddle
0.82 → 0.70 and table 0.38 → 0.30. The direction still alternates and the table
remains opposite its paddle. It uses the existing equal-power StereoPanner;
this is a narrower stereo placement, not new HRTF/binaural rendering.
`audit/verify-placement-audio.cjs` checks both directions, unchanged per-sample
direct power and timestamps, narrower but still lateral energy ratios, identical
isolated room returns, real-output energy within 5%, headroom, mute and one
recording at tempo/pitch extremes. Outputs are `pingpong-H-placement*.wav`
and `pingpong-G-placement-comparison.wav`. H remains only as preserved history.

Coupled rebound G (2026-10-18): G is now adopted; F and its saved audio remain
untouched. G/I are the main comparison choices; A–F/H are preserved in the archive
disclosure. G (BOUNCE) retains F's source, direct paddle attack, motion times,
depth/pan, pitch and room responses. It derives pressure from the existing flow
level plus manual trigger strength (bounded to [-1, 1]); table gain varies by
up to ±8% and its 16 ms body-decay time constant by up to ±10%. Both changes are
coupled to the same pressure. A neutral stroke is exactly F. No independent
random events, samples or pitch changes are introduced. Table room excitation
follows the adjusted table gain, but reflection settings do not change.
`audit/verify-bounce-audio.cjs` checks neutral equality, matching isolated paddle
attacks at strong/soft pressures, unchanged bounce times, appropriately stronger
and weaker recorded table responses, total energy within 5%, headroom at
tempo/pitch extremes, complete mute and one-source playback. New matched files
are `output/audio/pingpong-F-bounce-comparison.wav` and `pingpong-G-bounce*.wav`.

Previous standard F (2026-10-18): F preceded G; startup and reset now select BOUNCE. D remains available for comparison. The user preferred D's clear
impacts with audible space to E's damped decay; E is preserved under the archive
disclosure. D/F were the initial comparison; G/H are now the main choices.
F (ATTACK) reuses D's original
room responses, depth parameters, flow profile, pitch and source. It applies a
33-point sin-squared gain curve (unity endpoints, max 1.08) to the direct paddle
branch for the first 12 ms of source audio, scaled with playback rate. The table
branch and pre-panner room sends are not modified. No whole-phrase gain lift is
used. `audit/verify-attack-audio.cjs` verifies identical isolated room returns,
unchanged linear direct output outside the 12 ms attack, bounded real-output
energy (<5% increase), and headroom/mute at tempo/pitch extremes. Listening
files are `output/audio/pingpong-F-attack*.wav` with a matching D comparison.
Signal checks do not establish aesthetic preference; G is current based on user listening feedback. Original F audio is preserved under output/audio/archive/pingpong-attack-v1*.wav.

Adopted D / room comparison E (2026-10-18): the user selected D (FLOW). Startup
and reset now select G. Original D 400 ms, 250 ms and long listening copies are
preserved in `output/audio/archive/pingpong-flow-v1*.wav`. D/E are the main
settings choices at that stage; A/B/C/E are now under the archive disclosure.
E (ROOM) uses exactly
D's pressure profile, attacks, pitch, direct positioning, depth processing and
early reflection response. Only the shared late response changes: seeded noise
is split using 700 Hz / 4.8 kHz one-pole filters; low, middle and high components
decay with nominal 0.88 s, 0.52 s and 0.28 s RT60 envelopes. The stereo response
retains 0.64 energy per channel, a 12 ms onset, and a 45 ms fade at its 0.9 s end.
This is a generated response, not an impulse measured from the reference files.
The same space/send/volume controls apply. `audit/verify-room-audio.cjs` compares
actual D/E output energy (within 10%), confirms equal dry waveforms and complete
mute, and checks normal/fast/slow tempo, stereo tails and the single source.
Node tests also check the late response darkens at 44.1 kHz and 48 kHz.

Depth C / flow D (2026-10-18): C (DEPTH) preceded D; its renderer and original
WAV files are preserved. C's 400 ms and
250 ms listening copies are archived as `output/audio/archive/pingpong-depth-v1*.wav`.
D (FLOW) uses the same cleaned samples, pitch, depth filters,
direct/reflected mix and room as C. Only its stroke profile changes: deterministic
hash targets are blended with smoothstep over six strokes, replacing the short
16-stroke sine cycle. Pressure links amplitude (bounded ±6%), nominal interval
(bounded ±2.5%) and bounce timing (47–49% of interval before the existing clamp).
Profiles are pure functions of stroke index; start/switch resets the sequence,
and the scheduler uses the same profile for rendered hits and next beat times.
Tests bound long-run tempo error to 0.3% and power error to 1.5% over 1024 hits,
check smooth neighboring strokes, and verify actual variable audio/light times.
D preceded the current F; no new recorded background is loaded.

Sound settings UI (2026-10-18): `audio-settings.css` styles a native dialog
opened from the fixed top-right sound settings button. Three keyboard-accessible
tabs separate timbre/comparison, tuning/tempo, and volume. Playback/mute and
save/reset remain outside the scrolling tab body. Sound and comparison selectors
use pressed states; current timbre stays visible in the dialog heading. Sliders
retain the original ranges/handlers and gain 44 px +/- controls and endpoint
labels. Single-impact previews can initialize audio before a sequence starts;
the native dialog provides focus trapping, Escape close and focus return.
Existing light controls and sound engines are unchanged. The stylesheet is
included in the offline cache. `audit/verify-audio-settings-ui.cjs` checks actual
controls, persistence, keyboard use, and mobile/short-height layout, and captures
desktop/tuning/mobile screenshots in `audit/audio-settings-*.png`.

Preserved depth renderer C (2026-10-18): C reuses B's
cleaned impact buffers, exact timing/strength profile and shared late room.
Only depth cues change: table direct gain 0.88, table pan magnitude 0.38,
table low-pass 6.5 kHz, table body decays toward 28% after 18 ms (16 ms time
constant), and table late-room send is multiplied by 1.32. A C/D shared
stereo early reflection response has taps at 13–63 ms, damped at 3.4 kHz.
Both early and late sends follow space=0 and the existing PING-PONG/master mute.
The paddle receives an 18 kHz low-pass, with its original direct level/pan.
No new recording, voice, background track or impact pitch variation is used.
Switching comparisons clears all room responses. B's rendered WAV remains
byte-identical to the saved copy at `output/audio/archive/pingpong-connected-v1.wav`.
Browser signal checks compare B/C energy (within 15%), table/paddle energy
ratio, headroom, single-source decoding and complete mute. Signal checks do
not establish an aesthetic preference; the user chose C by listening.

PING-PONG A/B comparison (2026-10-18): A preserves fixed-interval playback of
the single cleaned phrase. B reuses its two impact windows independently, with
the rebound at 48% of the stroke interval (45–380 ms, bounded before the next
stroke), static paddle/table positions, and a deterministic 16-stroke pressure
curve (±5.5% amplitude, ±1.8% interval; unity mean-square level and unchanged
mean interval). Tone, room send, source, gain buses and lighting synchronization
are common. Comparison buttons appear only in PING-PONG. Switching clears
queued recorded voices and the old room, restarts a running sequence from the
left, and keeps a stopped sequence stopped. Selection is session-only; reload
starts at G (BOUNCE); resetting defaults also selects G.
A remains available as the saved previous renderer, with an archived listening
copy at `output/audio/archive/pingpong-before-connected.wav`.
`audit/verify-rally-comparison-ui.cjs` checks actual browser controls;
`audit/verify-spatial-audio.cjs` renders A/B/C/D at a common 400 ms interval,
C/D at 250 ms, and longer C/D examples for repetition comparison. It also checks
D at the tempo extremes, mute, and comparison signal energy (within 10% of C).

2026-10-18: PING-PONG uses one cleaned version of the original pair-01 sound.
The two newly supplied recordings are references, not playlist entries. The
recorded background between/after impacts is excluded. A shared stereo
convolver creates spatial decay from the cleaned impacts. Space controls room
send; sample, pitch, level and interval randomization are disabled. Direct and
room sound both pass through PING-PONG volume, master and limiter. See
[`assets/pingpong-pairs/README.md`](assets/pingpong-pairs/README.md).

2026-10-17: `serial-lights.js` adds an optional USB lighting adapter for the current
central XIAO ESP32S3. See [protocol, timing and validation limits](../firmware/wired_lights/README.md).
The sound engines and approved samples are unchanged. Physical lighting uses the
audio output timestamp mapped to the S3 clock, with an adjustable light offset.
STOP/MUTE invalidate pending visual callbacks and clear the S3 queue. CHAOS now
reserves its independent left/right random transitions in the look-ahead timer;
the display and S3 receive the same planned states. Gamepad input uses an 8 ms
interval independent of animation frames. Both disconnect events and polling
stop/mute the app. Reconnection seeds held buttons without resuming playback.
The selected device stays selected when another controller appears. Browser
timer throttling and real device latency still require exhibition-PC testing.

Expressive light offset ranges from -150 to +150 ms and is separate from device
calibration. Right-stick velocity adjusts it; neutral holds it. Triangle resets
SYNC/zero offset without restarting audio. Phase changes rebuild pending light
reservations from planned beats. The serial adapter defers distant targets until
they are within 200 ms; STOP clears both deferred and device queues.

プロジェクト全体の制作順と確定事項は [`../PROJECT_PLAN.md`](../docs/PROJECT_PLAN.md) を参照。この文書はWeb実装内部だけを扱う。
外部入力との契約は [`INPUT_PROTOCOL.md`](INPUT_PROTOCOL.md) を参照。

The browser prototype is split into four logical layers inside `app.js` (markup stays in `index.html`, base styles in `app.css`; both were inline in `index.html` until 2026-10-28).

1. Input adapters call `handleInput()` with a neutral command such as:
   `{ type: "trigger", channelId: "left", strength: 1 }`.
   The same entry point accepts `start`, `stop`, `mute`, `mode`, and `level`.
2. `triggerSound()` validates the channel and schedules against the Web Audio clock.
3. `SOUND_ENGINES` selects the METAL or PING-PONG renderer.
4. `OUTPUT_CHANNELS` and the per-mode gain buses route the result to output.

Future microcontroller input should only need a new adapter that converts its
wireless message into the same neutral command. It must not call a synthesizer
or sample player directly.

The browser exposes this adapter boundary as `window.PingApp.handleInput()` and
a read-only snapshot through `window.PingApp.getState()`.

The repeating left/right sequence uses a 25 ms look-ahead timer to reserve the
next 225 ms of sound on `AudioContext.currentTime`, starting 200 ms ahead to allow
light to precede sound. Manual strikes reserve 12 ms without physical lights, or
a baseline 35 ms with lights, adding any required negative performance offset and
negative calibration headroom. These are scheduling margins, not measured input
latency. Calibration tests retain their separate 250 ms reservation. The empty
animation-frame loop has been removed; rendering does not define audible timing.

`exhibition.js` supplies the shared operator panel (connection, performance,
details). It temporarily reparents existing sound and performance controls rather
than duplicating engines or control IDs, then restores them on close. Its
`setPerformanceGuard()` callback gates both UI and controller start/strike commands
on explicit preparation, output confirmation and real-light readiness. PC-only
preview is an explicit session choice. Stop and mute remain available. The panel
refreshes at 500 ms and skips DOM/history updates while closed.

Serial clock samples begin immediately before the writer dispatches, excluding
browser-side write queue delay. Periodic synchronization uses the best of three
round-trip samples. Queued ATs carry a generation invalidated by STOP; stale or
expired ATs are not sent after waiting for a writer. Device timestamps are derived
from the latest clock map at dispatch. Diagnostic RTT and minimum send margin are
not measurements of physical audio/light error. The firmware avoids redundant
GPIO writes and checks deadlines between bounded 16-byte input batches and after
commands. The USB protocol and fail-closed thresholds are unchanged.

`performance-modes.js` defines author/visitor/auto command policy and a pure,
bounded automatic profile (120-second default). `handleInput()` applies role
policy before preparation guards. The audio-clock scheduler evaluates automatic
phase/offset/tempo at beat reservation time; it does not add a UI timer or depend
on animation frames. CHAOS reservations use the same profile at their own target
times. Automatic random events are at least 300 ms apart per channel. Sound mode,
gain and calibration are never automated. Mode changes stop and mute, leave
calibration, and restore manual expressive settings when leaving auto. Mute
freezes development; stop resets it. Mode/running state are not persisted. Saved
auto configuration is normalized and manual preset values are not overwritten by
the automatic timeline. UI role selection is an operator convenience, not an
authentication boundary.

`OUTPUT_CHANNELS` currently defines `left` and `right`. Additional speaker
channels can be added to this map without changing the input-command format.

The gain path is:

```text
sound voice -> METAL or PINGPONG level -> MASTER level -> limiter -> device
```

The three level controls use a squared 0–100 curve, giving finer adjustment at
quiet levels. `SAVE SETTINGS` stores the current mode, phase, interval, sound
parameters, and output levels in browser local storage. `RESET DEFAULTS`
removes that saved preset and reapplies the built-in defaults.

## Offline runtime

`service-worker.js` uses the versioned asset list in `offline-assets.js` as a
network-first cache. During normal development it takes fresh files from the
local server. If the server is temporarily unavailable, it falls back to the
cached page, scripts, PING-PONG manifest, and the single cleaned rally WAV.
`offline-assets.test.cjs` prevents a manifest pair from being omitted from the
cache list.
