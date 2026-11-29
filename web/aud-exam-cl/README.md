# CL · CPA AUD Mock Exam

A Prometric-style CPA **Auditing & Attestation (AUD)** practice exam: zero dependencies, drop-in for any site.
Every screen carries the **CL** badge ("Created with Claude (Anthropic)"), and every item has a CL-prefixed ID (e.g. `CL-E6-M04`, `CL-E6-T2`).

## Release 1: Hard Exam (AICPA-style)
- 78 MCQs (blueprint split 16 / 22 / 26 / 14 across Areas I–IV) and 7 TBS with exhibits
- TBS topics: attribute sampling, MUS design and evaluation, COSO principles and deficiency indicators, journal-entry data analytics, AP data analytics (duplicates, three-way match, split purchases), AU-C 265 communications, and an auditor's report document review
- The questions are original. They follow the style and difficulty of AICPA released questions but do not reproduce them.

## Modes
| Mode | What it does |
|---|---|
| **Study mode** (default) | **Check answer** gives instant right/wrong, then **Try again** or **Show answer** with an explanation for every option. TBS: check per task, retry incorrect cells, or show answers. Scored on first attempt. |
| **Exam simulation** | Real-exam conditions: 4:00:00, 5 testlets, locked once submitted, optional 15-min break after Testlet 3 (clock pauses). |
| **Pacing Coach** | Exam conditions plus a live ahead/behind bar per testlet and a nudge after 2:30 on one MCQ. |
| **Timed drills** | Any single testlet against its time budget (MCQ 50 min, TBS 40/55/40 min). |

Every attempt ends with a score report (estimated scaled score, pass/fail at 75, area breakdown), a **time-management report**, and a full answer key with explanations.

> The scaled score is an estimate. The AICPA uses IRT scoring, so 65% weighted raw is mapped to 75 (`AUDExam.config.rawAtPass`).

## Files
```
index.html            demo / release page (loads hard exam only)
dist/index.html       single-file build (everything inlined), easiest to deploy
aud-exam.js / .css    engine + scoped styles (.aud-root)
data/hard_*.js        Hard exam (release 1)
data/exam1a..exam5b   Exams 1–5 (standby; Exam 5 TBS not written yet)
react/AUDExam.jsx     React wrapper
tools/validate.js     node tools/validate.js   → structure / key checks
tools/keycheck.py     confirms every TBS key grades as correct
```

## Embed
```html
<link rel="stylesheet" href="/aud/aud-exam.css">
<div id="aud" style="height:100vh"></div>
<script src="/aud/data/hard_a.js"></script><script src="/aud/data/hard_b.js"></script><script src="/aud/data/hard_c.js"></script>
<script src="/aud/aud-exam.js"></script>
<script>AUDExam.mount(document.getElementById('aud'), { defaultMode: 'study' });</script>
```
To add more exams later, include their data files (e.g. `data/exam1a.js`, `exam1b.js`, `exam1c.js`) before `aud-exam.js`.

Progress is saved in the browser (localStorage), so a refresh resumes the attempt.

## Evaluation sheet & profiles (added Nov 29, 2026)
- **Detailed evaluation sheet** on every score report: accuracy by ~30 topics (weakest first), why points were lost (slow & wrong / fast & wrong / slow but right / blanks / flagged), pacing per testlet, simulation cell-by-cell results, every missed question with the rule to remember, and a generated action plan.
- **Download / Print full report (PDF)**.
- **Automatic email on submit.** When an exam (or drill) is submitted, the full evaluation sheet (HTML plus a plain-text summary) is POSTed to the `aud-mailer` Worker (`AUDExam.config.mailerUrl`, or the `mailerUrl` mount option). The score report shows the delivery status and has a **Send email again** button.
- **Mailer Worker** (`mailer/worker.js`): Cloudflare Email Sending binding `EMAIL`, sends from `reports@notify.amandeeparora.com` only to a fixed recipient list stored in the Worker (never in the page), accepts requests only from the exam's origins, and caps payload size. The recipients must be verified destination addresses in Email Routing.
- **Per-person profiles** ("Who is taking the exam?"): separate sessions, attempt history and evaluations per person on the same browser. An attempt made before profiles existed is claimed by the first profile created.
- Topics are derived from each item's `ref` (and, for simulations, the title). Set `topic` on an item to override.

## Answer audit & "doesn't match Becker" flag (Nov 29, 2026)
- Every MCQ and simulation cell in the Hard exam (6) and the Risk & Evidence exam (7) was re-checked against the cited AICPA standard (AU-C, AT-C, AR-C, Code of Professional Conduct, SQMS), PCAOB/SEC rules where the question says *issuer*, and current rules (SAS 142/143/145/146, SQMS 1, SSARS 25). Every number in the simulations was recomputed. Fixes: lawyer-update wording (AU-C 501), two citation corrections, one vendor rename for clarity.
- **Flag: "Answer doesn't match Becker / AICPA?"** appears under every question in Study mode and in the score-report answer key. The candidate's note is stored with the attempt and listed in the evaluation sheet and email by item ID, for re-checking against the standard.
- **Cross-checked against the candidate's Becker AUD textbooks** (A1, A3, A4, A5, A6) on: MUS/PPS, attribute sampling, control risk at maximum, going-concern section, dual dating, lawyer letters, AU-C 265 communications, estimates (closest point of range), independence (unsolicited interests, loans, partner rotation), and GAGAS coverage. Changes to match Becker's method and scope: the MUS simulation now uses interval = tolerable misstatement ÷ reliability factor with zero expected misstatement, and gives the allowance for sampling risk instead of requiring the incremental-allowance computation; MCQ on MUS disadvantages now uses Becker's point (zero/negative/understated balances); a GAGAS nonaudit-services question (not covered by Becker) was replaced with SEC audit committee preapproval; attribute sampling names both "risk of overreliance" and "risk of assessing control risk too low". No Becker text or questions are copied.
- Build the single-file page with `python3 tools/build_dist.py` (sources + `tools/site-shell.css`).

