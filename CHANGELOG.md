# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Deterministic life simulator (`tools/simulate.js`) that runs the real engine
  from `out/core` over the seven-day scenario `sim/scenarios/week.json`, minute
  by minute, and checks eight behaviour invariants (meter ranges, auto-sleep,
  manual sleep, auto-wake, calm sleep, sleep recovery, mood only from petting).
- Generated reports: `report.json`, `report.md` and a self-contained
  `index.html` dashboard with CSS/SVG charts, sleep bands and an event strip.
- Independent report verification (`tools/verify-report.js`) that re-reads the
  artifact and checks its completeness and consistency.
- Two separate GitHub Actions workflows: **Quality CI**
  (`01-quality.yml` — types, unit tests, extension-host smoke test, VSIX
  packaging, repository hygiene, mandatory documents) and **Project CI**
  (`02-project.yml` — simulation, report verification, artifact upload and
  GitHub Pages deployment).
- Repository hygiene (`tools/repo-hygiene.js`), mandatory document checks
  (`tools/check-docs.js`) and a run summary helper (`tools/ci-summary.js`).
- `AI_MODELS.md` and `SUBMISSION.md` for the AI Engineering Lab 2026 assignment,
  plus README sections describing the task, architecture and both CI processes.

### Changed

- README now documents the simulation scenario, the two CI workflows and the
  new development commands.
- `reports/` is generated on demand and ignored by Git, so no report data is
  committed.

## [0.1.0] — 2026-11-30

### Added

- Pixel-art pet in the activity bar sidebar, plus an optional editor panel.
- Feeding from typed code, successful VS Code tasks and terminal builds detected
  through shell integration.
- Satiety, energy and happiness meters with gradual decay; the pet never dies,
  it only gets sad and recovers after a nap.
- Automatic sleep below 30% energy and automatic wake above 80%. Manual sleep
  is only allowed below 50% energy, while the wake button always works. Typing,
  builds, feeding and petting no longer wake a sleeping pet. Sleep restores
  energy but never satiety or mood.
- Mood decays over time and can only be lifted by petting; sad pets ask for
  pets and look sadder. Satiety drains faster at higher levels.
- XP, levels, titles, 19 achievements, daily streaks and lifelong statistics.
- Treats earned from code and builds, plus manual feeding and petting.
- Status bar item with mood, name and satiety.
- Webview built with plain HTML/CSS/JS and an SVG sprite sheet; only CSS
  keyframe animations, with reduced-motion, hidden-view and sleeping pauses.
- Two playable characters sharing the same rules: the mint **Mochi** and the
  polar **Penguin**, each with its own 24-frame SVG sprite sheet, phrases and
  icy scene palette. The character can be switched from the command palette,
  the view title or a webview button; the choice is stored with the pet and
  survives restarts, while the personal pet name stays the same.
- Temporary admin panel (command palette or webview gear button): set satiety,
  energy, happiness, sleep and sprite mood by hand.
- Temporary static sprite mode: CSS animation is frozen on the first frame of
  the current mood, while clicks still pet the pet. The sprite also freezes for
  ~1.2 seconds after typing code.
- Localized package metadata (English and Russian).
- Offline progress simulation capped at 12 hours, corrupt-save normalization and
  Settings Sync support through `globalState`.

[0.1.0]: https://github.com/witmop/PetTamagochi_vscode/releases/tag/v0.1.0
