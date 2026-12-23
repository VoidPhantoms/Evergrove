# Evergrove — a little wonder, shared

A responsive festive social-gifting site inspired by the simple idea of friends leaving wrapped notes on a tree. This implementation uses a distinct design and its own branding.

## What is included

- Cinematic landing page with a procedural Three.js evergreen tree, ornaments, garland, tiny gift boxes and subtle motion.
- Create-a-grove flow with owner display name, reveal date, three visual themes and an optional uploaded avatar.
- Private invite code and guest contribution page. Friends can leave a 500-character note and choose a gift emoji without creating an account.
- Owner workspace with overview, gift box, memory gallery and settings.
- Avatar and gallery image validation and browser-side WebP resizing.
- PWA manifest and service worker for installability and a cached app shell.
- Optional web push subscription flow and a Supabase Edge Function for new-gift notifications.
- Supabase SQL migration with RLS: gift text is hidden until the reveal date; gallery objects are private and owner-only.
- A complete local preview mode that works without Supabase configuration.

The tree is generated in Three.js at runtime. Blender was not available in the build environment, and a procedural model keeps the page lightweight while still giving it a real interactive 3D scene. The fallback illustration appears automatically if WebGL or the CDN is unavailable.

## 1. Preview immediately

No build step is required. Serve this folder over localhost or HTTPS (ES modules and service workers do not run reliably from `file://`). For example:

```bash
python -m http.server 8080
```

Then open `http://localhost:8080`.

In local preview mode, a grove, avatar, messages and gallery memories are stored in that browser's `localStorage`. A copied invite link works in another tab/profile on the same browser storage. It is not cross-device or multi-user storage until Supabase is configured.

## 2. Enable real accounts and cross-device invites with Supabase

1. Create a Supabase project.
2. In the Supabase SQL Editor, run `supabase/migrations/202612230001_evergrove.sql` in full.
3. In Authentication → URL Configuration, add your deployed site URL to the allowed redirect URLs. Magic-link sign-in redirects to the current page.
4. Open `src/config.js` and set `SUPABASE_URL` and `SUPABASE_ANON_KEY` from the Supabase project's API settings. The anon/publishable key is intended for browser use; never place a service-role key in this file.
5. Deploy the site to an HTTPS static host. Relative asset paths are used so it can live at a domain root or inside a GitHub Pages repository path.
6. Create the first grove, sign in with the email magic link, and share its invite link. Guest contributors do not need an account.

The SQL migration creates these private tables: `profiles`, `groves`, `gifts`, `gallery_items`, `push_subscriptions`, and an internal push-delivery de-duplication table. It also creates private `grove-avatars` and `grove-gallery` storage buckets and the RPC functions used by the site.

### Important privacy behaviour

- Grove owners must sign in with their own account.
- The guest page only returns a grove's display title, reveal date and theme.
- Guests can submit a note only through the invite-code RPC. Direct public gift-table reads and writes are not enabled.
- Gift messages are selected only after the stored reveal timestamp. Before then, the owner can see a count, not the message text.
- The memory gallery and media buckets are private to the signed-in owner.
- Avatar and memory files are compressed in the browser before upload.
- Keep the Supabase service-role key server-side only.

## 3. Optional push reminders

Push is an opt-in convenience. It is **not** required to open the gallery, view the site or leave a gift.

1. Generate a VAPID public/private key pair using a trusted local development environment.
2. Put only the public key in `VAPID_PUBLIC_KEY` in `src/config.js`.
3. Store the private key and public key as Supabase Edge Function secrets, plus a contact subject:

```bash
supabase secrets set VAPID_PUBLIC_KEY="your-public-key" VAPID_PRIVATE_KEY="your-private-key" VAPID_SUBJECT="mailto:you@example.com"
```

4. Deploy the function:

```bash
supabase functions deploy notify-new-gift --no-verify-jwt
```

The function verifies that a newly created gift exists, de-duplicates delivery by gift ID, finds the grove owner's subscriptions and sends a small notification. The function is optional; the core gifting and gallery features do not depend on it.

## 4. Deploy as a static site

Upload the contents of this folder to the root of a static site repository. Enable GitHub Pages (or use another HTTPS static host). For GitHub Pages, open repository Settings → Pages and select the branch/folder containing `index.html`.

For a production launch, set up the Supabase project and test the full invite flow using two different browsers/devices. The local preview is intentionally not a substitute for the cloud backend.

## Project structure

```text
index.html
styles.css
icon.svg
manifest.webmanifest
sw.js
src/
  config.js
  main.js
  cloud.js
  tree-scene.js
supabase/
  config.toml
  migrations/202612230001_evergrove.sql
  functions/notify-new-gift/index.ts
```

## Browser support

Use a current Chromium, Firefox or Safari browser over HTTPS. The core site has a CSS tree fallback when WebGL is not available. Push requires a supported browser, HTTPS, user permission, Supabase configuration and VAPID keys.
