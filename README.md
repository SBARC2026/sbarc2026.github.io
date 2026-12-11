# SBARC Project Portal

The live portal is published by GitHub Pages from the `docs/` folder of `main`: **https://sbarc2026.github.io/**

- Open it, type the project name **SBARC** and the portal password.
- All dashboard figures inside `docs/index.html` are encrypted. Without the password the file only shows the entrance page.

## How it stays up to date
Every morning a scheduled task in Claude:
1. reads the latest **Executive Summary** and **Earned Value Progress Control** dashboards,
2. rebuilds `docs/` with `builder/build.py`,
3. commits here only if the figures changed. GitHub Pages then republishes automatically.

To change the figures, update the dashboards in Claude as usual. The site follows the next morning (or ask Claude to run the update now).

`builder/UPDATE.md` holds the exact steps the scheduled task follows.

## MEP Ceiling Tracker (`docs/mep-ceiling/`)
Daily ceiling-close status per villa (HVAC · Arkan, Plumbing · Oriental, Electrical · Oriental): **https://sbarc2026.github.io/mep-ceiling/**

- Installable app (Install app button on Android / Chrome / Edge; Share → Add to Home Screen on iPhone). Works offline and sends saved updates when back online.
- Sign-in uses the same SBARC access key and team list as the Site Tracker (`config/users.json` in the private `SBARC2026/sbarc-site-data` repository): managers can add/remove villas, engineers update statuses.
- Data is written to `sbarc-site-data` under `mep-ceiling/state.json` and `mep-ceiling/log.json`. Nothing readable is stored in this public repository.
- It is a static folder: the daily build does not touch it. The portal's worker (`builder/templates/sw.js.tpl`) skips `/mep-ceiling/` so the two apps don't cache each other's pages.
