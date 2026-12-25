# NIYAM API Design

- `GET /api/health` — service status and Supabase configuration presence; does not claim live database connectivity.
- `GET /api/me` — returns the authenticated Supabase user's ID and email. Requires a bearer access token; signature, issuer, audience, and expiry are checked.
- `POST /api/facilities/{facility_id}/assistant/query` — deterministic, source-grounded answer over saved facility records, evidence links, and reviewed catalog results. Requires a bearer token and facility access; returns citations and a human-review disclaimer without calling a generative model.

Swagger documentation is available at `/docs` when the backend runs. Facility, document, evidence, and assessment CRUD currently uses the Supabase JS client directly so the user's JWT is evaluated by PostgreSQL RLS and Storage policies. The Reviewer Console at `/app/reviewer` uses the regulatory reviewer endpoints; evidence expiry dates and review notes are stored on `compliance_evidence_links` via migration 008.
