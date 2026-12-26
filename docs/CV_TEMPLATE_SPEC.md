# CV template measurements

Measured from the two private references. This file holds numbers only. Distances are in points on A4 (595.3 by 841.9) from the top left. "Baseline" is the line the letters stand on, and
"pitch" is the distance between the baselines of two lines in one paragraph. The code is in `src/lib/cv/templates.ts`.

The one-page reference is a photo of a screen (1043 by 1473 pixels for the page, so 0.57 pt for each pixel). Its numbers are good to about half a point. The two-page reference is a PDF, and its numbers are exact.

| | One page: reference | One page: template | Two pages: reference | Two pages: template |
| --- | --- | --- | --- | --- |
| Text runs from, to | 28.5, 566.2 | same | 36.0, 561.0 | same |
| Font | Arial or a match | Liberation Sans, same widths | Arial | same |
| Body size, pitch | 9.5, 10.9 | 9.5, 10.93 (9.25 and 9 when needed) | **9.0**, 10.35 | **9.5**, 10.93 |
| Name: size, baseline | 20, 46.8, bold, centred | same | 16, 43.3, bold capitals, centred | same |
| Contact: size, baseline | 9.5, 62.8 | same | 10, 58.4 | same |
| Contact separator | bar with two spaces on each side | same | bar with one space on each side | same |
| Links | underlined, `#145499`, web addresses only | same | underlined, `#1155cc`, phone and email too | same |
| Contact to summary | 14.8 | same | 20.5 | same |
| Summary | left | left | justified | justified |
| Section title | 11, bold capitals | same | 11, bold capitals | same |
| Last line to section title | 21.0 to 33.5 | 28.2 down to 21 | 21.4 to 30.5 | 30.5 down to 21.4 |
| Rule: below baseline (centre), width | 2.7 to 3.5, 1.7 to 2.9 | 3, 2 | 2 to 5 (drawn at a slight angle), 1 | 3.2, 1, level |
| Section title to employer | 15.8 to 16.4 | same | 16.5 to 16.6 | same |
| Employer: size | 10, bold | same | 10, bold | same |
| Employer to role | 11.1 to 11.7 | same | 11.4 to 11.6 | 11.5 |
| Role | 9.5, regular; italic for a degree | same | 10, bold italic underlined, from 48.6 | same |
| Dates and places end at | 549.3 | same | 561.0 | same |
| Dates | italic beside the role; regular for schools and ventures | same | 9, bold, beside the employer, or beside each role when there are several | 9.5, same places |
| Role to first bullet | 13.1 to 13.7 | 13.4 down to 13.1 | 10.6 | 11 |
| Bullet to bullet | 13.1 to 13.7 | 13.4 down to 13.1 | 10.35 | 10.93 |
| Bullet mark, text | 37.1, 47.4 | 36.6 (the mark has space on its left), 47.4 | 48.5, 62.8 | same |
| Bullet text | left | left | justified | justified |
| Last bullet to next employer | 26.8 to 28.3 | 28.2 down to 21 | 14.3 to 16.3 | 16.3 down to 14.3 |
| List (awards): mark, text, pitch | none | as bullets | 41.4, 55.7, 11.9 | same |
| Labelled skills: gap between | none | 13.4 | 15.4 | 15.4 down to 13.4 |
| Last baseline used | 806 | up to 812 | 813.6 | same |

## Choices

- **Two-page text is 9.5 pt, not the reference's 9 pt.** The product floor for this template is 9.5. It is one value, `body` in the `twoPage` entry, with the pitch that goes with it.
- Section gaps in the one-page reference are uneven. The template uses one even value between its smallest and largest.
- 21 pt between employers on one page is tighter than that reference shows there. It is the smallest gap the reference has before any new block.
- The rules of the two-page reference were drawn by hand and are not level. The template's are.
- Justified lines may narrow their spaces by up to a quarter to keep one more word, as Word does. Without this, 11 of 128 lines break elsewhere.

## Fitting

1. The widest spacing, then ten steps to the tightest.
2. One page only: 9.25 pt, then 9 pt. Never less.
3. If it is still too long, the least relevant lines and entries are listed for the person to leave out. Export refuses until it fits. Nothing is cut without being shown.
