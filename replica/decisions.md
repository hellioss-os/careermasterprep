# Decisions: what we take from the references

User: a final-year student applying for consulting roles in Indonesia and Singapore.
Sources: A Sonara, B LinkedIn Jobs, C CaseCoach, D Stimuler; ids refer to `references/<name>/recon.md`. "own" means from the PRD.

| pattern | source | decision | reason for our user |
| --- | --- | --- | --- |
| Check parsed CV facts before anything uses them | A-S01 | keep | Tailored CVs may only use confirmed facts |
| Few setup questions before first value | A-F01 | change | Add graduation date, work authorization and languages, each skippable and never inferred |
| Short queue of roles to decide on | A-S03 | change | Save or reject with a reason; the queue holds imported roles, and nothing is sent |
| Automatic sending unless the user objects | A-F02 | drop | A weak application to a small set of target firms is costly; submission stays manual |
| Hidden generated answers | A, weak point | drop | The student must be able to defend every line in an interview |
| History that lives only inside the service | A, weak point | change | Keep the exact submitted CV version, and make it downloadable |
| Fixed field order in job rows | B-S02 (guess) | keep | Many similar analyst roles must be compared quickly; chosen on our own judgment |
| List beside detail on desktop | B-S02 (guess) | change | Keep `/jobs/[id]` as a real page; stacked cards on mobile |
| Fit split into required and preferred | B-S03 | change | Add evidence from the CV and the posting to every line, with "unknown" allowed |
| Skill count as the headline of fit | B, matched skills | drop | Hides a failed graduation-year or work-permit condition |
| Eligibility gates shown before fit | own | new | Cross-border applicants can be ruled out regardless of skill |
| Filter by the employer's level label | B-S01 | change | Labels are unreliable; show the stated experience and graduation text |
| Promoted roles in the list | B, weak point | drop | Order only by deadline, fit or date added, and say which |
| Posting age taken at face value | B, weak point | change | Show source, posted date or "unknown", and date added; merge duplicates |
| Posting text lost when a role closes | B, weak point | change | Store the text at import, since interviews come weeks later |
| Named stages with an archive | B-S04 | change | Add assessment and case rounds, and allow corrections in any direction with history |
| Stage suggestions with evidence | own | new | Mail from several firms is easy to miss, but the student approves each change |
| Dated task list beside progress cards | C-S01, C-S02 | change | Order by application deadlines and interviews, not by course content |
| Score with its basis stated | C-S01 | keep | One session is weak evidence; "last 3 sessions" keeps it honest |
| Fixed scorecard with session examples | C-S07 | change | Each point must link to a transcript turn |
| Accept a sound structure unlike the model answer | C, pattern | keep | Rewards reasoning instead of memorised frameworks |
| Cases as documents with solutions | C-S04 | change | Reveal exhibits and data by turn, so practising alone is realistic |
| Peer booking and partner ratings | C-S05 | drop | Needs a community; outside the first release |
| Weak skill leads to a short drill | C-F03 | change | First release links to one retry of that step; a drill library comes later |
| Course and video library | C | drop | Outside the PRD; practice on real applications comes first |
| Speak, see the fix, say it again | D-F01 | keep | Quickest way to improve a behavioral answer in a second language |
| One plain sentence beside each score | D-S04 | keep | A number alone does not say what to do next |
| Improved version of the user's words | D-S05 | change | Rewrite structure and clarity only; mark missing facts as a question, never invent them |
| Accent or native-likeness score | D | drop | Clarity matters for the interview; accent grading would be unfair and unproven |
| Fillers and pace | D, pattern | change | Shown apart from the rubric, only when a recording exists |
| Preset level and roadmap | D-S06 | drop | Practice comes from the next application and past weak points |
| Text as an equal way to answer | own | new | Shared rooms, weak connections and denied microphones are normal for students |
| Clear label on demo output | own | new | The first release has no live AI; sample feedback must not pass for assessment |

These decisions follow the user's PRD and have not been separately approved by the user.
