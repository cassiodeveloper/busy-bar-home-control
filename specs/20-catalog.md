# 20 — Catalog and contest

How the app gets into the [BUSY Apps Catalog](https://github.com/busy-app/busy-apps-catalog) and what the BUSY Bar Apps Hackathon asks.

Sources: the catalog's `CONTRIBUTING.md` and `TERMS.md`, the [official rules](https://busy.app/pages/terms-of-js-apps-contest). Re-read them before submitting: they can change.

## Dates (contest)

| When (UTC) | What |
|---|---|
| until 2026-12-07 23:59 | Entry period. The version judged is the one in the PR at the end |
| 2026-12-10 | The app must be **approved and published** to win |
| 2026-12-11 | Winners announced |

## How the catalog builds and checks an app

- Source in a **public GitHub repo**, pinned by a full 40-character `commit_sha`, with a `LICENSE` and a committed lockfile.
- Built by the catalog with `npm ci` (no install scripts) then `busy-cli build`, **offline, without secrets**: anything the build needs is in git.
- Automated checks, an AI review of code, texts and images, then a human moderator.
- Each `.js` file ≤ 250 KiB, archive ≤ 100 MB.

## Submission checklist

| Item | State |
|---|---|
| Public repo `jforatier/busy-bar-home-control` | done, CI passing |
| `LICENSE` (MIT) | done |
| `package-lock.json` committed | done |
| Manifest `id`, `name`, `version`, `api_version` | done, id `net.foratier.home-control` |
| Icons 8×8 front, 11×11 back | done (the house) |
| Builds from a clean copy with `npm ci --ignore-scripts` + `busy-cli build` | done (1.1.0: 255 files, same as the local build) |
| Tested on the latest firmware (real bar, 1.6.2) and on 1.4.1 (the emulator), API 27.15.0; the emulator's `check` | done for 1.1.0: the demo sequence on the bar (firmware 1.6.2), and the demo home on the emulator's 1.4.1 (Home, the doorbell, the leak: the status light's field accepted); the emulator's `check` (rules of 2026-11-12) passes 51 of 66 and only refuses `controls`, which its rules predate (the catalog's current schema accepts it), and the new screenshot until it is committed |
| Screenshots 72×16 (9) + back 160×80 (2), from the demo home only | done: `screenshots/`, rebuilt by `scripts/shots.py`; Home's glance first (`front-1` the living house, then the weather and the sun's path), then a room, the dimmer, an alert, the question, a notification, a sensor (`front-9`) |
| `catalog.json` + `CATALOG.md` (texts); `description` and `changelog` in the catalog's Markdown (bold, italic, lists, links, H1-H2 only: no inline code) | done |
| `controls` (the app page's "How to use" cards: `start`, `encoder`, `ok`, `back`, 2-120 characters of plain English each, written inline in the manifest) | done in `catalog.json` (1.1.0), taken from spec 01's Navigation; copied into the manifest's `controls:` block |
| `CHANGELOG.md` `[1.0.0]` with Highlights, version in the manifest | done for `[1.1.0]`; tag, then GitHub release with the package |
| Fork of the catalog adding only `applications/net.foratier.home-control/manifest.yml` | done: [pull request #242](https://github.com/busy-app/busy-apps-catalog/pull/242), 1.0.0; update [pull request #464](https://github.com/busy-app/busy-apps-catalog/pull/464), 1.1.0 (every automated check passes) |

## Contest specifics

- One category per app: **`smart-home`**.
- Criteria, unweighted: usefulness, originality, code quality, UX and ease of use, aesthetics. Judges are BUSY staff; likes and views don't count.
- The jury may not run Home Assistant: the app must show its value without one.
- Entering grants the organiser a broad non-exclusive licence on the app and its materials for the catalog and marketing; the code stays MIT.
- Rule 4.4a (the entry is the author's own work): outside pull requests are merged only after the results ([CONTRIBUTING.md](../CONTRIBUTING.md)).
