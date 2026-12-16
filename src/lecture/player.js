// Lecture player: one long-lived controller for the whole app, so playback continues while you
// navigate (the mini-player and lecture pages only subscribe to it).
//
// Two engines:
//  - "audio": pregenerated MP3 per chapter (HTMLAudioElement). Measured at 150 WPM at 1x, so
//    1.25x and 1.5x give 187.5 and 225 WPM. Supports the Media Session API (lock screen,
//    headset and car controls) and is the engine most likely to keep playing with the screen
//    locked. Used when a chapter's audio exists and matches the current transcript text.
//  - "speech": the device's own speech synthesis, sentence by sentence, with a watchdog that
//    restarts stalled speech (patterns reused from the owner's OHS study guides). Rates are
//    calibrated from a measured words-per-minute estimate per voice; browsers do not guarantee
//    an exact WPM, so the measured value is shown separately from the target.
import { listenChapters, chapterSegments, compileLexicon, speakable, speedFor, wordsIn, secondsFor, BASE_WPM, SPEEDS } from "./text.js";
import { completesNow, audioChapter, chapterDurations, covNew, covDecode, covEncode, covMark, covHeard, covShare, heardSinceComplete, incompleteEndPlace } from "./model.js";
import { narratorOf } from "./text.js";
import { dayKey } from "../engine/dates.js";

const DEFAULT_SPEECH_WPM_AT_1 = 165; // OHS calibration table: 145 WPM at rate 0.88, 175 at 1.10
const PROMPT_GAP = 2.2;               // built-in thinking gap after a quick-check question (s)
const SAVE_EVERY_MS = 3000;            // position autosave while playing (also saved on pause, switch and page hide)

export const defaultListenSettings = () => ({ rate: 1, engine: "auto", voiceURI: null, thinkPause: 0, autoAdvance: true, speechCal: {} });

export function createPlayer(app) {
  // Recorded lectures are MP3. A browser that reports it cannot play audio/mpeg gets the device voice instead.
  const canMp3 = typeof Audio !== "undefined" && (() => { try { return new Audio().canPlayType("audio/mpeg") !== ""; } catch { return false; } })();
  const hasAudio = canMp3;
  const synth = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
  const audio = hasAudio ? new Audio() : null;
  if (audio) { audio.preload = "auto"; audio.preservesPitch = true; audio.webkitPreservesPitch = true; }

  const st = {
    courseId: null, cat: null, queue: [], qi: 0, playlist: null, lec: null, ch: 0, para: -1, segIdx: 0,
    engine: null, playing: false, ended: false, error: null, played: 0, lastT: null, t: 0,
    speech: null, thinking: false, lastSave: 0, measuredWpm: null, completedNow: null,
    cov: null, playGen: 0, notice: null
  };
  const subs = new Set();
  let timer = null;

  // ---------- one player across tabs (SB25-08) ----------
  // Two tabs playing at once would each save their own place every few seconds. When one tab starts
  // playing, the others pause (and save) instead, and say why.
  const tabId = Math.random().toString(36).slice(2);
  let bc = null;
  try { bc = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("study-buddy-player") : null; } catch { bc = null; }
  const announcePlaying = () => { try { bc && bc.postMessage({ type: "playing", tab: tabId }); } catch { /* ignore */ } };
  if (bc) bc.onmessage = e => {
    if (e?.data?.type !== "playing" || e.data.tab === tabId || !st.lec || !(st.playing || st.thinking)) return;
    api.pause();
    st.notice = "Paused because Study Buddy started playing in another tab or window. Your place here was saved.";
    emit();
  };

  // ---------- settings ----------
  const settings = () => ({ ...defaultListenSettings(), ...(app.platform.settings?.listen || {}) });
  const setSettings = patch => app.setSetting("listen", { ...settings(), ...patch });
  const rate = () => speedFor(settings().rate).rate;

  // ---------- helpers ----------
  const chapters = () => (st.lec ? listenChapters(st.lec) : []);
  // Current recording for a chapter: transcript hash AND narrator must match (else the device voice).
  const audioFor = (lec, ch) => {
    const m = audioChapter(st.cat, lec, ch);
    return m ? { ...m, url: new URL(m.file, st.cat.audioBase).href } : null;
  };
  const chapterSeconds = ch => chapterDurations(st.cat, st.lec)[ch] ?? secondsFor(st.lec.chapterWords[ch], 1);
  const voiceKey = () => narratorOf(st.cat?.collection).voice;
  const pickEngine = ch => {
    const want = settings().engine;
    if (want !== "speech" && audio && audioFor(st.lec, ch)) return "audio";
    if (synth) return "speech";
    return audio && audioFor(st.lec, ch) ? "audio" : null;
  };
  const emit = (type = "state") => { const s = snapshot(); for (const f of subs) { try { f(s, type); } catch (e) { console.error(e); } } };

  function snapshot() {
    const lec = st.lec, r = rate();
    const chs = chapters();
    const durs = lec ? chs.map((_, i) => chapterSeconds(i)) : [];
    const before = durs.slice(0, st.ch).reduce((a, b) => a + b, 0);
    const total = durs.reduce((a, b) => a + b, 0);
    const pos = Math.min(total, before + (st.t || 0));
    return {
      loaded: !!lec, courseId: st.courseId, lecture: lec, ch: st.ch, chapters: chs.map((c, i) => ({ title: c.title, seconds: durs[i] })),
      para: st.para, playing: st.playing, thinking: st.thinking, ended: st.ended, error: st.error, errorDetail: st.errorDetail || null, engine: st.engine,
      rate: r, speed: speedFor(r), targetWpm: BASE_WPM * r, measuredWpm: st.engine === "audio" ? measuredAudioWpm() : st.measuredWpm,
      chapterT: st.t, chapterDuration: durs[st.ch] || 0, chapterHeardShare: st.cov ? covShare(st.cov) : 0, notice: st.notice,
      elapsed: pos / r, remaining: Math.max(0, total - pos) / r, total: total / r, progress: total ? pos / total : 0,
      queue: st.queue, qi: st.qi, playlist: st.playlist, completedNow: st.completedNow, settings: settings()
    };
  }
  function measuredAudioWpm() {
    const m = st.lec && audioFor(st.lec, st.ch);
    return m ? m.measuredWpm * rate() : null;
  }

  // ---------- persistence ----------
  function savePos(force = false) {
    if (!st.lec || !st.courseId || st.ended) return;
    const now = Date.now();
    if (!force && now - st.lastSave < SAVE_EVERY_MS) return;
    st.lastSave = now;
    const d = app.data(st.courseId);
    const prev = d.listening.perLecture[st.lec.id];
    const cov = { ...(prev?.cov || {}) };
    if (st.cov && st.cov.some(x => x)) cov[String(st.ch)] = covEncode(st.cov);
    const pos = { ch: st.ch, t: Math.round((st.t || 0) * 10) / 10, seg: st.segIdx, ts: now, v: voiceKey() };
    d.listening.perLecture[st.lec.id] = Object.keys(cov).length ? { ...pos, cov } : pos;
    d.listening.pos = { lecId: st.lec.id, ...pos, playlist: st.playlist ? { ...st.playlist, ids: st.queue } : null };
    app.save(st.courseId, d);
    app.platform.lastListen = { courseId: st.courseId, lecId: st.lec.id, ts: now };
    app.savePlatform();
  }
  function clearLecturePos(lecId) {
    const d = app.data(st.courseId);
    delete d.listening.perLecture[lecId];
    app.save(st.courseId, d);
  }
  function record(kind, extra = {}) {
    const d = app.data(st.courseId);
    const ts = Date.now();
    d.listening.events.push({ id: `L${ts.toString(36)}${Math.random().toString(36).slice(2, 7)}`, kind, lecId: st.lec.id, ts, day: dayKey(ts), courseId: st.courseId, ...extra });
    app.save(st.courseId, d);
    return d.listening;
  }

  // ---------- listening credit ----------
  // Credit comes from coverage: which slices of the chapter were actually played, kept with the
  // saved place so it survives pauses, reloads and closing the app. Replays add nothing; seeks and
  // skips mark nothing. A chapter is recorded as heard (once per pass) when coverage reaches the
  // configured share; a completed lecture starts a fresh pass with empty coverage.
  function loadCov(lecId, ch) {
    const hex = app.data(st.courseId).listening.perLecture[lecId]?.cov?.[String(ch)];
    return hex ? covDecode(hex) : covNew();
  }
  function credit(fromFrac, toFrac) {
    if (!st.lec || !st.cov) return;
    covMark(st.cov, fromFrac, toFrac);
    checkHeard();
  }
  function checkHeard() {
    const lec = st.lec, ch = st.ch;
    if (!lec || !st.cov || !covHeard(st.cov, app.config)) return;
    const key = `${lec.id}#${ch}`;
    if (st.heardKey === key) return; // already recorded for this chapter in this pass: no need to re-read storage
    const d = app.data(st.courseId);
    if (heardSinceComplete(lec.id, d.listening).has(ch)) { st.heardKey = key; return; }
    st.heardKey = key;
    record("chapter", { ch, sec: Math.round(covShare(st.cov) * chapterSeconds(ch)), rate: rate(), engine: st.engine, share: Math.round(covShare(st.cov) * 100) / 100 });
    savePos(true);
    emit("chapter");
  }
  // A lecture completes when it reaches its end with every chapter heard in this pass (as in 2.4.0:
  // never part-way through the last chapter, so finishing still clears the place and moves on).
  function maybeComplete() {
    const lec = st.lec;
    if (!lec) return;
    if (completesNow(lec, app.data(st.courseId).listening)) {
      record("complete"); st.completedNow = lec.id;
      // a new pass must be heard again in full: clear the coverage of every chapter
      const d2 = app.data(st.courseId); const per = d2.listening.perLecture[lec.id];
      if (per) { delete per.cov; app.save(st.courseId, d2); }
      st.cov = covNew(); st.heardKey = null;
      st.creditSrc = null; // what was played belongs to the finished pass; a replay loads the file afresh
      emit("complete");
      return true;
    }
    return false;
  }

  // ---------- chapter end / completion ----------
  // Recorded audio: credit exactly the ranges the browser reports as played (audio.played). That
  // record is kept by the media element itself, so it is complete even when timeupdate events are
  // throttled or paused in the background, and it never includes time skipped by a seek (SB25-03).
  // Ranges are re-credited each time; coverage is a set, so that adds nothing twice.
  function creditPlayed() {
    if (st.engine !== "audio" || !audio || !st.lec || !st.cov || st.creditSrc !== audio.getAttribute("src")) return;
    const r = audio.played, dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : chapterSeconds(st.ch);
    if (!r || !dur) return;
    for (let i = 0; i < r.length; i++) { const a = r.start(i), b = r.end(i); if (b - a > 0.05) covMark(st.cov, a / dur, Math.min(1, b / dur)); }
    checkHeard();
  }
  function finishChapter() {
    const lec = st.lec, ch = st.ch;
    if (st.engine === "audio") creditPlayed();
    st.played = 0;
    if (ch + 1 < chapters().length) { openChapter(ch + 1, 0, true); return; } // a skip notice stays up into the next chapter
    const completed = maybeComplete();
    if (completed) {
      // Lecture completed: forget its resume point (replaying starts from the top, as audiobook apps
      // do) and point "Continue listening" at the next lecture in the queue.
      clearLecturePos(lec.id);
    } else {
      // Reached the end without hearing every chapter (chapters were skipped). Keep the coverage
      // earned in every chapter and resume at the first chapter still to hear (SB25-01).
      const d = app.data(st.courseId);
      const place = incompleteEndPlace(lec, d.listening, d.listening.perLecture[lec.id], Date.now(), voiceKey());
      d.listening.perLecture[lec.id] = place;
      app.save(st.courseId, d);
      const left = chapters().length - heardSinceComplete(lec.id, d.listening).size;
      st.notice = `“${lec.title}” isn't complete yet: ${left} chapter${left === 1 ? " was" : "s were"} skipped. What you heard is kept, and it will resume at chapter ${place.ch + 1}.`;
    }
    st.ended = true; // stops savePos() from writing over the place just set
    if (settings().autoAdvance && st.qi + 1 < st.queue.length) { openLecture(st.qi + 1, "resume", true); return; }
    st.playing = false; st.ended = true;
    const nextId = st.queue[st.qi + 1];
    if (nextId) { const d = app.data(st.courseId); const np = d.listening.perLecture[nextId]; d.listening.pos = { lecId: nextId, ch: np?.ch || 0, t: np?.t || 0, seg: np?.seg || 0, ts: Date.now(), playlist: st.playlist ? { ...st.playlist, ids: st.queue } : null }; app.save(st.courseId, d); }
    updateMediaSession(); emit("ended");
  }

  // ---------- audio engine ----------
  let pendingSeek = null;
  if (audio) {
    audio.addEventListener("loadedmetadata", () => {
      if (pendingSeek != null) { try { audio.currentTime = Math.min(pendingSeek, Math.max(0, audio.duration - 1)); } catch { /* ignore */ } pendingSeek = null; }
      audio.playbackRate = rate(); audio.defaultPlaybackRate = rate();
    });
    audio.addEventListener("timeupdate", () => {
      if (st.engine !== "audio") return;
      // A new file reports 0:00 before the saved position is applied: never take that (or a seek
      // still in flight) as the listening position, or a restored place would be lost.
      if (pendingSeek != null || audio.seeking) return;
      const t = audio.currentTime;
      if (st.lastT != null && !audio.paused) { const d = t - st.lastT; if (d > 0 && d < Math.max(3, 1.5 * audio.playbackRate)) st.played += d; }
      creditPlayed();
      st.lastT = t; st.t = t;
      const m = audioFor(st.lec, st.ch);
      if (m) {
        let i = m.segments.findIndex(s => t < s.end + 0.15);
        if (i < 0) i = m.segments.length - 1;
        const seg = m.segments[i];
        if (seg && i !== st.segIdx) {
          const prev = m.segments[st.segIdx];
          st.segIdx = i; st.para = seg.para;
          // optional extra thinking time after a quick-check question
          const think = settings().thinkPause;
          if (think > 0 && prev && prev.kind === "prompt" && i === m.segments.indexOf(prev) + 1 && !st.thinking) thinkPause(think);
        }
      }
      updatePositionState();
      savePos();
      emit("time");
    });
    audio.addEventListener("ended", () => { if (st.engine === "audio") finishChapter(); });
    // System pauses (calls, Bluetooth disconnect, lock-screen controls) are reflected, not fought.
    audio.addEventListener("pause", () => {
      if (st.engine !== "audio" || audio.ended || st.thinking) return;
      if (pendingSeek != null && st.playing) return; // the source was just changed by navigation; play() follows
      creditPlayed(); st.playing = false; st.lastT = null; savePos(true); updateMediaSession(); emit();
    });
    audio.addEventListener("play", () => { if (st.engine === "audio") { st.playing = true; st.ended = false; st.lastT = audio.currentTime; announcePlaying(); updateMediaSession(); emit(); } });
    audio.addEventListener("error", () => { if (st.engine === "audio" && audio.getAttribute("src")) { st.error = "The audio file could not be loaded. Switching to the device voice."; st.errorDetail = audio.error ? `MediaError ${audio.error.code}${audio.error.message ? ": " + audio.error.message : ""}` : null; fallbackToSpeech(); } });
  }
  // Start the audio element. Only the latest request may change state: a play() that a later
  // navigation interrupted (AbortError) or superseded must not mark the player paused or show an error.
  function playAudio() {
    const gen = ++st.playGen;
    audio.play().catch(err => {
      if (gen !== st.playGen || (err && err.name === "AbortError")) return;
      st.playing = false; st.error = err && err.name === "NotAllowedError" ? "Tap play to start audio." : null; emit();
    });
  }
  function thinkPause(sec) {
    st.thinking = true; audio.pause(); emit();
    const gen = st.playGen, lec = st.lec, ch = st.ch;
    setTimeout(() => {
      if (gen !== st.playGen || lec !== st.lec || ch !== st.ch) return; // the learner moved on meanwhile
      st.thinking = false; if (st.engine === "audio" && st.playing) playAudio(); emit();
    }, sec * 1000);
  }
  function fallbackToSpeech() {
    if (!synth) { st.playing = false; emit(); return; }
    const t = st.t; st.engine = "speech";
    startSpeech(segIndexAtTime(t), st.playing);
  }
  function segIndexAtTime(t) {
    const m = st.lec && audioFor(st.lec, st.ch);
    if (!m) return 0;
    const i = m.segments.findIndex(s => t < s.end);
    return i < 0 ? 0 : i;
  }
  // ---------- one position for both engines (SB25-04) ----------
  // A place is kept on the recording's timeline: chapter, time in recording seconds at 1×, and the
  // segment (paragraph, prompt or title) that time falls in. The recorded segments and the device
  // voice's segments are the same list, so a place converts exactly between engines: the device voice
  // starts at the segment; recorded audio starts at that segment's start time, or at the saved time
  // when it falls inside that segment. Without a current recording, times are 150 WPM estimates.
  function segStart(lec, ch, i) {
    const m = audioFor(lec, ch);
    if (m && m.segments[i]) return m.segments[i].start;
    return chapterSegments(lec, ch).slice(0, i).reduce((a, s) => a + secondsFor(wordsIn(s.text), 1), 0);
  }
  function segAt(lec, ch, t) {
    const m = audioFor(lec, ch);
    if (m) { const i = m.segments.findIndex(s => t < s.end); return i < 0 ? Math.max(0, m.segments.length - 1) : i; }
    let acc = 0; const segs = chapterSegments(lec, ch);
    const i = segs.findIndex(s => (acc += secondsFor(wordsIn(s.text), 1)) > t);
    return i < 0 ? Math.max(0, segs.length - 1) : i;
  }

  // ---------- speech engine ----------
  let voiceCache = null;
  function voices() {
    if (!synth) return [];
    const all = synth.getVoices().filter(v => /^en(-|_|$)/i.test(v.lang));
    voiceCache = all;
    return all;
  }
  if (synth) { try { synth.onvoiceschanged = () => { voiceCache = null; emit("voices"); }; } catch { /* ignore */ } }
  const currentVoice = () => { const uri = settings().voiceURI; const vs = voiceCache || voices(); return vs.find(v => v.voiceURI === uri) || vs.find(v => v.default) || vs[0] || null; };
  const calKey = () => currentVoice()?.voiceURI || "default";
  const speechWpmAt1 = () => settings().speechCal?.[calKey()] || DEFAULT_SPEECH_WPM_AT_1;
  const speechRate = () => Math.max(0.5, Math.min(2, (BASE_WPM * rate()) / speechWpmAt1()));
  const lexicon = () => (st.lexicon ||= compileLexicon(st.cat?.collection?.pronounce || {}));

  function startSpeech(segIdx, play) {
    stopSpeech();
    const segs = chapterSegments(st.lec, st.ch);
    st.speech = { segs, i: Math.min(segIdx, Math.max(0, segs.length - 1)), sentences: null, si: 0, idle: 0, gen: (st.speech?.gen || 0) + 1, waiting: false, spoken: 0, retried: -1, skipped: 0, stalled: false };
    st.segIdx = st.speech.i; st.para = segs[st.speech.i]?.para ?? -1;
    st.t = segStart(st.lec, st.ch, st.speech.i);
    if (play) { st.playing = true; st.ended = false; announcePlaying(); speakNext(); startWatchdog(); }
    updateMediaSession(); emit();
  }
  function stopSpeech() {
    if (st.speech) st.speech.gen++;
    clearInterval(timer); timer = null;
    try { synth && synth.cancel(); } catch { /* ignore */ }
  }
  function speakNext() {
    const sp = st.speech; if (!sp || !st.playing) return;
    if (!sp.sentences) {
      const seg = sp.segs[sp.i];
      if (!seg) { finishChapter(); return; }
      st.segIdx = sp.i; st.para = seg.para; emit();
      sp.sentences = speakable(seg.text, lexicon()).match(/[^.!?]+[.!?]*["')\]]*\s*/g) || [seg.text];
      sp.si = 0; sp.spoken = 0; sp.retried = -1;
    }
    if (sp.si >= sp.sentences.length) {
      const seg = sp.segs[sp.i];
      st.played += secondsFor(wordsIn(seg.text), 1) * (sp.spoken / Math.max(1, sp.sentences.length));
      sp.i++; sp.sentences = null;
      st.t = segStart(st.lec, st.ch, Math.min(sp.i, sp.segs.length)); // next segment's start on the recording timeline
      const gap = seg.kind === "prompt" ? (PROMPT_GAP + (settings().thinkPause || 0)) * 1000 : seg.kind === "title" ? 600 : 350;
      const gen = sp.gen; sp.waiting = true;
      if (seg.kind === "prompt") { st.thinking = true; emit(); }
      setTimeout(() => { if (gen !== sp.gen) return; sp.waiting = false; st.thinking = false; speakNext(); }, gap);
      savePos();
      return;
    }
    const text = sp.sentences[sp.si].trim();
    if (!text) { sp.si++; speakNext(); return; }
    const u = new SpeechSynthesisUtterance(text);
    const v = currentVoice(); if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "en-US";
    u.rate = speechRate(); u.pitch = 1; u.volume = 1;
    const gen = sp.gen, started = { t: 0 };
    u.onstart = () => { started.t = performance.now(); };
    u.onend = () => {
      if (gen !== sp.gen) return;
      if (started.t || !sp.stalled) creditSentence(sp, sp.si);
      sp.stalled = false;
      // measure this voice's real pace and keep a running calibration per voice
      if (started.t) {
        const sec = (performance.now() - started.t) / 1000, w = wordsIn(text);
        if (w >= 6 && sec > 0.8) {
          const wpm = w / sec * 60;
          st.measuredWpm = st.measuredWpm ? st.measuredWpm * 0.7 + wpm * 0.3 : wpm;
          const at1 = wpm / u.rate, cal = { ...(settings().speechCal || {}) };
          cal[calKey()] = Math.round(((cal[calKey()] || DEFAULT_SPEECH_WPM_AT_1) * 0.8 + at1 * 0.2) * 10) / 10;
          setSettings({ speechCal: cal });
        }
      }
      sp.si++; sp.idle = 0; speakNext();
    };
    u.onerror = e => { if (gen !== sp.gen) return; if (e.error !== "interrupted" && e.error !== "canceled") sentenceFailed(sp); };
    try { synth.speak(u); } catch { sentenceFailed(sp); }
  }
  // Credit the words of one spoken sentence as a slice of the chapter (by word position).
  function creditSentence(sp, si) {
    const words = sp.segs.map(s => wordsIn(s.text)), total = words.reduce((a, b) => a + b, 0) || 1;
    const before = words.slice(0, sp.i).reduce((a, b) => a + b, 0);
    const sw = sp.sentences.map(x => wordsIn(x)), segW = sw.reduce((a, b) => a + b, 0) || 1;
    const inSeg = sw.slice(0, si).reduce((a, b) => a + b, 0);
    const a = (before + words[sp.i] * inSeg / segW) / total, b = (before + words[sp.i] * (inSeg + sw[si]) / segW) / total;
    sp.spoken++;
    credit(a, b);
  }
  // A sentence the device voice could not speak (error or stall): try it once more, then move on
  // without crediting it, and tell the learner instead of skipping silently.
  function sentenceFailed(sp) {
    try { synth.cancel(); } catch { /* ignore */ }
    if (sp.retried !== sp.si) { sp.retried = sp.si; sp.stalled = false; setTimeout(() => { if (st.speech === sp && st.playing) speakNext(); }, 120); return; }
    sp.skipped = (sp.skipped || 0) + 1;
    st.notice = `The device voice could not read ${sp.skipped === 1 ? "a sentence" : `${sp.skipped} sentences`} in chapter ${st.ch + 1}, so ${sp.skipped === 1 ? "it was" : "they were"} skipped and not counted as heard. Recorded audio, or another voice in Settings, may read it.`;
    sp.si++; emit(); setTimeout(() => { if (st.speech === sp && st.playing) speakNext(); }, 50);
  }
  function startWatchdog() {
    clearInterval(timer);
    timer = setInterval(() => {
      const sp = st.speech;
      if (!st.playing || !sp) { clearInterval(timer); return; }
      if (sp.waiting) { sp.idle = 0; return; }
      try { if (synth.speaking || synth.pending) { sp.idle = 0; return; } } catch { /* ignore */ }
      if (++sp.idle >= 6) { sp.idle = 0; sp.stalled = true; sentenceFailed(sp); } // stalled: retry once, then move on (OHS watchdog pattern)
    }, 250);
  }

  // ---------- opening lectures and chapters ----------
  function openLecture(qi, from, autoplay) {
    if (st.lec && !st.ended) { creditPlayed(); savePos(true); } // keep the lecture being left exactly where it was, with what was heard of it
    st.creditSrc = null; // played ranges from here on belong to the lecture being opened
    st.qi = qi;
    st.lec = st.cat.byId.get(st.queue[qi]);
    st.completedNow = null; st.error = null; st.ended = false;
    if (!st.lec) { st.error = "Lecture not found."; emit(); return; }
    const resume = from === "resume" ? app.data(st.courseId).listening.perLecture[st.lec.id] : from;
    const ok = resume && Number.isInteger(resume.ch) && resume.ch < chapters().length; // a place in a chapter that no longer exists restarts the lecture
    st.notice = null;
    openChapter(ok ? resume.ch : 0, ok ? (resume.t || 0) : 0, autoplay, ok ? resume.seg : 0);
  }
  function openChapter(ch, t, autoplay, seg = 0) {
    creditPlayed(); // the chapter being left: its played ranges are lost when the source changes
    stopSpeech();
    st.ch = ch; st.played = 0; st.lastT = null; st.thinking = false; st.heardKey = null;
    st.t = Math.max(0, Math.min(Number(t) || 0, Math.max(0, chapterSeconds(ch) - 1))); // never resume past the end of the chapter
    st.cov = loadCov(st.lec.id, ch);
    st.engine = pickEngine(ch);
    if (!st.engine) { st.playing = false; st.error = "No audio is available for this chapter and this browser has no speech synthesis."; emit(); return; }
    if (st.engine === "audio") {
      const m = audioFor(st.lec, ch);
      // A place whose time is not inside its segment (a device-voice place from before 2.6.0, whose
      // clock was a word-count estimate) starts at that segment. A time in the pause after the segment
      // still belongs to it.
      const sg = m.segments[seg], nx = m.segments[seg + 1];
      if (seg > 0 && sg && (st.t < sg.start - 0.5 || st.t > (nx ? nx.start : sg.end) + 0.5)) st.t = Math.min(sg.start, Math.max(0, m.duration - 1));
      st.segIdx = segIndexAtTime(st.t); st.para = m.segments[st.segIdx]?.para ?? -1;
      if (audio.getAttribute("src") !== m.url || st.creditSrc !== m.url) { pendingSeek = st.t; audio.src = m.url; }
      else { try { audio.currentTime = st.t; } catch { pendingSeek = st.t; } }
      st.creditSrc = m.url; // audio.played now describes this chapter (it resets when the source changes)
      audio.playbackRate = rate(); audio.defaultPlaybackRate = rate();
      if (autoplay) {
        st.playing = true;
        // must be called synchronously from a user gesture the first time (iOS)
        playAudio();
      } else { st.playGen++; audio.pause(); st.playing = false; }
      updateMediaSession(); emit();
    } else {
      if (audio) audio.pause();
      const segIdx = t ? segAt(st.lec, ch, Number(t) || 0) : (seg || 0); // a time maps to its segment on the recording
      startSpeech(segIdx, autoplay);
    }
    savePos(true);
  }

  // ---------- Media Session (lock screen, headsets, car controls) ----------
  const ms = typeof navigator !== "undefined" && "mediaSession" in navigator ? navigator.mediaSession : null;
  if (ms) {
    const set = (a, f) => { try { ms.setActionHandler(a, f); } catch { /* unsupported action */ } };
    set("play", () => api.play());
    set("pause", () => api.pause());
    set("stop", () => api.pause());
    set("seekbackward", d => api.skip(-(d?.seekOffset || 15)));
    set("seekforward", d => api.skip(d?.seekOffset || 30));
    set("previoustrack", () => api.prevChapter());
    set("nexttrack", () => api.nextChapter());
    set("seekto", d => { if (d && d.seekTime != null) api.seekTo(d.seekTime); });
  }
  function updateMediaSession() {
    if (!ms || !st.lec) return;
    try {
      const course = app.course(st.courseId);
      ms.metadata = new MediaMetadata({ title: st.lec.title, artist: `Study Buddy · ${course?.code || ""}`, album: `Chapter ${st.ch + 1}: ${chapters()[st.ch]?.title || ""}`, artwork: [{ src: new URL("assets/lecture-art.png", document.baseURI).href, sizes: "512x512", type: "image/png" }] });
      ms.playbackState = st.playing ? "playing" : "paused";
    } catch { /* ignore */ }
  }
  let lastPS = 0;
  function updatePositionState() {
    if (!ms || !ms.setPositionState || st.engine !== "audio" || !Number.isFinite(audio.duration)) return;
    const now = Date.now(); if (now - lastPS < 1000) return; lastPS = now;
    try { ms.setPositionState({ duration: audio.duration, playbackRate: audio.playbackRate, position: Math.min(audio.currentTime, audio.duration) }); } catch { /* ignore */ }
  }

  if (typeof window !== "undefined") {
    window.addEventListener("pagehide", () => savePos(true));
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") savePos(true); });
  }

  // ---------- public API ----------
  const api = {
    get state() { return snapshot(); },
    subscribe(f) { subs.add(f); return () => subs.delete(f); },
    voices,
    hasSpeech: !!synth, hasAudio: !!audio,
    audioFor: (lec, ch) => (st.cat ? audioFor(lec, ch) : null),
    // Start a queue of lecture ids. `from`: "resume", {ch, t, seg}, or null for the beginning.
    // Call from a click handler: on iOS the first play() must happen inside a user gesture.
    start({ courseId, cat, ids, index = 0, playlist = null, from = "resume", autoplay = true }) {
      if (st.courseId && st.lec && !st.ended) { creditPlayed(); savePos(true); }
      st.lec = null; st.creditSrc = null; // already saved; openLecture must not save it again under the new queue or course
      if (st.courseId !== courseId) st.lexicon = null;
      Object.assign(st, { courseId, cat, queue: ids.slice(), playlist });
      openLecture(Math.max(0, Math.min(index, ids.length - 1)), from, autoplay);
    },
    play() {
      if (!st.lec) return;
      st.error = null;
      if (st.ended) { if (st.qi + 1 < st.queue.length) openLecture(st.qi + 1, "resume", true); else api.restart(); return; }
      if (st.engine === "audio") { st.playing = true; audio.playbackRate = rate(); playAudio(); }
      else if (st.engine === "speech") { if (!st.playing) startSpeech(st.speech ? st.speech.i : st.segIdx, true); }
      updateMediaSession(); emit();
    },
    pause() {
      if (!st.lec) return;
      if (st.engine === "audio") audio.pause();
      else { stopSpeech(); st.playing = false; st.thinking = false; }
      st.playing = false; savePos(true); updateMediaSession(); emit();
    },
    toggle() { st.playing ? api.pause() : api.play(); },
    skip(sec) {
      if (!st.lec) return;
      if (st.engine === "audio") {
        const t = audio.currentTime + sec;
        if (t < 0 && st.ch > 0) { openChapter(st.ch - 1, Math.max(0, chapterSeconds(st.ch - 1) + t), st.playing); return; }
        if (Number.isFinite(audio.duration) && t >= audio.duration - 0.5) { st.lastT = null; api.nextChapter(); return; }
        st.lastT = null; audio.currentTime = Math.max(0, t); emit("time");
      } else if (st.speech) {
        const i = st.speech.i + (sec < 0 ? -1 : 1);
        if (i < 0 && st.ch > 0) { openChapter(st.ch - 1, 0, st.playing); return; }
        if (i >= st.speech.segs.length) { api.nextChapter(); return; }
        startSpeech(Math.max(0, i), st.playing);
      }
    },
    // Seek within the current chapter; t is in recording seconds at 1×. Seeking never counts as listening.
    seekTo(t) {
      if (!st.lec) return;
      const dur = chapterSeconds(st.ch);
      t = Math.max(0, Math.min(Number(t) || 0, Math.max(0, dur - 0.25)));
      if (st.engine === "audio") { st.lastT = null; st.t = t; try { audio.currentTime = t; } catch { pendingSeek = t; } st.segIdx = segIndexAtTime(t); st.para = audioFor(st.lec, st.ch)?.segments[st.segIdx]?.para ?? st.para; savePos(true); emit("time"); }
      else if (st.engine === "speech") {
        startSpeech(segAt(st.lec, st.ch, t), st.playing); savePos(true);
      }
    },
    // Jump to a lecture in the current queue (or start a new queue elsewhere with start()).
    gotoLecture(qi, from = "resume") { if (st.lec && qi >= 0 && qi < st.queue.length) openLecture(qi, from, true); },
    // Skipping does not mark a chapter as heard; only playing it does.
    nextChapter() {
      if (!st.lec) return;
      st.played = 0;
      if (st.ch + 1 < chapters().length) openChapter(st.ch + 1, 0, st.playing || st.thinking);
      else if (st.qi + 1 < st.queue.length) openLecture(st.qi + 1, "resume", st.playing || st.thinking);
    },
    prevChapter() {
      if (!st.lec) return;
      const restartCur = st.t > 5 || st.ch === 0;
      if (restartCur && st.ch === 0 && st.t <= 5 && st.qi > 0) { openLecture(st.qi - 1, "resume", st.playing); return; }
      openChapter(restartCur ? st.ch : st.ch - 1, 0, st.playing);
    },
    gotoChapter(i) { if (st.lec && i >= 0 && i < chapters().length) openChapter(i, 0, true); },
    // Skipping a lecture never marks it heard or complete; its position is kept for later.
    nextLecture() { if (st.lec && st.qi + 1 < st.queue.length) openLecture(st.qi + 1, "resume", st.playing || st.ended); },
    prevLecture() { if (st.lec && st.qi > 0) openLecture(st.qi - 1, "resume", st.playing || st.ended); },
    restart() { if (st.lec) { st.ended = false; openChapter(0, 0, true); } },
    setRate(r) {
      setSettings({ rate: speedFor(r).rate });
      if (st.engine === "audio" && audio) { audio.playbackRate = rate(); audio.defaultPlaybackRate = rate(); }
      else if (st.engine === "speech" && st.playing && st.speech) startSpeech(st.speech.i, true); // restart the current paragraph at the new rate
      updatePositionState(); emit();
    },
    setEngine(e) {
      setSettings({ engine: e === "speech" ? "speech" : "auto" });
      if (st.lec) {
        if (st.engine === "audio") creditPlayed();
        const playing = st.playing, seg = st.engine === "speech" && st.speech ? st.speech.i : st.segIdx;
        // from recorded audio: the exact time; from the device voice: the start of the current segment
        const t = st.engine === "audio" ? st.t : segStart(st.lec, st.ch, seg);
        openChapter(st.ch, t, playing, seg);
      }
      else emit();
    },
    setVoice(uri) { setSettings({ voiceURI: uri || null }); if (st.engine === "speech" && st.playing && st.speech) startSpeech(st.speech.i, true); emit(); },
    setThinkPause(sec) { setSettings({ thinkPause: [0, 5, 10].includes(Number(sec)) ? Number(sec) : 0 }); emit(); },
    setAutoAdvance(b) { setSettings({ autoAdvance: !!b }); emit(); },
    // Saved resume point for any lecture ({ch, t, seg, ts} or null).
    positionOf(courseId, lecId) { return app.data(courseId).listening.perLecture[lecId] || null; },
    // After an import or restore: a paused lecture re-reads its saved place, so the stale in-memory
    // place cannot be written back over newer imported data when the page is hidden.
    reloadPlace() { if (st.lec && !st.playing && !st.thinking && !st.ended) { st.ended = true; openLecture(st.qi, "resume", false); } },
    chapterSeconds: (lec, ch, cat = st.cat) => chapterDurations(cat, lec)[ch] ?? secondsFor(lec.chapterWords[ch], 1),
    settings, SPEEDS,
    _audio: audio // exposed for tests
  };
  return api;
}
