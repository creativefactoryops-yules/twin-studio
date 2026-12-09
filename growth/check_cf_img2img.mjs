// check_cf_img2img.mjs — real gate for the Cloudflare img2img proxy.
// Drives api/cf-img2img.js with mock Vercel req/res against a FAKE Cloudflare
// upstream (node:http on 127.0.0.1) so the contract paths are exercised for
// real, with no Cloudflare credential and zero spend:
//   - the browser contract: POST {prompt,imageB64,strength?} -> 200
//     {image:"data:<mime>;base64,...", model, engine:"cloudflare"}
//   - response normalisation: raw image bytes / JSON base64 / JSON image URL
//     (server-side fetch only, and only from image-named keys)
//   - the multipart request shape: prompt + input_image_0 (binary) fields
//   - the error contract: 405 / 503 / 400s / pass-through (truncated) /
//     unreachable
//   - the retired-model failure mode: 410 -> 502 {error:"model-unavailable"}
//     and model-related 400/422 wording, while non-model errors pass through
//   - the GET health read: configured / modelLive true/false/unknown
//   - CF_IMG2IMG_MODEL override (valid, invalid, path-traversal shaped)
// exit 0 iff all cases pass. run: node growth/check_cf_img2img.mjs
import http from "node:http";
import { setTimeout as sleep } from "node:timers/promises";

const handler = (await import("../api/cf-img2img.js")).default;

// 1x1 transparent PNG — a real image with real magic bytes.
const PNG_B64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const PNG_BUF = Buffer.from(PNG_B64, "base64");
// 64 hex chars — base64-charset compatible but NOT an image (no magic bytes).
const HEX_ID = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

const results = [];
function report(name, ok, extra) {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra && !ok ? " — " + extra : ""}`);
}

function mockRes() {
  return {
    headers: {},
    statusCode: 200,
    body: null,
    setHeader(k, v) { this.headers[String(k).toLowerCase()] = v; return this; },
    status(c) { this.statusCode = c; return this; },
    json(o) { this.body = JSON.stringify(o); return this; },
    end(b) { if (b !== undefined) this.body = b; return this; }
  };
}

async function call(method, body, extraEnv = {}, clearEnv = []) {
  const saved = {};
  for (const k of ["CF_API_BASE", "CF_IMG2IMG_MODEL", "CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN"]) {
    if (extraEnv[k] !== undefined) { saved[k] = process.env[k]; process.env[k] = extraEnv[k]; }
  }
  for (const k of clearEnv) { saved[k] = process.env[k]; delete process.env[k]; }
  try {
    const res = mockRes();
    await handler({ method, body }, res);
    let parsed = null;
    try { parsed = JSON.parse(res.body); } catch (e) {}
    return { status: res.statusCode, body: parsed, raw: res.body, headers: res.headers };
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  }
}

// ---- fake Cloudflare upstream ----
const seen = { lastRun: null, runCount: 0, bucketHits: 0 };
// png-bytes | json-b64 | json-url | json-dead-url | error-envelope-200 |
// hex-id-200 | docs-url-200 | empty-200 | gone-410 | no-such-400 |
// not-found-404 | invalid-model-400 | img-format-400 | model-temp-400 |
// input-not-found-400 | unavailable-422 | error-500 | long-error-500
let upstreamMode = "png-bytes";
// lists-model | lists-by-name | empty | opaque | forbidden
let catalogueMode = "lists-model";
const upstream = http.createServer((req, res) => {
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    const body = Buffer.concat(chunks);
    const url = new URL(req.url, "http://127.0.0.1");
    if (url.pathname.includes("/ai/models/search")) {
      if (catalogueMode === "forbidden") { res.writeHead(403, { "content-type": "application/json" }); return res.end('{"success":false}'); }
      const name = (process.env.CF_IMG2IMG_MODEL || "@cf/black-forest-labs/flux-2-klein-9b").split("/").pop();
      let result;
      if (catalogueMode === "lists-model") result = [{ id: process.env.CF_IMG2IMG_MODEL || "@cf/black-forest-labs/flux-2-klein-9b" }];
      else if (catalogueMode === "lists-by-name") result = [{ name }];
      else if (catalogueMode === "opaque") result = [{ task: "Text-to-Image", description: "opaque item with no id/name" }];
      else result = [{ id: "@cf/some/other-model" }];
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify({ success: true, result }));
    }
    if (url.pathname.includes("/bucket/")) {
      seen.bucketHits += 1;
      res.writeHead(200, { "content-type": "image/png" });
      return res.end(PNG_BUF);
    }
    if (url.pathname.includes("/ai/run/")) {
      seen.runCount += 1;
      seen.lastRun = {
        method: req.method,
        model: url.pathname.split("/ai/run/")[1],
        contentType: req.headers["content-type"] || "",
        body
      };
      if (upstreamMode === "png-bytes") {
        res.writeHead(200, { "content-type": "image/png" });
        return res.end(PNG_BUF);
      }
      if (upstreamMode === "json-b64") {
        res.writeHead(200, { "content-type": "application/json" });
        return res.end(JSON.stringify({ success: true, result: { image: PNG_B64 } }));
      }
      if (upstreamMode === "json-url") {
        res.writeHead(200, { "content-type": "application/json" });
        return res.end(JSON.stringify({ success: true, result: { image: "http://127.0.0.1:" + port + "/bucket/img.png" } }));
      }
      if (upstreamMode === "json-dead-url") {
        res.writeHead(200, { "content-type": "application/json" });
        return res.end(JSON.stringify({ success: true, result: { image: "http://127.0.0.1:" + port + "/nope-img.png" } }));
      }
      if (upstreamMode === "error-envelope-200") {
        res.writeHead(200, { "content-type": "application/json" });
        return res.end(JSON.stringify({ success: false, errors: [{ code: 4029, message: "quota exceeded for account" }] }));
      }
      if (upstreamMode === "hex-id-200") {
        res.writeHead(200, { "content-type": "application/json" });
        return res.end(JSON.stringify({ success: true, request_id: HEX_ID }));
      }
      if (upstreamMode === "docs-url-200") {
        res.writeHead(200, { "content-type": "application/json" });
        return res.end(JSON.stringify({ success: true, result: { docs: "http://127.0.0.1:" + port + "/bucket/img.png" } }));
      }
      if (upstreamMode === "empty-200") {
        res.writeHead(200, { "content-type": "application/json" });
        return res.end("{}");
      }
      if (upstreamMode === "gone-410") {
        res.writeHead(410, { "content-type": "application/json" });
        return res.end(JSON.stringify({ success: false, errors: [{ code: 4001, message: "Model has been deprecated and is no longer served" }] }));
      }
      if (upstreamMode === "no-such-400") {
        res.writeHead(400, { "content-type": "application/json" });
        return res.end(JSON.stringify({ success: false, errors: [{ code: 4002, message: "No such model: unknown-id" }] }));
      }
      if (upstreamMode === "not-found-404") {
        res.writeHead(404, { "content-type": "text/plain" });
        return res.end("Not Found");
      }
      if (upstreamMode === "invalid-model-400") {
        res.writeHead(400, { "content-type": "application/json" });
        return res.end(JSON.stringify({ success: false, errors: [{ code: 4005, message: "invalid model id supplied" }] }));
      }
      if (upstreamMode === "img-format-400") {
        res.writeHead(400, { "content-type": "application/json" });
        return res.end(JSON.stringify({ success: false, errors: [{ code: 4006, message: "unsupported image format for model" }] }));
      }
      if (upstreamMode === "model-temp-400") {
        res.writeHead(400, { "content-type": "application/json" });
        return res.end(JSON.stringify({ success: false, errors: [{ code: 4007, message: "the model is temporarily unavailable, retry later" }] }));
      }
      if (upstreamMode === "input-not-found-400") {
        res.writeHead(400, { "content-type": "application/json" });
        return res.end(JSON.stringify({ success: false, errors: [{ code: 4003, message: "the input image was not found" }] }));
      }
      if (upstreamMode === "unavailable-422") {
        res.writeHead(422, { "content-type": "application/json" });
        return res.end(JSON.stringify({ success: false, errors: [{ code: 4004, message: "the service is temporarily unavailable" }] }));
      }
      if (upstreamMode === "error-500") {
        res.writeHead(500, { "content-type": "application/json" });
        return res.end(JSON.stringify({ success: false, errors: [{ message: "upstream exploded" }] }));
      }
      if (upstreamMode === "long-error-500") {
        res.writeHead(500, { "content-type": "application/json" });
        return res.end(JSON.stringify({ success: false, errors: [{ message: "x".repeat(600) }] }));
      }
      res.writeHead(200, { "content-type": "application/json" });
      return res.end("{}");
    }
    res.writeHead(404); res.end("{}");
  });
});
await new Promise((r) => upstream.listen(0, "127.0.0.1", r));
const port = upstream.address().port;
const BASE = "http://127.0.0.1:" + port;

const CFG = { CF_API_BASE: BASE, CLOUDFLARE_ACCOUNT_ID: "testacct", CLOUDFLARE_API_TOKEN: "faketoken" };
const REQ = { prompt: "yules in a copper jacket", imageB64: PNG_B64 };

try {
  // --- no-env contract ---
  let r = await call("GET", undefined, {}, ["CF_API_BASE", "CF_IMG2IMG_MODEL", "CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN"]);
  report("GET unconfigured -> 200 {ok:false, configured:false, model, tokenPresent:false, accountIdPresent:false}",
    r.status === 200 && r.body.ok === false && r.body.configured === false &&
    r.body.model === "@cf/black-forest-labs/flux-2-klein-9b" &&
    r.body.tokenPresent === false && r.body.accountIdPresent === false &&
    typeof r.body.message === "string" && r.body.modelLive === undefined,
    JSON.stringify(r.body));

  r = await call("POST", REQ, {}, ["CF_API_BASE", "CF_IMG2IMG_MODEL", "CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN"]);
  report("POST unconfigured -> 503 cloudflare-not-connected",
    r.status === 503 && r.body.error === "cloudflare-not-connected", JSON.stringify(r.body));

  r = await call("OPTIONS", undefined, CFG);
  report("OPTIONS -> 200, CORS methods include GET", r.status === 200 && (r.headers["access-control-allow-methods"] || "").includes("GET"));

  r = await call("PUT", REQ, CFG);
  report("PUT -> 405 {error:'POST or GET only'}", r.status === 405 && r.body.error === "POST or GET only", JSON.stringify(r.body));

  r = await call("POST", "this is not json", CFG);
  report("POST bad-json string -> 400 bad-json", r.status === 400 && r.body.error === "bad-json", JSON.stringify(r.body));

  r = await call("POST", { imageB64: PNG_B64 }, CFG);
  report("POST missing prompt -> 400", r.status === 400 && r.body.error === "need prompt and imageB64");

  // --- happy paths through every normalisation branch ---
  upstreamMode = "png-bytes";
  r = await call("POST", REQ, CFG);
  report("POST raw-bytes upstream -> 200 data:image/png contract {image, model, engine}",
    r.status === 200 && r.body.image === "data:image/png;base64," + PNG_B64 &&
    r.body.model === "@cf/black-forest-labs/flux-2-klein-9b" && r.body.engine === "cloudflare",
    JSON.stringify(r.body).slice(0, 200));
  report("upstream saw multipart form with prompt + binary input_image_0 (png magic present)",
    /^multipart\/form-data; boundary=/.test(seen.lastRun.contentType) &&
    seen.lastRun.model === "@cf/black-forest-labs/flux-2-klein-9b" &&
    seen.lastRun.body.includes('name="prompt"') &&
    seen.lastRun.body.includes('name="input_image_0"') &&
    seen.lastRun.body.includes('filename="input_image_0.png"') &&
    seen.lastRun.body.includes(PNG_BUF));
  report("strength folded into prompt (default 0.65 -> recognizable hint)",
    /name="prompt"\r?\n\r?\n[^"]*recognizable/i.test(seen.lastRun.body.toString("latin1")),
    seen.lastRun.body.toString("latin1").slice(0, 300));
  r = await call("POST", { ...REQ, strength: 0.2 }, CFG);
  report("low strength (0.2) folds the close-to-reference hint",
    /very close to the reference photo/.test(seen.lastRun.body.toString("latin1")));
  r = await call("POST", { ...REQ, strength: 0.8 }, CFG);
  report("high strength (0.8) folds the bolder hint",
    /bolder reinterpretation/.test(seen.lastRun.body.toString("latin1")));
  r = await call("POST", { ...REQ, imageB64: "data:image/png;base64," + PNG_B64 }, CFG);
  report("data-URI imageB64 accepted (prefix stripped, PNG part sent)",
    r.status === 200 && seen.lastRun.body.includes('filename="input_image_0.png"') && seen.lastRun.body.includes(PNG_BUF));

  upstreamMode = "json-b64";
  r = await call("POST", REQ, CFG);
  report("POST JSON base64 upstream -> 200 data:image/png contract",
    r.status === 200 && r.body.image === "data:image/png;base64," + PNG_B64 && r.body.engine === "cloudflare");

  upstreamMode = "json-url";
  r = await call("POST", REQ, CFG);
  report("POST JSON image-URL upstream -> server fetches it -> 200 data URI (browser never chases the URL)",
    r.status === 200 && r.body.image === "data:image/png;base64," + PNG_B64 && seen.bucketHits === 1);

  // --- 200s that are not images must not become pictures ---
  upstreamMode = "error-envelope-200";
  r = await call("POST", REQ, CFG);
  report("200 with success:false error envelope -> 502 cloudflare-error carrying the provider message",
    r.status === 502 && r.body.error === "cloudflare-error" && r.body.message === "quota exceeded for account", JSON.stringify(r.body));

  upstreamMode = "hex-id-200";
  r = await call("POST", REQ, CFG);
  report("200 with a 64-char hex request_id -> NO false-positive image (502, no image extracted)",
    r.status === 502 && r.body.error === "cloudflare-error" && /no image/i.test(r.body.message), JSON.stringify(r.body));

  upstreamMode = "docs-url-200";
  r = await call("POST", REQ, CFG);
  report("200 with an image URL under a NON-image key -> not fetched (502, bucket untouched)",
    r.status === 502 && seen.bucketHits === 1, JSON.stringify(r.body) + " bucketHits=" + seen.bucketHits);

  upstreamMode = "json-dead-url";
  r = await call("POST", REQ, CFG);
  report("200 with an image URL that 404s -> 502 cloudflare-error naming the fetch failure",
    r.status === 502 && r.body.error === "cloudflare-error" && /image URL fetch failed: HTTP 404/.test(r.body.message), JSON.stringify(r.body));

  upstreamMode = "empty-200";
  r = await call("POST", REQ, CFG);
  report("200 with an empty JSON object -> 502 cloudflare-error, no image extracted",
    r.status === 502 && r.body.error === "cloudflare-error" && /no image/i.test(r.body.message), JSON.stringify(r.body));

  // --- failure modes ---
  upstreamMode = "gone-410";
  r = await call("POST", REQ, CFG);
  report("retired model (upstream 410) -> 502 {error:model-unavailable, model:<id>} (the original symptom, now distinct)",
    r.status === 502 && r.body.error === "model-unavailable" &&
    r.body.model === "@cf/black-forest-labs/flux-2-klein-9b" &&
    /deprecated/i.test(r.body.message), JSON.stringify(r.body));

  upstreamMode = "no-such-400";
  r = await call("POST", REQ, CFG);
  report("unknown model (upstream 400 'No such model') -> 502 model-unavailable",
    r.status === 502 && r.body.error === "model-unavailable", JSON.stringify(r.body));

  upstreamMode = "not-found-404";
  r = await call("POST", REQ, CFG);
  report("unknown model (bare upstream 404, no model text) -> 502 model-unavailable (status-based)",
    r.status === 502 && r.body.error === "model-unavailable" &&
    r.body.model === "@cf/black-forest-labs/flux-2-klein-9b" && r.body.message === "HTTP 404", JSON.stringify(r.body));

  upstreamMode = "invalid-model-400";
  r = await call("POST", REQ, CFG);
  report("invalid model id (400 'invalid model id supplied') -> 502 model-unavailable",
    r.status === 502 && r.body.error === "model-unavailable", JSON.stringify(r.body));

  upstreamMode = "img-format-400";
  r = await call("POST", REQ, CFG);
  report("input error (400 'unsupported image format for model') -> plain 400 pass-through, NOT model-unavailable",
    r.status === 400 && r.body.error === "cloudflare-error" && /image format/i.test(r.body.message), JSON.stringify(r.body));

  upstreamMode = "model-temp-400";
  r = await call("POST", REQ, CFG);
  report("transient error (400 'model is temporarily unavailable, retry later') -> plain 400 pass-through, NOT model-unavailable",
    r.status === 400 && r.body.error === "cloudflare-error" && /temporarily unavailable/i.test(r.body.message), JSON.stringify(r.body));

  upstreamMode = "input-not-found-400";
  r = await call("POST", REQ, CFG);
  report("non-model 400 ('input image was not found') -> plain 400 cloudflare-error pass-through, NOT model-unavailable",
    r.status === 400 && r.body.error === "cloudflare-error" && /input image/i.test(r.body.message), JSON.stringify(r.body));

  upstreamMode = "unavailable-422";
  r = await call("POST", REQ, CFG);
  report("non-model 422 ('service is temporarily unavailable') -> 422 cloudflare-error pass-through",
    r.status === 422 && r.body.error === "cloudflare-error" && /temporarily unavailable/i.test(r.body.message), JSON.stringify(r.body));

  upstreamMode = "error-500";
  r = await call("POST", REQ, CFG);
  report("provider error passes through (500, provider message)",
    r.status === 500 && r.body.error === "cloudflare-error" && r.body.message === "upstream exploded", JSON.stringify(r.body));

  upstreamMode = "long-error-500";
  r = await call("POST", REQ, CFG);
  report("provider message truncated to exactly 400 chars",
    r.status === 500 && r.body.error === "cloudflare-error" && r.body.message.length === 400, "len=" + (r.body && r.body.message && r.body.message.length));

  r = await call("POST", REQ, { ...CFG, CF_API_BASE: "http://127.0.0.1:1" });
  report("unreachable upstream -> 502 cloudflare-unreachable",
    r.status === 502 && r.body.error === "cloudflare-unreachable", JSON.stringify(r.body));

  // --- model override ---
  upstreamMode = "png-bytes";
  r = await call("POST", REQ, { ...CFG, CF_IMG2IMG_MODEL: "@cf/black-forest-labs/flux-2-klein-4b" });
  report("CF_IMG2IMG_MODEL override reaches the run URL",
    r.status === 200 && seen.lastRun.model === "@cf/black-forest-labs/flux-2-klein-4b" && r.body.model === "@cf/black-forest-labs/flux-2-klein-4b");
  r = await call("POST", REQ, { ...CFG, CF_IMG2IMG_MODEL: "../../etc/passwd" });
  report("path-injection style override rejected, default model used",
    r.status === 200 && seen.lastRun.model === "@cf/black-forest-labs/flux-2-klein-9b");
  r = await call("POST", REQ, { ...CFG, CF_IMG2IMG_MODEL: "@cf/x/../../user/tokens/verify" });
  report("dot-segment traversal override rejected, default model used (guard not just regex-shaped)",
    r.status === 200 && seen.lastRun.model === "@cf/black-forest-labs/flux-2-klein-9b", "upstream model=" + seen.lastRun.model);

  // --- GET health read with catalogue ---
  catalogueMode = "lists-model";
  r = await call("GET", undefined, CFG);
  report("GET configured, model in catalogue (by id) -> 200 {ok:true, configured:true, modelLive:true}",
    r.status === 200 && r.body.ok === true && r.body.configured === true && r.body.modelLive === true &&
    r.body.tokenPresent === true && r.body.accountIdPresent === true, JSON.stringify(r.body));

  catalogueMode = "lists-by-name";
  r = await call("GET", undefined, CFG);
  report("GET catalogue items keyed by name only -> modelLive:true (name fallback)",
    r.status === 200 && r.body.modelLive === true, JSON.stringify(r.body));

  catalogueMode = "opaque";
  r = await call("GET", undefined, CFG);
  report("GET catalogue items with no id/name -> modelLive:'unknown' (cannot confirm absence)",
    r.status === 200 && r.body.modelLive === "unknown" && r.body.ok === true, JSON.stringify(r.body));

  catalogueMode = "empty";
  r = await call("GET", undefined, CFG);
  report("GET configured, model NOT in catalogue -> {ok:false, modelLive:false}",
    r.status === 200 && r.body.ok === false && r.body.modelLive === false, JSON.stringify(r.body));

  catalogueMode = "forbidden";
  r = await call("GET", undefined, CFG);
  report("GET configured, catalogue unreadable (403) -> {ok:true, modelLive:'unknown'}",
    r.status === 200 && r.body.ok === true && r.body.modelLive === "unknown", JSON.stringify(r.body));

  catalogueMode = "lists-model";
  r = await call("GET", undefined, { ...CFG, CF_IMG2IMG_MODEL: "not a model id" });
  report("GET invalid override -> {modelOverrideInvalid:true, ok:false, default model}",
    r.status === 200 && r.body.modelOverrideInvalid === true && r.body.ok === false &&
    r.body.model === "@cf/black-forest-labs/flux-2-klein-9b", JSON.stringify(r.body));

  // --- generation never runs on GET ---
  const runsBefore = seen.runCount;
  await call("GET", undefined, { ...CFG, CF_IMG2IMG_MODEL: "@cf/black-forest-labs/flux-2-klein-4b" });
  await sleep(50);
  report("GET health read never triggers a generation (run count unchanged)", seen.runCount === runsBefore);
} finally {
  upstream.close();
}

const failed = results.filter((x) => !x.ok);
console.log(`\ncheck_cf_img2img: ${results.length - failed.length}/${results.length} cases pass`);
process.exit(failed.length ? 1 : 0);
