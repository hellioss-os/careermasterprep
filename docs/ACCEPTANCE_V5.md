# Acceptance, v5

Results of 27 December 2026. Details in `docs/RELEASE_REPORT.md`.

| # | Requirement | Result |
| --- | --- | --- |
| 1 | Existing deployment inspected first, nothing removed | Met. `docs/REVISION_AUDIT.md`. All earlier browser tests still pass. |
| 2 | Real, dated, source-linked vacancies; source errors visible; none made up | Met. 74 boards of 73 employers. Failed and unread boards are shown as such. |
| 3 | Filters for citizenship, sponsorship, experience, country, role and recency; no false guarantees | Met. Citizenship, sponsorship and experience come from the profile. Country, group, search and recency are filters. |
| 4 | Source evidence; stated, possible, unknown and unavailable sponsorship kept apart | Met. Every claim has the exact words or register entry, link, date and country. |
| 5 | Five jobs become five separate preparations; no repeats, progress, cancel; nothing submitted | Met. Browser and database tests. |
| 6 | CV claims match confirmed facts; DOCX and PDF; text can be read back | Met. The check works on words and numbers, not on meaning. |
| 7 | One-page layout compared with the screenshot; one page, nothing cut off | Met. Compared by rendering and by eye. Differences are in `docs/CV_TEMPLATE_SPEC.md`. |
| 8 | Two-page layout from the private PDF; exactly two pages; nothing made up | Met with the owner's own CV, privately. A CV with too little content is told so instead of being stretched. |
| 9 | No personal data, secrets or private CV in git or online | Met. History scanned for the owner's contact details and for phrases of the CV. |
| 10 | Without a key a clear set-up state; with a key real AI, validated, with error handling | **Half met.** Without a key: met. With a key: tested against a stand-in only. No real Gemini model has answered yet. |
| 11 | Desktop and iPhone flows; safe migration; production smoke test | **Mostly met.** Phone size (375 px) was tested in Chromium, not in Safari or on a real iPhone. Migration and smoke test: met. |
