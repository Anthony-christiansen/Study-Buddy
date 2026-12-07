// Lazy WebR loader (R compiled to WebAssembly, https://docs.r-wasm.org/webr/).
// Pinned version for reproducibility. Loaded only when the learner starts the R Lab.
export const WEBR_VERSION = "v0.6.1";
export const WEBR_URL = `https://webr.r-wasm.org/${WEBR_VERSION}/webr.mjs`;

let instance = null, starting = null;
const installed = new Set();

export async function getWebR(onStatus = () => {}) {
  if (instance) return instance;
  if (starting) return starting;
  starting = (async () => {
    onStatus("Downloading R for the browser (first time only, about 20–40 MB)…");
    const { WebR, ChannelType } = await import(/* @vite-ignore */ WEBR_URL);
    // GitHub Pages cannot send cross-origin-isolation headers, so use the PostMessage channel
    // (works everywhere; only interactive input functions such as readline() are unavailable).
    const webR = new WebR({ channelType: ChannelType.PostMessage });
    await webR.init();
    onStatus("R is ready.");
    instance = webR;
    return webR;
  })();
  try { return await starting; } catch (e) { starting = null; throw e; }
}

export async function ensurePackages(webR, pkgs, onStatus = () => {}) {
  const need = pkgs.filter(p => !installed.has(p));
  if (!need.length) return;
  onStatus(`Installing ${need.join(", ")} (first time only; this can take a minute)…`);
  await webR.installPackages(need, { quiet: true });
  need.forEach(p => installed.add(p));
}

// Runs setup + learner code in a fresh environment; optional trusted check returns TRUE/FALSE.
export async function runInR(webR, { setup, code, check, plot = true }) {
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
