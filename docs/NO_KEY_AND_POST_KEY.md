# AI key deferred: runtime contract and acceptance

## Before Gemini key (required for first deployment)
- `GEMINI_API_KEY` must be optional at build time and runtime. `npm run build`, database migrations, auth, tracker, CV upload/download, and deployment must not depend on it.
- Central `AIProvider` interface with `analyzeJob`, `suggestCvEdits`, `generateInterviewTurn`, `scoreInterview`, all schema-validated.
- `GeminiProvider` activated only when a valid server-side key is present. No browser exposure, no fake key, no embedded tokens.
- Without key, show 'AI not configured — add Gemini API key after deployment'. Offer deterministic **Demo** mode only with synthetic, visibly labeled data and deterministic local sample responses. Never send user documents to a mock third party or imply genuine AI evaluation.
- Save manually entered jobs, statuses, CV versions, and interview notes normally. AI actions are disabled or demo-labeled, not silently hallucinated.
- Gmail integration is independent of Gemini: if Gmail OAuth not configured, display 'Connect Gmail later' and preserve manual status entry.
- E2E tests cover both `no-key` and mocked-provider cases, and verify no secrets appear in frontend bundles/logs.

## After first deployment (user action)
1. Add `GEMINI_API_KEY` to intended Vercel project's server-side environment variables and local `.env.local` (never Git).
2. Configure model ID in `GEMINI_MODEL`; verify current model availability and usage terms.
3. Redeploy/restart; verify provider health without echoing key.
4. Run AI integration tests with safe synthetic data and a limited budget.
5. Test real job description and private CV only in authenticated session; verify evidence, no invented achievements, error handling, quotas, and rate limits.
6. Confirm production inference costs and retention/privacy settings separately from $500 Claude development budget.
