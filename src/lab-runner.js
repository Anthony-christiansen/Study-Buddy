// R Lab runner. Runs inside lab-runner.html, a hidden same-origin frame with its own CSP, so the
// main app never needs 'unsafe-eval' or 'wasm-unsafe-eval' (which WebR requires). The main page talks
// to it with postMessage (see src/ui/webr.js). WebR: R compiled to WebAssembly, https://docs.r-wasm.org/webr/
// Pinned version for reproducibility. Loaded only when the learner starts the R Lab.
const WEBR_VERSION = "v0.6.1";
const WEBR_URL = `https://webr.r-wasm.org/${WEBR_VERSION}/webr.mjs`;

const INIT_TIMEOUT_MS = 180000;
let instance = null, starting = null;
const installed = new Set();

async function getWebR(onStatus = () => {}) {
  if (instance) return instance;
  if (starting) return starting;
  starting = (async () => {
    onStatus("Downloading R for the browser (first time only, about 20–40 MB)…");
    const { WebR, ChannelType } = await import(/* @vite-ignore */ WEBR_URL);
    // GitHub Pages cannot send cross-origin-isolation headers, so use the PostMessage channel
    // (works everywhere; only interactive input functions such as readline() are unavailable).
    const webR = new WebR({ channelType: ChannelType.PostMessage });
    // A blocked worker or a CSP refusal makes init() hang rather than reject, so bound it.
    await Promise.race([webR.init(), new Promise((_, reject) => setTimeout(() => reject(new Error("R did not start within 3 minutes. Check your connection, or try another browser.")), INIT_TIMEOUT_MS))]);
    onStatus("R is ready.");
    instance = webR;
    return webR;
  })();
  try { return await starting; } catch (e) { starting = null; throw e; }
}

async function ensurePackages(webR, pkgs, onStatus = () => {}) {
  const need = pkgs.filter(p => !installed.has(p));
  if (!need.length) return;
  onStatus(`Installing ${need.join(", ")} (first time only; this can take a minute)…`);
  await webR.installPackages(need, { quiet: true });
  need.forEach(p => installed.add(p));
}

// Runs setup + learner code in a fresh environment; optional trusted check returns TRUE/FALSE.
async function runInR(webR, { setup, code, check, plot = true }) {
  const shelter = await new webR.Shelter();
  try {
    const env = await new shelter.REnvironment();
    const out = [];
    const opts = { env, withAutoprint: true, captureStreams: true, captureConditions: false };
    await shelter.captureR(`suppressPackageStartupMessages({\n${setup}\n})`, opts);
    let images = [], error = null;
    try {
      const res = await shelter.captureR(code, { ...opts, captureGraphics: plot ? { width: 640, height: 400 } : false });
      for (const o of res.output) out.push(o);
      images = res.images || [];
    } catch (e) { error = String(e.message || e).replace(/^Error:\s*/, ""); }
    let passed = null;
    if (check && !error) {
      try {
        const r = await shelter.captureR(`isTRUE(tryCatch({ ${check} }, error = function(e) FALSE))`, { env, captureStreams: false });
        const js = await r.result.toJs();
        passed = !!(js && js.values && js.values[0] === true);
      } catch { passed = false; }
    } else if (check) passed = false;
    return { output: out, images, error, passed };
  } finally {
    await shelter.purge();
  }
}

// ---- message bridge: only the parent page of the same origin may drive the runner ----
const reply = (msg, transfer = []) => parent.postMessage(msg, location.origin, transfer);
addEventListener("message", async e => {
  if (e.origin !== location.origin || e.source !== parent) return;
  const { id, op, args } = e.data || {};
  if (typeof id !== "number" || !["init", "install", "run"].includes(op)) return;
  const status = text => reply({ id, status: String(text) });
  try {
    const webR = await getWebR(status);
    if (op === "init") return reply({ id, ok: true, result: { version: WEBR_VERSION } });
    if (op === "install") { await ensurePackages(webR, (args.pkgs || []).map(String), status); return reply({ id, ok: true, result: null }); }
    const res = await runInR(webR, { setup: String(args.setup || ""), code: String(args.code || "").slice(0, 20000), check: args.check ? String(args.check) : null, plot: args.plot !== false });
    const output = res.output.map(o => ({ type: String(o.type), data: String(o.data) }));
    reply({ id, ok: true, result: { output, images: res.images, error: res.error, passed: res.passed } }, res.images);
  } catch (err) {
    reply({ id, ok: false, error: String(err && err.message || err) });
  }
});
reply({ ready: true, version: WEBR_VERSION });
