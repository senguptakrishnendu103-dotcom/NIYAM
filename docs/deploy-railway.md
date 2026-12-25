# Deploy NIYAM on Railway's Free plan

NIYAM is a monorepo with a static Vite frontend and a FastAPI backend. Create two Railway services from the same GitHub repository: a Railway Website for `frontend` and a backend service for `backend`.

## 1. Create the frontend Website

1. In Railway, create a project and add a **Website** from the NIYAM GitHub repository.
2. Set its root directory to `/frontend`.
3. Use build command `npm run build` and output directory `dist` if Railway does not detect these automatically.
4. Add these build variables before the first build:

   | Variable | Value |
   | --- | --- |
   | `VITE_SUPABASE_URL` | Your Supabase project URL |
   | `VITE_SUPABASE_ANON_KEY` | The Supabase publishable key or legacy anon key |
   | `VITE_API_BASE_URL` | The backend's public URL followed by `/api`, for example `https://niyam-api.up.railway.app/api` |

Vite embeds `VITE_` variables into the frontend at build time. Redeploy the Website after changing one of these values. Do not put a Supabase service-role or secret key in a `VITE_` variable.

Railway Websites serve static content from its CDN. If Railway does not detect the React Router SPA fallback, set the Website's fallback file to `index.html` so paths such as `/app/assessments` work on direct load and refresh.

## 2. Create the FastAPI backend service

1. Add a second service from the same GitHub repository.
2. Set its root directory to `/backend`.
3. Set build command to `pip install -r requirements.txt`.
4. Set start command to `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
5. Set health check path to `/api/health` and generate a public domain.
6. Add these service variables:

   | Variable | Value |
   | --- | --- |
   | `SUPABASE_URL` | The same Supabase project URL used by the frontend |
   | `SUPABASE_ANON_KEY` | The same publishable key or legacy anon key |
   | `CORS_ORIGINS` | The frontend Website origin only, for example `https://niyam.up.railway.app` |
   | `ENVIRONMENT` | `production` |

After Railway creates the backend domain, set `VITE_API_BASE_URL` on the frontend to that domain plus `/api`, then redeploy the frontend.

## 3. Configure Supabase for the deployed origin

In Supabase Authentication URL Configuration:

- Set **Site URL** to the frontend Website URL.
- Add the frontend URL with `/login` and `/reset-password` as redirect URLs.
- Confirm migrations 005, 006, 007, and 008 are applied to the Supabase project used by Railway. Earlier migrations should only be run if they have not already been applied.

Keep the Supabase publishable/anon key in frontend settings; keep any privileged secret keys out of both frontend and backend environment variables for this setup.

## 4. Check the deployed app

1. Open the frontend Website and verify the landing page and login route.
2. Open the backend URL at `/api/health`; it should report `supabase_configured: true`.
3. Test sign-in and sign-out, facility loading, document upload/preview/deletion, PDF text extraction, assessments, evidence links with expiry dates and notes, dashboard expiry alerts, workspace assistant responses (including the expiring-evidence prompt), Reports evidence links, Reviewer Console access with source/requirement editing and audit history for reviewer accounts, and report printing.
4. Reload `/app/assessments` directly to confirm the SPA fallback works.
5. If the first API request after a quiet period is slow, the free backend service may be waking from idle.

Railway's Free plan includes limited monthly service usage and free static Websites. Backend services can sleep while idle; this is suitable for a demo but may add a cold-start delay. Check the current Railway Free plan limits before relying on it for regular use.
