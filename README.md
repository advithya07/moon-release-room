# Moon Release Room

A nocturnal monochrome liquid-glass release room and studio workflow built for **The Moon Devs** (AI-first anime short film and music studio).

One codebase serves as both a public premiere screening room and an interactive studio workspace: visitors experience the full-bleed `0.5x` ambient film loop with live audio stems right away, while floating multi-edge liquid-glass panels slide in for cinema screening, frame-accurate team review, AI provenance, and catalog switching.

## Features

1. **Full-Viewport Liquid-Glass Premiere Hero**
   - Full-bleed `0.5x` looping video backdrop with an `Instrument Serif` headline (typewriter reveal when switching drops), live Web Audio waveform transport capsule, and quick-access circle controls.
2. **Multi-Edge Floating Studio Panels (`Cinema`, `Review`, `Credits`, `Catalog`)**
   - Each workspace panel slides smoothly from its own screen edge (left, top, right, bottom) with interruptible CSS transitions; multiple panels can stay open simultaneously, stack on focus, and dismiss cleanly when clicking empty background or pressing `Escape`.
3. **Interactive Stem Player & Screening Room (`Listen + Stems` / `Cinema Screen`)**
   - Supports YouTube trailer embeds as well as a built-in Web Audio API multi-stem synthesizer (`Warm Rhodes`, `Tape Bell Lead`, `Room & Beat`, etc.) with per-stem mute, solo, volume faders, draggable timeline scrubber, and a synced 24fps Storyboard canvas.
4. **Frame-Accurate Team Review**
   - Click the timeline or press `N` to drop timestamped review pins (`Visuals`, `Audio Mix`, `Pacing`, `AI Artifact`, `Copy`), toggle `Open` / `Resolved`, export a Markdown fix list (`.md` or clipboard), or share a review session URL.
5. **AI Pipeline Provenance & Streaming Links (`Credits & Craft` / `Listen & Watch`)**
   - Expandable AI stack breakdown showing models, direction notes, and human post-production edits alongside 1-click credit attribution, smart links, and iframe embed snippets.
6. **1-Click Browser Press Kit (`.zip`)**
   - Renders a square cover (`1080x1080`), `16:9` YouTube thumbnail (`1280x720`), and `9:16` vertical story card (`1080x1920`) on HTML5 Canvas and packages them with a press sheet, HTML embed snippet, and JSON config right in the browser.
7. **Live Drop Builder (`Drop Builder` or `?mode=builder`)**
   - Paste a YouTube URL to auto-fill title, channel, and thumbnail via oEmbed, upload local artwork, edit credits and scene cues with live page preview, export JSON, or copy a shareable release link with zero backend required.

## Run Locally

Requires Node.js 18+.

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

## Keyboard Shortcuts

- `Space`: Play or pause audio stems
- `J` / `L`: Rewind or forward 5 seconds
- `R`: Toggle Team Review panel and review mode
- `N`: Pin a review note at the current timestamp
- `B`: Open or close Drop Builder
- `?`: Show or hide Studio Shortcuts
- `Esc`: Close the topmost modal, drawer, popover, or open panels
