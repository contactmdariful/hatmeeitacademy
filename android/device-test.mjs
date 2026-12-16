// CI smoke test: installs the debug app on an emulator, checks it opens its own login screen,
// and that a (deliberately wrong) login reaches the server and is refused.
import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

const out = "/tmp/device-test";
mkdirSync(out, { recursive: true });
const log = [];
const note = (m) => { console.log(m); log.push(m); writeFileSync(`${out}/result.txt`, log.join("\n") + "\n"); };
const sh = (c) => execSync(c, { encoding: "utf8" }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (n) => execSync(`adb exec-out screencap -p > ${out}/${n}.png`);

try {
  sh("adb install -r android/app/build/outputs/apk/debug/app-debug.apk");
  sh("adb shell am start -n com.hatmeeitacademy.app/.MainActivity");
  await sleep(1500);
  shot("1-animation");
  await sleep(25000);
  shot("2-first-screen");
  const pid = sh("adb shell pidof com.hatmeeitacademy.app");
  note(`app running: ${!!pid}`);
  sh(`adb forward tcp:9222 localabstract:webview_devtools_remote_${pid}`);
  const pages = await (await fetch("http://127.0.0.1:9222/json")).json();
  const page = pages.find((p) => p.url.includes("hatmeeitacademy.com"));
  note(`webview url: ${page?.url}`);
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok, bad) => { ws.onopen = ok; ws.onerror = bad; });
  let id = 0;
  const run = (expression) => new Promise((ok) => {
    const mine = ++id;
    const on = (e) => {
      const m = JSON.parse(e.data);
      if (m.id === mine) { ws.removeEventListener("message", on); ok(m.result?.result?.value); }
    };
    ws.addEventListener("message", on);
    ws.send(JSON.stringify({ id: mine, method: "Runtime.evaluate", params: { expression, returnByValue: true } }));
  });
  note(`screen text: ${(await run("document.body.innerText") || "").replace(/\s+/g, " ").slice(0, 400)}`);
  note(`has login form: ${await run("!!document.querySelector('#app-id') && !!document.querySelector('#app-pass')")}`);
  note(`has website header or footer: ${await run("!!document.querySelector('header, footer')")}`);
  await run(`(() => {
    const set = (sel, v) => { const e = document.querySelector(sel); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); };
    set('#app-id', 'app-smoke-test@example.invalid'); set('#app-pass', 'not-a-real-password');
  })()`);
  await sleep(800);
  await run(`(() => {
    window.__seen = [];
    const f = window.fetch;
    window.fetch = async (...a) => {
      const r = await f(...a);
      if (String(a[0]).includes('_rpc')) { const b = await r.clone().json().catch(() => null); window.__seen.push(r.status + ' ' + (b?.result?.error || b?.error?.message || '')); }
      return r;
    };
  })()`);
  await run("document.querySelector('button[type=submit]').click()");
  await sleep(2500);
  shot("3-after-wrong-login");
  await sleep(6000);
  note(`server replies: ${await run("JSON.stringify(window.__seen)")}`);
  note(`after wrong login: ${(await run("document.body.innerText") || "").replace(/\s+/g, " ").slice(0, 400)}`);
  ws.close();
} catch (e) {
  note(`ERROR: ${e.stack || e}`);
}
