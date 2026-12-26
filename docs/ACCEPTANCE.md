# Release gates and verification

## Gate checklist
- [ ] User persona and PRD verified against actual needs; no unconfirmed personal assumptions.
- [ ] GitHub, Neon, Vercel identities and permissions verified.
- [ ] Neon schema migrations versioned, applied to development branch, rollback plan written.
- [ ] Auth works; cross-user access denied; credentials and real CVs absent from git.
- [ ] Dashboard application CRUD and history work after refresh.
- [ ] Job import/fit analysis shows sources and explicit unknowns.
- [ ] CV upload, grounded suggestions, DOCX export and PDF visual/text checks pass.
- [ ] Gmail user consent, read-only sync, evidence, approval workflow and revocation work (if enabled).
- [ ] One behavioral and one original case session completed end-to-end.
- [ ] Mobile 375px, desktop 1440px, keyboard and loading/error states tested.
- [ ] `lint`, `typecheck`, unit, Playwright, production build pass.
- [ ] Vercel deployment tested with intended Neon production branch; environment secrets server-side.
- [ ] Known limitations and remaining tasks documented honestly.

## Release strategy
Ship functional P0 first; P1 only if P0 reliable. If OAuth/Neon/Figcraft integration blocked, create explicit issue and continue independent features; never fabricate working connections or success. Prefer a real deployed MVP to a feature-complete mockup.


## v4 mandatory no-key gate
- [ ] Build and deployment succeed without `GEMINI_API_KEY`.
- [ ] All AI-dependent UI accurately shows unconfigured/demo mode.
- [ ] No mock response is presented as a real Gemini inference.
- [ ] Post-key setup instructions exist and are tested with mocked provider.
- [ ] No prompts for Gemini credentials during unattended build.
- [ ] Missing OAuth/provider permissions recorded as blockers while other work continues.
