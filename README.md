# Clover — Weeknight Meals (live site)

This repository hosts the **live, deployed** Clover app — the family meal
planner at [stacynkbear.github.io](https://stacynkbear.github.io). Plan
dinners, keep track of the pantry, and build a grocery list inside a weekly
budget.

> **The readable source code lives in a separate private repository:**
> [`stacynkbear/clover-app`](https://github.com/stacynkbear/clover-app).
> This repo only contains the built files that GitHub Pages serves.

## What's here

| Path | What it is |
| --- | --- |
| `index.html` | The app (single-page). All screens live inside it. |
| `assets/` | The compiled JavaScript + CSS (hashed filenames). |
| `recipe-photos/` | The 91 local recipe photos. |
| `fonts/` | Fraunces + Outfit web fonts. |
| `icons/` | PWA icons. |
| `manifest.webmanifest` | Makes the app installable as a phone app. |
| `sw.js` + `precache.json` | Offline support (the app shell is cached). |
| `404.html` | Falls back to the app for any unknown route. |
| `bills/` | **A separate app** — the bills planner. Self-contained; not part of Clover. |

## How to make a change

1. Edit the source in the private repo [`stacynkbear/clover-app`](https://github.com/stacynkbear/clover-app).
2. Build it: `npm install && npm run build`.
3. Copy the contents of `dist/` into this repo's root (keep `bills/` and
   `.nojekyll`), regenerate `precache.json`, and commit.

Your meal data is stored on each device (in the browser), so deploying a new
version never touches anyone's plans, pantry, or favorites. Use
**Settings → Export backup / Import backup** to move data between your phone
and computer.

## Notes

- The original app was published as a compiled build with no source. This
  version was rebuilt from the ground up as readable, maintainable source
  (see the private repo), with all 194 recipes, pricing, and planner logic
  preserved.
- `bills/` is untouched by Clover deploys.