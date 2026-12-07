import { test } from "node:test";
import assert from "node:assert/strict";
import { createStore, courseKey } from "../../src/core/storage.js";
import { memStorage, att } from "./helpers.js";

const LEGACY = '{"checks":{"q1s0":true},"fields":{"sm_goal":"x"}}';

test("legacy D361 key is never modified by load/save of courses", () => {
  const ls = memStorage({ "studybuddy.d361.v1": LEGACY });
  const s = createStore(ls);
  const c = s.loadCourse("d465"); c.attempts.push(att({})); s.saveCourse("d465", c);
  s.savePlatform({ ...s.loadPlatform(), activeCourse: "d465" });
  assert.equal(ls.getItem("studybuddy.d361.v1"), LEGACY);
});

test("course data is isolated by namespace", () => {
  const ls = memStorage();
  const s = createStore(ls);
  const a = s.loadCourse("aaa"); a.attempts.push(att({ courseId: "aaa" })); s.saveCourse("aaa", a);
  assert.equal(s.loadCourse("bbb").attempts.length, 0);
  assert.equal(s.loadCourse("aaa").attempts.length, 1);
  // data smuggled under the wrong course key still reports that key's course
  ls.setItem(courseKey("ccc"), JSON.stringify({ courseId: "zzz", attempts: [] }));
  assert.equal(s.loadCourse("ccc").courseId, "ccc");
});

test("corrupted JSON is kept aside and a fresh record starts", () => {
  const ls = memStorage({ [courseKey("x")]: "{not json" });
  const s = createStore(ls);
  const c = s.loadCourse("x");
  assert.equal(c.attempts.length, 0);
  assert.ok([...ls._m.keys()].some(k => k.startsWith("studybuddy.corrupt.")));
  assert.equal(s.notices.length, 1);
});

test("invalid attempts are dropped on load", () => {
  const ls = memStorage({ [courseKey("x")]: JSON.stringify({ attempts: [att({}), { id: 3 }, { ...att({}), day: "bad" }] }) });
  assert.equal(createStore(ls).loadCourse("x").attempts.length, 1);
});

test("export -> import into empty browser restores everything incl. legacy key", () => {
  const src = memStorage({ "studybuddy.d361.v1": LEGACY });
  const s1 = createStore(src);
  const c = s1.loadCourse("d465"); c.attempts.push(att({ id: "e1" })); s1.saveCourse("d465", c);
  const dump = JSON.parse(JSON.stringify(s1.exportAll()));
  const dst = memStorage();
  const r = createStore(dst).importAll(dump);
  assert.equal(r.ok, true);
  assert.equal(dst.getItem("studybuddy.d361.v1"), LEGACY);
  assert.equal(createStore(dst).loadCourse("d465").attempts.length, 1);
});

test("import merge is idempotent and non-destructive", () => {
  const ls = memStorage({ "studybuddy.d361.v1": LEGACY });
  const s = createStore(ls);
  const c = s.loadCourse("d465"); c.attempts.push(att({ id: "local" })); s.saveCourse("d465", c);
  const other = memStorage({ "studybuddy.d361.v1": '{"checks":{}}' });
  const so = createStore(other); const oc = so.loadCourse("d465"); oc.attempts.push(att({ id: "remote" })); so.saveCourse("d465", oc);
  const dump = so.exportAll();
  const r1 = s.importAll(dump); const r2 = s.importAll(dump);
  assert.equal(s.loadCourse("d465").attempts.length, 2);
  assert.deepEqual(r1.conflicts, ["studybuddy.d361.v1"]);
  assert.equal(ls.getItem("studybuddy.d361.v1"), LEGACY, "differing legacy data is not overwritten on merge");
  assert.ok(r1.backupKey && r2.backupKey);
});

test("import rejects foreign files and newer schemas", () => {
  const s = createStore(memStorage());
  assert.equal(s.importAll({ hello: 1 }).ok, false);
  assert.equal(s.importAll({ app: "study-buddy", exportSchema: 99, keys: {} }).ok, false);
  assert.equal(s.importAll({ app: "study-buddy", exportSchema: 1, keys: { "evil.key": "x", "studybuddy.x": 5 } }).skipped.length, 2);
});

test("backup and restore round-trip; backups capped", () => {
  const ls = memStorage({ "studybuddy.d361.v1": LEGACY });
  const s = createStore(ls);
  const k = s.backup("manual");
  ls.setItem("studybuddy.d361.v1", "{}");
  assert.equal(s.restoreBackup(k).ok, true);
  assert.equal(ls.getItem("studybuddy.d361.v1"), LEGACY);
  for (let i = 0; i < 8; i++) s.backup("n" + i);
  assert.ok(s.listBackups().length <= 5);
});

test("storage failures surface a notice instead of throwing", () => {
  const ls = memStorage(); ls.setItem = () => { const e = new Error("full"); e.name = "QuotaExceededError"; throw e; };
  const s = createStore(ls);
  assert.equal(s.saveCourse("x", s.loadCourse("x")), false);
  assert.ok(s.notices.some(n => n.text.includes("storage full")));
});
