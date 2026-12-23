// Scratch: a hill, sand and a boulder with a ball of meteors over them, loaded into the LIVE site in a throwaway browser, photographed as they land. node onsite.mjs [url]
import { writeFileSync } from "node:fs"; import { startStaticServer, connectToFirstPage, evaluate, sleep, startBrowser, statusText, waitUntil } from "../../scripts/browser-qa-helpers.mjs"; import { showcaseTables } from "../../scripts/material-showcase.mjs";
const server = await startStaticServer(process.argv[2]), url = `http://127.0.0.1:${server.port}/`, out = import.meta.dirname + "/out", { MATERIAL: M } = showcaseTables();
const browser = await startBrowser({ profilePrefix: "cozy-dust-", windowSize: "1280,900" });
try {
  const cdp = await connectToFirstPage(browser.debugPort); await cdp.send("Page.enable"); await cdp.send("Runtime.enable"); await cdp.send("Page.navigate", { url });
  await waitUntil(() => evaluate(cdp, `document.readyState === "complete" && Boolean(document.querySelector('[data-testid="load-scene"]'))`), "app"); await waitUntil(async () => (await statusText(cdp)).includes("online"), "engine"); console.log("engine:", await statusText(cdp));
  await evaluate(cdp, `(() => { const W = 220, H = 140, c = new Uint8Array(W * H * 8), put = (x, y, k, e = 0) => { const o = (y * W + x) * 8; c[o] = k; c[o + 1] = (x * 3 + y) & 7; c[o + 4] = e; };
    for (let x = 50; x <= 170; x++) { for (let y = 122; y <= 124; y++) put(x, y, ${M.Wall}); for (let y = 108; y < 122; y++) put(x, y, x < 85 ? ${M.Soil} : ${M.Sand}); }
    for (let x = 140; x <= 158; x++) for (let y = 96; y < 122; y++) put(x, y, ${M.Stone}); for (let r = 0; r < 6; r++) for (let x = 56 + r * 2; x < 82 - r * 2; x++) put(x, 107 - r, ${M.Soil});
    for (let x = 106; x <= 114; x++) for (let y = 66; y <= 74; y++) if ((x - 110) ** 2 + (y - 70) ** 2 <= 16 && (x * 7 + y * 3) % 5 < 3) put(x, y, ${M.Meteor}, 200);
    let b = ""; for (let i = 0; i < c.length; i += 0x8000) b += String.fromCharCode(...c.slice(i, i + 0x8000)); localStorage.setItem("cozy-pixel-sandbox:scene:v1", JSON.stringify({ format: "CXS2", width: W, height: H, tick: 0, engine: "wasm", cells: btoa(b), savedAt: new Date().toISOString(), metadata: { app: "cozy-pixel-sandbox", title: "dust", room: "snow-window", mood: "rain", musicProvider: "generated" } })); document.querySelector('[data-testid="load-scene"]').click(); return true; })()`);
  await waitUntil(async () => (await statusText(cdp)).includes("browser save loaded"), "scene");
  // Mid-roll: pause, load the same hill with no meteors, and count what is drawn in its open air.
  const low = () => evaluate(cdp, `(() => { const b = document.querySelector(".base-canvas"), d = b.getContext("2d").getImageData(0, 0, 220, 140).data; let n = 0; for (let y = 90; y < 108; y++) for (let x = 90; x < 138; x++) if (d[(y * 220 + x) * 4 + 3]) n++; return n; })()`);
  let most = 0; for (let k = 0; k < 60; k++) { most = await low(); if (most > 90) break; await sleep(60); }
  await evaluate(cdp, `document.querySelector('[data-testid="pause-toggle"]').click()`); await sleep(200);
  const held = await low(); await sleep(500); const heldLater = await low();
  await evaluate(cdp, `(() => { const k = "cozy-pixel-sandbox:scene:v1", s = JSON.parse(localStorage.getItem(k)), c = Uint8Array.from(atob(s.cells), (q) => q.charCodeAt(0)); for (let i = 0; i < c.length; i += 8) if (c[i] === ${M.Meteor}) c.fill(0, i, i + 8); let b = ""; for (let i = 0; i < c.length; i += 0x8000) b += String.fromCharCode(...c.slice(i, i + 0x8000)); s.cells = btoa(b); localStorage.setItem(k, JSON.stringify(s)); document.querySelector('[data-testid="load-scene"]').click(); })()`);
  await sleep(300); console.log(JSON.stringify({ lit: most, paused: held, stillPaused: heldLater, afterLoad: await low(), status: await statusText(cdp) }));
  await cdp.close();
} finally { await browser.close?.(); await browser.stop?.(); await server.close?.(); }
