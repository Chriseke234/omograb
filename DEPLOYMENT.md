# Deployment Guide (`DEPLOYMENT.md`)

## 1. Local Development

```bash
npm install
cp .env.example .env.local
npm run dev
```

Visit `http://localhost:3000`.

## 2. Verification Commands

```bash
npm run typecheck
npm test
npm run build
```

## 3. Production Deployment (Vercel — Recommended)

1. Push the repository to GitHub.
2. Import the repository in Vercel.
3. Add environment variables from `.env.example` in **Project Settings -> Environment Variables**.
4. Apply `supabase/migrations/001_initial_schema.sql` to your production Supabase project.
5. Deploy. Security headers (CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`) are enforced automatically via `next.config.ts`.

## 4. Containerized Deployment (Docker)

```bash
docker compose up --build -d
```

## 5. Scaling Notes

- **Database & Auth:** Handled by Supabase PostgreSQL + RLS.
- **Rate Limiting:** `src/server/rate-limit.ts` provides per-instance sliding-window protection; for multi-region horizontal scaling, swap the backing `Map` with Upstash Redis.
- **Heavy Media Offloading:** `src/server/jobs/job-runner.ts` abstracts job persistence so long-running server-side FFmpeg/Whisper workers (Supabase Edge Functions or BullMQ containers) can poll `processing_jobs` with `status = 'queued'` without changing frontend contracts.
