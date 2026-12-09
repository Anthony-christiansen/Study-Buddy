// Export every lecture chapter's spoken segments (speech-engine form) and text hash as JSON for
// the offline audio builder. Usage: node tools/lectures-export.mjs courses/d465/lectures/index.js > out.json
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { listenChapters, chapterSegments, chapterHash, compileLexicon, speakable, wordsIn, narratorOf } from "../src/lecture/text.js";

const file = resolve(process.argv[2]);
const col = (await import(pathToFileURL(file).href)).default;
const lex = compileLexicon(col.pronounce);
// Narrator-only spoken forms (recorded audio, not device voices). Kokoro reads a lone capital "A"
// as the article ("uh") unless it ends a phrase, so where it is a letter (mid-sentence: "column A",
// "N A", "A E S", "store A") it is written "eigh", which it reads as the letter name.
const narratorText = s => s.replace(/\bA\b(?!['’])/g, (m, i, str) => {
  const before = str.slice(0, i).trimEnd();
  const sentenceStart = !before || /[.!?:]$/.test(before);
  return sentenceStart && !/^A (had|and|or|OR)\b/.test(str.slice(i)) ? m : "eigh";
});
const out = { courseId: col.courseId, contentVersion: col.contentVersion, narrator: narratorOf(col), lectures: [] };
for (const lec of col.lectures) {
  out.lectures.push({
    id: lec.id,
    chapters: listenChapters(lec).map((ch, i) => ({
      index: i, title: ch.title, hash: chapterHash(lec, i),
      segments: chapterSegments(lec, i).map(s => ({ ...s, words: wordsIn(s.text), speak: narratorText(speakable(s.text, lex)) }))
    }))
  });
}
process.stdout.write(JSON.stringify(out, null, 1));
