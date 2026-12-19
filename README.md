# sillytavern-velin-adapter

Zero-dependency Node.js adapter to use Nano Banana 3, Nano Banana Pro, GPT Image 2.6 ($0.010–$0.037 flat) inside SillyTavern without a local GPU.

It makes [VELIN (velin.72agi.com)](https://velin.72agi.com) look like a local Stable Diffusion WebUI, so SillyTavern's built-in Image Generation extension can use it with zero mods. Flat $0.010–$0.037 per image, pay-per-use, failed generations are free ($0).

- **Guide:** https://velin.72agi.com/sillytavern-image-api.html
- **Get an API key:** https://velin.72agi.com
- **Requirements:** Node.js 18+ (built-in `fetch`), zero npm dependencies

## Usage

```bash
VELIN_API_KEY=sk-... node velin-sd-adapter.mjs
```

Then in SillyTavern: **Extensions → Image Generation → Source: "Stable Diffusion WebUI"**

- SD WebUI URL: `http://127.0.0.1:7860` (the default — just click Connect)
- Pick a model from the dropdown, set your prompt template, and generate.

## Models

The model dropdown includes `nano-banana-3`, `gpt-image-2.6-flare`, `image2.5-mid`, `nano-banana-pro`, `nano-banana`, `gpt-image-2.5`, `midjourney-v9`, `seedream-5.0`, `flux-2-pro` and more. Edit the `MODELS` array in `velin-sd-adapter.mjs` to add any of the 54 VELIN model ids.

Optional env vars: `PORT` (default `7860`), `HOST` (default `127.0.0.1`), `VELIN_API_BASE` (default `https://72agi.com`).

## License

MIT
