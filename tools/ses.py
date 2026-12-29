"""Records the narration of data/lessons.json with an open speech model on this Mac (VoxCPM2, Apache-2.0, through mlx-audio).
  python tools/ses.py names                              write the clip names into data/lessons.json (a: narration, b: words after a question)
  python tools/ses.py record <voice.wav> [lesson ...]    record what is missing into ses/, always in the voice of voice.wav"""
import hashlib, json, os, pathlib, re, subprocess, sys, tempfile, time
A = pathlib.Path(__file__).resolve().parent.parent; F = A / 'data/lessons.json'; OUT = A / 'ses'; WAV = pathlib.Path(os.environ.get('SES_WAV', tempfile.gettempdir())) / 'ses-wav'
VOICE = 'v1'  # change it when the voice changes, so that phones fetch the new clips
name = lambda t: hashlib.sha256((VOICE + t).encode()).hexdigest()[:12]

def clips(l):
    for s in l['scenes']:
        yield s, 'a', s['say']
        if s.get('after'): yield s, 'b', s['after']

ONES = ['', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz']; TENS = ['', 'on', 'yirmi', 'otuz', 'kırk', 'elli', 'altmış', 'yetmiş', 'seksen', 'doksan']
def number(n):
    if n == 0: return 'sıfır'
    w = []
    if n >= 1000: w += ([] if n // 1000 == 1 else [number(n // 1000)]) + ['bin']; n %= 1000
    if n >= 100: w += ([] if n // 100 == 1 else [ONES[n // 100]]) + ['yüz']; n %= 100
    return ' '.join(w + [x for x in (TENS[n // 10], ONES[n % 10]) if x])

EN1 = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(); EN10 = 'x x twenty thirty forty fifty sixty seventy eighty ninety'.split()
two = lambda n: EN1[n] if n < 20 else EN10[n // 10] + ('-' + EN1[n % 10] if n % 10 else '')
def year(m):
    n, many = int(m[1]), m[2]; a, b = divmod(n, 100)
    w = 'two thousand' + (f' and {two(b)}' if b else '') if 2000 <= n < 2010 else f'{two(a)} hundred' if not b else f'{two(a)} oh {two(b)}' if b < 10 else f'{two(a)} {two(b)}'
    return (w[:-1] + 'ies' if w.endswith('y') else w + 's') if many else w

def spoken(t):
    """what the voice should say: figures and abbreviations in words, English left as it is"""
    out = []
    for i, p in enumerate(re.split(r'«(.+?)»', t)):
        if i % 2:
            p = re.sub(r'(^|\s)-ing\b', r'\1ing', p); p = re.sub(r'\b(1\d{3}|20\d\d)(s?)\b', year, p.replace('10,000', 'ten thousand')); p = re.sub(r'\b(\d\d?)\b', lambda m: two(int(m[1])), p); p = re.sub(r'\bV([123])\b', lambda m: 'V ' + ['one', 'two', 'three'][int(m[1]) - 1], p); out.append(p.replace(' / ', ', ').replace('...', ',')); continue
        p = re.sub(r'\bYDS\b', 'ye de se', p)
        p = re.sub(r'(\d+),(\d+)', lambda m: number(int(m[1])) + ' virgül ' + number(int(m[2])), p)
        p = re.sub(r"(\d+)('?)", lambda m: number(int(m[1])), p); out.append(p)
    return re.sub(r'\s+', ' ', ''.join(out)).strip()

def main():
    L = json.loads(F.read_text())
    if sys.argv[1:2] == ['names']:
        for l in L:
            for s, k, t in clips(l): s[k] = name(t)
        F.write_text(json.dumps(L, ensure_ascii=False, separators=(',', ':'))); print(sum(1 for l in L for _ in clips(l)), 'clips'); return
    import numpy as np, soundfile as sf, mlx.core as mx
    from mlx_audio.tts.utils import load
    voice, only = sys.argv[2], sys.argv[3:]; m = load('mlx-community/VoxCPM2-bf16'); OUT.mkdir(exist_ok=True); WAV.mkdir(exist_ok=True); n = work = sound = 0
    for l in L:
        if only and l['id'] not in only: continue
        for s, k, t in clips(l):
            h = name(t); w = WAV / f'{h}.wav'
            if (OUT / f'{h}.m4a').exists(): continue
            text = spoken(t); best = None
            for seed in range(4):  # a take that is much too short or too long skipped or repeated something: take it again
                mx.random.seed(seed + 11); b = time.time(); r = next(m.generate(text, ref_audio=voice, inference_timesteps=16, cfg_value=2.0)); a = np.array(r.audio).squeeze(); work += time.time() - b
                sr = getattr(r, 'sample_rate', 48000); rate = len(text) / (len(a) / sr); off = abs(rate - 15.5)
                if best is None or off < best[0]: best = (off, a, sr, rate)
                if 11.5 < rate < 20: break
            sf.write(w, best[1], best[2]); n += 1; sound += len(best[1]) / best[2]
            # even loudness, no long silence at the ends, small mono file every phone plays
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(w), '-af', 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.08,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.25,areverse,loudnorm=I=-17:TP=-1.5:LRA=11', '-ar', '32000', '-ac', '1', '-c:a', 'aac', '-b:a', '56k', '-movflags', '+faststart', str(OUT / f'{h}.m4a')], check=True)
            print(l['id'], h, round(best[3], 1), 'chars/s', '' if 11.5 < best[3] < 20 else 'CHECK', f'{n} done, {sound / 60:.1f} min of sound in {work / 60:.1f} min', flush=True)

if __name__ == '__main__': main()
