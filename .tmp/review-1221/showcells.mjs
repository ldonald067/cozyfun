// Runs the showcase's page script with a stub page and writes the board bytes it saves.
import { writeFileSync } from "node:fs";
import { materialShowcaseScript } from "../../scripts/material-showcase.mjs";
let saved;
const localStorage = { setItem: (_k, v) => { saved = JSON.parse(v); } };
const document = { querySelector: () => ({ click() {} }) };
new Function("localStorage", "document", "btoa", `return ${materialShowcaseScript()}`)(localStorage, document, btoa);
writeFileSync(process.argv[2], Buffer.from(saved.cells, "base64"));
