# NOVA AI

Mobile-first Gothic Cyberpunk AI Studio. The approved purple-black heroine home screen and its navigation are preserved. Chat settings and creation tools are accessed separately.

## What works now

- Chat UI with local conversation history.
- Cloudflare Pages Function for the NOVA chat API.
- Cloudflare Workers AI integration (no OpenAI key required).
- Image generation endpoint is implemented with Cloudflare Workers AI FLUX (deployment/limits must be verified).
- Image Studio supports text-to-image, photo-reference transformation, chosen presentation and face preservation, structured scene description, NOVA Director art direction, and seed-based variations.
- Character selection and a local 18+ mode toggle.
- Optional Supabase sign-in and cloud library (requires a free Supabase project).
- PWA shell and GitHub Pages design preview.

Image generation is implemented in Image Studio with Cloudflare Workers AI, Puter and optional AI Horde. Video Studio is no longer part of the application. Previously saved library records are preserved.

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
