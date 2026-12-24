# NIYAM

**Compliance. With clarity.**

NIYAM is a healthcare compliance intelligence workspace for the Indian healthcare ecosystem. Supabase provides authentication, PostgreSQL, Row Level Security, and private PDF storage. A Supabase project is required to enable those features.

## Connected functionality

- Supabase Google OAuth, passwordless email sign-in links, and email/password sign-up, verification, login, password reset, persisted sessions, and logout
- Protected workspace and onboarding routes
- Facility onboarding, profile updates, and owner membership creation
- Private PDF uploads, metadata listing, category filtering, short-lived signed previews, and deletion
- Database-backed assessment records and dashboard counts
- Facility-membership RLS policies for organisation-scoped records and private storage
- FastAPI health endpoint and Supabase JWT-protected `/api/me` endpoint
- Persistent light/dark theme preference with an animated appearance toggle
- Tailwind CSS v4 utilities and a shadcn/ui Button styled with NIYAM's existing light/dark theme
- Original healthcare-compliance illustration on the landing page, served locally as SVG

AI responses, regulatory citations, OCR, document extraction, notification delivery, and PDF report generation remain demo or future-phase features. NIYAM does not make legal compliance decisions. Do not upload patient-identifiable information.

## 1. Create and configure Supabase

1. Create a Supabase project at [supabase.com/dashboard](https://supabase.com/dashboard).
2. In **Project Settings → API**, copy the project URL and the publishable key (or legacy anon key). These are public-client credentials protected by RLS; never put a service-role/secret key in the frontend.
3. From the repository root, create local environment files:

   ```powershell
   Copy-Item frontend\.env.example frontend\.env
   Copy-Item backend\.env.example backend\.env
   ```

4. Put the project URL and publishable/anon key in both files. `frontend/.env` uses `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; `backend/.env` uses `SUPABASE_URL` and `SUPABASE_ANON_KEY`. Keep the backend URL identical to the frontend project URL. `.env` files are ignored by Git.
5. In the Supabase **SQL Editor**, run `database/migrations/001_initial_schema.sql` once against a fresh project. It creates the application tables, profile/owner triggers, RLS policies, and the private `niyam-documents` bucket (20 MB PDF limit). The pgvector column is added without fixing its dimensions if the extension is available; no vector index/model is assumed.
6. In **Authentication → URL Configuration**, set the Site URL to `http://localhost:5173` and add these Redirect URLs:
   - `http://localhost:5173/login`
   - `http://localhost:5173/reset-password`
7. To enable Google sign-in, open **Authentication → Providers → Google** and enable the provider. Create a Google OAuth client ID for a Web application in Google Cloud Console, add the callback URL shown by Supabase as an authorized redirect URI, then enter the client ID and secret in the Supabase provider settings. Keep the client secret in Supabase; never put it in frontend environment files.
8. Login and signup also support passwordless email links, which redirect to `http://localhost:5173/login`. Keep email verification enabled if desired and configure an SMTP provider for reliable production email delivery.
9. Restart Vite after changing environment values. The UI explicitly reports that Supabase is unconfigured when the frontend URL/key are missing or invalid.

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

Open **http://localhost:8000/docs**. `GET /api/health` reports whether Supabase settings are present (not whether a live database query succeeded). `GET /api/me` requires a valid Supabase access token and validates its signature against the project's JWKS.

## 4. Tests and current verification limits

```powershell
cd frontend
npm run build
```

```powershell
cd backend
pytest
```

Without a configured Supabase project, live sign-up/email, real PostgreSQL writes, RLS isolation, Storage upload/signing/deletion, and redirect settings cannot be exercised here. The frontend build and local backend unit/API tests do not claim those remote integrations passed. After configuring Supabase, perform the two-user smoke test above before using real organisation documents.

## Security notes

- The frontend uses only the Supabase publishable/anon key; there is no service-role key in the codebase or environment templates.
- The Storage bucket is private. Paths are generated as `facility_id/user_id/uuid.pdf`; uploads require PDF extension and MIME type and are limited to 20 MB.
- Files and metadata are scoped to facility membership; signed previews expire after 60 seconds.
- RLS uses a restricted `SECURITY DEFINER` membership helper to avoid recursive membership-policy evaluation.
- Regulatory-document rows are readable to authenticated users but not client-editable. No invented regulatory sources are seeded.
