// Twin Studio — Cloudflare Workers AI img2img proxy.
// The browser cannot call Cloudflare's API directly (no CORS), so this
// Vercel function makes the call with the token from env vars.
// Env vars (set in Vercel, Settings -> Environment Variables, Production):
//   CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN  (required — POST 503s without them)
//   CF_IMG2IMG_MODEL   (optional model-id override, e.g. "@cf/black-forest-labs/flux-2-klein-4b")
//   CF_API_BASE        (optional host override; used by the test gate to point at a
//                       fake upstream. Same trust level as the token itself: a set
//                       value receives the Authorization header, so leave it unset
//                       in production.)
//
// Model: @cf/black-forest-labs/flux-2-klein-9b — Cloudflare's documented
// replacement for the SDXL family, which Cloudflare retired 2026-11-20
// (the old model id 410s since then). Flux-2-klein is a reference-image
// edit model: multipart/form-data with a text `prompt` plus binary
// `input_image_0` (up to 4 x 512x512 references), and it answers with a
// JSON `image` field holding a base64 image.
//
// Verification status: DOCS-VERIFIED, NOT API-VERIFIED. No Cloudflare
// credential exists on the build box (the stored deploy token is a Vercel
// token; the Cloudflare accounts endpoint answers 403 "Invalid access
// token"), so the model id was confirmed against Cloudflare's own live
// catalog page + changelog + FLUX.2 announcement, not the API. If the id
// turns out wrong at runtime, override it with CF_IMG2IMG_MODEL — no code
// change needed.
//   https://developers.cloudflare.com/ai/models/@cf/black-forest-labs/flux-2-klein-9b/
//   https://developers.cloudflare.com/changelog/post/2026-11-05-planned-model-deprecations/
//   https://blog.cloudflare.com/flux-2-workers-ai/  (REST multipart example)

const DEFAULT_MODEL = "@cf/black-forest-labs/flux-2-klein-9b";
// Model ids look like @cf/vendor/name (the id goes into the URL path, so an
// override must match this shape AND carry no "." / ".." path segments —
// otherwise it is never interpolated into a URL).
const MODEL_ID_RE = /^@[a-zA-Z0-9._-]+(?:\/[a-zA-Z0-9._-]+)+$/;

function validModelId(id) {
  return MODEL_ID_RE.test(id) && id.split("/").every((seg) => seg !== "." && seg !== "..");
}

function resolveModel() {
  const override = process.env.CF_IMG2IMG_MODEL;
  if (override && validModelId(override)) return { model: override, overrideRejected: false };
  if (override) console.warn("cf-img2img: CF_IMG2IMG_MODEL failed validation, using the default instead:", override);
  return { model: DEFAULT_MODEL, overrideRejected: Boolean(override) };
}

// --- tiny image helpers (no deps) ---

function sniffImageMime(buf) {
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8) return "image/jpeg";
  if (buf.length >= 12 && buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 &&
    buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50) return "image/webp";
  if (buf.length >= 4 && buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) return "image/gif";
  return null;
}

function b64Mime(b64) {
  return sniffImageMime(Buffer.from(String(b64).slice(0, 32), "base64")) || "image/jpeg";
}

// Accept raw base64 (what the browser sends) or a data: URI, and work out
// the mime type for the multipart part Cloudflare receives.
function parseImageB64(raw) {
  const s = String(raw || "");
  const m = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]*)$/.exec(s);
  if (m) return { mime: m[1], b64: m[2].replace(/\s+/g, "") };
  return { mime: b64Mime(s), b64: s.replace(/\s+/g, "") };
}

// FLUX.2 [klein] exposes no denoise-strength parameter (its documented
// input fields are prompt + input_image_N only), so the browser's strength
// value (the API clamps it to 0.1–0.95, default 0.65; the app's slider runs
// 0.4–0.85) is folded into the instruction text as three bands.
function strengthHint(strength) {
  if (strength <= 0.55) return "Keep the subject's identity, pose and framing very close to the reference photo; change only what the prompt asks.";
  if (strength <= 0.7) return "Keep the subject clearly recognizable from the reference photo while applying the requested change.";
  return "A bolder reinterpretation of the reference photo is fine, as long as the subject stays recognizable.";
}

// Deep-search a JSON body for the generated image. `trusted` is true only
// under an image-named key (image/images/b64_json/base64/data) — there a
// raw base64 string or an image URL is believed. Anywhere else a candidate
// must prove itself: base64 only with image magic bytes, URLs are never
// followed. That keeps a hex request id or a docs link from turning into a
// "picture". Depth-capped so weird payloads can't loop.
const IMAGE_KEYS = ["image", "images", "b64_json", "base64", "data"];
const ENVELOPE_KEYS = ["result", "output"];

function findImageInJson(node, depth, trusted) {
  if (node == null || depth > 5) return null;
  if (typeof node === "string") {
    const s = node.trim();
    const dm = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]*)$/.exec(s);
    if (dm) return { mime: dm[1], b64: dm[2].replace(/\s+/g, "") };
    if (s.length >= 64 && /^[A-Za-z0-9+/=]+$/.test(s)) {
      const sniffed = sniffImageMime(Buffer.from(s.slice(0, 32), "base64"));
      if (sniffed || trusted) return { mime: sniffed || "image/jpeg", b64: s.replace(/\s+/g, "") };
      return null;
    }
    if (trusted && /^https?:\/\//.test(s)) return { url: s };
    return null;
  }
  if (Array.isArray(node)) {
    for (const item of node) { const hit = findImageInJson(item, depth + 1, trusted); if (hit) return hit; }
    return null;
  }
  if (typeof node === "object") {
    for (const key of IMAGE_KEYS) {
      if (key in node) { const hit = findImageInJson(node[key], depth + 1, true); if (hit) return hit; }
    }
    for (const key of ENVELOPE_KEYS) {
      if (key in node) { const hit = findImageInJson(node[key], depth + 1, false); if (hit) return hit; }
    }
    for (const value of Object.values(node)) { const hit = findImageInJson(value, depth + 1, false); if (hit) return hit; }
    return null;
  }
  return null;
}

// Normalise whatever the model returned into { mime, b64 }, or
// { failure: <reason> } when no image can be extracted:
//  - raw image bytes (magic-byte sniffed; the Content-Type is only believed
//    when the bytes agree, so a mislabelled JSON error body never becomes a
//    "picture") -> direct;
//  - JSON with a base64 / data-URI field under an image key -> extract;
//  - JSON with an image URL under an image key -> fetch it server-side with
//    the remaining time budget (the browser must never chase a bucket URL)
//    and only accept it if the fetched bytes are an image;
//  - a 200 JSON body that is actually an error envelope -> surface the
//    provider message instead of pretending an image exists.
async function normaliseImageResponse(r, deadlineAt) {
  const ct = (((r.headers && r.headers.get("content-type")) || "")).toLowerCase();
  const buf = Buffer.from(await r.arrayBuffer());
  const sniffed = sniffImageMime(buf);
  if (sniffed && !ct.includes("json") && !ct.startsWith("text/")) {
    return { mime: sniffed, b64: buf.toString("base64") };
  }
  let parsed = null;
  try { parsed = JSON.parse(buf.toString("utf8")); } catch (e) { return { failure: "unexpected" }; }
  if (parsed && typeof parsed === "object" && parsed.success === false) {
    const err = (parsed.errors && parsed.errors[0] && (parsed.errors[0].message || parsed.errors[0].code)) || parsed.message;
    if (err) return { failure: String(err) };
  }
  const hit = findImageInJson(parsed, 0, false);
  if (hit && hit.b64) {
    const sniff = sniffImageMime(Buffer.from(hit.b64.slice(0, 32), "base64"));
    return { mime: hit.mime || sniff || "image/jpeg", b64: hit.b64 };
  }
  if (hit && hit.url) {
    let ir;
    try {
      ir = await fetch(hit.url, { signal: AbortSignal.timeout(Math.max(250, deadlineAt - Date.now())) });
    } catch (e) {
      return { failure: "image URL fetch failed: " + String((e && e.message) || e) };
    }
    if (!ir.ok) return { failure: "image URL fetch failed: HTTP " + ir.status };
    const ibuf = Buffer.from(await ir.arrayBuffer());
    const ict = (((ir.headers && ir.headers.get("content-type")) || "")).toLowerCase();
    const isniff = sniffImageMime(ibuf);
    if (!isniff && !ict.startsWith("image/")) return { failure: "image URL did not return an image" };
    return { mime: isniff || ict.split(";")[0].trim(), b64: ibuf.toString("base64") };
  }
  return { failure: "unexpected" };
}

// Cheap catalogue-only availability probe for the GET health read — reads
// the models/search endpoint and looks for the model (matching id or name —
// the documented search matches names, and the result item shape is not
// formally specified). NEVER runs a generation, never spends anything.
// Answers true / false / "unknown" ("unknown" = the catalogue itself was
// unreachable/refused, or its items carry no id/name we can compare —
// neither says anything about the model).
async function checkModelLive(base, accountId, token, model) {
  const name = model.split("/").pop();
  const terms = [model, name]; // full id, then the model name
  for (const term of terms) {
    let r;
    try {
      r = await fetch(
        base + "/accounts/" + encodeURIComponent(accountId) + "/ai/models/search?search=" + encodeURIComponent(term),
        { headers: { Authorization: "Bearer " + token }, signal: AbortSignal.timeout(5000) }
      );
    } catch (e) {
      return "unknown";
    }
    if (!r.ok) return "unknown";
    let list = null;
    try { list = (await r.json()).result; } catch (e) { return "unknown"; }
    if (!Array.isArray(list)) return "unknown";
    if (list.length && !list.some((m) => m && (typeof m.id === "string" || typeof m.name === "string"))) {
      return "unknown"; // items without id/name can neither confirm nor deny
    }
    if (list.some((m) => m && (m.id === model || m.name === model || m.id === name || m.name === name))) return true;
  }
  return false; // catalogue answered and the model is not in it
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(200).end();

  const base = (process.env.CF_API_BASE || "https://api.cloudflare.com/client/v4").replace(/\/+$/, "");
  const { model: MODEL, overrideRejected } = resolveModel();
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const token = process.env.CLOUDFLARE_API_TOKEN;
  const configured = Boolean(accountId && token);

  // GET — health read. Always answers 200 with the configuration facts;
  // when configured it also does the catalogue-only modelLive check.
  // (POST keeps the 503 cloudflare-not-connected symptom for the
  // not-configured case, so the original error stays self-explanatory.)
  if (req.method === "GET") {
    const payload = {
      ok: false,
      configured,
      model: MODEL,
      tokenPresent: Boolean(token),
      accountIdPresent: Boolean(accountId)
    };
    if (!configured) {
      payload.message = "Cloudflare is not connected yet. Add CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in Vercel, then redeploy.";
      return res.status(200).json(payload);
    }
    if (overrideRejected) {
      payload.modelOverrideInvalid = true;
      payload.message = "CF_IMG2IMG_MODEL failed validation — using the default model. Fix or remove the env var.";
    }
    const live = await checkModelLive(base, accountId, token, MODEL);
    payload.modelLive = live;
    // ok = configured, override accepted, and the catalogue did not come
    // back "not listed". A literal "unknown" still counts as ok — only a
    // confirmed absence (or a bad override) fails the health read.
    payload.ok = live !== false && !overrideRejected;
    return res.status(200).json(payload);
  }

  if (req.method !== "POST") return res.status(405).json({ error: "POST or GET only" });

  if (!configured) {
    return res.status(503).json({
      error: "cloudflare-not-connected",
      message: "Cloudflare is not connected yet. Add CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in Vercel, then redeploy."
    });
  }

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch (e) { return res.status(400).json({ error: "bad-json" }); }
  }
  const prompt = (body && body.prompt) || "";
  const imageB64 = (body && body.imageB64) || "";
  const strength = (body && typeof body.strength === "number") ? Math.min(0.95, Math.max(0.1, body.strength)) : 0.65;
  if (!prompt || !imageB64) return res.status(400).json({ error: "need prompt and imageB64" });

  // FLUX.2 [klein] request shape (per Cloudflare's published schema):
  // multipart/form-data — `prompt` as a text field, the reference photo as
  // a binary `input_image_0` part. Cloudflare's own example additionally
  // sets steps/width/height; all optional, so they stay at provider
  // defaults. The old SDXL JSON fields (image_b64, strength, guidance,
  // num_steps, negative_prompt) are gone: this model documents none of
  // them, so nothing undocumented is sent.
  const { mime, b64 } = parseImageB64(imageB64);
  const form = new FormData();
  form.append("prompt", prompt + " " + strengthHint(strength));
  const ext = (mime.split("/")[1] || "jpeg").replace("+xml", "");
  form.append("input_image_0", new Blob([Buffer.from(b64, "base64")], { type: mime }), "input_image_0." + ext);

  const url = base + "/accounts/" + encodeURIComponent(accountId) + "/ai/run/" + MODEL;
  // ONE wall-clock budget for the run call plus any follow-up image-URL
  // fetch, kept inside the Vercel 10s function budget.
  const deadlineAt = Date.now() + 9400;
  try {
    const r = await fetch(url, {
      method: "POST",
      // Authorization only: fetch() sets the multipart Content-Type + boundary itself.
      headers: { "Authorization": "Bearer " + token },
      body: form,
      signal: AbortSignal.timeout(Math.max(250, deadlineAt - Date.now()))
    });
    if (!r.ok) {
      let detail = "HTTP " + r.status;
      let raw = "";
      try { raw = await r.text(); } catch (e) {}
      try {
        const j = JSON.parse(raw);
        detail = (j.errors && j.errors[0] && (j.errors[0].message || j.errors[0].code)) || j.message || detail;
      } catch (e) {}
      // Distinct failure mode for an unknown/removed model id (the retired-SDXL
      // symptom: 410 Gone). 404/410 are always it; 400/422 only when the
      // provider's own text is actually about the MODEL being gone — the phrase
      // must name the model as its subject, and neither a transient condition
      // ("the model is temporarily unavailable, retry later") nor an input
      // error ("unsupported image format for model") may claim it: those stay
      // plain cloudflare-error pass-throughs.
      const text = raw + " " + detail;
      const modelGone = /(?:no such|unknown|unsupported|invalid|non[- ]?existent|not found) model(?:\s+(?:id|name))?|model (?:was |is |has been )?(?:deprecated|retired|removed|gone|not found|not served|no longer (?:served|available|supported))|model (?:id|name) (?:is )?(?:invalid|unknown|not found)/i;
      const transient = /temporar|retry|try again|rate limit|too many|timeout|timed out|overload|capacity|maintenance|busy|queue/i;
      const inputError = /image|format|prompt|input|parameter|field|dimension|mime|byte|base64|b64/i;
      const modelMissing = r.status === 404 || r.status === 410 ||
        ((r.status === 400 || r.status === 422) && modelGone.test(text) && !transient.test(text) && !inputError.test(text));
      if (modelMissing) {
        return res.status(502).json({ error: "model-unavailable", model: MODEL, message: String(detail).slice(0, 400) });
      }
      return res.status(r.status).json({ error: "cloudflare-error", message: String(detail).slice(0, 400) });
    }
    const norm = await normaliseImageResponse(r, deadlineAt);
    if (norm.failure) {
      const msg = norm.failure === "unexpected"
        ? "Cloudflare responded 200 but no image could be extracted for model " + MODEL
        : norm.failure;
      return res.status(502).json({ error: "cloudflare-error", message: String(msg).slice(0, 400) });
    }
    return res.status(200).json({ image: "data:" + norm.mime + ";base64," + norm.b64, model: MODEL, engine: "cloudflare" });
  } catch (e) {
    return res.status(502).json({ error: "cloudflare-unreachable", message: String((e && e.message) || e).slice(0, 300) });
  }
};
