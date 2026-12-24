# NIYAM API Design

- `GET /api/health` — service status and Supabase configuration presence; does not claim live database connectivity.
- `GET /api/me` — returns the authenticated Supabase user's ID and email. Requires a bearer access token; signature, issuer, audience, and expiry are checked.

Swagger documentation is available at `/docs` when the backend runs. Facility, document, and assessment CRUD currently uses the Supabase JS client directly so the user's JWT is evaluated by PostgreSQL RLS and Storage policies.
