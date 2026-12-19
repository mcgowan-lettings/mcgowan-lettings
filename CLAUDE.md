# McGowan Lettings

Premium letting-agent website for David McGowan (McGowan Residential Lettings Ltd). Public marketing site + property listings + a custom admin where David manages properties, blog posts, and form submissions by hand (he has no property-management software). Built by Viktor. **When committing and pushing, go straight to `main` — no feature branches, no PRs, for the small fixes that make up most work here.**

## Stack

Next.js 16.3 (App Router, Server Actions) · React 19 · Supabase (Postgres + Auth + Storage) · Resend (transactional email) · Tailwind CSS v4 (CSS-first `@theme`, no `tailwind.config`) · TipTap (blog rich-text) · Plyr + Fancyapps (galleries/video) · mediabunny (client-side video transcode) · Vercel hosting (deploy via GitHub integration on push). TypeScript strict. ESLint 9 flat config (`eslint.config.mjs`). No test framework. npm-managed. Path alias `@/*` → `./src/*` — use it, don't write deep relative imports.

## Commands

- `npm run dev` — dev server (localhost:3000)
- `npm run build` — production build (this is also the typecheck gate; there is no separate `tsc` script and no CI — a clean `build` is the bar before pushing)
- `npm run lint` — ESLint
- One-off content scripts: `node --env-file=.env.local scripts/<name>.mjs` (they read `process.env` directly with no dotenv loader, so env must be injected; needs Node 20+ for `--env-file`)

## Tools available

- `gh` CLI
- `vercel` CLI — project is under the `web-admin@` Vercel account; the local CLI **isn't** logged into it, so don't try to `vercel link` or deploy. Deploys happen via the GitHub integration on push to `main`.
- `supabase` CLI — linked to the `mcgowan-lettings` project. Schema lives in the dashboard; `supabase/migrations/` only appears if you run `supabase db pull` (today only `supabase/.temp/` cache exists, gitignored).
- Playwright CLI (`playwright-cli`, installed globally with its skill; there is no Playwright MCP) for browser checks — before using it, check whether the dev server is running on `localhost:3000` and start it with `npm run dev` (background) if it isn't.

## Auth & security model (get this right — it's the core invariant)

There is **no middleware/proxy**, and the service-role path bypasses RLS entirely, so authorization is primarily a code convention. RLS is now a real second layer (see 3a) but must never be the only one:

1. **Every admin mutation is a server action that takes `accessToken: string` as its last argument and calls `await requireAdmin(accessToken)` first.** `requireAdmin` (`src/lib/auth.ts`) verifies the Supabase token via `supabaseAdmin.auth.getUser()` and checks the email against the `ADMIN_EMAILS` allowlist (throws `Unauthorized` / `Forbidden`). Skipping this on a new mutating action is a privilege-escalation hole — the service-role client bypasses everything else.
2. **Admin pages pass the token from the client.** The client reads `supabase.auth.getSession()` and threads `session.access_token` into each action call. `src/app/admin/layout.tsx` is a **client-side gate only** (redirects non-admins for UX) — it is *not* a security boundary. Real enforcement is per-action via convention 1.
3. **`supabaseAdmin` (`src/lib/supabase-server.ts`) uses the service-role key and bypasses RLS.** Use it only in server actions, server components, API routes, and SEO routes — never ship it to the client. Public read pages use it too (data is public anyway); public form actions use it to insert leads. The browser client `supabase` (`src/lib/supabase.ts`) uses the anon key and is for auth (login) + Storage uploads + orphan cleanup.
3a. **RLS policies are recorded in `supabase/rls-policies.sql`** (a record, not a migration — the project isn't migration-managed). Every admin-facing policy checks `public.is_admin()`, which compares the JWT `email` claim against a hardcoded allowlist — **keep that list in sync with `ADMIN_EMAILS`**. Two rules when adding a table: (a) never write `FOR ALL TO public USING (true)` — `public` includes `anon`, so that publishes the table to anyone holding the anon key (this exact bug exposed every `valuation_requests` row until 2026-08-29); the service role bypasses RLS and needs no policy. (b) Prefer reading admin data through a `requireAdmin`-gated server action over the anon browser client — `/admin/submissions` and `/admin/valuations` still use the anon client and so depend on these policies being right.
4. **The Unsplash route (`src/app/api/unsplash/search/route.ts`) is the one API route — gate it with `requireAdmin`** on a `Bearer` token (returns 401/403). It exists to stop the internet burning David's Unsplash quota; any new API route that touches a paid quota or mutates data needs the same.
5. **Storage uploads go browser → Supabase directly using the logged-in admin's session JWT.** Authorization for those depends on the **`storage.objects` RLS policies** (recorded at the bottom of `supabase/rls-policies.sql`): INSERT, DELETE **and SELECT (listing)** on `property-images` are `TO authenticated` + `public.is_admin()` — the bucket is public, so files are still served by URL without RLS; only *listing* is admin-only (since 2026-10-11; before that the anon key could enumerate every file). Until 2026-09-16 INSERT/DELETE were `TO public`, so anyone with the anon key could upload to or wipe the bucket — check `pg_policies` for `storage.objects` if you ever recreate the bucket. This is an infra dependency *not* enforced in app code.
6. **Public forms (contact, valuation) use a honeypot field named `website`.** If it's non-empty the action **silently returns success** so bots don't retry. Keep this behaviour on any new public form.

## Conventions you must follow

7. **Revalidate after every mutation.** Admin actions `revalidatePath()` the affected routes. The standard set: property changes hit `/properties`, `/`, and `/properties/${id}`; blog changes hit `/blog` and `/blog/${slug}`. Detail/list pages are ISR (see below), so deletes/deactivations that should 404 immediately *must* explicitly revalidate the item path or the stale HTML serves for up to 60s. Mirror the existing pattern in `src/app/actions/admin.ts`.
8. **One Storage bucket: `property-images`.** Property photos (`properties/`), videos (`properties/videos/`), EPCs (`epc/`), **and blog cover images** all live here — blog covers are not in a separate bucket. Delete actions strip storage objects by splitting the public URL on `/property-images/`.
9. **Compress before upload, transcode video client-side.** Images go through `compressImage` (`src/lib/compress-image.ts`: caps 1600px/q0.75, rejects HEIC). Video goes through `src/lib/video-transcode.ts` (mediabunny/WebCodecs → MP4, 2 GB cap) in the browser. Don't push raw uploads straight to Storage.
10. **Sanitize all rich-text with `sanitizeHtml` (`src/lib/sanitize-html.ts`)** before storing/rendering blog content. It deliberately uses `sanitize-html`, **not** `isomorphic-dompurify` — dompurify pulls in jsdom, which crashes the Vercel serverless SSR pass for `"use client"` rich-text components. Don't swap it back.
11. **Serialise any inline JSON-LD with `safeJsonLd` (`src/lib/json-ld.ts`)**, never bare `JSON.stringify` — it escapes `<`/`</script>`/line-separators to prevent script-tag breakout. Used in `layout.tsx`, `properties/[id]`, `blog/[slug]`, `tenants`.
12. **Read aggregate data through the cached helpers.** Google review count comes from `getReviewCount` (`src/lib/get-review-count.ts`, React `cache`-deduped per request; returns `null` on miss so layout omits `aggregateRating` and the carousel falls back to its default). Don't query `site_config` ad hoc.
13. **`cleanupOrphans` runs on every admin page mount** via `useStorageUsage`. It only deletes files >24h old and caps at 500 deletions per pass (`src/lib/cleanup-orphans.ts`). If you change upload flows, respect the 24h grace window — freshly-uploaded-but-not-yet-saved files would otherwise look like orphans and get nuked.

## Rendering / ISR

Public pages are ISR via `export const revalidate`: home / properties list / property detail / blog list / blog post = **60s**; landlords + `areas/[slug]` = **3600s**. `properties/[id]/photos` is `force-dynamic`. `/admin/**` is `noindex` (set in `next.config.ts` headers, also robots). SEO is wired: `src/app/sitemap.ts` (pulls live properties + blog from Supabase), `src/app/robots.ts`, per-route `metadata`, JSON-LD.

## Images

`next.config.ts` sets **`images: { unoptimized: true }`** — no loader, no srcset: every `<Image>` renders the already-compressed original (uploads are capped at 1600px/q0.75 in the browser, ~150–400KB) at a single URL, so each photo downloads once however many sizes it's shown at. There is **no** server-side resizing. This deliberately sidesteps *two* quotas: Vercel's image optimizer (which once 402'd the whole site) **and** Supabase's image-transform quota (Pro includes only 100 origin images/month; routing thumbnails through it blew past that and racked up overage for no real benefit, since originals are already small). (A previous pass-through custom loader appended `?_w=N` per width, which made the browser re-download the same file at each width — don't bring that back.) Read the `next.config.ts` comment before reintroducing any transform endpoint. `public/hero.jpg` (2880×1920, ~470KB) is the home desktop hero and the OG/JSON-LD share image — keep it ≈2880px wide and keep OG `width/height` declared as 2880×1920. Inner-page banners (≈40vh at opacity-40: blog, contact, valuation, landlords, tenants, legal pages, 404/error, etc.) use `public/hero-banner.jpg` (1600px, ~250KB, `sips` resize of hero.jpg) — regenerate it if hero.jpg changes. The header/footer logo is `public/mcgowan-logo-header.png` (444px = 3× its 40px display height); `mcgowan-logo.png` (854px) stays for JSON-LD. Static brand assets get `max-age=86400, stale-while-revalidate=604800` in `next.config.ts` (not immutable — they're replaced in place). The home hero is a `<picture>`: `public/hero-desktop.jpg` (the untouched 3840×2560 original, ~760KB) at ≥1280px so large retina desktops aren't upscaled, `hero.jpg` (2880) for 768–1279px, and `public/hero-mobile.jpg` (1440×2560 portrait crop, ~310KB) for phones; each width preloads only its own file — a landscape file cropped to a tall phone screen gets upscaled and looks blurry. **Card thumbnails:** every property photo `properties/<name>` has a 640px JPEG twin at `properties/thumbs/<name>.jpg` (see `src/lib/thumb.ts`), made in the browser at upload (`makeThumbnail` in `compress-image.ts`, uploaded by `uploadPropertyPhoto`) and deleted with its photo; `cleanupOrphans` treats a live photo's thumb as referenced. Cards use `thumbUrl()`; gallery/lightbox use originals. Any new photo-upload path must create the thumb too, or cards 404 (they fall back to `/hero-banner.jpg`). Remote hosts allowed: `*.supabase.co`, `images.unsplash.com`.

## Data model (Supabase tables)

`properties` · `blog_posts` (incl. `cover_credit_name/url` for Unsplash attribution) · `contact_submissions` / `valuation_requests` (incl. `ip_address` for per-IP throttling) · `tenant_applications` (tenant + guarantor forms: NI number, signature PNG, `declaration_text` as signed — PII, admin-only via `requireAdmin` actions) · `site_config` (key/value; `google_review_count`, plus `alerts_paused_*` hourly latches used by `src/lib/form-throttle.ts`). Field shapes are the source of truth in `PropertyData` / `BlogPostData` in `src/app/actions/admin.ts`. Property bedrooms include a **Studio** option. Schema itself lives in the Supabase dashboard.

## Routes

Public: `/` · `/properties` (+ `/[id]`, `/[id]/photos`) · `/landlords` · `/tenants` · `/contact` · `/valuation` · `/apply` + `/guarantor` (noindex; signed application forms) · `/blog` (+ `/[slug]`) · `/areas` (+ `/[slug]`) · `/privacy` · `/terms` · `/complaints`. Admin (client-gated): `/admin` · `/admin/properties` (+ `new`, `[id]/edit`) · `/admin/blog` (+ `new`, `[id]/edit`) · `/admin/submissions` · `/admin/valuations` · `/admin/applications` · `/admin/login` · `/admin/reset-password`. One API route: `/api/unsplash/search`.

## Environment variables

`.env.example` is the hint sheet. Required: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `ADMIN_EMAILS` (comma-separated allowlist — gates all admin actions). Optional: `UNSPLASH_ACCESS_KEY` (blog stock-photo picker; route 500s without it but nothing else breaks). **`CRON_SECRET` in `.env.example` is vestigial — there is no cron route; ignore it.** `vercel.json` only pins serverless functions to `lhr1` (London), next to the Supabase project (West Europe/London) — Vercel's default `iad1` (US East) made every DB call cross the Atlantic and routed UK PII through the US. Resend is constructed lazily (`src/lib/resend.ts`) so a missing key fails loudly on first send rather than at build, and form leads still save to the DB even if the email fails.

## Design system

Defined in `src/app/globals.css` via Tailwind v4 `@theme` — use these tokens, don't hardcode hexes:
- Brand lime: `--color-brand` `#abd300`, `--color-brand-dark` `#96ba00`, `--color-brand-light` `#c0e233` (use `text-brand`, `bg-brand`, etc.)
- `--color-brand-deep` `#5f7700` — WCAG-AA tone for **functional text links on light backgrounds** (lime fails contrast there). Decorative accents (section kickers, badges, stats) stay bright lime by design — don't "fix" them to deep.
- Neutrals: `--color-dark` `#1a1a1a`, `--color-dark-soft` `#2a2a2a`, `--color-cream` `#f8f8f6`, `--color-warm-grey` `#f0f0ec`, `--color-text-muted` `#6b6b6b`
- Fonts: headings = Playfair Display (`--font-heading`/`--font-playfair`, serif), body = Plus Jakarta Sans (`--font-body`/`--font-jakarta`), loaded via `next/font` in `layout.tsx`
- Helpers: `.noise-overlay`, `.text-gradient-brand`, `.animate-fade-in-up` / `.animate-fade-in` / `.animate-slide-down`, `.stagger-1..4`. Animations collapse under `prefers-reduced-motion` — keep that.

Style direction: clean, premium, generous whitespace, mobile-first, large property imagery; reference is **modern-facade.co.uk** (David's confirmed favourite).

**Cross-browser & responsive (non-negotiable):** the site must render and behave perfectly in all major browsers (Chrome, Safari, Firefox, Edge — including iOS Safari and Android Chrome) and across every device and Tailwind breakpoint (`sm`/`md`/`lg`/`xl`/`2xl`), from small phones up to large desktops. No horizontal overflow, no broken layouts, no clipped or overlapping content, touch targets ≥44px. Test changes at multiple widths before pushing.

Assets: logo at `public/mcgowan-logo.png`, hero (Manchester aerial) at `public/hero.jpg`, regulatory/syndication badges in `public/logos`, certificates in `public/certificates`.

## Client & content context

David: in lettings since 2000, founded McGowan Lettings 2007 (25+ years). ~18 active properties (manages manually). Areas: **Bury (main)**, plus Bolton, Manchester, Rossendale + ~20 neighbourhoods — "will cover most areas if the house is in good order". Viktor drafts all copy from the current site (mcgowanlettings.co.uk) for David to review. Fuller competitor/audit notes in `RESEARCH.md`. Live status, support-plan, and infra details live in Viktor's Claude memory, not here (they go stale fast).
