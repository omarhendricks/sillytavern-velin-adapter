#!/usr/bin/env node
// velin-sd-adapter — makes VELIN (72agi.com) look like a local Stable Diffusion WebUI
// so SillyTavern's built-in Image Generation extension can use it with zero mods.
//
//   VELIN_API_KEY=sk-... node velin-sd-adapter.mjs
//
// Then in SillyTavern: Extensions -> Image Generation -> Source: "Stable Diffusion WebUI"
//   SD WebUI URL: http://127.0.0.1:7860   (the default — just click Connect)
//   Pick a model, set your prompt template, generate. No local GPU needed.
//
// Flat $0.010-$0.037 per image, pay-per-use, failed generations are free.
// Get a key: https://72agi.com  ·  Docs: https://72agi.com/sillytavern-image-api.html
// Zero dependencies. Node 18+ (built-in fetch).
import http from 'node:http';

const PORT = Number(process.env.PORT || 7860);
const HOST = process.env.HOST || '127.0.0.1';
const KEY = process.env.VELIN_API_KEY || '';
const API = (process.env.VELIN_API_BASE || 'https://72agi.com').replace(/\/$/, '');
if (!KEY) { console.error('Set VELIN_API_KEY (get one at https://72agi.com)'); process.exit(1); }

// Model list shown in SillyTavern's model dropdown. The first entry is the default
// used when SillyTavern sends no model. Add any of the 54 VELIN model ids here.
const MODELS = [
  'nano-banana-3',
  'gpt-image-2.6-flare',
  'image2.5-mid',
  'nano-banana-pro',
  'nano-banana',
  'gpt-image-2.5',
  'gpt-image-2.5-flare',
  'midjourney-v9',
  'seedream-5.0',
  'seedream-4.5',
  'qwen-image-2',
  'z-image-turbo',
  'flux-2-pro',
  'ideogram-4',
];
let currentModel = MODELS[0];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function generate({ prompt, negative, model, width, height }) {
  const body = { model, prompt, size: `${width}x${height}` };
  if (negative) body.negative_prompt = negative;
  const res = await fetch(`${API}/v1/images/generations`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  let data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `VELIN API HTTP ${res.status}`);
  // Async models return a task_id — poll until the image is ready.
  const taskId = data?.task_id || data?.id;
  const deadline = Date.now() + 10 * 60 * 1000;
  while (!data?.data?.[0] && taskId && Date.now() < deadline) {
    await sleep(3000);
    const r = await fetch(`${API}/v1/tasks/${taskId}`, { headers: { Authorization: `Bearer ${KEY}` } });
    data = await r.json().catch(() => ({}));
    if (data?.status === 'failed' || data?.error) {
      throw new Error(data?.error?.message || 'generation failed (not charged)');
    }
  }
  const item = data?.data?.[0];
  if (!item) throw new Error('no image returned (not charged)');
  if (item.b64_json) return item.b64_json;
  const img = await fetch(item.url);
  if (!img.ok) throw new Error(`image download HTTP ${img.status}`);
  return Buffer.from(await img.arrayBuffer()).toString('base64');
}

const send = (res, code, obj) => {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(obj));
};
const readBody = (req) => new Promise((resolve) => {
  let s = ''; req.on('data', (c) => (s += c)); req.on('end', () => {
    try { resolve(JSON.parse(s || '{}')); } catch { resolve({}); }
  });
});

const server = http.createServer(async (req, res) => {
  const url = req.url.split('?')[0];
  try {
    // SillyTavern probes these on Connect / model refresh:
    if (url === '/sdapi/v1/sd-models') {
      return send(res, 200, MODELS.map((m) => ({ title: m, model_name: m, filename: m, hash: null, sha256: null, config: null })));
    }
    if (url === '/sdapi/v1/samplers') return send(res, 200, [{ name: 'Euler a', aliases: [] }]);
    if (url === '/sdapi/v1/upscalers') return send(res, 200, [{ name: 'None', model_name: null }]);
    if (url === '/sdapi/v1/latent-upscale-modes') return send(res, 200, [{ name: 'Latent' }]);
    if (url === '/sdapi/v1/schedulers') return send(res, 200, [{ name: 'Automatic', label: 'Automatic' }]);
    if (url === '/sdapi/v1/options') {
      if (req.method === 'POST') {
        const b = await readBody(req);
        if (b.sd_model_checkpoint && MODELS.includes(b.sd_model_checkpoint)) currentModel = b.sd_model_checkpoint;
        return send(res, 200, {});
      }
      return send(res, 200, { sd_model_checkpoint: currentModel });
    }
    if (url === '/sdapi/v1/progress') return send(res, 200, { progress: 0, eta_relative: 0, state: { job_count: 0 } });
    if (url === '/sdapi/v1/txt2img' && req.method === 'POST') {
      const b = await readBody(req);
      const model = (b.override_settings?.sd_model_checkpoint) || currentModel;
      const width = Number(b.width) || 1024;
      const height = Number(b.height) || 1024;
      console.log(`[velin] ${model} ${width}x${height} "${String(b.prompt || '').slice(0, 80)}"`);
      const b64 = await generate({ prompt: b.prompt || '', negative: b.negative_prompt || '', model, width, height });
      return send(res, 200, { images: [b64], parameters: b, info: JSON.stringify({ model, width, height }) });
    }
    if (url === '/') return send(res, 200, { adapter: 'velin-sd-adapter', models: MODELS, docs: 'https://72agi.com/sillytavern-image-api.html' });
    return send(res, 404, { error: `not implemented: ${url}` });
  } catch (e) {
    console.error('[velin] error:', e.message);
    return send(res, 500, { error: e.message });
  }
});
server.listen(PORT, HOST, () => {
  console.log(`velin-sd-adapter listening on http://${HOST}:${PORT}`);
  console.log(`In SillyTavern choose Image Generation -> Stable Diffusion WebUI -> http://${HOST}:${PORT}`);
  console.log(`Models: ${MODELS.join(', ')}`);
});
