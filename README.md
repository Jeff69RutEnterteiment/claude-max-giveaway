# Claude Creator Challenge

Static GitHub Pages frontend for a proposed app/game contest.

## Included
- Project submission form UI: display name, email, project name/type, demo or repository URL, description, optional media link.
- Leaderboard reads approved entries from leaderboard.json.
- No fake participants or scores are shown.

## Critical: submissions are not live
GitHub Pages is static hosting. The current form is a frontend preview and does not transmit or store submissions. Do not advertise it as accepting entries until a secure backend is connected and tested.

Production backend requirements:
- HTTPS endpoint, input validation/sanitization, URL checks, rate limiting and anti-bot protection.
- Email verification and duplicate-entry prevention.
- Keep entrant emails private; never publish them on the leaderboard.
- Authenticated moderation/admin, score-change audit log, data deletion/retention process.
- Publish only approved public display name, project title/type, public project link and score.

## Leaderboard
Edit leaderboard.json only after review. Only projects with status "approved" are displayed. Suggested fields: name, creator, category, score, status.

## Suggested rubric (100 points)
Originality 25; functionality 25; design/usability 20; technical ambition 15; overall quality 15.

Before launch publish organizer details, official rules, privacy notice, eligibility, exact closing time/time zone, judging/tie-break process, winner notification and prize delivery. Three 12-month Claude Max prizes and worldwide eligibility are proposals only; verify availability and legal eligibility in every target country. Clearly state independence from Anthropic.
