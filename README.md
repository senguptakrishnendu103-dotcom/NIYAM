# NIYAM

**Compliance. With clarity.**

NIYAM is a healthcare compliance intelligence workspace for the Indian healthcare ecosystem. Supabase provides authentication, PostgreSQL, Row Level Security, and private PDF storage. A Supabase project is required to enable those features.

## Connected functionality

- Supabase Google OAuth, passwordless email sign-in links, and email/password sign-up, verification, login, password reset, persisted sessions, and logout
- Protected workspace and onboarding routes
- Facility onboarding, profile updates, and owner membership creation
- Private PDF uploads, metadata listing, category filtering, short-lived signed previews, and deletion
- Authenticated PDF text-layer extraction with a 100-page/250,000-character cap; extracted text is returned for inspection only, not saved or sent to an AI service
- Database-backed assessment records and dashboard counts
- Facility-membership RLS policies for organisation-scoped records and private storage
- FastAPI health and Supabase JWT-protected endpoints for `/api/me`, facility document metadata, and assessment listing/creation; resource requests forward the user's token so Supabase RLS remains in force
- A reviewer-controlled regulatory source catalog with source status, provenance, human review status, and audit history; no unverified requirements are seeded
- A deterministic facility-requirement evaluator at `GET /api/facilities/{facility_id}/requirements`; it considers only approved current sources and rule versions and marks every result for human review
- Facility applicability profiles with district, ownership, bed capacity, service/equipment facts, and optional staffing counts; unknown answers remain unknown rather than being treated as No
- Facility evidence links between uploaded PDFs and approved requirement evidence labels, with facility-team review status, review notes, and optional expiry-date tracking with expired/expiring-soon indicators; expiry alerts appear on the dashboard and linked evidence appears in the printable Reports snapshot
- A Reviewer Console at `/app/reviewer` for authorised regulatory reviewers to create and edit sources, requirements, and rule versions, record approvals, and review recent regulatory audit history; the underlying FastAPI routes remain available for integration
- A deterministic, source-grounded workspace assistant at `POST /api/facilities/{facility_id}/assistant/query`; it answers from saved facility records and reviewed catalog entries only, supports missing-evidence and expiring-evidence questions, returns source citations, and never calls a generative model
- A print-ready facility snapshot assembled from live workspace records, linked evidence, and rule results, with an explicit non-certificate disclaimer
- Persistent light/dark theme preference with an animated appearance toggle
- Tailwind CSS v4 utilities and a shadcn/ui Button styled with NIYAM's existing light/dark theme
- Original healthcare-compliance illustration on the landing page, served locally as SVG

AI document analysis, OCR, generative assistant responses, notification delivery, and automated PDF report generation remain demo or future-phase features. The workspace assistant is a deterministic lookup over saved records and reviewed catalog entries; it does not use a language model. The Reports page can print its live snapshot using the browser's Save as PDF option. Current PDF extraction only reads selectable text; scanned pages need OCR and no text is persisted. NIYAM does not make legal compliance decisions. Do not upload patient-identifiable information.

## 1. Create and configure Supabase

1. Create a Supabase project at [supabase.com/dashboard](https://supabase.com/dashboard).
2. In **Project Settings → API**, copy the project URL and the publishable key (or legacy anon key). These are public-client credentials protected by RLS; never put a service-role/secret key in the frontend.
3. From the repository root, create local environment files:

   ```powershell
   Copy-Item frontend\.env.example frontend\.env
   Copy-Item backend\.env.example backend\.env
   ```

4. Put the project URL and publishable/anon key in both files. `frontend/.env` uses `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; `backend/.env` uses `SUPABASE_URL` and `SUPABASE_ANON_KEY`. Keep the backend URL identical to the frontend project URL. `.env` files are ignored by Git.
5. In the Supabase **SQL Editor**, run `database/migrations/001_initial_schema.sql` once against a fresh project, followed by `database/migrations/002_regulatory_catalog.sql`, `database/migrations/003_facility_applicability_profile.sql`, `database/migrations/004_secure_facility_creation.sql`, `database/migrations/005_west_bengal_diagnostic_lab_checklist_draft.sql`, `database/migrations/006_compliance_evidence_links.sql`, `database/migrations/007_repair_regulatory_portal_links.sql`, and `database/migrations/008_evidence_expiry_and_notes.sql`. Migration 001 creates the application tables, profile/owner triggers, RLS policies, and private `niyam-documents` bucket (20 MB PDF limit). Migration 002 preserves existing regulatory-document rows while establishing the source catalog, reviewer access, audit history, and requirement/form schema. It registers official portal pages checked on 2026-12-24, but deliberately creates no compliance requirements; each registered source is marked `NEEDS RESEARCH` until an authorised reviewer approves its legal relevance. Migration 003 adds optional district, ownership, bed-capacity, services, equipment, and staffing profile data without inventing answers for existing facilities. Migration 004 provides a narrowly scoped authenticated facility-creation function that derives `owner_id` from the caller's JWT while leaving table RLS enabled. Migration 005 adds West Bengal diagnostic-laboratory candidate checklist entries that remain unapproved and require reviewer research. Migration 006 stores facility-scoped links between uploaded PDFs and approved, current requirement evidence labels, plus facility-team review status; RLS checks facility membership, document ownership by facility, and reviewed source/rule status. Migration 007 repairs the Clinical Establishment and AERB portal links and returns the Clinical Establishment source to unverified review status. Migration 008 adds optional expiry dates and reviewer notes to facility evidence links.
6. Add at least one regulatory reviewer from the Supabase **SQL Editor** as the project owner. Replace the placeholder with the reviewer's existing Supabase account email; never expose reviewer assignment or service-role credentials in the frontend:

   ```sql
   insert into public.regulatory_reviewers (user_id, role)
   select id, 'admin' from auth.users where lower(email) = lower('REVIEWER_EMAIL')
   on conflict (user_id) do update set role = excluded.role, is_active = true;
   ```

   Reviewers can use the in-app Reviewer Console at `/app/reviewer` (after signing in with a reviewer/admin account) or the API routes `/api/regulatory/sources`, `/api/regulatory/requirements`, and `/api/regulatory/requirements/{requirement_id}/versions`. New records start unapproved. Approving a requirement or rule version requires its official source to already be current, verified, human-approved, and timestamped; rule versions are syntax-checked before approval. Reviewer routes, UI, and database RLS all enforce access, and source approval alone never creates a requirement.
7. In **Authentication → URL Configuration**, set the Site URL to `http://localhost:5173` and add these Redirect URLs:
   - `http://localhost:5173/login`
   - `http://localhost:5173/reset-password`
8. To enable Google sign-in, open **Authentication → Providers → Google** and enable the provider. Create a Google OAuth client ID for a Web application in Google Cloud Console, add the callback URL shown by Supabase as an authorized redirect URI, then enter the client ID and secret in the Supabase provider settings. Keep the client secret in Supabase; never put it in frontend environment files.
9. Login and signup also support passwordless email links, which redirect to `http://localhost:5173/login`. Keep email verification enabled if desired and configure an SMTP provider for reliable production email delivery.
10. Restart Vite after changing environment values. The UI explicitly reports that Supabase is unconfigured when the frontend URL/key are missing or invalid.

To run a two-tenant RLS smoke test, create and verify two separate users, create a facility and upload a test PDF with each account, then replace the uppercase placeholders in `database/tests/tenant_rls_smoke_test.sql` with both user IDs, facility IDs, and storage paths. Run it in the Supabase SQL Editor. It asserts owner assignment, own-facility/document access, cross-facility denial, private-object isolation, and denied cross-tenant updates. Also verify in the browser that a signed preview for the other user's path is denied. Repeat with an owner/admin and a member if testing team membership policies. RLS protects the direct Supabase API independently of the UI.

## 2. Run the frontend

```powershell
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173/**.

## 3. Run the FastAPI backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Open **http://localhost:8000/docs**. `GET /api/health` reports whether Supabase settings are present (not whether a live database query succeeded). `GET /api/me` requires a valid Supabase access token and validates its signature against the project's JWKS. Facility requirement evaluation, workspace assistant queries, and PDF text extraction require authentication and facility access; none implies legal approval, persists extracted text, or seeds any requirements.

## 4. Tests and current verification limits

```powershell
cd frontend
npm run build
npm run lint
npm test
npx playwright install chromium   # first time only
npm run test:e2e
```

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest
```

GitHub Actions CI runs backend tests, frontend build/lint/Vitest unit tests, and public Playwright browser tests. Authenticated Playwright smoke tests in `frontend/e2e/workspace.spec.ts` are skipped unless `E2E_USER_EMAIL` and `E2E_USER_PASSWORD` are set for a seeded test account with a facility, with the frontend and backend running locally. Use a dedicated test account and test facility; these tests exercise dashboard expiry alerts, the workspace assistant, Reports evidence links, and the Reviewer Console.

Without a configured Supabase project, live sign-up/email, real PostgreSQL writes, RLS isolation, Storage upload/signing/deletion, and redirect settings cannot be exercised here. The frontend build, unit tests, public browser tests, and local backend unit/API tests do not claim those remote integrations passed. After configuring Supabase, perform the two-user smoke test above before using real organisation documents.

## 5. Deploy on Railway

The Railway Free plan setup for this Vite + FastAPI monorepo is documented in [`docs/deploy-railway.md`](docs/deploy-railway.md). It covers the two service root directories, build/start commands, environment variables, Supabase redirects, migrations, and post-deploy checks.

## Security notes

- The frontend uses only the Supabase publishable/anon key; there is no service-role key in the codebase or environment templates.
- The Storage bucket is private. Paths are generated as `facility_id/user_id/uuid.pdf`; uploads require PDF extension and MIME type and are limited to 20 MB.
- Files and metadata are scoped to facility membership; signed previews expire after 60 seconds.
- RLS uses a restricted `SECURITY DEFINER` membership helper to avoid recursive membership-policy evaluation.
- Regulatory-document rows are readable to authenticated users but not client-editable. No invented regulatory sources are seeded.
