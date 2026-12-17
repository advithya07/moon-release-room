---
name: "The Moon Devs · Release Room"
description: "Monochrome liquid-glass premiere stage and studio workspace over a 0.5x ambient cinema loop."
colors:
  primary: "#ffffff"
  void-canvas: "#000000"
  stage-well: "#080808"
  cover-well: "#0a0a0a"
  ink-bright: "rgba(255, 255, 255, 0.88)"
  ink-soft: "rgba(255, 255, 255, 0.72)"
  ink-muted: "rgba(255, 255, 255, 0.56)"
  hairline: "rgba(255, 255, 255, 0.14)"
  hairline-strong: "rgba(255, 255, 255, 0.34)"
  glass-tint: "rgba(0, 0, 0, 0.10)"
  glass-capsule: "rgba(0, 0, 0, 0.26)"
  glass-overlay: "rgba(8, 8, 8, 0.84)"
  glass-hover: "rgba(255, 255, 255, 0.08)"
  input-fill: "rgba(255, 255, 255, 0.05)"
  pin-resolved: "#444444"
  backdrop-scrim: "rgba(0, 0, 0, 0.68)"
typography:
  display:
    fontFamily: "\"Instrument Serif\", Georgia, serif"
    fontSize: "clamp(2.9rem, 7.2vw, 5.9rem)"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    letterSpacing: "-0.02em"
  title:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, sans-serif"
    fontSize: "1.05rem"
    fontWeight: 600
    letterSpacing: "-0.02em"
  body:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
rounded:
  thumb: "10px"
  sm: "14px"
  md: "16px"
  lg: "18px"
  popover: "20px"
  drawer: "24px"
  pill: "9999px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "24px"
  xl: "36px"
  2xl: "56px"
  section: "64px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.void-canvas}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "9px 20px"
  button-glass:
    backgroundColor: "{colors.glass-tint}"
    textColor: "{colors.ink-bright}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "8px 16px"
  button-glass-hover:
    backgroundColor: "{colors.glass-hover}"
    textColor: "{colors.primary}"
  button-glass-active:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.void-canvas}"
  button-circle-action:
    textColor: "{colors.ink-bright}"
    rounded: "{rounded.pill}"
    width: "56px"
    height: "56px"
  button-play-circle:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.void-canvas}"
    rounded: "{rounded.pill}"
    width: "46px"
    height: "46px"
  nav-pill:
    backgroundColor: "{colors.glass-tint}"
    textColor: "{colors.primary}"
    rounded: "{rounded.pill}"
    padding: "6px 6px 6px 22px"
  capsule-transport:
    backgroundColor: "{colors.glass-capsule}"
    textColor: "{colors.primary}"
    rounded: "{rounded.pill}"
    padding: "6px 6px 6px 22px"
  card-glass-panel:
    backgroundColor: "{colors.glass-tint}"
    textColor: "{colors.primary}"
    rounded: "{rounded.md}"
    padding: "22px"
  input-pill:
    backgroundColor: "{colors.input-fill}"
    textColor: "{colors.primary}"
    rounded: "{rounded.pill}"
    padding: "8px 14px"
  chip-segmented:
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.pill}"
    padding: "6px 14px"
  chip-segmented-active:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.void-canvas}"
---

# Design System: The Moon Devs · Release Room

## Overview

**Creative North Star: "Nocturnal Screening Room in Liquid Glass"**

The Release Room is a strict achromatic glass interface laid over moving cinema. Every structural surface, control pill, and studio panel stays strictly black, white, and translucent neutral so that color enters the frame exclusively through the ambient `0.5x` background video, release cover sleeves, and embedded cinema screenings.

Above the fold, the page behaves as an unobstructed premiere stage: a single floating pill navigation bar, an editorial `Instrument Serif` headline with an italic flourish, a translucent audio transport capsule, and four circular quick-action buttons. Below the `44px` bottom feather gradient, the workspace opens onto a pure black canvas (`#000000`) housing the dual audio/video stage, 3-stem mixer, frame-accurate review pins, AI provenance ledger, catalog shelf, slide-over Drop Builder, and Press Kit generator.

Warm-paper brochure cards, colored accent pills, and outer surface drop shadows are rejected in favor of blurred glass planes, vertical gradient rim borders, and soft dark text-shadow auras.

**Key Characteristics:**
- **Strict Achromatic Chrome:** Zero hue in navigation, buttons, sliders, review pins, or status pills; visual warmth belongs solely to the film loop and release artwork.
- **Liquid-Glass Rim Architecture:** Translucent surfaces rely on `backdrop-filter: blur(8px)` (and `18px` on overlays), `background-blend-mode: luminosity`, a masked `1.4px` vertical white gradient rim, and a `1px` top inset specular line rather than outer drop shadows.
- **Editorial Serif vs. Tabular Sans:** Self-hosted `Instrument Serif` (regular and italic) appears strictly on the hero display headline, paired with system sans-serif UI labels and `tabular-nums` timecodes and catalog metadata.
- **Full-Pill Control Geometry:** Primary CTAs, glass action buttons, navigation bars, transport capsules, form inputs, and playback scrubbers resolve to `9999px` pill silhouettes, while workspace panels and artwork cards hold a crisp `16px` radius.

## Colors

The palette is purely monochrome, balancing a void-black canvas against calibrated white opacities so interactive controls stay legible over both dark studio sections and bright frames in the ambient video.

### Primary
- **Pure Moonlight Ink & Solid CTA Fill** (`#ffffff`): Primary foreground text, active segmented states, solid white pill CTAs, transport play circle, selected catalog card fill, active scrubber progress fill, open review pins, and toast notifications.

### Neutral
- **Void Canvas** (`#000000`): Root page background, scrollbar track, press card preview box background, and inverted text color on solid white active pills and CTAs.
- **Stage Well** (`#080808`): Recessed backdrop behind the 16:9 cinema canvas and YouTube screening frame.
- **Cover Well** (`#0a0a0a`): Backing surface inside the square vinyl sleeve artwork card before image paint.
- **Bright Ink** (`rgba(255, 255, 255, 0.88)`): Interactive glass button labels, circular hero action icons, and secondary navigation text buttons.
- **Soft Ink** (`rgba(255, 255, 255, 0.72)`): Release loglines, stem descriptions, credit role labels, AI provenance model lists, and modal helper copy.
- **Muted Ink** (`rgba(255, 255, 255, 0.56)`): Timecode readouts, stem volume percentages, catalog counts, input placeholders, and footer attribution text.
- **Hairline Divider** (`rgba(255, 255, 255, 0.14)`): Horizontal rules separating synced cues, credit rows, AI provenance blocks, drawer headers/footers, and cinema frame borders.
- **Strong Hairline** (`rgba(255, 255, 255, 0.34)`): Strokes on form inputs, textareas, solo tags, and review status/timestamp pills.
- **Liquid Glass Tint** (`rgba(0, 0, 0, 0.10)`): Base translucent fill for the floating navbar, workspace panels, stem chips, review pin cards, and catalog cards.
- **Hero Capsule Tint** (`rgba(0, 0, 0, 0.26)`): Deeper smoked glass fill on the hero audio transport capsule and mobile release selector (`rgba(0, 0, 0, 0.28)`) to preserve text contrast over bright video highlights.
- **Overlay Glass** (`rgba(8, 8, 8, 0.84)`): Dense translucent backing for the slide-over Drop Builder drawer, Press Kit modal, shortcuts dialog, and inline timeline pin popovers.
- **Glass Hover Fill** (`rgba(255, 255, 255, 0.08)`): Subtle white veil applied on hover to glass pill buttons, small circle icon buttons, streaming link rows, and catalog cards.
- **Input Fill** (`rgba(255, 255, 255, 0.05)`): Subtle frosted interior for pill inputs, selects, and textareas.
- **Resolved Pin Fill** (`#444444`): Muted dark slate fill paired with a `#ffffff` border to distinguish resolved timeline pins from `#ffffff` open pins.
- **Modal Scrim** (`rgba(0, 0, 0, 0.68)`): Full-viewport dimmed backdrop behind drawers and `rgba(0, 0, 0, 0.72)` behind centered modals, paired with `blur(6px)`.

### Named Rules
**The Zero-Chroma Chrome Rule.** UI chrome uses exclusively `#000000`, `#ffffff`, and neutral alpha stops. Note: `ACCENT_PRESETS` in `src/data/releases.ts` (terracotta, amber, sage, berry) is legacy data retained on release records and is intentionally unused anywhere in the rendered UI chrome.

**The Inverted Selection Rule.** Active, current, and resolved selection states invert directly to a `#ffffff` fill with `#000000` ink rather than introducing a secondary highlight color.

## Typography

**Display Font:** `"Instrument Serif", Georgia, serif` (self-hosted WOFF2 regular `400` and italic `400`)
**Body Font:** `system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`
**Label/Mono Font:** System sans-serif with `font-variant-numeric: tabular-nums` for timecodes, BPM, frame counters, catalog IDs, and sliders.

**Character:** The pairing contrasts tall, quiet literary serifs on the premiere title with crisp, unornamented sans-serif controls and aligned numeric telemetry.

### Hierarchy
- **Display** (`400`, `clamp(2.9rem, 7.2vw, 5.9rem)` desktop / `clamp(2.5rem, 11vw, 3.6rem)` mobile, line-height `1`, tracking `-0.02em`): Hero premiere headline only, single-line on desktop with one optional `<em>` italic flourish word.
- **Headline** (`600`, `1.25rem` / `20px` section heads; `1.05rem`–`1.15rem` modal/drawer titles, tracking `-0.02em`): Workspace section headings (`Team Review`, `Credits & Craft`, `Listen & Watch`, `Studio Catalog`) and overlay headers.
- **Title** (`600`, `1.05rem` brand mark; `0.94rem` release card titles, tracking `-0.02em` on brand): Studio wordmark and clickable catalog entry titles.
- **Body** (`400`, `1rem` base / `0.94rem` loglines and hero subline, line-height `1.55`–`1.65`): Release summaries, synced cue descriptions (up to `58ch`–`68ch`), and review pin notes (`0.88rem`).
- **Label** (`500`–`600`, `0.72rem`–`0.875rem`, `tabular-nums` on telemetry): Navigation links (`0.875rem`), solid/glass pill buttons (`0.84rem`–`0.875rem`), metadata pills (`0.76rem`), and micro badges (`0.68rem`–`0.72rem`).

### Named Rules
**The Display-Only Serif Rule.** `Instrument Serif` is reserved exclusively for the hero `<h1>` headline; never apply it to section headings, navigation items, buttons, or cards.

**The Tabular Telemetry Rule.** Every timecode, BPM stamp, percentage readout, frame number, and pin timestamp uses `tabular-nums` so live playback counters never jitter horizontally.

## Layout

The layout splits into two spatial modes along the vertical axis: an edge-to-edge `100dvh` Experience stage at the top, followed by a centered `1120px` Operate workspace below.

- **First Viewport (`100vh` / `100dvh`):** Full-bleed `0.5x` looping video (`object-fit: cover; object-position: bottom`), top floating pill navbar (`max-width: 1080px` within `24px` outer padding), vertically centered hero block shifted upward (`translateY(-6%)` desktop, `-3%` mobile), bottom row of four `56px` glass action circles (`16px` gap, `44px` bottom padding), and a `44px` bottom black feather gradient sealing the seam into the workspace.
- **Studio Workspace:** Centered `1120px` container (`64px 24px 80px` padding, `56px` vertical section gap) with three asymmetric grids:
  - **Release Stage & Stem Mixer:** `minmax(250px, 0.82fr) minmax(320px, 1.32fr)` (`36px` gap) pairing the square sleeve + vinyl disc column against the dual audio/cinema glass panel.
  - **Credits & Links:** `1.2fr 0.95fr` (`24px` gap) splitting Credits & AI Provenance on the left and Listen & Watch links on the right.
  - **Catalog & Review Grids:** Responsive `repeat(auto-fill, minmax(260px, 1fr))` (`14px` gap) for Studio Catalog cards and `minmax(280px, 1fr)` (`12px` gap) for review pin cards.
- **Responsive Breakpoints:**
  - `max-width: 920px`: Hides inline desktop nav links; collapses stage, lower credits/links, press-preview, review form, and 3-column stem mixer to single-column stacks.
  - `max-width: 760px`: Moves the desktop release selector out of the top pill into a centered mobile release bar underneath; allows hero headline and subline to wrap cleanly; scales workspace padding to `40px 16px 56px` (`40px` section gap) and shrinks the sleeve frame to `min(260px, 100%)`.

## Elevation & Depth

This system uses **no outer surface drop shadows**. Depth is conveyed through optical backdrop blur, vertical gradient rim borders, subtle top-edge specular highlights, and dark text-shadow halos over moving footage.

- **Liquid-Glass Rim Layer:** Surfaces mask a `1.4px` pseudo-element border using `mask-composite: exclude` with a vertical white gradient (`0.45` at top/bottom edges fading to `0` at center, or `0.16` on circular buttons and `0.40` / `0.04` on overlays), paired with `inset 0 1px 1px rgba(255, 255, 255, 0.1)`.
- **Backdrop Blur Tiers:** Standard panels and pills blur at `8px` (`background-blend-mode: luminosity`), modal/drawer scrims blur at `6px`, and floating overlays/drawers blur at `18px`.
- **Text Contrast Auras:** Hero headline (`0 0 72px rgba(0, 0, 0, 0.72), 0 4px 28px rgba(0, 0, 0, 0.56)`), hero subline (`0 0 34px rgba(0, 0, 0, 0.78), 0 2px 14px rgba(0, 0, 0, 0.68)`), and capsule/HUD text (`0 1px 10px rgba(0, 0, 0, 0.72)`) float cleanly above bright video frames without dark rectangular backing boxes.

### Named Rules
**The Zero-Drop-Shadow Rule.** Never add `box-shadow` elevation halos under cards, pills, or modals; rely on `backdrop-filter` blur, masked `1.4px` gradient rims, and `inset 0 1px 1px` edge highlights.

**The Video Halo Rule.** Floating typography directly over the `0.5x` video must carry multi-layered soft black `text-shadow` auras so white glyphs hold contrast without dimming the background video.

## Shapes

The form language pairs continuous full-pill interaction geometry (`9999px`) with disciplined rounded-rectangle containers (`10px`–`24px`) so actionable controls feel fluid while media frames remain grounded.

- **Full Pills (`9999px`):** Navigation bar, transport capsule, all buttons, circular quick-action triggers, inputs, selects, segmented tabs, cue/metadata/review pills, scrubber track, and toast notifications.
- **Containers & Cards (`16px`):** Primary glass workspace panels, cover sleeve frame, review pin cards, catalog cards, centered modals, and press-kit image preview boxes.
- **Nested Tiles & Media (`10px`–`14px`):** `14px` radius for the 16:9 cinema viewport, 3-stem mixer chips, and AI provenance items; `10px` radius for `52×52` catalog shelf thumbnails.
- **Inputs & Popovers (`18px`–`24px`):** `18px` on multi-line textareas and collapsible builder accordions; `20px` on inline timeline pin popovers; `24px 0 0 24px` on the right-hand slide-over Drop Builder drawer.
- **Vinyl Sleeve Silhouette:** Square `1:1` cover card (`z-index: 2`) overlaps a concentric radial-gradient vinyl disc (`86%` size, `right: -11%`) that slides out `16px` and spins (`14s linear infinite`) during playback.

## Components

Controls combine tactile pill proportions with quiet glass restraint; active selection always snaps cleanly to solid white on black.

### Buttons
- **Shape:** Full pill (`9999px`) for text buttons and fixed circles (`56px`, `46px`, `36px`, `28px`) for icon-only triggers.
- **Primary:** Solid `#ffffff` fill with `#000000` ink (`9px 20px` padding, `0.875rem` weight `500`), scaling to `1.03` on hover (`0.28s cubic-bezier(0.16, 1, 0.3, 1)`). Transport play circle uses `46px × 46px` `#ffffff` scaling to `1.05` on hover. Disabled state drops to `0.55` opacity.
- **Hover / Focus:** Glass buttons brighten via `rgba(255, 255, 255, 0.08)` background veil and `#ffffff` ink; keyboard focus renders a `2px solid rgba(255, 255, 255, 0.9)` ring with `2px` offset.
- **Glass & Circle Variants:** Secondary actions use `rgba(0, 0, 0, 0.10)` liquid glass (`8px 16px` padding) with masked `1.4px` gradient rims, inverting to `#ffffff` / `#000000` when active. Hero bottom actions use `56px × 56px` liquid-glass circles (with a `18px` solid white numeric badge offset `-2px` at top-right when open review pins exist).

### Chips
- **Style:** Segmented control strips wrap pill buttons (`6px 14px` padding) inside a `3px`-padded liquid-glass pill track; cue pills, solo tags, and review status pills use `1px solid` hairline or strong-hairline borders with transparent fill.
- **State:** Active segmented tabs, active cues, soloed stems, and resolved review status chips switch to `#ffffff` fill, `#ffffff` border, and `#000000` text.

### Cards / Containers
- **Corner Style:** `16px` radius on workspace panels, pin cards, and catalog cards; `14px` on nested stem chips and provenance cards.
- **Background:** `rgba(0, 0, 0, 0.10)` liquid glass at rest; `rgba(8, 8, 8, 0.84)` for inline pin popovers, drawers, and modals.
- **Shadow Strategy:** Zero outer drop shadows; `inset 0 1px 1px rgba(255, 255, 255, 0.1)` plus `1.4px` masked gradient rim.
- **Border:** No native border on liquid-glass surfaces (rim rendered by the masked pseudo-element); `1px solid rgba(255, 255, 255, 0.14)` on the cinema frame and `rgba(255, 255, 255, 0.16)` on the cover sleeve card.
- **Internal Padding:** `22px` on primary panels (`16px` below `760px`), `14px 16px` on pin cards, `12px 14px` on stem chips and catalog cards.

### Inputs / Fields
- **Style:** `1px solid rgba(255, 255, 255, 0.34)` stroke, `rgba(255, 255, 255, 0.05)` fill, `9999px` radius (`8px 14px` padding) for single-line text/number/url inputs and selects; `18px` radius (`10px 14px` padding) for vertical-resizable textareas.
- **Focus:** Border shifts crisply to `#ffffff` (note: native outline is suppressed on focused form inputs in favor of the solid white border transition, while global `:focus-visible` maintains the `2px` white ring for non-input controls).
- **Range Slider:** Stem faders use native `<input type="range">` (`4px` height) with `accent-color: #ffffff`.

### Navigation
- **Style & States:** Centered floating liquid-glass pill (`max-width: 1080px`, `6px 6px 6px 22px` padding) containing the inline SVG orbital brand mark + `The Moon Devs` wordmark, three `0.875rem` section/mode links (`Premiere`, `Team Review` with optional pill count badge, `Catalog`) at `rgba(255, 255, 255, 0.8)` brightening to `#ffffff` when active, a translucent release `<select>` pill (`rgba(255, 255, 255, 0.08)`), `Drop Builder` text button, and solid white `Press Kit` pill CTA. Below `760px`, the release selector moves below the navbar into a dedicated centered liquid-glass pill.

### Signature Components
- **Hero Transport Capsule:** `576px` max-width smoked glass pill (`rgba(0, 0, 0, 0.26)`) housing a live 18-bar `96×24` canvas frequency waveform (passing bars `#ffffff` at `0.96` alpha, upcoming bars at `0.36` alpha), release kind label, tabular timecode + musical key, and the solid white `Play Stems` / `Pause Stems` pill CTA.
- **Timeline Scrubber & Review Pins:** `6px` translucent track (`rgba(255, 255, 255, 0.16)`) with solid `#ffffff` progress fill and `13px` interactive pin dots (`2px solid #000000` outer ring; `#ffffff` fill for Open, `#444444` with `#ffffff` border for Resolved, scaling `1.3x` when selected).

## Do's and Don'ts

### Do:
- **Do** enforce strict monochrome chrome (`#000000`, `#ffffff`, and translucent neutral whites) so all color emanates solely from the `0.5x` ambient video, cover art, and cinema playback.
- **Do** use `Instrument Serif` (regular and italic `400`) exclusively on the hero `<h1>` headline, and keep all UI labels, controls, and `tabular-nums` timecodes in the clean sans-serif stack.
- **Do** apply the masked `1.4px` gradient rim (`::before`), `inset 0 1px 1px rgba(255, 255, 255, 0.1)` highlight, and `backdrop-filter: blur(8px)` (`18px` for overlays) on liquid-glass surfaces instead of outer drop shadows.
- **Do** preserve `prefers-reduced-motion: reduce` fallbacks (`0.01ms` animation/transition duration and `scroll-behavior: auto`) across all motion states.

### Don't:
- **Don't** surface or wire legacy `ACCENT_PRESETS` (`terracotta`, `amber`, `sage`, `berry`) from `src/data/releases.ts` into UI chrome, buttons, badges, or focus rings.
- **Don't** add outer `box-shadow` drop shadows to glass cards, floating bars, or modal overlays, or wrap hero headline text in opaque dark boxes instead of soft multi-layered `text-shadow` auras.
- **Don't** apply `Instrument Serif` to section headings, navigation links, stem chips, or form controls.
- **Don't** break the `9999px` pill silhouette on buttons, inputs, and transport capsules or add sharp `0px` rectangular corners to workspace panels (`16px` radius).
