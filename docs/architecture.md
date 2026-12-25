# NIYAM Architecture

The React/TypeScript frontend uses one Supabase JS client and service modules for authentication, profiles, facilities, documents, and assessment records. `AuthContext` restores and observes Supabase sessions, then loads the user's facility. Route guards protect onboarding/workspace pages. Direct PostgREST and Storage requests carry the user's Supabase session and rely on RLS.

The FastAPI service remains separate. It exposes a public health/configuration endpoint, a protected identity endpoint that verifies Supabase JWTs against the project's JWKS, protected evaluation/metadata endpoints, and a deterministic source-grounded workspace assistant that reads only saved records and reviewed catalog entries. It does not use a service-role key.

The SQL migration creates profile and facility-owner triggers, facility membership, application tables, tenant-scoped RLS policies, and a private PDF storage bucket. A vector embedding column is conditionally added without a hard-coded model dimension or vector index.

Document extraction supports selectable-text PDFs only; OCR, generative AI/RAG, notification delivery, and automated PDF exports are not connected in this phase. The workspace assistant is a deterministic lookup over saved records and reviewed catalog entries, not a generative model.
