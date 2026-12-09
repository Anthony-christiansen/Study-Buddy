#!/usr/bin/env python3
"""Build pregenerated lecture audio (MP3, one file per chapter) with Kokoro-82M (Apache-2.0).

Input: the JSON written by tools/lectures-export.mjs (spoken segments + chapter text hashes).
Output: <out>/<lecture-id>/<chapter>.mp3 and <out>/manifest.json with durations, segment
timings (for transcript highlighting), word counts and the MEASURED words-per-minute.

Calibration: each chapter is synthesised, joined with fixed pauses, then time-stretched with
ffmpeg atempo so that words / duration = 150 WPM at 1x. Playback at 1.25x and 1.5x is exact
multiples of the measured file (187.5 and 225 WPM). Chapters whose text hash is unchanged are
skipped, so the build is incremental.

The narrator (Kokoro voice id and phonemizer language) comes from the collection's `narrator`
(platform default: bf_lily, en-gb). --voice/--lang override it for an experiment. Each chapter
records the voice it was made with; a chapter is rebuilt when its text OR the narrator changes,
and the player never plays audio whose voice differs from the collection's narrator.

Usage:
  python tools/lectures_build_audio.py segs.json courses/d465/lectures/audio \
      --model kokoro-v1.0.onnx --voices voices-v1.0.bin [--voice bf_lily] [--lang en-gb] [--only ID ...]
Requires: pip install kokoro-onnx soundfile numpy; ffmpeg on PATH. Not run in CI.
"""
import argparse, json, os, subprocess, sys, tempfile, time
import numpy as np
import soundfile as sf

TARGET_WPM = 150.0
GAP = {"title": 0.7, "para": 0.55, "prompt": 2.2, "answer": 0.8}  # seconds of silence AFTER a segment
SR = 24000
BITRATE = "40k"


def synth(k, text, voice, speed, lang):
    samples, sr = k.create(text, voice=voice, speed=speed, lang=lang)
    assert sr == SR, sr
    return np.asarray(samples, dtype=np.float32)


NATURAL = (0.93, 1.07)  # keep the final time-stretch this close to 1 for natural delivery


def build_chapter(k, ch, voice, speed, lang, dest):
    """Synthesise, and if reaching 150 WPM would need more than a small time-stretch, synthesise again
    at an adjusted speaking speed (Kokoro's own pacing sounds more natural than stretching)."""
    info = _build(k, ch, voice, speed, lang, dest)
    if not (NATURAL[0] <= info["tempo"] <= NATURAL[1]):
        speed2 = max(0.7, min(1.2, speed * info["tempo"]))
        info2 = _build(k, ch, voice, speed2, lang, dest)
        info = info2 if abs(info2["tempo"] - 1) < abs(info["tempo"] - 1) else _build(k, ch, voice, speed, lang, dest)
    return info


def _build(k, ch, voice, speed, lang, dest):
    parts, marks, t = [], [], 0.0
    for seg in ch["segments"]:
        a = synth(k, seg["speak"], voice, speed, lang)
        dur = len(a) / SR
        marks.append({"para": seg["para"], "kind": seg["kind"], "start": t, "end": t + dur})
        gap = GAP.get(seg["kind"], 0.5)
        parts += [a, np.zeros(int(gap * SR), dtype=np.float32)]
        t += dur + gap
    audio = np.concatenate(parts)
    words = sum(s["words"] for s in ch["segments"])
    raw_dur = len(audio) / SR
    raw_wpm = words / raw_dur * 60
    tempo = TARGET_WPM / raw_wpm  # atempo > 1 speeds up (raises WPM), < 1 slows down
    tempo = min(2.0, max(0.5, tempo))
    with tempfile.TemporaryDirectory() as td:
        wav = os.path.join(td, "c.wav")
        sf.write(wav, audio, SR)
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", wav, "-filter:a", f"atempo={tempo:.5f}",
                        "-ac", "1", "-ar", str(SR), "-codec:a", "libmp3lame", "-b:a", BITRATE, dest], check=True)
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", dest],
                         capture_output=True, text=True, check=True)
    duration = float(out.stdout.strip())
    scale = duration / raw_dur
    for m in marks:
        m["start"] = round(m["start"] * scale, 2)
        m["end"] = round(m["end"] * scale, 2)
    return {"duration": round(duration, 2), "words": words, "rawWpm": round(raw_wpm, 1), "tempo": round(tempo, 4), "synthSpeed": round(speed, 3),
            "measuredWpm": round(words / duration * 60, 1), "segments": marks}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("segs"); ap.add_argument("out")
    ap.add_argument("--model", required=True); ap.add_argument("--voices", required=True)
    ap.add_argument("--voice"); ap.add_argument("--lang"); ap.add_argument("--speed", type=float, default=0.92)
    ap.add_argument("--only", nargs="*")
    ap.add_argument("--retune", action="store_true", help="rebuild chapters whose stretch is outside the natural range")
    a = ap.parse_args()
    from kokoro_onnx import Kokoro
    k = Kokoro(a.model, a.voices)
    data = json.load(open(a.segs))
    narr = data.get("narrator") or {}
    a.voice = a.voice or narr.get("voice") or "bf_lily"
    a.lang = a.lang or narr.get("lang") or ("en-gb" if a.voice.startswith("b") else "en-us")
    os.makedirs(a.out, exist_ok=True)
    mpath = os.path.join(a.out, "manifest.json")
    manifest = json.load(open(mpath)) if os.path.exists(mpath) else {}
    manifest_voice_before = manifest.get("voice", "af_heart")
    manifest.update({"schema": 1, "courseId": data["courseId"], "engine": "Kokoro-82M v1.0 (Apache-2.0) via kokoro-onnx",
                     "voice": a.voice, "lang": a.lang, "synthSpeed": a.speed, "targetWpm": TARGET_WPM, "format": f"mp3 mono {SR} Hz {BITRATE}bps"})
    lecs = manifest.setdefault("lectures", {})
    live_ids = {l["id"] for l in data["lectures"]}
    for stale in [x for x in lecs if x not in live_ids]:
        del lecs[stale]
    for lec in data["lectures"]:
        if a.only and lec["id"] not in a.only:
            continue
        entry = lecs.get(lec["id"], {"chapters": []})
        old = {c["index"]: c for c in entry.get("chapters", [])}
        chapters = []
        os.makedirs(os.path.join(a.out, lec["id"]), exist_ok=True)
        for ch in lec["chapters"]:
            rel = f"{lec['id']}/{ch['index']}-{a.voice}.mp3"
            dest = os.path.join(a.out, rel)
            prev = old.get(ch["index"])
            natural = NATURAL[0] <= prev.get("tempo", 1) <= NATURAL[1] if prev else True
            if prev and prev.get("hash") == ch["hash"] and prev.get("voice", manifest_voice_before) == a.voice and prev.get("file") == rel and os.path.exists(dest) and (natural or not a.retune):
                chapters.append(prev); continue
            t0 = time.time()
            info = build_chapter(k, ch, a.voice, a.speed, a.lang, dest)
            chapters.append({"index": ch["index"], "hash": ch["hash"], "voice": a.voice, "file": rel, **info})
            print(f"{lec['id']} ch{ch['index']}: {info['duration']:.0f}s raw {info['rawWpm']} WPM -> {info['measuredWpm']} WPM "
                  f"(tempo {info['tempo']}) in {time.time()-t0:.0f}s", flush=True)
        # drop files of chapters that no longer exist
        keep = {c["file"] for c in chapters}
        for f in os.listdir(os.path.join(a.out, lec["id"])):
            if f"{lec['id']}/{f}" not in keep:
                os.remove(os.path.join(a.out, lec["id"], f))
        lecs[lec["id"]] = {"chapters": chapters, "duration": round(sum(c["duration"] for c in chapters), 2)}
        json.dump(manifest, open(mpath, "w"), indent=1)
    json.dump(manifest, open(mpath, "w"), indent=1)


if __name__ == "__main__":
    main()
