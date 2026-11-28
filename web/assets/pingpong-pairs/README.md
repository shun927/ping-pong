# Single cleaned rally sound

2026-10-18 correction: the supplied recordings are references for refining one
sound, not additional playlist items. Runtime manifest/bundle/offline cache now
contain only `rally-clean.wav`, derived from the original `pair-01.wav`.
The earlier source WAVs remain as source material and are not played.

`audit/build_clean_rally.py` applies a gentle 140 Hz high-pass and keeps two
smooth windows: paddle 0–70 ms; table 115–200 ms (attack offset 120.272 ms).
The gap is exactly silent, and the later recorded background is excluded.
This removes recorded background outside these impact windows rather than
claiming speech separation from audio that overlaps an attack.

The direct sound always uses this single cleaned phrase, without random sample
or pitch changes. A shared stereo convolver supplies the spatial
decay from the cleaned impacts; it does not reuse the noisy recorded tail.
The additional 0.9 s response is generated, not a measured room impulse.
The space control adjusts its send from 0 to 32%. Both paths go through
PING-PONG volume, master and limiter, including mute.

The comparison control offers A (previous fixed playback) and B (connected
rally). B moves the same cleaned paddle/table windows in time without changing
their playback rate, places each impact at a fixed point, and follows a smooth
16-stroke strength/interval curve. Both use the same room, source and level
settings. It adds no recorded background or extra timbre. The mean interval and
mean-square strength remain the same. A/B remain selectable as previous versions
under the archive disclosure. An A listening copy is saved
at `output/audio/archive/pingpong-before-connected.wav`.

C (DEPTH) is a preserved previous version, based on B. It keeps exactly the same
timing and strength sequence, makes the table body slightly shorter and quieter,
narrows its direct stereo placement, and increases its reflected/direct ratio.
It adds damped shared early reflections from the same cleaned impacts; both
reflection layers are silent at space=0. No recorded background is reintroduced.
G is the current default on startup/reset. C's original 400 ms and 250 ms examples are
preserved in `output/audio/archive/pingpong-depth-v1*.wav`.

D (FLOW) is a preserved user-preferred version. It retains C's complete spatial
renderer and timbre. Gradually blended pressure targets link strength, stroke
interval and bounce timing across adjacent strokes without the old 16-hit cycle.
There is no per-hit sample randomization or pitch change. The deterministic
profile can be restarted for comparison; audio and light share the same times.

E (ROOM) is the next optional comparison. D/E share the same dry impact
waveforms, motion profile, early reflections and space control. E's late room
response instead has shorter high-frequency decay and a thin longer low-band
tail (generated frequency-dependent response, not recorded room/background).
Tests compare actual dry output, total output energy, late stereo decay,
mute and the tempo extremes. `audit/verify-room-audio.cjs` renders D/E long
examples and E at 250/400 ms. Original D listening files are preserved under
`output/audio/archive/pingpong-flow-v1*.wav`; no original source files change.

The user preferred D to E, then found F easier to hear. G is now the default; A–F are retained
under the archive disclosure. The next main comparison is F (ATTACK): exactly
the D motion/depth/room setup, with a smooth gain lift up to 8% on the direct
paddle's first 12 ms only. The table and room sends retain the original signal.
`audit/verify-attack-audio.cjs` verifies the 12 ms change window with linear
diagnostic rendering, unchanged isolated room output, real limiter headroom,
small total-energy difference, mute and fast/slow/pitch extremes. It exports
`pingpong-F-attack.wav`, `pingpong-F-attack-250ms.wav`, and
`pingpong-F-attack-long.wav`, with `pingpong-D-attack-comparison.wav` as the
matched 400 ms / 22 s reference.

Rebuild with `node tools/build-rally-bundle.cjs` after cleaning. The embedded
bytes support file:// and HTTP equally. Playback waits for decoding and reports
an error if the sound cannot load, without a synthetic fallback.

Browser-rendered preview: `output/audio/pingpong-spatial-preview.wav`.
`audit/verify-spatial-audio.cjs` checks the single sound, stereo room decay,
zero added room at space=0, master mute and render headroom.
It also exports `output/audio/pingpong-A-current.wav` and
`output/audio/pingpong-B-connected.wav`, both at a nominal 400 ms interval, and
checks that their total energy differs by less than 15%.
`pingpong-C-depth.wav` matches B's 400 ms test setup; `pingpong-C-depth-250ms.wav`
uses the default 250 ms interval. C/B total signal energy must also remain within
15%, and C's table/paddle energy ratio must be lower. These are signal checks,
not a claim of having listened or established which version sounds better.
`pingpong-D-flow.wav` and `pingpong-D-flow-250ms.wav` use the same conditions as
their C counterparts; `pingpong-C-depth-long.wav` and `pingpong-D-flow-long.wav`
provide 22 s files for longer listening. D/C energy is checked within 10%, with
additional fast/slow playback and mute checks.

Original source/license note: `../pingpong-user/README.md`.
The two newly supplied reference files are not embedded or replayed:
`レコーディング (2).m4a` and `VSQSE_0061_pingpong_04.mp3`.

F listening copies are preserved under `output/audio/archive/pingpong-attack-v1*.wav`. D remains directly selectable for comparison and restoration.

G (BOUNCE) is the user-adopted standard; F remains preserved. G preserves
the F paddle attack, all impact times, pitch, pan/depth and room settings. Only
the table gain and body decay follow the existing stroke pressure: ±8% gain and
±10% body-decay time constant, returning exactly to F at neutral pressure.
The table's reflection input follows that changed table response. The same
single cleaned recording is used. `audit/verify-bounce-audio.cjs` verifies strong,
soft and neutral responses, isolated paddle equality, unchanged impact timing,
small overall energy difference, mute and tempo/pitch extremes. Listening files
are `pingpong-G-bounce.wav`, `pingpong-G-bounce-250ms.wav`, and
`pingpong-G-bounce-long.wav`, with `pingpong-F-bounce-comparison.wav` as the
matched 400 ms / 22 s reference. A–F remain under the archive disclosure.


H (PLACEMENT) is a preserved comparison using the complete G engine and room.
Only direct paddle/table pan magnitudes narrow from .82/.38 to .70/.30. The
left/right direction and opposite rebound remain intact, and direct channel
power is conserved by the same panner. `audit/verify-placement-audio.cjs`
validates actual isolated room equality, direct power, direction/narrowing,
matching times and energy, mute and tempo/pitch extremes. Listening copies are
`pingpong-H-placement.wav`, `pingpong-H-placement-250ms.wav`, and
`pingpong-H-placement-long.wav`, with `pingpong-G-placement-comparison.wav`
as the matched 400 ms / 22 s reference. Adopted G files are preserved under
`output/audio/archive/pingpong-bounce-v1*.wav`.

The user clarified that the piece should retain strong left/right positioning
and use sound/light mismatch to create confusion. H's inward direction is not
the current improvement path. I (SEPARATION) preserves G's paddle placement
and widens only the opposite table hit (.38 → .62 pan magnitude), using exactly
the G motion, tone, pressure coupling and room. No light mapping/offset changes.
G/I are the current main choices; A–F/H remain under history. The sound-energy,
direction, timing, room and limit checks are in `audit/verify-separation-audio.cjs`.
Matched examples: `pingpong-G-separation-comparison.wav` and
`pingpong-I-separation-long.wav` (400 ms / 22 s), plus I at 250/400 ms.
