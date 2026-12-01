# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
