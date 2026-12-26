# Acceptance tests

1. Existing deployment inspected before code edits; no existing features accidentally removed.
2. Job discovery fetches real, dated, source-linked opportunities through supported sources; source errors are visible; no synthetic jobs masquerade as real.
3. Filter: Indonesia citizen, requires sponsorship, graduate/0–3 years, target country, role, recency; no false sponsorship guarantees.
4. Eligibility shows explicit source evidence and differentiates confirmed, possible/unverified, unknown, and unavailable sponsorship.
5. Batch-select 5 jobs; create 5 distinct preparation records; dedupe, track progress, cancel; no actual submission without confirmed permitted workflow.
6. Tailored CV claims match immutable verified facts; export DOCX/PDF; ATS text extraction succeeds.
7. 1-page CV screenshot comparison reviewed; one page, no overflow; visually faithful hierarchy, rules, dates, typography, bullet rhythm.
8. 2-page CV uses private PDF reference, exactly two pages, no invented data or broken layout.
9. No PII, secrets, OAuth tokens, or uploaded private reference CV in Git history or public deployment.
10. Gemini key missing -> clear setup state; key added -> real AI output with schema validation and error handling.
11. Desktop and iOS mobile flows tested; Neon migrations safe; Vercel production smoke tested.
