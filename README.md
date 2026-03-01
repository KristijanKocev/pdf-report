# NDIS Plan Reporting MVP (Next.js + Supabase + OpenAI)

Prototype SaaS web app for the Australian disability sector (NDIS) with:

- Secure login and user sessions
- PDF plan upload to private storage
- Budget extraction from uploaded PDF plans
- Spend entry capture
- OpenAI-powered report generation
- Downloadable PDF reports
- Admin dashboard

## Tech Stack

- Next.js App Router (TypeScript)
- Supabase (Auth, Postgres, Storage)
- OpenAI API (`responses` API via official SDK)
- `pdf-parse` for PDF text extraction
- `pdf-lib` for downloadable report PDFs
- Bun package manager

## No-Infra Proposal Demo (Recommended for Upwork Pitch)

If you want to demo immediately without wiring Supabase/Firebase:

1. Run:

```bash
bun install
bun run dev
```

2. Open:

- `http://localhost:3000`

3. Use demo login:

- Email: `demo@ndis-mvp.app`
- Password: `DemoPass123!`

This mode includes:

- Seeded participant plans, spend entries, and reports
- Simulated PDF upload + extraction flow
- Simulated AI reporting flow
- Downloadable PDF report export
- Admin overview and proposal walkthrough script

## Implemented Workflow

1. User signs in at `/auth/login`
2. User uploads an NDIS plan PDF on `/dashboard`
3. App extracts text and budget lines
4. User adds spend entries by budget category
5. App sends structured data to OpenAI
6. App stores generated report JSON in `reports`
7. User opens `/reports/:id` and downloads a formatted PDF
8. Admin users can view global stats at `/admin`

## Local Setup

1. Install dependencies (already configured for Bun):

```bash
bun install
```

2. Copy environment variables:

```bash
cp .env.example .env.local
```

3. Configure Supabase and run SQL schema:

- Open Supabase SQL Editor
- Execute: `supabase/schema.sql`
- Ensure Auth email/password sign-in is enabled

4. Start the app:

```bash
bun run dev
```

Open `http://localhost:3000`.

## Required Environment Variables

See `.env.example`.

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (needed for `/admin`)
- `SUPABASE_PLANS_BUCKET` (default: `plans`)
- `OPENAI_API_KEY`
- `OPENAI_MODEL` (default: `gpt-4.1-mini`)
- `ADMIN_EMAILS` (comma-separated list)

If `OPENAI_API_KEY` is missing, report generation still works with a deterministic fallback summary.

## Deployment to Vercel

1. Push repo to GitHub.
2. Import project in Vercel.
3. Add environment variables from `.env.example`.
4. Deploy.

Recommended build settings:

- Framework preset: Next.js
- Install command: `bun install`
- Build command: `bun run build`

## Data Model

Tables created by `supabase/schema.sql`:

- `plans`
- `spend_entries`
- `reports`

Storage bucket:

- `plans` (private) with per-user folder policy (`<user_id>/file.pdf`)

## Similar Project Examples (Proposal-Ready)

Use these anonymized examples in your proposal:

1. NDIS Plan Utilization Tracker
- Uploaded participant plans and extracted support budgets
- Tracked weekly spend against category allocations
- Produced coordinator-ready summary PDFs

2. Aged Care Funding Review Tool
- Ingested funding letters (PDF), extracted structured allocations
- Compared planned allocation vs. recorded spend entries
- Generated compliance-friendly monthly reports

3. Insurance Benefit Statement Analyzer
- Parsed plan statements from uploaded documents
- Converted unstructured text into budget line items
- Used AI narrative generation for client-facing summaries

## Handover Notes

- Prompt logic is centralized in `lib/prompt-templates.ts` (used by `lib/openai.ts`).
- Budget extraction logic is in `lib/budget.ts` and `lib/pdf.ts`.
- Replace prompt text with your exact workflow/templates when provided.
- Admin authorization can be controlled by:
  - `ADMIN_EMAILS`
  - Supabase user metadata: `app_metadata.role = "admin"`

## Project Structure

- `app/auth/login/page.tsx` - login + sign-up
- `app/dashboard/page.tsx` - upload, spend tracking, report generation
- `app/reports/[reportId]/page.tsx` - report view
- `app/reports/[reportId]/download/route.ts` - secure PDF download
- `app/admin/page.tsx` - admin overview
- `app/dashboard/actions.ts` - server actions
- `components/proposal-demo-app.tsx` - interactive seeded demo app
- `lib/demo-seed.ts` - proposal seed data + deterministic report logic
- `lib/supabase/*` - Supabase clients
- `lib/openai.ts` - OpenAI integration
- `lib/pdf.ts` - PDF parsing + output
- `supabase/schema.sql` - DB + RLS + storage policies
