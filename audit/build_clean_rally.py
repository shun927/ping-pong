"""Clean the original single rally timbre; reference recordings are not playlist items."""
from pathlib import Path
import json
import wave
import numpy as np
from scipy import signal

ROOT = Path(__file__).resolve().parents[1]
FOLDER = ROOT / 'web/assets/pingpong-pairs'
TABLE = .120272

with wave.open(str(FOLDER/'pair-01.wav'), 'rb') as f:
    rate = f.getframerate()
    original = np.frombuffer(f.readframes(f.getnframes()), dtype='<i2').astype(float)/32768

# Preserve the real attacks and short resonances. Do not carry background voices,
# footsteps or other events from the recorded tail into the shared room effect.
filtered = signal.sosfilt(signal.butter(2, 140, btype='highpass', fs=rate, output='sos'), original)
envelope = np.zeros(len(original))
windows = [(0, .070), (TABLE-.005, TABLE+.080)]
for begin, end in windows:
    a, b = round(begin*rate), round(end*rate)
    window = np.ones(b-a)
    fade_in, fade_out = round(.001*rate), round(.025*rate)
    window[:fade_in] *= np.sin(np.linspace(0, np.pi/2, fade_in))**2
    window[-fade_out:] *= np.cos(np.linspace(0, np.pi/2, fade_out))**2
    envelope[a:b] = np.maximum(envelope[a:b], window)
clean = filtered*envelope
clean = clean[:round((TABLE+.080)*rate)]
pcm = np.round(clean*32767).astype('<i2')
with wave.open(str(FOLDER/'rally-clean.wav'), 'wb') as f:
    f.setparams((1, 2, rate, 0, 'NONE', 'not compressed'))
    f.writeframes(pcm.tobytes())
manifest = [dict(file='rally-clean.wav', source='ping-pong-table-tennis.mp3',
                 derivedFrom='pair-01.wav', tableOffset=TABLE,
                 tableToPaddleDb=-10.22, extraImpacts=0,
                 processing='140 Hz high-pass, two tapered impact windows; recorded background tail excluded')]
(FOLDER/'manifest.json').write_text(json.dumps(manifest, indent=2)+'\n', encoding='utf-8')
# Samples between the two impacts are exactly silent, not merely attenuated.
a, b = round(.070*rate), round((TABLE-.005)*rate)
assert np.max(np.abs(pcm[a:b])) == 0
print(f'One clean rally, {len(clean)/rate:.3f}s; background gap is silent.')
