# Design specification — MasterPrep

## References and originality
Use Sonara.ai for approachable AI job-discovery flows, clean onboarding, and queue-based opportunity presentation. Use LinkedIn for familiar professional information hierarchy, job-list scanning, and concise cards. Do not copy logos, visual assets, copyrighted copy, CSS, or exact layouts. Build an original identity named MasterPrep Career.

## Brand
Direction: confident, calm, analytical, professional; suitable for consulting recruitment. Initial palette: ink #172B4D, blue #2563EB, light #F6F8FC, slate #64748B, success #138A67, warning #B7791F. Inter or another open font; lucide icons. Create an original simple geometric mark inspired by progress/compass/trajectory, not LinkedIn or Sonara logos. Logo files SVG and PNG with accessible wordmark. Validate contrast and mobile legibility.

## Design tokens and components
Define semantic colors, type scale, spacing, radii, shadows, focus rings, states. Components: sidebar, mobile bottom nav, topbar, command/search, status badge, KPI card, job card, application table/kanban, deadline list, CV document viewer/diff, stepper, AI chat/voice panel, case exhibit, feedback rubric, empty/loading/error states, settings, consent dialogs.

## Information architecture
/dashboard; /jobs; /jobs/[id]; /applications; /applications/[id]; /cv; /cv/[id]; /interview; /interview/[sessionId]; /assessments (later); /settings/integrations; /onboarding.

## Responsive
Desktop >=1024: sidebar + content; tablet: collapsed sidebar; mobile 375-767: bottom nav + stacked cards; tables become accessible card lists. Minimum 44px touch targets; readable labels; no horizontal overflow.

## Figcraft workflow
If connected and callable, have the design agent produce wireframes/tokens/approved components in Figcraft, then export implementation-ready specifications. Do not block coding if Figcraft connector is unavailable: create design tokens and local SVG assets in repo. Coordinator approves design direction before visual implementation spreads.
