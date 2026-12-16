# Lecture Mode specification (v2.6.0)

Lecture Mode is a platform feature, not a D465 feature. Any engine course gets it as soon as its
manifest names a lecture collection. This document is the contract for content authors and for
future changes to the player.

## 1. Purpose and limits

- Lets the learner cover a whole course by listening (driving, walking, exercising), with a full
  readable transcript for every lecture.
- **Listening is exposure, not evidence.** Lecture events never feed mastery, scheduling or
  readiness. They earn small, capped engagement XP only (section 6). Only practice attempts count
  as evidence.
- Lectures are original explanatory scripts. They must not copy or paraphrase official WGU
  assessment items, and they must not state cut scores, weights or pass probabilities.

## 2. Architecture

| Layer | File | Responsibility |
|---|---|---|
| Content | `courses/<id>/lectures/index.js` (+ module files) | Lecture collection: metadata, transcripts, pronunciation lexicon |
| Audio (optional) | `courses/<id>/lectures/audio/` | Pregenerated MP3 per chapter plus `manifest.json` |
| Text model | `src/lecture/text.js` | What is spoken: segments, word counts, durations, speaking rates, text hashes, spoken forms |
| Engine | `src/lecture/model.js` | Catalog, course order, playlists, progress, completion, exposure, XP, storage validation and merge |
| Playback | `src/lecture/player.js` | One app-wide player: recorded-audio engine and device-voice engine, Media Session, position saving |
| UI | `src/ui/lectures.js` | Lecture hub, lecture page with transcript, mini-player, dashboard card, concept-page line |
| Tools | `tools/lectures-export.mjs`, `tools/lectures_build_audio.py` | Export spoken segments; build calibrated audio offline |

The course manifest opts in with `banks.lectures: "./lectures/index.js"`. The collection is
loaded on demand (`app.lectures(courseId)`), so other pages do not pay for it. Archived engine
courses keep their lectures and listening history; legacy (archived HTML) and planned courses
show an explanatory message instead.

## 3. Content standard

### 3.1 Collection

```js
export default {
  schema: 1,
  courseId: "d465",
  contentVersion: "1.0.0",          // bump on any transcript change
  audio: "./audio/manifest.json",   // optional
  pronounce: { "SQL": "sequel" },   // spoken forms; whole word, case-sensitive
  lectures: [ /* lecture objects */ ]
};
```

### 3.2 Lecture

| Field | Meaning |
|---|---|
| `id` | `<course>.lec.<slug>`, unique and stable (progress is keyed by it) |
| `kind` | `concept` (full lecture), `review` (condensed exam review) or `orientation` |
| `module` | Course module (competency) id |
| `concepts` | Concept ids covered (empty for orientation) |
| `title`, `objectives[]` | Learning objectives, stated as outcomes |
| `difficulty` | 1–3 |
| `prerequisites[]` | Concept ids this lecture builds on |
| `sources[]` | Keys into `course.sources` |
| `version` | Per-lecture integer version |
| `chapters[]` | `{ title, blocks[] }` |
| `summary[]` | Key points, read aloud as a generated final "Summary" chapter |

A block is one of:

- a string: one spoken paragraph, which is also one transcript paragraph;
- `{ prompt, answer }`: a retrieval prompt. The player says "Quick check." and the question, leaves a 2.2-second thinking gap (plus the optional extra pause), then says "Here's the answer." and the answer;
- `{ code }`: shown in the transcript only and never read aloud. The paragraph before it must already explain the code in words.

Word count, chapter markers, retrieval prompts and durations are derived from this structure; they are never typed by hand.

### 3.3 Writing for the ear

- Conversational, second person, short sentences. One idea per paragraph. Paragraphs under about 1,200 characters (tested).
- Explain code in words, as you would read it to a colleague over the phone. Raw symbols (backticks, braces, `<-`, `|>`, `==`) are not allowed in spoken text (tested).
- Concept lectures need:
  - at least three chapters;
  - at least 500 words;
  - at least two retrieval prompts and at least two objectives;
  - a worked business example;
  - the common mistakes;
  - links to the same task in the other tools (spreadsheet, SQL and R);
  - a summary.
- Exam reviews are condensed: the key distinctions, plus at least one prompt.
- Every concept must have a concept lecture and appear in at least one exam review. Every module must have a concept lecture (tested).
- No paragraph may be repeated verbatim across lectures (tested). Reviews restate ideas in new, shorter words.
- No held-out assessment stem may appear in a lecture (tested).

## 4. Speaking rates and durations

| Speed | Multiplier | Target pace |
|---|---|---|
| Normal | 1× | 150 WPM |
| Fast | 1.25× | 187.5 WPM |
| Accelerated | 1.5× | 225 WPM |

- **Estimates:** `seconds = transcript words / (150 × multiplier) × 60`. Every listed duration (lecture, playlist, course, remaining) uses this formula and the speed you selected.
- **Recorded audio:** each chapter is synthesised, then time-stretched with ffmpeg `atempo` so that words ÷ duration = 150 WPM. The measured WPM is stored per chapter. Playback uses `playbackRate` 1, 1.25 or 1.5 with pitch preserved, so the measured pace is exactly 150, 187.5 or 225 WPM.
- **Device voice:** browsers do not guarantee a WPM for a given `rate`.
  - The starting calibration is 165 WPM at rate 1.0, taken from the owner's OHS study-guide table (145 WPM ≈ rate 0.88, 175 ≈ 1.10).
  - Each spoken sentence is timed, and a running calibration is stored per voice.
  - The player shows the target WPM and the measured WPM separately.
- The selected speed is a platform setting (`platform.settings.listen.rate`), so it applies to every course and survives reloads.

## 5. Playback

- **One player for the whole app** (`app.player`). Route changes do not stop it, and the mini-player shows it on every page.
- **Engine choice per chapter.**
  - Recorded audio is used when the manifest has the chapter and its stored text hash (FNV-1a of the spoken text) matches the current transcript.
  - Otherwise the device voice is used: if no recording exists, if the recording is stale, if the recording fails to load, or if you chose the device voice in settings.
- **Device voice** reuses the OHS pattern:
  - one utterance per sentence, which avoids Chrome's long-utterance cutoff;
  - a 250 ms watchdog that moves on when speech stalls;
  - voice selection from the device's English voices.
- **Where you are (2.4.0).** The Lectures page opens with the **Continue Listening** card. It shows the module, lecture, chapter, the time in the chapter and the time left in the lecture at the selected speed, and has one large Resume, Pause or Play-next button. Below it is the **course playlist**:
  - a collapsible list of modules, then lectures, then chapters;
  - it opens and scrolls (inside the list only) to the active lecture and chapter;
  - one tap plays or resumes a lecture, or jumps to a chapter.

  Status marks are ✓ Completed, ◐ In progress, ▶ Now playing (highlighted) and ○ Not started, each with a text label for screen readers. A lecture is "in progress" once a chapter was heard or its saved place is past 5 seconds. The lecture page has the same list in a drawer.
- **Controls:**
  - persistent on the lecture page and in the mini-player on every other page, phones included, each at least 44 × 44 px: previous chapter, back 15 seconds, play and pause, forward 30 seconds, next chapter;
  - a draggable progress bar (range input, 44 px touch area; drag, tap or arrow keys) with elapsed and remaining chapter time. It seeks on release; seeking never counts as listening. With the device voice it seeks to the nearest sentence;
  - previous lecture, **skip lecture** (moves on without marking anything heard or completed, keeps the skipped lecture's place) and restart lecture;
  - speed;
  - voice source and voice;
  - optional extra thinking pause (0, 5 or 10 seconds);
  - automatic advance to the next lecture.

  Times are shown in listening time at the selected speed, so the remaining time shrinks at 1.5×, as in audiobook apps.
- **Positions.** Each lecture keeps its own place in `listening.perLecture[lectureId]` = `{ch, t, seg, ts}`; `listening.pos` is the most recent one plus its playlist. The place is saved:
  - every 3 seconds while playing (5 seconds before 2.4.0);
  - on pause and seek;
  - when the chapter or lecture changes (the lecture being left is saved first);
  - when the page is hidden (`pagehide` or `visibilitychange`).

  Every route to another lecture (playlist, previous or next lecture, skip, automatic advance) resumes that lecture's own place. Finishing a lecture clears its place, so a replay starts at the beginning, and the Continue card moves on to the next lecture. Changing speed never moves the place. With recorded audio the time is unchanged; with the device voice the current sentence restarts at the new speed.
- **Restore on open.** When the app starts, the last lecture (`platform.lastListen`, else the active course's `listening.pos`) is loaded at its exact place, **paused**. The mini-player and Continue card show it, and one tap resumes. Browsers, including iOS Safari, block audio that starts without a user gesture, so playback is not started automatically.
- **Seeking needs HTTP range requests.** A browser can only seek in an MP3 when the server answers range requests with 206 Partial Content. GitHub Pages does. Python's `http.server` does not, so local testing uses `tools/serve.mjs`. Until the saved place is applied after a file loads, the player ignores the file's own 0:00 time updates.
- **Media Session.**
  - The lock screen, headset, steering-wheel and car controls get the title, chapter and artwork.
  - Supported actions: play, pause, stop, seek backward, seek forward, seek to, and previous and next track (mapped to chapters).
  - Pauses caused by the system (a call, a Bluetooth disconnect) are mirrored, not overridden.
- **iOS.** The first `play()` runs synchronously inside the tap handler. Lecture data is loaded before the button is shown, so no async work sits between the tap and `play()`.

### 5.1 What is and is not verified

- **Verified automatically:**
  - Chromium locally and in CI;
  - Firefox and WebKit (Playwright builds) in CI.

  Audio playback, rate changes during playback, pause and resume, persistence across reload, chapter progression, completion, auto-advance, the mini-player across navigation, Media Session metadata and the narrow-screen layout are covered. Since 2.4.0 the following are also covered:
  - restore after a refresh and after closing and reopening the app;
  - the playlist expanding and scrolling to where you are;
  - one-tap lecture and chapter jumps;
  - status marks;
  - scrubber drag;
  - back 15, forward 30, and previous and next chapter;
  - speed changes keeping the place;
  - switching lectures and back;
  - skipping a lecture;
  - finishing a lecture;
  - iPhone 13 (emulated) touch-target sizes.
- **Not verified:**
  - real iPhone Safari;
  - background playback with the screen locked;
  - lock-screen controls on a real device;
  - Bluetooth and car audio;
  - screen readers.

  An HTML `<audio>` element with Media Session is the approach most likely to keep playing with the screen locked on iOS. Device-voice speech usually stops when the screen locks. Neither is claimed until tested on a device.
- **Fallbacks seen in testing:**
  - Firefox with no audio output device (a headless CI runner) reports `MediaError 3: OnMediaSinkAudioError`; the player switches to the device voice and shows a message.
  - A browser that reports it cannot play `audio/mpeg` gets the device voice from the start.
- Extra thinking pauses use a timer, which a locked phone may delay. The built-in 2.2-second gap is part of the recording and is not affected.

## 6. Progress, exposure and XP

- **Storage.** Listening data is stored in the course record as `listening`:
  - `events`: append-only, capped at 20,000;
  - `pos`;
  - `perLecture`.

  It is validated on load, merged on import (union of events; the newer position wins; coverage from both records is combined; since 2.6.0, places and coverage saved at or before a lecture's latest completion are dropped, so an older backup cannot bring back a finished pass) and included in exports. Each place also records the narrator voice its time refers to (`v`); places without it date from before 2.5.0.
- **When a chapter counts as heard (2.5.0, 2.6.0).** When at least `lecture.minHeardShare` (default 0.6) of it has actually been played, measured as **coverage**: the chapter is divided into 100 equal slices, and a slice is marked when it has been played.
  - Recorded audio (since 2.6.0): coverage comes from the audio element's own record of played time (`audio.played`). It is complete however rarely the page receives updates (phones throttle them in the background) and never includes time skipped by a seek. 2.5.0 counted small forward steps between updates, so a chapter played with updates more than 3 seconds apart earned nothing (SB25-03).
  - Coverage is saved with the lecture's place (`perLecture[id].cov`, one 25-digit hex string per chapter), so listening before and after a pause, a reload or closing the app adds up.
  - Replaying a part marks nothing new, so repeating the same section can never earn the chapter. Seeks, skips and chapter jumps mark nothing.
  - The chapter is recorded as heard as soon as its coverage reaches the share, even if you stop before its end. It counts once per pass.
  - With the device voice, each sentence actually spoken marks its share of the chapter, by word position. A sentence the voice could not speak is not counted.
  - Before 2.5.0, credit was the seconds played since the chapter was opened. It was held in memory only, lost on reload, and counted replays again (audit findings SB24-01 and SB24-02).
- **When a lecture is complete.** When every chapter, including the summary, has been heard since the lecture's last completion. On completion the lecture's coverage is cleared, so a re-listen must cover all chapters again.
- **Reaching the end without completing (2.6.0).** If the last chapter ends while some chapter has not been heard in this pass (chapters were skipped), the coverage of every chapter is kept, the lecture's place moves to the start of the first chapter still to hear, and a notice says so. 2.5.0 deleted the place and all coverage here (SB25-01).
- **One position for both engines (2.6.0).** A place is a chapter, a time on the recording's timeline (seconds at 1×) and the segment that time falls in. Recorded segments and device-voice segments are the same list, so switching engine keeps the paragraph: the device voice starts at the segment the recording was playing, and the recording starts at the start of the segment the device voice was reading. The device voice's clock follows the recording's segment start times when a recording exists (SB25-04).
- **Several tabs (2.6.0).** When a lecture starts playing in one tab, any other tab that is playing pauses, saves its place and shows a notice (`BroadcastChannel` "study-buddy-player"). A tab adopts settings saved by another tab as soon as they change.
- **Import and restore (2.6.0).** Places brought in by an import or a restore are mapped to the current narrator at once, each earlier narrator with its own timings; a paused lecture re-reads its place. If an earlier narrator's timings cannot be loaded, its places wait for a later load (SB25-05).
- **XP** (`config.lecture`, range-checked):
  - 10 for the first completion;
  - 3 for a re-listen at least 3 days after the last award, at most 2 times per lecture;
  - at most 30 lecture XP per day.
- **Exposure.** Shown as Heard or Completed on the hub, the dashboard card and concept pages. It is always labelled as exposure, never as mastery.

## 7. Playlists

| Playlist | Rule |
|---|---|
| Complete course | Orientation, then each module in course order: concept lectures in concept order, then that module's exam review |
| Personalized study | Concepts in `rankConcepts` priority (baseline plus practice evidence), mastered concepts skipped, unheard lectures first, top 8 |
| Module selection | One module, or concepts you pick |
| Exam review | Every review lecture, in course order |
| Misconception review | Concepts with open misconception-journal entries; confident errors count 3, others 1 |
| Resume listening | The saved position, with its playlist |

Each playlist shows its lecture count and estimated duration at the selected speed.

## 8. Building audio for a course

```bash
node tools/lectures-export.mjs courses/<id>/lectures/index.js > /tmp/segs.json
python tools/lectures_build_audio.py /tmp/segs.json courses/<id>/lectures/audio \
  --model kokoro-v1.0.onnx --voices voices-v1.0.bin
```

- **Narrator.** The default narrator is **Lily** (Kokoro-82M voice `bf_lily`, British English, phonemizer `en-gb`; `DEFAULT_NARRATOR` in `src/lecture/text.js`). A collection can set its own `narrator: { voice, lang }`.
  - The builder reads the narrator from the collection; `--voice` and `--lang` override it for experiments.
  - D465 has been narrated by Lily since 2.5.0. 2.3.0 and 2.4.0 used `af_heart`.
- **Narrator in cache validation.** Each chapter in the manifest records its `voice`, and the file name includes it (`<chapter>-bf_lily.mp3`).
  - The player uses a recording only when both its transcript hash and its voice match the collection, so audio by another voice is never played as current.
  - Because the voice is in the file name, a browser can never serve a cached file of the previous voice.
- **Natural pacing.** Every chapter is calibrated to 150 WPM. When that would need more than a ±7% time-stretch, the chapter is synthesised again at an adjusted Kokoro speaking speed, so most of the pace change comes from the voice itself rather than from stretching. The manifest records each chapter's `synthSpeed`, `tempo` and `measuredWpm`.
- **Pronunciation.** The collection's `pronounce` lexicon gives spoken forms for both engines. The export adds one narrator-only rule: a capital letter "A" in mid-sentence ("column A", "N A") is written "eigh", because Kokoro otherwise reads it as the article "uh".
  - The 2.5.0 check phonemised every spoken token of all 31 lectures in British English and corrected the ones read wrongly. A content test guards against them returning.
  - No person has listened to every chapter end to end, and no speech-recognition check was possible (the model hosts are blocked in the build environment).
- **Changing narrator without losing places.** Before regenerating, save the old recordings' segment timings (`audio/timings-<voice>.json`) and list them in the collection's `audioPrevious`.
  - When a course's lectures load, saved places recorded against an earlier voice are mapped once onto the new recording: same segment, same proportion through it.
  - Coverage is stored as a share of the chapter, so it needs no mapping. History and completions are untouched.
- **Requirements:**
  - `pip install kokoro-onnx soundfile numpy`;
  - ffmpeg;
  - espeak-ng;
  - the Kokoro-82M v1.0 ONNX model files from the kokoro-onnx GitHub release. The model is Apache-2.0 licensed and runs offline, with no paid service and no API key.
- **Incremental builds.** Only chapters whose text hash or narrator changed are rebuilt (`--retune` also rebuilds chapters outside the natural-pacing range). Files of removed chapters are deleted.
- **Stale audio.** Content tests fail if any shipped chapter's hash no longer matches its transcript, or if any chapter was recorded by a voice other than the collection's narrator.
- **Output format.** Mono MP3 at 24 kHz and 40 kbit/s: about 0.3 MB per minute of audio. This format plays in every current browser, including iOS Safari.

## 9. Adding Lecture Mode to a new course

1. Write `courses/<id>/lectures/index.js` following section 3. Start with an orientation lecture, then one concept lecture per concept, then one exam review per module.
2. Add `lectures: "./lectures/index.js"` to the course manifest's `banks`.
3. Copy `tests/content/lectures.test.js`, adapting the imports.
4. Optionally build audio (section 8).
5. Bump the course `contentVersion`, then update the CHANGELOG and the content-gap analysis.
