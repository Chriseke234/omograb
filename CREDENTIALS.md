# External Credentials & Integration Setup (`CREDENTIALS.md`)

OMOGRAB is engineered to run **immediately out-of-the-box in Local-First Mode** (all Quick Tools, Local Acoustic AI Clipping, and Creative Studio exports run genuinely in the browser without requiring any API keys).

To enable cloud persistence, live catalog search, and AI semantic hook titling, copy `.env.example` to `.env.local` and configure the credentials below.

---

## 1. Supabase (Primary Backend: Auth, PostgreSQL, Storage, Realtime)

- **Required Environment Variables:**
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
  - `SUPABASE_SERVICE_ROLE_KEY` (server-side only; never expose to the browser)
- **Setup Steps:**
  1. Create a project at [supabase.com](https://supabase.com).
  2. Open **SQL Editor** and execute `supabase/migrations/001_initial_schema.sql`. This creates `profiles`, `media_assets`, `processing_jobs`, `clip_segments`, `studio_projects`, `integration_connections`, enables Row Level Security (RLS) on every table, and provisions the private `omograb-media` Storage bucket.
  3. Copy your Project URL and Anon Key from **Project Settings -> API** into `.env.local`.

## 2. Unsplash Media API (Optional — Curated Real Unsplash Library Works Without Key)

- **Environment Variable:** `UNSPLASH_ACCESS_KEY`
- **Setup Steps:**
  1. Register an application at [unsplash.com/developers](https://unsplash.com/developers).
  2. Paste your Access Key into `.env.local` to unlock full live catalog search in `/integrations`.

## 3. YouTube Data API v3 (Optional — Public oEmbed Works Without Key)

- **Environment Variable:** `YOUTUBE_API_KEY`
- **Compliance Scope:** OMOGRAB intentionally uses official YouTube oEmbed / Data API v3 for metadata, thumbnails, and authorised embeds only. Unauthorised stream ripping is excluded by design.

## 4. Google Gemini / OpenAI API (Optional — Local Acoustic RMS Engine Works Without Key)

- **Environment Variables:**
  - `GEMINI_API_KEY` (primary AI semantic engine via [aistudio.google.com](https://aistudio.google.com/app/apikey))
  - `OPENAI_API_KEY` (optional alternative)
- **Behavior:** When set, `/api/ai/analyze-clips` sends detected acoustic peak timestamps and optional transcript notes to Gemini to generate viral hook titles and captions. When omitted, the AI Clipping Lab runs transparently on the local Web Audio RMS engine.
