# NOVA AI

Mobile-first Gothic Cyberpunk AI Studio. The approved purple-black heroine home screen and its navigation are preserved. Chat settings and creation tools are accessed separately.

## What works now

- Chat UI with local conversation history.
- Cloudflare Pages Function for the NOVA chat API.
- Cloudflare Workers AI integration (no OpenAI key required).
- Image generation endpoint is implemented with Cloudflare Workers AI FLUX (deployment/limits must be verified).
- Image Studio supports text-to-image, photo-reference transformation, chosen presentation and face preservation, structured scene description, NOVA Director art direction, and seed-based variations.
- Video idea drafts can be saved locally. Video Studio supports a real local neural-video route through ComfyUI/Wan workflows and a separate Motion Forge fallback that creates an MP4 from an image or NOVA neon background.
- Character selection and a local 18+ mode toggle.
- Optional Supabase sign-in and cloud library (requires a free Supabase project).
- PWA shell and GitHub Pages design preview.

Image generation is implemented in Image Studio via Cloudflare Pages Functions and Workers AI FLUX. Video Studio always supports local storyboard drafts. Neural video rendering is deliberately local: NOVA sends the prompt to a ComfyUI workflow running on the same computer, not to a paid video API. It needs a compatible GPU, ComfyUI, and locally downloaded model files. The included Motion Forge fallback uses FFmpeg and is not an AI-video model.

## Chat tools on Android and PWA

Open **Чат → Налаштування** using the bottom navigation. The chat composer no longer has a separate tools button. The settings dialog contains:

- **Тема чату**: change or reset the chat wallpaper without changing the home screen.
- **Фото / файл**: attach JPEG, PNG, WebP, PDF with a text layer, DOCX or supported text files. Selecting a photo does not send it; submit a chat message to request analysis. Use **Прибрати файл** to remove a pending attachment.
- **Пошук в інтернеті** and **Автоматичний пошук актуальних новин**: use the available open search indexes; results depend on source availability.
- **Голосові налаштування**: choose a voice, enable speech output or start a turn-based voice conversation, depending on platform support.
- **Особиста пам’ять**: manage local notes, personalization and optional account synchronization.

Close the dialog with **Готово** or the close button. A compact notice near the composer identifies a pending attachment or enabled search. The browser regression test checks the relocated settings, wallpaper persistence, local memory, voice controls, and attachment retry; mocked API responses do not establish real provider availability or device microphone compatibility.

## Free deployment: Cloudflare Pages + Workers AI

The repository contains a Cloudflare Pages config (`wrangler.toml`) and Pages Functions in `functions/api/`.

1. Create a free account at [Cloudflare](https://dash.cloudflare.com/).
2. Open **Workers & Pages → Create → Pages → Connect to Git** and select `ivan939-blip/-NOVA-AI`.
3. Set the production branch to `main`, framework preset to **Vite**, build command to `npm run build`, and build output directory to `dist`.
4. The repository's `wrangler.toml` already declares the Workers AI binding as `AI`. Because this file is the configuration source of truth, make sure the Pages project deploys with Wrangler configuration enabled and check **Settings → Bindings** if the binding is not shown.
5. Redeploy the project. Open `https://YOUR-PROJECT.pages.dev/api/health`. It should return JSON with `"ai": true`.
6. Open the site and test the Chat tab.

### Free local video rendering: Motion Forge

This path has no account, API key, subscription, GPU model, or hosted usage quota. It uses a bundled FFmpeg binary locally and works on this computer's CPU.

1. In this project run `npm install`, then `npm run video:local`.
2. Open NOVA in the browser on the same computer. The **Створити безкоштовне відео** button queues a local MP4 job, polls its progress, and displays the file.
3. If an Image Studio image exists in the current session, Motion Forge uses it as the source frame. Otherwise, it creates a NOVA neon motion background with ambient audio.

The default companion CORS policy permits `https://nova-ai-7qd.pages.dev` and Vite's local server. To use a different NOVA domain, set `NOVA_ALLOWED_ORIGINS=https://your-domain.example` before starting it. To use another companion URL, set `VITE_LOCAL_VIDEO_API_URL` at build time.

### Free local neural video: ComfyUI / Wan

NOVA can run an actual neural-video workflow without a paid API. This cannot run inside Cloudflare Pages or directly in a phone browser: video models need local GPU memory and model files.

1. Install and run [ComfyUI](https://github.com/comfyanonymous/ComfyUI) on the computer that will create video. Install a Wan-compatible text-to-video or image-to-video workflow and model according to that workflow's own licence and hardware requirements.
2. NOVA includes a ready API workflow for **Wan2.1 T2V 1.3B** at `comfyui/wan2.1-t2v-api.json`. It requires the matching Wan diffusion model, UMT5 text encoder, and Wan VAE. For a different ComfyUI workflow, export it in **API format** and use the placeholders `{{PROMPT}}`, `{{NEGATIVE_PROMPT}}`, `{{WIDTH}}`, `{{HEIGHT}}`, `{{FRAMES}}`, `{{SEED}}`, and `{{IMAGE_FILENAME}}` (for a Load Image node).
3. Start the NOVA companion in the same terminal:

```powershell
$env:NOVA_COMFYUI_URL='http://127.0.0.1:8188'
$env:NOVA_COMFY_WORKFLOW='C:\absolute\path\to\wan-api-workflow.json'
npm run video:local
```

4. In Video Studio choose **Нейромережа**. NOVA uploads the current Image Studio result only to local ComfyUI when the selected workflow uses `{{IMAGE_FILENAME}}`; generated MP4 files are retained for 24 hours locally.

### Windows autostart for the local video server

This is for a computer that stays on and has ComfyUI plus the models installed locally. It cannot keep a temporary Kaggle GPU session alive after the computer is switched off.

1. Run `npm ci` once in the project directory.
2. Copy `scripts/nova-video-config.ps1.example` to `scripts/nova-video-config.ps1` and set the local ComfyUI path. The real config is ignored by Git.
3. Test it manually: `powershell -ExecutionPolicy Bypass -File scripts/start-nova-video.ps1`.
4. Review without changing Windows: `powershell -ExecutionPolicy Bypass -File scripts/install-nova-video-autostart.ps1`.
5. Enable autostart after the manual test passes: `powershell -ExecutionPolicy Bypass -File scripts/install-nova-video-autostart.ps1 -Install`.

The task runs only after the current Windows user signs in, starts no public tunnel, and writes logs to `%LOCALAPPDATA%\NOVA-AI\logs`. Remove it with `-Remove`.

### Temporary remote GPU companion

The Pages function can securely proxy a temporary GPU companion without putting its access token in the browser. Set `NOVA_VIDEO_BACKEND_URL` and `NOVA_VIDEO_BACKEND_TOKEN` as Cloudflare Pages secrets, then start the companion with the same `NOVA_VIDEO_TOKEN`. The companion must be exposed through an authenticated tunnel; Kaggle sessions and their GPU runtimes are temporary, so this is not permanent hosting.

If ComfyUI or its workflow is unavailable, NOVA shows a clear configuration error; it does not pretend that Motion Forge is a neural model. Choose **Motion Forge** for the CPU-only fallback. To use the companion from a phone, serve it from a trusted computer on the same local network and set `VITE_LOCAL_VIDEO_API_URL` to that computer's HTTPS/LAN endpoint before building the Android app.

The chat endpoint uses Cloudflare Workers AI model `@cf/zai-org/glm-4.7-flash`. Cloudflare's free plan includes a limited daily AI allowance; availability and limits are controlled by Cloudflare. Do not upgrade the account or add a payment method just for this project. If the free allowance is exhausted, the API will temporarily stop answering until it resets.

## Optional free cloud library

Supabase is optional. The app continues to keep chat history and draft concepts locally without it. To enable cloud accounts and library sync, create a free Supabase project, run [supabase/schema.sql](supabase/schema.sql), then add these build-time environment variables in Cloudflare Pages:

```text
VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
```

The publishable key is designed for browser use; never put a Supabase service-role key in frontend variables.

### Optional cloud memory backups and synchronization

Apply [the personal-memory migration](supabase/migrations/20261207_personal_memory.sql) in the existing Supabase SQL Editor. It creates the owner-only table with row-level security. Do not use a service-role key in the client.

Open chat → Налаштування (bottom navigation) → Особиста пам’ять → Хмарна пам’ять NOVA ID. Sign in and explicitly enable automatic synchronization. This uses a separate local cache per account. Existing device-only notes remain untouched; importing them into a new account requires separate confirmation. Existing cloud notes take precedence when first enabling on a device. Changes synchronize after local edits, on reconnect and periodically while NOVA is open. An offline device retains local edits. When both local and cloud notes diverge, automatic writes stop until the user explicitly chooses a copy. A deleted cloud snapshot is not silently recreated by an already synchronized device. Disabling sync switches back to device-local notes; it does not delete cloud or account cache.

Manual backups remain available when sync is disabled. They use the shared device-local notes, so confirm the account before moving any private notes. Chat history, profile, attachments and media are not synchronized or isolated by this feature. The notes are not end-to-end encrypted. Avoid sensitive data; credential detection is only a heuristic. Synchronization does not run when the app is closed, and disabling cannot undo an already submitted network write.

Before production use, apply the SQL migration and test RLS and synchronization with separate accounts and two devices. Unit tests use a simulated database; they do not confirm live Supabase configuration.

## CI and static previews

GitHub Actions verifies tests and the Vite build on every push to `main`. Cloudflare Pages performs the production deployment; its Pages Functions are required for the AI endpoints. A static host such as GitHub Pages cannot execute `functions/api/`.

## Run locally

```bash
npm install
npm run dev
npm run build
```

To run Pages Functions locally with the AI binding, use Wrangler and authenticate with a Cloudflare account:

```bash
npx wrangler pages dev dist --ai AI
```

### Private cloud image library backups

Run `supabase/migrations/20261207_gallery_backups.sql` in the configured Supabase project's SQL Editor. Keep the bucket private and review any pre-existing broad Storage policies; access must be restricted to the authenticated user's folder. In My Library, sign in and explicitly upload a filtered group, refresh the list, restore or delete a selected backup. Cloud backup files are limited to 6 MiB each; local backup limits are unchanged. No automatic photo upload, public links, service-role key in the app or end-to-end encryption. Storage uses the project's quota; real cloud access requires the migration and a configured account. Older copies are not overwritten, and restores skip existing IDs.

### AI Horde (optional)
Image Studio offers anonymous text-to-image through the public AI Horde API. It uses one modest-sized image per request, trusted workers, SFW settings and no source image uploads. Anonymous AI Horde requests may be shared with LAION regardless of the requested sharing flag; explicit consent is required before submission. Browser requests poll the queue every five seconds and offer best-effort cancellation. Queue delay, worker availability, anonymous restrictions and CORS can affect success. Do not send private information. Output is formatted locally; no guarantee of exact lettering or unlimited availability.
