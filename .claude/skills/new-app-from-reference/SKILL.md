---
name: new-app-from-reference
description: 'Use when the user wants to build a new app of their own from zero and has one or more existing apps, sites or screenshots as a reference for the UI, UX or how the system works. Triggers: "build my app, I like how X looks", "new app inspired by X", "use X as a reference", "combine X and Y into my own app", "start from scratch with this reference", or resuming such a project. For a straight clone of one app, use replica-recon instead.'
---

# New app from a reference

**The reference is evidence. The brief is the target.** The replica skills build
a copy of an original. This skill runs them for a product that is the user's own,
and changes the places where "copy the original" gives the wrong answer.

It needs the replica pack (`/replica-recon` and the rest). If those skills are
not available, say so before starting; do not improvise replacements.

## Start here, every session

1. If `replica/handoff.md` exists, read it, then `replica/brief.md`, and carry on
   from the next step it names. Do not start over.
2. If not, start at stage 1.
3. End every working turn by rewriting `replica/handoff.md`: stage, what is done,
   next step, open questions, traps. Write it for someone with no memory of this chat.

## Stages

| # | stage | how | done when |
| --- | --- | --- | --- |
| 1 | Brief | ask the user, write `replica/brief.md` | **user approves it** |
| 2 | Study | `/replica-recon` per reference + `measure.cjs` | `replica/references/<name>/` filled |
| 3 | Gaps | `/replica-entrepreneur` steps 1 to 4, on the references | `replica/fixes.md` |
| 4 | Decide | below | **user approves the decision table** |
| 5 | Plan | `/replica-architect` | **user approves stack and schema** |
| 6 | Identity | `/replica-brand` steps 1 to 5 | name, palette, voice are the user's |
| 7 | Design | `/replica-design` | tokens pass `contrast.py` |
| 8 | Build | `/replica-build` shell and core flow, `/replica-backend`, then the other screens | one screen at a time through the check loop |
| 9 | Verify | `/replica-test`, then `parity.py` | no open S1 or S2, every must-have done |
| 10 | Release | sweep, `/replica-launch`, `/replica-deploy` | **user says go** |

Invoke each skill and follow it, with the changes below. Stop at each approval.
Small app or one-weekend scope: stage 3 may be skipped if the user agrees.

## What changes from the replica skills

These win wherever a replica skill says otherwise.

| replica skill says | for a new app |
| --- | --- |
| `replica/recon.md` describes the original | It describes **the user's app**. Studies of references go in `replica/references/<name>/recon.md`, with their screenshots beside them. Write the main `recon.md` in stage 4. |
| S01, F01 are the original's screens and flows | They are the new app's. Prefix reference ones: `A-S01`, `B-F02`. |
| `original` in `features.csv` means "the original has it" | It means "in the brief". Set `yes` on **every** row, including new ideas and rows from `fixes.md`. `parity.py` leaves `no` rows out, so an unbuilt feature of the user's own would still score 100. |
| Measure from screenshots by eye | Measure public web pages with `measure.cjs`; use the eye only for native apps and images. |
| Brand after the build | Brand before design, so the reference's look never enters the code. |
| `imgdiff.py` against the original | Skip it, unless the brief says to keep a screen's layout. |
| "Parity" | Completeness against the brief. Say "complete", not "alike". |

## Stage 1: brief

Ask only what the user has not already said, in one message. Write:

```
# Brief: <working name>
For:            who, and the situation they are in
Job:            the one thing it does for them
Core loop:      open -> do -> result
References:     A <name, link>: take <UI | UX | system | feature>, because ...
                B ...
Not wanted:     what to leave behind from each reference
Own ideas:      what no reference has
Limits:         platform, languages, budget, deadline, accounts already held
Finished means: 3 to 5 things a user can do, each one checkable
```

## Stage 2: study

Clean room, as in replica-recon: what a visitor or the account's owner can see.
No source, bundles, private APIs or saved assets. For each public page that matters:

```bash
node <this skill>/scripts/measure.cjs measure https://example.com --out replica/references/A/home
```

It opens that one page at 1440, 768 and 390 px and writes screenshots plus
`measure.json`: colours, type sizes, spacing, radii, items per row, and which
menus and tabs exist. Add `--states` to open and photograph them. Name pages one
by one; never loop it over a site.

Label every claim about how a reference works:

- **seen**: on screen, in its docs, or measured. Give the source.
- **worked out**: follows from things seen. Say which.
- **guess**: judgment. Never becomes schema without the user's yes.

Not finding something only covers where you looked. Unanswered questions that
would change the build go in the handoff's open questions, not into a guess.

## Stage 4: decide

`features.csv` gets two extra columns, `source` and `decision` (`parity.py`
ignores extra columns):

```csv
feature,area,priority,original,clone,notes,source,decision
Timed mock interview,practice,must,yes,no,,own,new
Progress streak,home,should,yes,no,"weekly, not daily",A,change
Question bank by role,practice,must,yes,no,,B,keep
Public leaderboard,social,could,yes,skip,"brief: private by default",A,drop
```

`keep` the behaviour, `change` it (notes say how), `drop` it (`clone` = `skip`,
notes say why), or `new`. Every `keep` needs a reason tied to the brief's job;
"the reference has it" is not one.

Then write `replica/recon.md` from replica-recon's template for **the user's app**:
its screens, flows, components and data model. Show the user the table and the
screen list, and what was dropped.

## Stage 8: the check loop, per screen

```bash
node <this skill>/scripts/measure.cjs measure http://localhost:3000/practice --out replica/checks/S03
node <this skill>/scripts/measure.cjs check replica/checks/S03/measure.json --tokens replica/design/tokens.json
```

`check` exits 1 on sideways scrolling, colours, type sizes or spacing that are not in
the tokens, unnamed controls, and images without alt text. Then look at the three
screenshots yourself and walk the flow; the script cannot see ugly or confusing.

Fix and re-check, at most 3 rounds per screen. Still failing after 3: log it in
`replica/build-log.md`, tell the user, move on. Set `clone` to `yes` only after
the check passes and the flow has been used.

## Common mistakes

| mistake | instead |
| --- | --- |
| Building what the reference has because it has it | Build what the brief needs |
| Reporting 100 from `parity.py` with own features on `original=no` | Set them to `yes`, run it again |
| Copying the reference's colours "for now" | Placeholder neutrals until stage 6 |
| Two references blended screen by screen | One owner per pattern: nav from A, practice flow from B |
| Claiming a screen works because it built | Run the check, use the flow, then say so |

Study method and three-width checks draw on Craft Anything (MIT OR Apache-2.0,
github.com/storytold/craft-anything); no code from it is included. The replica
skills are by Jake Schincariol (MIT).
