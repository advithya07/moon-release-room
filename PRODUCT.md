# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- Primary users: The Moon Devs studio team (directors, AI visual artists, composers, editors) preparing and reviewing short films and music drops.
- Secondary users: Listeners, festival programmers, press writers, and community members visiting a premiere release page.

## Product Purpose

A reusable premiere and studio release room for The Moon Devs (an AI-first anime short film and music studio). Every release combines a public premiere experience (cinema screening, interactive multi-stem audio player, credits, and streaming links) with internal studio tools (frame-accurate team review pins, AI pipeline provenance disclosure, 1-click Press Kit `.zip` generation, and a live Drop Builder).

## Positioning

Unlike a static link-in-bio page or single YouTube embed, every release page is also a working studio workspace: teammates can solo/mix stems in real time, pin feedback to exact seconds, inspect how AI tools and human edits combined, build new releases live, and export ready-to-post press assets directly in the browser.

## Operating Context

- Zero-backend, 100% client-side static web app using `localStorage` and URL hash encoding (`#drop=...`, `#review=...`) for shareable releases and review sessions.
- Preloaded with 3 studio releases: *Komorebi Signal* (`TMD-004`), *Paper Lanterns at 4AM* (`TMD-003`), and *Episode 03: Glass Harbor* (`TMD-002`).
- Supports YouTube `oEmbed` / `noembed` metadata auto-fill, Web Audio API stem synthesis fallback when no external audio file is set, and client-side canvas + `jszip` press kit packaging.

## Capabilities and Constraints

- Hero + scrollable release page: full-viewport first screen for the premiere hero stage, with interactive stems, Team Review, Credits & AI Provenance, Listen & Watch links, and Studio Catalog below.
- Keyboard shortcuts: `Space` (play/pause), `J`/`L` (seek -/+5s), `R` (toggle Team Review), `N` (pin note at current time), `B` (toggle Drop Builder), `Escape` (close overlays).
- Never copy literal reference brand text, labels, or waitlist copy from visual inspiration; all product copy belongs to The Moon Devs and the active release.

## Brand Commitments

- Brand: The Moon Devs.
- Pinned visual direction from user (`pasted-text.txt`): dark monochrome (`#000000` canvas, `#ffffff` foreground, zero accent hue — color comes from the background video/visuals), `Instrument Serif` (regular and italic) on the main headline only with clean sans-serif UI, `.liquid-glass` and `.liquid-glass-circle` containers (`backdrop-filter: blur(8px)` + masked 1.4px gradient rim borders + inset `1px` highlight, no outer surface drop shadows), fully rounded (`rounded-full`) controls/pills/inputs, and soft dark text-shadow auras over a 0.5x looping background video in the hero.

## Evidence on Hand

- Local cover artworks in `public/covers/`: `komorebi-signal.jpg`, `paper-lanterns.jpg`, `glass-harbor.jpg`.
- Real Web Audio stem engine (`src/audio/stemEngine.ts`), canvas press kit exporter (`src/utils/pressKit.ts`), and URL share serializer (`src/utils/shareState.ts`).

## Product Principles

- Lead with the work immediately in the first viewport; keep studio chrome calm and recessed until needed.
- Keep every studio feature genuinely interactive without requiring logins, servers, or external keys.
- Maintain crisp readability over moving video using multi-layered soft dark text auras and liquid-glass surfaces.
