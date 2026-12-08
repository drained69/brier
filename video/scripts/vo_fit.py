"""
Prepare the Higgsfield narration clips for the timeline.

  vo/NN.wav (raw downloads)  ->  public/audio/vo/NN.wav + src/generated/vo-durations.json

For each clip: trim leading/trailing silence, shorten any pause longer than
MAX_PAUSE to MAX_PAUSE (TTS sometimes leaves ~1 s gaps mid-sentence), and
loudness-normalise to -16 LUFS so every line sits at the same level.
The measured lengths drive src/timeline.ts, so the picture follows the voice.

  python3 scripts/vo_fit.py
"""
import array, json, os, subprocess, sys, tempfile, wave

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
RAW, OUT = os.path.join(ROOT, "vo"), os.path.join(ROOT, "public/audio/vo")
SR, MAX_PAUSE, KEEP_PAUSE, THRESH = 48000, 0.5, 0.42, 10 ** (-42 / 20) * 32768
os.makedirs(OUT, exist_ok=True)

def ff(*a):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True)

def read(p):
    w = wave.open(p)
    assert w.getframerate() == SR and w.getnchannels() == 1 and w.getsampwidth() == 2, p
    return array.array("h", w.readframes(w.getnframes()))

def write(p, a):
    w = wave.open(p, "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(a.tobytes()); w.close()

def tighten(a):
    win = SR // 100  # 10 ms frames
    loud = [max(abs(x) for x in a[i:i + win]) > THRESH for i in range(0, len(a), win)]
    out, i, n = array.array("h"), 0, len(loud)
    while i < n:
        if loud[i]:
            out.extend(a[i * win:(i + 1) * win]); i += 1; continue
        j = i
        while j < n and not loud[j]: j += 1
        frames = j - i
        if frames * win / SR > MAX_PAUSE:  # keep the head and tail of the pause, drop the middle
            keep = int(KEEP_PAUSE * SR / win)
            head = keep // 2
            out.extend(a[i * win:(i + head) * win]); out.extend(a[(j - (keep - head)) * win:j * win])
        else:
            out.extend(a[i * win:j * win])
        i = j
    return out

clips = sorted(f for f in os.listdir(RAW) if f[:2].isdigit() and f.endswith(".wav"))
if len(clips) != 41: sys.exit(f"expected 41 clips in vo/, found {len(clips)}")
durs = []
with tempfile.TemporaryDirectory() as tmp:
    for f in clips:
        t1 = os.path.join(tmp, f)
        ff("-i", os.path.join(RAW, f), "-af",
           "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03,areverse,"
           "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.06,areverse",
           "-ac", "1", "-ar", str(SR), "-c:a", "pcm_s16le", t1)
        t2 = os.path.join(tmp, "t_" + f)
        write(t2, tighten(read(t1)))
        dst = os.path.join(OUT, f)
        ff("-i", t2, "-af", "loudnorm=I=-16:TP=-2:LRA=7,aresample=48000", "-ac", "1", "-c:a", "pcm_s16le", dst)
        d = len(read(dst)) / SR
        durs.append(round(d, 3))
        print(f"{f}  {d:5.2f}s")
json.dump(durs, open(os.path.join(ROOT, "src/generated/vo-durations.json"), "w"))
print(f"{len(durs)} clips, {sum(durs):.1f} s of speech -> public/audio/vo/, src/generated/vo-durations.json")
