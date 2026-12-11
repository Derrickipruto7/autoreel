"use strict";
/* AutoReel, browser edition. Everything runs in this page:
   script  -> OpenAI-compatible chat API (your key)
   visuals -> your uploads, or Pexels (your key), or animated gradients
   video   -> drawn on a <canvas> and recorded with MediaRecorder (real time)           */

const $ = (s) => document.querySelector(s);
const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };
const toast = (m) => { const t = el("div", "toast", m); $("#toasts").appendChild(t); setTimeout(() => t.remove(), 3500); };
const store = {
  get(k, d) { try { const v = localStorage.getItem("autoreel:" + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("autoreel:" + k, JSON.stringify(v)); } catch { /* ignore */ } },
};

// ───────────────────────── settings
const PRESETS = {
  gemini: { base: "https://generativelanguage.googleapis.com/v1beta/openai", model: "gemini-2.5-flash" },
  groq: { base: "https://api.groq.com/openai/v1", model: "llama-3.3-70b-versatile" },
  openrouter: { base: "https://openrouter.ai/api/v1", model: "meta-llama/llama-3.3-70b-instruct:free" },
  custom: { base: "", model: "" },
};
const cfg = Object.assign({ preset: "gemini", base: PRESETS.gemini.base, model: PRESETS.gemini.model, key: "", pexels: "" }, store.get("settings", {}));
function paintSettings() {
  $("#preset").value = cfg.preset; $("#llm-base").value = cfg.base; $("#llm-model").value = cfg.model; $("#llm-key").value = cfg.key; $("#pexels-key").value = cfg.pexels;
  chips();
}
function chips() {
  const box = $("#status-chips"); box.innerHTML = "";
  const add = (t, ok) => box.appendChild(el("span", "chip " + (ok ? "ok" : "off"), (ok ? "● " : "○ ") + t));
  add(cfg.key ? "AI script" : "Demo script", !!cfg.key);
  add(cfg.pexels ? "Pexels footage" : "No stock footage", !!cfg.pexels);
}
$("#preset").addEventListener("change", (e) => { const p = PRESETS[e.target.value]; if (e.target.value !== "custom") { $("#llm-base").value = p.base; $("#llm-model").value = p.model; } });
$("#save-settings").addEventListener("click", () => {
  Object.assign(cfg, { preset: $("#preset").value, base: $("#llm-base").value.trim(), model: $("#llm-model").value.trim(), key: $("#llm-key").value.trim(), pexels: $("#pexels-key").value.trim() });
  store.set("settings", cfg); chips(); toast("Saved on this device");
});

// ───────────────────────── script writing
const STYLES = {
  facts: "A 'Did you know?' style video of surprising, true, specific facts. Open with a hook that creates curiosity.",
  story: "A short gripping story with a beginning, a twist and a satisfying ending. Open with the most intriguing moment.",
  motivation: "An energetic motivational talk with concrete, practical advice, not clichés. Open with a bold statement.",
  explainer: "A clear explainer that teaches one idea simply with an everyday example. Open with the problem it solves.",
  listicle: "A countdown list (e.g. '5 things...') with one punchy point per scene. Open by promising the list.",
  news: "A neutral, factual news-style briefing: what happened, why it matters, what's next. No speculation presented as fact.",
};
const LANGS = { en: "English", sw: "Swahili" };
const planSize = (sec) => { sec = Math.max(15, Math.min(180, sec)); return [Math.max(3, Math.round(sec / 7)), Math.round(sec * 2.4)]; };
const systemPrompt = (style, lang, sec, scenes, words) => `You write scripts for short vertical videos (YouTube Shorts / Reels / TikTok).
Style: ${STYLES[style] || STYLES.facts}
Narration language: ${LANGS[lang] || "English"}.
Total narration length: about ${words} words (~${sec} seconds spoken). Use exactly ${scenes} scenes.

Rules:
- Each scene's "narration" is 1-3 short spoken sentences, natural and conversational, no emojis, no stage directions, no hashtags.
- The first scene must be a strong hook. The last scene should end with a brief call to action or a memorable closing line.
- Only state facts you are confident are true. If unsure, leave it out or phrase it carefully.
- "keywords" are 2-3 ENGLISH search terms (even if narration is Swahili) for finding matching stock footage: concrete, filmable things such as "ocean waves" or "city traffic night".
- "title" is under 70 characters. "description" is 1-2 sentences. "hashtags" is 4-6 items without the # sign.

Reply with ONLY valid JSON in exactly this shape:
{"title": "...", "description": "...", "hashtags": ["..."], "scenes": [{"narration": "...", "keywords": ["...", "..."]}]}`;

function extractJson(text) {
  text = String(text).trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/); if (fence) text = fence[1].trim();
  try { return JSON.parse(text); } catch { const a = text.indexOf("{"), b = text.lastIndexOf("}"); if (a !== -1 && b > a) return JSON.parse(text.slice(a, b + 1)); throw new Error("not JSON"); }
}
function normalize(d, topic) {
  const scenes = [];
  for (const sc of (d.scenes || []).slice(0, 20)) {
    const n = String(sc.narration || "").replace(/\s+/g, " ").trim().slice(0, 600); if (!n) continue;
    let k = sc.keywords || []; if (typeof k === "string") k = [k];
    k = k.map((x) => String(x).trim().slice(0, 40)).filter(Boolean).slice(0, 3);
    scenes.push({ narration: n, keywords: k.length ? k : [topic.slice(0, 30)] });
  }
  if (!scenes.length) throw new Error("The AI didn't return any scenes. Try again or rephrase the topic.");
  return { title: String(d.title || topic).slice(0, 100), description: String(d.description || "").slice(0, 400),
    hashtags: (d.hashtags || []).map((t) => String(t).replace(/[^\w]/g, "")).filter(Boolean).slice(0, 8), scenes };
}
function demoScript(topic, sec) {
  const [n] = planSize(sec);
  const beats = [`Here is something worth knowing about ${topic}.`, `Most people only scratch the surface of ${topic}.`, "But the details are where it gets interesting.",
    "Small choices here add up to big results over time.", "A simple way to start is to learn one new thing every day.", "Keep notes, stay curious, and share what you learn.", "Follow for more short videos like this one."];
  return { title: topic.slice(0, 70), description: `A quick video about ${topic}.`, hashtags: ["shorts", "learn"], demo: true,
    scenes: Array.from({ length: n }, (_, i) => ({ narration: beats[i % beats.length], keywords: [topic.slice(0, 30), i % 2 ? "nature" : "city"] })) };
}
async function chat(messages, json) {
  const url = cfg.base.replace(/\/+$/, "") + "/chat/completions";
  const body = { model: cfg.model, messages, temperature: 0.8 }; if (json) body.response_format = { type: "json_object" };
  let r;
  try { r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + cfg.key }, body: JSON.stringify(body) }); }
  catch { throw new Error("Couldn't reach the AI service. Check your internet, or whether this network blocks it, then try again."); }
  if (r.status === 400 && json) return chat(messages, false);
  if (!r.ok) throw new Error(`AI provider error ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return (await r.json()).choices[0].message.content;
}
async function generateScript(topic, style, lang, sec) {
  topic = topic.replace(/\s+/g, " ").trim().slice(0, 300); if (!topic) throw new Error("Please type a topic.");
  if (!cfg.key) return demoScript(topic, sec);
  const [scenes, words] = planSize(sec);
  const msgs = [{ role: "system", content: systemPrompt(style, lang, sec, scenes, words) }, { role: "user", content: "Topic: " + topic }];
  let last; for (let i = 0; i < 2; i++) { try { return normalize(extractJson(await chat(msgs, true)), topic); } catch (e) { last = e; if (/provider error|Couldn't reach/.test(e.message)) throw e; } }
  throw new Error("The AI reply couldn't be understood (" + last.message + "). Try again.");
}

// ───────────────────────── script editor
const S = { script: null, cap: "bold", cancel: false, busy: false };
["Why Kenya's geothermal power matters", "5 surprising facts about the Maasai Mara", "How M-Pesa changed money in Africa", "A short story about a lost phone in Nairobi"]
  .forEach((t) => { const b = el("button", "", t); b.addEventListener("click", () => { $("#topic").value = t; }); $("#examples").appendChild(b); });
$("#cap-seg").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; S.cap = b.dataset.v; [...$("#cap-seg").children].forEach((x) => x.classList.toggle("active", x === b)); });
$("#voice-on").addEventListener("change", (e) => { $("#voice-opts").hidden = !e.target.checked; });
$("#speed").addEventListener("input", (e) => { $("#speed-val").textContent = (e.target.value / 100).toFixed(1) + "×"; });
const wc = (s) => (s.trim() ? s.trim().split(/\s+/).length : 0);

function loadVoices() {
  if (!("speechSynthesis" in window)) { $("#voice-on").disabled = true; return; }
  const fill = () => {
    const sel = $("#voice"), want = $("#language").value, vs = speechSynthesis.getVoices();
    sel.innerHTML = ""; const pick = vs.filter((v) => v.lang.toLowerCase().startsWith(want)); (pick.length ? pick : vs).forEach((v) => sel.appendChild(Object.assign(el("option", "", `${v.name} (${v.lang})`), { value: v.name })));
  };
  fill(); speechSynthesis.onvoiceschanged = fill; $("#language").addEventListener("change", fill);
}
loadVoices();

function paintScript() {
  const sc = S.script; $("#script-empty").hidden = true; $("#script-box").hidden = false;
  $("#title").value = sc.title; $("#desc").value = sc.description; $("#tags").value = sc.hashtags.join(", "); $("#demo-note").hidden = !sc.demo;
  const box = $("#scenes"); box.innerHTML = "";
  sc.scenes.forEach((s, i) => {
    const card = el("div", "scene"), head = el("div", "scene-head");
    head.append(el("span", "", "Scene " + (i + 1)), el("span", "sp"));
    const words = el("span", "words", wc(s.narration) + " words");
    const mk = (t, fn) => { const b = el("button", "btn ghost tiny", t); b.addEventListener("click", fn); return b; };
    head.append(words, mk("↑", () => mv(i, -1)), mk("↓", () => mv(i, 1)), mk("✕", () => { if (sc.scenes.length > 1) { sc.scenes.splice(i, 1); paintScript(); } }));
    const ta = el("textarea"); ta.rows = 3; ta.value = s.narration; ta.addEventListener("input", () => { s.narration = ta.value; words.textContent = wc(ta.value) + " words"; meta(); });
    const kw = el("input"); kw.type = "text"; kw.value = s.keywords.join(", "); kw.placeholder = "footage keywords"; kw.addEventListener("input", () => { s.keywords = kw.value.split(",").map((x) => x.trim()).filter(Boolean); });
    card.append(head, ta, kw); box.appendChild(card);
  });
  meta(); $("#st2").classList.add("active"); $("#st1").classList.add("done");
}
function mv(i, d) { const a = S.script.scenes, j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; paintScript(); }
function meta() { const w = S.script.scenes.reduce((n, s) => n + wc(s.narration), 0); $("#script-meta").textContent = `${S.script.scenes.length} scenes · ${w} words · about ${Math.round(w / 2.5)} s`; }
$("#add-scene").addEventListener("click", () => { S.script.scenes.push({ narration: "", keywords: [] }); paintScript(); });
$("#btn-script").addEventListener("click", async () => {
  const b = $("#btn-script"), err = $("#err-script"); err.hidden = true; b.disabled = true; b.textContent = "Writing…";
  try { S.script = await generateScript($("#topic").value, $("#style").value, $("#language").value, +$("#seconds").value); paintScript(); }
  catch (e) { err.textContent = e.message; err.hidden = false; }
  finally { b.disabled = false; b.textContent = "✨ Write my script"; }
});

// ───────────────────────── drawing
const DIMS = { "9:16": [9, 16], "1:1": [1, 1], "16:9": [16, 9] };
function dims(aspect, q) { const [a, b] = DIMS[aspect]; const short = +q, w = a < b ? short : a === b ? short : Math.round((short * a) / b), h = a < b ? Math.round((short * b) / a) : short; return [w - (w % 2), h - (h % 2)]; }
const PALETTES = [["#1b1464", "#7c5cff"], ["#0f2027", "#2c9a8f"], ["#42275a", "#ff5caa"], ["#141e30", "#3a7bd5"], ["#232526", "#f09819"], ["#134e5e", "#71b280"]];

function chunkWords(text, max = 16) {
  const out = []; let cur = "";
  for (const w of text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean)) {
    if (cur && (cur + " " + w).length > max) { out.push(cur); cur = w; } else cur = cur ? cur + " " + w : w;
  }
  if (cur) out.push(cur); return out;
}
function drawCover(ctx, src, sw, sh, W, H, zoom, px) {
  const s = Math.max(W / sw, H / sh) * zoom, dw = sw * s, dh = sh * s;
  ctx.drawImage(src, (W - dw) / 2 + px * (dw - W) * 0.5, (H - dh) / 2, dw, dh);
}
function drawCaption(ctx, text, W, H, style) {
  if (!text) return;
  text = text.toUpperCase();
  const base = Math.round(W * 0.085), size = Math.min(base, (W * 0.86) / (text.length * 0.62)), y = H * (W < H ? 0.68 : 0.8);
  ctx.font = `800 ${size}px "Segoe UI", Arial, Helvetica, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
  if (style === "box") {
    const tw = ctx.measureText(text).width, pad = size * 0.45; ctx.fillStyle = "rgba(0,0,0,.72)";
    ctx.beginPath(); ctx.roundRect(W / 2 - tw / 2 - pad, y - size * 0.75, tw + pad * 2, size * 1.5, size * 0.3); ctx.fill(); ctx.fillStyle = "#fff"; ctx.fillText(text, W / 2, y);
  } else {
    ctx.lineWidth = size * 0.2; ctx.strokeStyle = "#000"; ctx.strokeText(text, W / 2, y); ctx.fillStyle = style === "yellow" ? "#ffd60a" : "#fff"; ctx.fillText(text, W / 2, y);
  }
}
function drawBackground(ctx, bg, W, H, t, idx) {
  const zoom = 1 + 0.08 * Math.min(1, t / 8);
  if (bg.type === "vid") { const v = bg.el; if (v.readyState >= 2) { drawCover(ctx, v, v.videoWidth, v.videoHeight, W, H, 1, 0); return; } }
  if (bg.type === "img") { drawCover(ctx, bg.el, bg.el.naturalWidth, bg.el.naturalHeight, W, H, zoom, Math.sin(t / 5) * 0.4); return; }
  const [c1, c2] = PALETTES[idx % PALETTES.length], ang = t * 0.15, g = ctx.createLinearGradient(W / 2 + Math.cos(ang) * W, H / 2 + Math.sin(ang) * H, W / 2 - Math.cos(ang) * W, H / 2 - Math.sin(ang) * H);
  g.addColorStop(0, c1); g.addColorStop(1, c2); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}

// ───────────────────────── media loading
const loadImg = (url) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
function loadVid(url) {
  return new Promise((res, rej) => { const v = document.createElement("video"); v.muted = true; v.loop = true; v.playsInline = true; v.preload = "auto"; v.onloadeddata = () => { v.play().then(() => res(v), () => res(v)); }; v.onerror = rej; v.src = url; });
}
async function pexelsClip(keywords, portrait, used) {
  for (const kw of keywords) {
    try {
      const r = await fetch(`https://api.pexels.com/videos/search?query=${encodeURIComponent(kw)}&orientation=${portrait ? "portrait" : "landscape"}&per_page=10`, { headers: { Authorization: cfg.pexels } });
      if (!r.ok) continue;
      for (const v of (await r.json()).videos || []) {
        if (used.has(v.id)) continue;
        const files = (v.video_files || []).filter((f) => f.file_type === "video/mp4" && f.link && Math.min(f.width, f.height) >= 540).sort((a, b) => Math.min(a.width, a.height) - Math.min(b.width, b.height));
        if (!files.length) continue;
        const blob = await (await fetch(files[0].link)).blob(); used.add(v.id);
        return await loadVid(URL.createObjectURL(blob));
      }
    } catch { /* try next keyword */ }
  }
  return null;
}
async function prepareBackgrounds(scenes, aspect, warnings, onMsg) {
  const files = [...($("#media").files || [])], loaded = [];
  for (const f of files) { try { const u = URL.createObjectURL(f); loaded.push(f.type.startsWith("video") ? { type: "vid", el: await loadVid(u) } : { type: "img", el: await loadImg(u) }); } catch { warnings.push("Couldn't read " + f.name); } }
  const out = [], used = new Set(); let pexFail = 0;
  for (let i = 0; i < scenes.length; i++) {
    onMsg(`Getting visuals ${i + 1}/${scenes.length}…`);
    if (loaded.length) { out.push(loaded[i % loaded.length]); continue; }
    if (cfg.pexels) { const v = await pexelsClip(scenes[i].keywords, DIMS[aspect][0] < DIMS[aspect][1], used); if (v) { out.push({ type: "vid", el: v }); continue; } pexFail++; }
    out.push({ type: "grad" });
  }
  if (pexFail) warnings.push(`Stock footage wasn't available for ${pexFail} scene${pexFail > 1 ? "s" : ""} (key, network or browser limits), so animated backgrounds were used.`);
  if (!loaded.length && !cfg.pexels) warnings.push("No pictures or footage were added, so the video uses animated backgrounds. Upload your own clips or add a free Pexels key.");
  return out;
}

// ───────────────────────── render (record the canvas in real time)
function pickMime() {
  const c = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
  return c.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || "";
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

$("#btn-cancel").addEventListener("click", () => { S.cancel = true; });
$("#btn-render").addEventListener("click", render);
async function render() {
  if (S.busy) return;
  const err = $("#err-render"); err.hidden = true;
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) { err.textContent = "This browser can't record video from a page. Use Chrome or Edge on a computer."; err.hidden = false; return; }
  const sc = S.script; sc.title = $("#title").value; sc.description = $("#desc").value; sc.hashtags = $("#tags").value.split(",").map((t) => t.trim().replace(/^#/, "")).filter(Boolean);
  const scenes = sc.scenes.filter((s) => s.narration.trim()); if (!scenes.length) { err.textContent = "Add some narration first."; err.hidden = false; return; }
  const aspect = $("#aspect").value, [W, H] = dims(aspect, $("#quality").value), wantVoice = $("#voice-on").checked, speed = $("#speed").value / 100;
  const warnings = []; S.busy = true; S.cancel = false;
  $("#result-empty").hidden = true; $("#result-box").hidden = true; $("#progress-box").hidden = false; $("#btn-render").disabled = true; $("#st3").classList.add("active"); $("#st2").classList.add("done");
  const msg = (t) => { $("#pmsg").textContent = t; }, setPct = (p) => { $("#bar").style.width = p + "%"; $("#ptext").textContent = Math.round(p) + "%"; };
  setPct(0); msg("Preparing…");
  const canvas = $("#live"); canvas.width = W; canvas.height = H; const ctx = canvas.getContext("2d");
  let ac = null, tabStream = null, rec = null;
  try {
    const bgs = await prepareBackgrounds(scenes, aspect, warnings, msg);

    // audio graph: music + (optional) captured tab audio -> one track
    ac = new (window.AudioContext || window.webkitAudioContext)(); const dest = ac.createMediaStreamDestination(); let hasAudio = false;
    const mf = $("#music").files[0];
    if (mf) { try { const buf = await ac.decodeAudioData(await mf.arrayBuffer()), src = ac.createBufferSource(), g = ac.createGain(); src.buffer = buf; src.loop = true; g.gain.value = wantVoice ? 0.12 : 0.5; src.connect(g).connect(dest); src.start(); hasAudio = true; } catch { warnings.push("Couldn't use the music file."); } }
    if (wantVoice) {
      try {
        tabStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true, preferCurrentTab: true, selfBrowserSurface: "include", systemAudio: "include" });
        tabStream.getVideoTracks().forEach((t) => t.stop());
        if (tabStream.getAudioTracks().length) { ac.createMediaStreamSource(new MediaStream(tabStream.getAudioTracks())).connect(dest); hasAudio = true; }
        else { warnings.push("No tab audio was shared, so the voice-over is not in the video. Next time tick “Share tab audio”."); }
      } catch { warnings.push("Voice recording was cancelled or isn't supported here, so the video has no voice-over."); }
    }
    if (ac.state === "suspended") await ac.resume();

    const vstream = canvas.captureStream(30), tracks = [...vstream.getVideoTracks(), ...(hasAudio ? dest.stream.getAudioTracks() : [])];
    const mime = pickMime(), chunks = [];
    rec = new MediaRecorder(new MediaStream(tracks), Object.assign({ videoBitsPerSecond: W >= 1000 || H >= 1000 ? 8_000_000 : 5_000_000 }, mime ? { mimeType: mime } : {}));
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const stopped = new Promise((res) => { rec.onstop = res; });

    const voiceCanSpeak = wantVoice && "speechSynthesis" in window && hasAudio && tabStream && tabStream.getAudioTracks().length;
    const voices = speechSynthesis.getVoices ? speechSynthesis.getVoices() : [], chosen = voices.find((v) => v.name === $("#voice").value);
    const est = scenes.map((s) => Math.max(2.5, wc(s.narration) / (2.6 * (voiceCanSpeak ? speed : 1)) + 0.4)), total = est.reduce((a, b) => a + b, 0);
    const chunksBy = scenes.map((s) => chunkWords(s.narration));
    bgs.forEach((b) => { if (b.type === "vid") { try { b.el.currentTime = 0; b.el.play(); } catch { /* ignore */ } } });

    rec.start(500);
    let idx = 0, sceneStart = performance.now(), globalStart = sceneStart, voiceDone = !voiceCanSpeak, spoken = 0, finished = false;
    const speak = (i) => {
      voiceDone = !voiceCanSpeak; spoken = 0; if (!voiceCanSpeak) return;
      const u = new SpeechSynthesisUtterance(scenes[i].narration); u.rate = speed; if (chosen) { u.voice = chosen; u.lang = chosen.lang; }
      u.onboundary = (e) => { if (e.charIndex != null) spoken = e.charIndex / Math.max(1, scenes[i].narration.length); };
      u.onend = () => { voiceDone = true; spoken = 1; }; u.onerror = () => { voiceDone = true; };
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    };
    speak(0);
    await new Promise((resolve) => {
      const frame = () => {
        if (S.cancel) { finished = true; return resolve(); }
        const now = performance.now(), t = (now - sceneStart) / 1000, tg = (now - globalStart) / 1000;
        const limit = voiceCanSpeak ? Math.max(est[idx] * 2.5, 6) : est[idx];
        if ((!voiceCanSpeak && t >= est[idx]) || (voiceCanSpeak && voiceDone && t >= 1.2) || t >= limit) {
          idx++; if (idx >= scenes.length) { finished = true; return resolve(); }
          sceneStart = performance.now(); speak(idx); return requestAnimationFrame(frame);
        }
        ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H); drawBackground(ctx, bgs[idx], W, H, t, idx);
        const shade = ctx.createLinearGradient(0, H * 0.45, 0, H); shade.addColorStop(0, "rgba(0,0,0,0)"); shade.addColorStop(1, "rgba(0,0,0,.45)"); ctx.fillStyle = shade; ctx.fillRect(0, H * 0.45, W, H * 0.55);
        const cs = chunksBy[idx]; let frac = voiceCanSpeak && spoken > 0 ? spoken : Math.min(0.999, t / est[idx]), k = 0, acc = 0; const lens = cs.map((c) => c.length), sum = lens.reduce((a, b) => a + b, 0);
        for (; k < cs.length - 1; k++) { acc += lens[k] / sum; if (frac < acc) break; }
        drawCaption(ctx, cs[k], W, H, S.cap);
        setPct(Math.min(99, (tg / total) * 100)); msg(`Scene ${idx + 1} of ${scenes.length}. Keep this tab open.`);
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    await sleep(300); rec.stop(); await stopped;
    if (S.cancel) throw new Error("Cancelled.");
    const type = (rec.mimeType || mime || "video/webm").split(";")[0], blob = new Blob(chunks, { type });
    if (blob.size < 2000) throw new Error("The recording came out empty. Try again with this tab in front.");
    const url = URL.createObjectURL(blob), ext = type.includes("mp4") ? "mp4" : "webm";
    $("#out").src = url; const a = $("#btn-dl"); a.href = url; a.download = (sc.title || "autoreel").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "_").slice(0, 60) + "." + ext; a.textContent = "⬇ Download " + ext.toUpperCase();
    const ul = $("#warnings"); ul.innerHTML = ""; if (ext === "webm") warnings.push("Saved as WEBM (this browser can't make MP4). Most editors and phones play it; use any free converter if you need MP4.");
    if (!hasAudio) warnings.push("This video has no sound. Turn on the voice-over option or add music to include audio.");
    warnings.forEach((w) => ul.appendChild(el("li", "", w)));
    $("#progress-box").hidden = true; $("#result-box").hidden = false; setPct(100);
  } catch (e) {
    $("#progress-box").hidden = true; $("#result-empty").hidden = false; err.textContent = e.message || "Something went wrong."; err.hidden = false;
  } finally {
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    if (tabStream) tabStream.getTracks().forEach((t) => t.stop()); if (ac) ac.close().catch(() => {});
    if (rec && rec.state !== "inactive") { try { rec.stop(); } catch { /* ignore */ } }
    S.busy = false; $("#btn-render").disabled = false;
  }
}
$("#btn-copy").addEventListener("click", async () => {
  const sc = S.script, txt = `${sc.title}\n\n${sc.description}\n\n${sc.hashtags.map((h) => "#" + h).join(" ")}`;
  try { await navigator.clipboard.writeText(txt); toast("Copied"); } catch { toast("Couldn't copy"); }
});
paintSettings();
