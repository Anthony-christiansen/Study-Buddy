// Export every lecture chapter's spoken segments (speech-engine form) and text hash as JSON for
// the offline audio builder. Usage: node tools/lectures-export.mjs courses/d465/lectures/index.js > out.json
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { listenChapters, chapterSegments, chapterHash, compileLexicon, speakable, wordsIn } from "../src/lecture/text.js";

const file = resolve(process.argv[2]);
const col = (await import(pathToFileURL(file).href)).default;
const lex = compileLexicon(col.pronounce);
const out = { courseId: col.courseId, contentVersion: col.contentVersion, lectures: [] };
for (const lec of col.lectures) {
  out.lectures.push({
    id: lec.id,
    chapters: listenChapters(lec).map((ch, i) => ({
      index: i, title: ch.title, hash: chapterHash(lec, i),
      segments: chapterSegments(lec, i).map(s => ({ ...s, words: wordsIn(s.text), speak: speakable(s.text, lex) }))
    }))
  });
}
process.stdout.write(JSON.stringify(out, null, 1));
