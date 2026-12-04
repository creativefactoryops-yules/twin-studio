// check_app.mjs — real gate for a single-file static app.
// 1. extracts every inline <script> from index.html and syntax-checks it
//    (node:vm compile, no execution);
// 2. cross-checks every $("id") / getElementById("id") reference against
//    the ids that actually exist in the HTML;
// 3. checks the growth wiring is present (share button, ref link, crew chips).
// exit 0 iff all checks pass. run: node growth/check_app.mjs
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const htmlPath = path.join(here, "..", "index.html");
const html = readFileSync(htmlPath, "utf8");
const problems = [];

// --- inline scripts ---
const scripts = [];
const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
let m;
while ((m = re.exec(html)) !== null) {
  if (/\bsrc\s*=/.test(m[1])) continue;          // external script, not ours
  scripts.push(m[2]);
}
if (scripts.length === 0) problems.push("no inline <script> found in index.html");

scripts.forEach((code, i) => {
  try {
    new vm.Script(code, { filename: `index.html#script${i + 1}` });
    console.log(`script ${i + 1}: syntax OK (${code.length} chars)`);
  } catch (e) {
    problems.push(`script ${i + 1} does not parse: ${e.message}`);
  }
});

// --- id references vs ids present ---
const ids = new Set();
for (const mm of html.matchAll(/\bid\s*=\s*"([^"]+)"/g)) ids.add(mm[1]);
for (const mm of html.matchAll(/\bid\s*=\s*'([^']+)'/g)) ids.add(mm[1]);

const refs = new Set();
for (const code of scripts) {
  for (const mm of code.matchAll(/\$\(\s*"([A-Za-z_][\w-]*)"\s*\)/g)) refs.add(mm[1]);
  for (const mm of code.matchAll(/getElementById\(\s*"([A-Za-z_][\w-]*)"\s*\)/g)) refs.add(mm[1]);
}
const missing = [...refs].filter((r) => !ids.has(r));
if (missing.length) problems.push(`JS references ids that do not exist: ${missing.join(", ")}`);
console.log(`ids referenced: ${refs.size}, all present: ${missing.length === 0}`);

// --- growth wiring present ---
const must = ["shareBtn", "wmChip", "refLink", "copyLinkBtn", "shareLinkBtn", "crewChips", "broughtBy", "dlBtn"];
const absent = must.filter((id) => !ids.has(id));
if (absent.length) problems.push(`growth wiring ids missing from HTML: ${absent.join(", ")}`);
const hooks = ["myRefCode", "shareCurrent", "sharedDataURL", "growInit", "appLink"];
const joined = scripts.join("\n");
const noFns = hooks.filter((h) => !joined.includes(h));
if (noFns.length) problems.push(`growth functions missing from JS: ${noFns.join(", ")}`);
console.log(`growth wiring: ${absent.length === 0 && noFns.length === 0 ? "present" : "incomplete"}`);

if (problems.length) {
  console.error("\nCHECK FAILED:");
  for (const p of problems) console.error("  - " + p);
  process.exit(1);
}
console.log("\nCHECK PASSED — inline JS parses, every referenced id exists, growth layer wired.");
