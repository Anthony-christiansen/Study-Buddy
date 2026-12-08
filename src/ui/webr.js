// R Lab client. WebR runs in an isolated frame (lab-runner.html, src/lab-runner.js) with its own CSP,
// so this page's CSP can forbid eval. Same API as before: getWebR, ensurePackages, runInR.
export const WEBR_VERSION = "v0.6.1";
const FRAME_LOAD_TIMEOUT_MS = 30000;
let frame = null, ready = null, nextId = 1;
const pending = new Map();

function onMessage(e) {
  if (!frame || e.source !== frame.contentWindow || e.origin !== location.origin) return;
  const m = e.data || {};
  if (m.ready) return ready?.resolveReady();
  const p = pending.get(m.id); if (!p) return;
  if (m.status !== undefined) return p.onStatus(m.status);
  pending.delete(m.id);
  m.ok ? p.resolve(m.result) : p.reject(new Error(m.error || "R runner error"));
}

function loadFrame() {
  if (ready) return ready.promise;
  addEventListener("message", onMessage);
  let resolveReady, rejectReady;
  const promise = new Promise((res, rej) => { resolveReady = res; rejectReady = rej; });
  ready = { promise, resolveReady };
  frame = document.createElement("iframe");
  frame.src = new URL("lab-runner.html", document.baseURI).href;
  frame.title = "R runner (hidden)";
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.style.cssText = "position:absolute;width:0;height:0;border:0;visibility:hidden";
  document.body.append(frame);
  const t = setTimeout(() => rejectReady(new Error("The R runner did not load. Check your connection and reload the page.")), FRAME_LOAD_TIMEOUT_MS);
  promise.then(() => clearTimeout(t), () => { clearTimeout(t); frame.remove(); frame = null; ready = null; removeEventListener("message", onMessage); });
  return promise;
}

function call(op, args, onStatus = () => {}) {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject, onStatus });
    frame.contentWindow.postMessage({ id, op, args }, location.origin);
  });
}

// Returns a handle; R itself starts inside the runner frame on first use.
export async function getWebR(onStatus = () => {}) {
  onStatus("Starting the R runner…");
  await loadFrame();
  await call("init", {}, onStatus);
  onStatus("R is ready.");
  return { runner: true };
}
export const ensurePackages = (_h, pkgs, onStatus = () => {}) => call("install", { pkgs }, onStatus);
export const runInR = (_h, opts) => call("run", opts);
