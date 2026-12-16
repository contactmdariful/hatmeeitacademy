// Puts the built UI inside the Android app (android/app/src/main/assets/web). Run after `npm run build`.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const out = "android/app/src/main/assets/web";
const manifest = JSON.parse(readFileSync("public/build/manifest.json", "utf8"));
const entry = manifest["resources/js/main.tsx"];
if (!entry) throw new Error("main.tsx is missing from the Vite manifest");
const css = new Set(entry.css ?? []);
const walk = (key, seen = new Set()) => {
  if (seen.has(key)) return;
  seen.add(key);
  for (const c of manifest[key].css ?? []) css.add(c);
  for (const i of manifest[key].imports ?? []) walk(i, seen);
};
walk("resources/js/main.tsx");

rmSync(out, { recursive: true, force: true });
mkdirSync(`${out}/icons`, { recursive: true });
cpSync("public/build", `${out}/build`, { recursive: true });
cpSync("public/icons/app-logo.png", `${out}/icons/app-logo.png`);
writeFileSync(`${out}/index.html`, `<!DOCTYPE html>
<html lang="bn" class="dark app-mode">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<title>Hatmee iT Academy</title>
${[...css].map((f) => `<link rel="stylesheet" href="/build/${f}">`).join("\n")}
</head>
<body style="background:#0B0907">
<div id="root"></div>
<script type="module">
// The server's CSRF cookie normally arrives with its HTML; this page comes from the APK, so ask for it first.
if (!document.cookie.includes("XSRF-TOKEN=")) {
  try { await fetch("/api/public/health", { credentials: "same-origin", cache: "no-store" }); } catch {}
}
import("/build/${entry.file}");
</script>
</body>
</html>
`);
console.log("app assets ready");
