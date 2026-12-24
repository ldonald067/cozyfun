// Scratch: a garden with two dry heads (find2.mjs saves it), set in a full-size scene with a small dab of meteors over it, loaded into the LIVE site in a throwaway browser and photographed as they land. node onsite.mjs [name] [url]
import { readFileSync, writeFileSync } from "node:fs"; import { connectToFirstPage, evaluate, sleep, startBrowser, statusText, waitUntil } from "../../scripts/browser-qa-helpers.mjs"; import { showcaseTables } from "../../scripts/material-showcase.mjs";
const tag = process.argv[2] ?? "live", url = process.argv[3] ?? "https://pixelfun.littlealbumclub.net", out = import.meta.dirname + "/out", { MATERIAL: M } = showcaseTables();
import { compileApp } from "../../scripts/compile-app.mjs"; const e = compileApp("seedshake-onsite", ["engine.ts", "materials.ts"]).load("engine").createFallbackEngine(220, 140, 5);
for (let y = 100; y < 140; y++) for (const x of [34, 185]) e.paint(x, y, 0, M.Wall, 100);
const cells = new Uint8Array(e.getCellBytes()), g = readFileSync(import.meta.dirname + "/gardens/real-shower-19.bin"); for (let y = 0; y < 84; y++) cells.set(g.subarray(y * 1200, y * 1200 + 1200), ((y + 56) * 220 + 35) * 8); e.loadCellBytes(cells);
e.paint(109, 84, 1, M.Meteor, 100); const save = Buffer.from(e.getCellBytes()).toString("base64");
const browser = await startBrowser({ profilePrefix: "cozy-seeds-", windowSize: "1280,900" });
try {
  const cdp = await connectToFirstPage(browser.debugPort); await cdp.send("Page.enable"); await cdp.send("Runtime.enable"); await cdp.send("Page.navigate", { url });
  await waitUntil(() => evaluate(cdp, `document.readyState === "complete" && Boolean(document.querySelector('[data-testid="load-scene"]'))`), "app"); await waitUntil(async () => (await statusText(cdp)).includes("online"), "engine"); console.log("engine:", await statusText(cdp));
  await evaluate(cdp, `(() => { localStorage.setItem("cozy-pixel-sandbox:scene:v1", JSON.stringify({ format: "CXS2", width: 220, height: 140, tick: 0, engine: "wasm", cells: "${save}", savedAt: new Date().toISOString(), metadata: { app: "cozy-pixel-sandbox", title: "garden", room: "snow-window", mood: "rain", musicProvider: "generated" } })); document.querySelector('[data-testid="load-scene"]').click(); return true; })()`);
  await waitUntil(async () => (await statusText(cdp)).includes("browser save loaded"), "scene");
  for (let k = 0; k < 20; k++) { await sleep(k ? 90 : 2100); const shot = await evaluate(cdp, `(() => { const b = document.querySelector(".base-canvas"), g = document.querySelector(".glow-canvas"), a = document.createElement("canvas"); a.width = 440; a.height = 336; const x = a.getContext("2d"); x.fillStyle = "#0b1022"; x.fillRect(0, 0, 440, 336); x.imageSmoothingEnabled = false; x.drawImage(b, 55, 56, 110, 84, 0, 0, 440, 336); x.globalCompositeOperation = "screen"; x.globalAlpha = 0.9; x.filter = "blur(16px) saturate(1.35)"; x.drawImage(g, 55, 56, 110, 84, 0, 0, 440, 336); return a.toDataURL("image/png"); })()`); writeFileSync(`${out}/onsite-${tag}-${k}.png`, Buffer.from(shot.split(",")[1], "base64")); }
  await cdp.close();
} finally { await browser.close?.(); await browser.stop?.(); }
