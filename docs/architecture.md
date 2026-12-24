# NIYAM Architecture

The React/TypeScript frontend uses one Supabase JS client and service modules for authentication, profiles, facilities, documents, and assessment records. `AuthContext` restores and observes Supabase sessions, then loads the user's facility. Route guards protect onboarding/workspace pages. Direct PostgREST and Storage requests carry the user's Supabase session and rely on RLS.

The FastAPI service remains separate. It exposes a public health/configuration endpoint and a protected identity endpoint that verifies Supabase JWTs against the project's JWKS. It does not use a service-role key or currently proxy database writes.

The SQL migration creates profile and facility-owner triggers, facility membership, application tables, tenant-scoped RLS policies, and a private PDF storage bucket. A vector embedding column is conditionally added without a hard-coded model dimension or vector index.

Document extraction/OCR, Gemini/RAG, compliance rules, notifications, and PDF exports are not connected in this phase; corresponding screens remain explicitly demo-labelled.
