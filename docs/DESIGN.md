# Design

Tokens: `replica/design/tokens.json`, applied in `src/app/globals.css`. Components: `src/components/ui`. Rules for use: `docs/CONTRACTS.md`.

## Idea
Consulting slides put the conclusion in the title and the source at the foot. MasterPrep does the same:
- **Action titles.** Each main screen opens with one sentence worked out from the person's own records: "Two deadlines fall this week, Northgate first."
- **Exhibits.** Panels have a heading, a body and a source line. It is also how the app shows where a claim comes from.

Everything else stays quiet: flat panels, hairline rows, one accent colour.

## Identity
- Name: MasterPrep Career. Mark: an M drawn as a trajectory that ends higher than it began, with a point at the end (`src/app/icon.svg`).
- Titles in Source Serif 4, everything else in Public Sans. Both are open fonts, served from our own domain.
- Colours start from the brief: ink `#172b4d`, blue `#2563eb`, light `#f6f8fc`. The brief's slate, green and amber were darkened (`#52627a`, `#0f7554`, `#85560a`) because
  small text in the originals did not reach 4.5:1 on our backgrounds. All 22 pairs pass WCAG AA (`contrast.py`).

## Layout
- 1024 px and up: ink sidebar and content up to 1152 px wide. Below: top bar with a menu, and five tabs at the bottom.
- Lists are dense rows in a fixed order, not cards. Tables become lists on phones.
- Touch targets are at least 44 px on small screens.

## States
Status is a word in a coloured badge, never colour alone. Labels in use: Sample, Rule-based check, AI, Demo (not AI), Not stated, Unverified.
Empty screens say what to do first. Errors say what happened and whether anything was saved.

## References
Studied at a high level only: `replica/references/`. What we kept, changed and left behind: `replica/decisions.md`. No assets, copy or layouts were taken.

## Figcraft
No Figcraft tool was available in the build session, so the design was made directly in code. See `docs/BLOCKERS.md`.
