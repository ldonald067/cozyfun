// Scratch: a pond with a ball of stardust over it, loaded into the LIVE site in a throwaway browser, photographed as they land. node onsite.mjs [url]
import { writeFileSync } from "node:fs"; import { connectToFirstPage, evaluate, sleep, startBrowser, statusText, waitUntil } from "../../scripts/browser-qa-helpers.mjs"; import { showcaseTables } from "../../scripts/material-showcase.mjs";
const url = process.argv[2] ?? "https://pixelfun.littlealbumclub.net", out = import.meta.dirname + "/out", { MATERIAL: M } = showcaseTables();
const browser = await startBrowser({ profilePrefix: "cozy-pond-", windowSize: "1280,900" });
try {
  const cdp = await connectToFirstPage(browser.debugPort); await cdp.send("Page.enable"); await cdp.send("Runtime.enable"); await cdp.send("Page.navigate", { url });
  await waitUntil(() => evaluate(cdp, `document.readyState === "complete" && Boolean(document.querySelector('[data-testid="load-scene"]'))`), "app"); await waitUntil(async () => (await statusText(cdp)).includes("online"), "engine"); console.log("engine:", await statusText(cdp));
  await evaluate(cdp, `(() => { const W = 220, H = 140, c = new Uint8Array(W * H * 8), put = (x, y, k, e = 0) => { const o = (y * W + x) * 8; c[o] = k; c[o + 1] = (x * 3 + y) & 7; c[o + 4] = e; };
    for (let y = 60; y <= 124; y++) for (const x of [50, 51, 169, 170]) put(x, y, ${M.Wall}); for (let x = 50; x <= 170; x++) for (let y = 122; y <= 124; y++) put(x, y, ${M.Wall});
    for (let x = 52; x <= 168; x++) for (let y = 82; y <= 121; y++) put(x, y, ${M.Water});
    for (let x = 104; x <= 112; x++) for (let y = 58; y <= 66; y++) if ((x - 108) ** 2 + (y - 62) ** 2 <= 16 && (x * 7 + y * 3) % 5 < 3) put(x, y, ${M.Stardust}, 190);
    let b = ""; for (let i = 0; i < c.length; i += 0x8000) b += String.fromCharCode(...c.slice(i, i + 0x8000)); localStorage.setItem("cozy-pixel-sandbox:scene:v1", JSON.stringify({ format: "CXS2", width: W, height: H, tick: 0, engine: "wasm", cells: btoa(b), savedAt: new Date().toISOString(), metadata: { app: "cozy-pixel-sandbox", title: "pond", room: "snow-window", mood: "rain", musicProvider: "generated" } })); document.querySelector('[data-testid="load-scene"]').click(); return true; })()`);
  await waitUntil(async () => (await statusText(cdp)).includes("browser save loaded"), "scene");
  for (let k = 0; k < 5; k++) { await sleep(k ? 2500 : 2000); const shot = await evaluate(cdp, `(() => { const b = document.querySelector(".base-canvas"), g = document.querySelector(".glow-canvas"), a = document.createElement("canvas"); a.width = 440; a.height = 336; const x = a.getContext("2d"); x.fillStyle = "#0b1022"; x.fillRect(0, 0, 440, 336); x.imageSmoothingEnabled = false; x.drawImage(b, 55, 44, 110, 84, 0, 0, 440, 336); x.globalCompositeOperation = "screen"; x.globalAlpha = 0.9; x.filter = "blur(16px) saturate(1.35)"; x.drawImage(g, 55, 44, 110, 84, 0, 0, 440, 336); return a.toDataURL("image/png"); })()`); writeFileSync(`${out}/onsite-${k}.png`, Buffer.from(shot.split(",")[1], "base64")); }
  await cdp.close();
} finally { await browser.close?.(); await browser.stop?.(); }
