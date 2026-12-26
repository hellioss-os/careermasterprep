# Release gates and verification

## Gate checklist
- [ ] User persona and PRD verified against actual needs; no unconfirmed personal assumptions.
- [x] GitHub, Neon, Vercel identities and permissions verified.
- [x] Neon schema migrations versioned, applied to development branch, rollback plan written.
- [x] Auth works; cross-user access denied; credentials and real CVs absent from git.
- [x] Dashboard application CRUD and history work after refresh.
- [x] Job import/fit analysis shows sources and explicit unknowns.
- [x] CV upload, grounded suggestions, DOCX export and PDF visual/text checks pass.
- [ ] Gmail user consent, read-only sync, evidence, approval workflow and revocation work (if enabled).
- [x] One behavioral and one original case session completed end-to-end.
- [x] Mobile 375px, desktop 1440px, keyboard and loading/error states tested.
- [x] `lint`, `typecheck`, unit, Playwright, production build pass.
- [x] Vercel deployment tested with intended Neon production branch; environment secrets server-side.
- [x] Known limitations and remaining tasks documented honestly.

## Release strategy
Ship functional P0 first; P1 only if P0 reliable. If OAuth/Neon/Figcraft integration blocked, create explicit issue and continue independent features; never fabricate working connections or success. Prefer a real deployed MVP to a feature-complete mockup.


## v4 mandatory no-key gate
- [x] Build and deployment succeed without `GEMINI_API_KEY`.
- [x] All AI-dependent UI accurately shows unconfigured/demo mode.
- [x] No mock response is presented as a real Gemini inference.
- [x] Post-key setup instructions exist and are tested with mocked provider.
- [x] No prompts for Gemini credentials during unattended build.
- [x] Missing OAuth/provider permissions recorded as blockers while other work continues.


## Evidence and what is left open
Results are in `docs/RELEASE_REPORT.md`. Two boxes are not ticked:
- **Persona and PRD verified against actual needs:** only the owner can confirm this.
- **Gmail:** not built, see `docs/BLOCKERS.md`.
