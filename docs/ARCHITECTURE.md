# Architecture decision baseline

## Core design
Modular monolith: Next.js App Router, server actions/route handlers, Neon Postgres, Drizzle migrations, Gemini service adapter, Gmail OAuth adapter, document processing adapter, private object storage, and Vercel hosting. Server is authoritative for auth and access. Client never receives database credentials or Gemini keys.

## Neon replaces Supabase
- DB: Neon Postgres, Drizzle. Use pooled `DATABASE_URL` for normal app queries; direct `DATABASE_URL_UNPOOLED` for migrations.
- Auth: first verify availability and constraints of Neon Auth (Managed Better Auth). If unavailable for the intended project, use Better Auth backed by Neon; do not bolt on Supabase Auth by default.
- Storage: Neon Postgres is not a file bucket. Use private Vercel Blob or other authorized object storage; store only object references in Neon. Short-lived signed access for downloads.
- Background tasks: start with manual sync and bounded Vercel scheduled tasks; add queue only when measured needs justify it.
- Realtime: polling/revalidation sufficient for MVP.

## Suggested tables
users/auth-owned tables, career_profiles, career_facts, jobs, job_sources, applications, application_events, documents, cv_versions, email_connections, email_evidence, interview_cases, interview_sessions, interview_turns, interview_feedback, assessment_questions, assessment_attempts, ai_runs. All user-owned records include owner id, created/updated timestamps; foreign keys and indexes; immutable event history where appropriate.

## Security
No public DB queries. Every route checks session and ownership. Encryption in transit. OAuth tokens stored securely server-side; least privilege; redact logs. File access authorization. Rate limit AI and Gmail. Explicit retention and deletion. Validate uploaded file type and size, reject executable content, sanitize rendered HTML, and guard against prompt injection in imported content.

## Integrations
GitHub repo: hellioss-os/careermasterprep; Neon: verify intended Daffa account and exact project; Vercel: verify intended Daffa account/team/project; Figcraft: verify connected tool and capabilities before using. No automatic account provisioning without user confirmation if ambiguous.

## Existing code reuse
Study ai-job-search-dev/ai-job-search workflow/rubrics and GodsScion/Auto_job_applier_linkedIn filtering/question patterns, plus replica-skill methodology. Reuse only inspected MIT-licensed compatible pieces with notices; do not import unreviewed automation, hidden credentials, or unrelated dependencies. Skills are developer-time instructions, not production APIs.
