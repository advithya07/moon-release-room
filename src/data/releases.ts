import type { AccentId, AccentPreset, ReleaseItem, ReviewPin } from "../types/release";

export const ACCENT_PRESETS: Record<AccentId, AccentPreset> = {
  terracotta: {
    id: "terracotta",
    label: "Terracotta Sun",
    hex: "#D6370E",
    hoverHex: "#B82D09",
    softBg: "#F9E7E1",
  },
  amber: {
    id: "amber",
    label: "Honey Amber",
    hex: "#C77815",
    hoverHex: "#A6620F",
    softBg: "#FBF0DC",
  },
  sage: {
    id: "sage",
    label: "Matcha Sage",
    hex: "#4D6B53",
    hoverHex: "#3D5642",
    softBg: "#E6EFE7",
  },
  berry: {
    id: "berry",
    label: "Warm Berry",
    hex: "#8A3B52",
    hoverHex: "#702E42",
    softBg: "#F6E6EB",
  },
};

export const DEFAULT_RELEASES: ReleaseItem[] = [
  {
    id: "komorebi-signal",
    slug: "komorebi-signal",
    catalogNo: "TMD-004",
    title: "Komorebi Signal",
    italicWord: "Komorebi",
    subtitle: "An afternoon tape found by an open studio window",
    kind: "Short Film + OST",
    releaseDate: "2026-12-18",
    runtimeLabel: "02:48",
    aspectLabel: "24 FPS · 16:9",
    coverUrl: "/covers/komorebi-signal.jpg",
    logline:
      "A two-minute animated short about a sound designer tuning an old cassette deck as late-afternoon sunlight moves across her desk. Scored with warm Rhodes chords, soft tape flutter, and field-recorded leaves.",
    accentId: "terracotta",
    audio: {
      durationSec: 168,
      bpm: 84,
      musicalKey: "F#m9",
      chords: [
        [185.0, 220.0, 277.18, 329.63],
        [146.83, 220.0, 277.18, 329.63],
        [164.81, 246.94, 311.13, 369.99],
        [138.59, 207.65, 246.94, 329.63],
      ],
      melody: [554.37, 493.88, 440.0, 369.99, 440.0, 493.88, 659.25, 554.37],
    },
    stems: [
      { id: "chords", label: "Warm Rhodes", detail: "Sun-filtered electric piano chords" },
      { id: "melody", label: "Tape Bell Lead", detail: "Soft felt-hammer motif" },
      { id: "texture", label: "Room & Beat", detail: "Vinyl warmth + 84 BPM brush groove" },
    ],
    cues: [
      {
        timeSec: 0,
        label: "00:00 · Scene 01",
        text: "Afternoon light breaks across the wooden desk while the tape reels settle into speed.",
      },
      {
        timeSec: 22,
        label: "00:22 · Scene 02",
        text: "Maple shadows cross the window frame as the Rhodes pad opens up the chord progression.",
      },
      {
        timeSec: 54,
        label: "00:54 · Scene 03",
        text: "Close-up on the ceramic cup steam and tape counter; lead bell melody enters softly.",
      },
      {
        timeSec: 96,
        label: "01:36 · Scene 04",
        text: "Golden hour street view pans wide while brushed percussion locks into the groove.",
      },
      {
        timeSec: 135,
        label: "02:15 · Outro",
        text: "Cassette click stops on cue; room tone lingers for three seconds before titles.",
      },
    ],
    credits: [
      { role: "Direction & Storyboard", name: "The Moon Devs Studio" },
      { role: "Original Score & Stems", name: "Aarav Sen" },
      { role: "AI Visual Pipeline", name: "Meera Nair" },
      { role: "Foley & Tape Master", name: "Advithya" },
    ],
    provenance: [
      {
        layer: "Keyframes & Lighting",
        models: "Flux Dev + ControlNet Depth",
        direction: "Consistent sunlit desk camera lock, warm cream highlights, maple leaf gobo shadows.",
        humanEdit: "Hand-painted dust motes and corrected cassette label geometry in post.",
      },
      {
        layer: "Motion & Interpolation",
        models: "Kling 1.6 + RIFE 24fps",
        direction: "Slow 12-second rack focus from teacup steam to distant town rooftops.",
        humanEdit: "Trimmed 6 frames on scene 02 cut so motion lands right on bar 9.",
      },
      {
        layer: "Soundtrack & Foley",
        models: "Suno Stem Draft + Ableton Live",
        direction: "84 BPM F# minor analog tape sketch, re-tracked with clean electric piano voicings.",
        humanEdit: "Re-recorded room noise and automated low-pass filter sweep at 01:36.",
      },
    ],
    links: {
      youtube: "https://www.youtube.com/@themoondevs",
    },
  },
  {
    id: "paper-lanterns",
    slug: "paper-lanterns",
    catalogNo: "TMD-003",
    title: "Paper Lanterns at 4AM",
    italicWord: "Lanterns",
    subtitle: "Warm bakery lights after a quiet rain",
    kind: "Music Single",
    releaseDate: "2026-11-29",
    runtimeLabel: "03:12",
    aspectLabel: "94 BPM · D MAJ",
    coverUrl: "/covers/paper-lanterns.jpg",
    logline:
      "A cozy instrumental single written for late-night creative sprints. Built around warm acoustic piano voicings, amber rain ambience, and gentle pocket drums.",
    accentId: "amber",
    audio: {
      durationSec: 192,
      bpm: 94,
      musicalKey: "Dmaj9",
      chords: [
        [146.83, 220.0, 277.18, 329.63],
        [196.0, 246.94, 293.66, 369.99],
        [164.81, 246.94, 293.66, 369.99],
        [220.0, 277.18, 329.63, 392.0],
      ],
      melody: [587.33, 659.25, 739.99, 587.33, 554.37, 493.88, 440.0, 587.33],
    },
    stems: [
      { id: "chords", label: "Bakery Piano", detail: "Soft-felt upright chords" },
      { id: "melody", label: "Amber Plucked Lead", detail: "Warm acoustic guitar harmonics" },
      { id: "texture", label: "Rain & Pocket Kick", detail: "Cobblestone rain + 94 BPM groove" },
    ],
    cues: [
      {
        timeSec: 0,
        label: "00:00 · Intro",
        text: "Distant rain settles on stone while the paper lanterns warm up along the alley.",
      },
      {
        timeSec: 36,
        label: "00:36 · Verse A",
        text: "Felt upright piano enters with open Dmaj9 voicings.",
      },
      {
        timeSec: 78,
        label: "01:18 · Hook",
        text: "Harmonic guitar motif lifts above the pocket groove.",
      },
      {
        timeSec: 132,
        label: "02:12 · Bridge",
        text: "Drums drop out for eight bars; only rain ambience and piano echo remain.",
      },
    ],
    credits: [
      { role: "Composition & Mix", name: "The Moon Devs Audio" },
      { role: "Cover Art Direction", name: "Rohan Kulkarni" },
      { role: "Master & Loop Design", name: "Advithya" },
    ],
    provenance: [
      {
        layer: "Cover Painting",
        models: "Midjourney v6.1 + Photoshop Overpaint",
        direction: "Warm cream dusk sky, glowing lantern warmth reflected on wet cobblestones.",
        humanEdit: "Adjusted bakery window warmth and removed stray sign lettering manually.",
      },
      {
        layer: "Audio Mastering",
        models: "Udio Idea Seed + Logic Pro Stem Split",
        direction: "Cozy 94 BPM nocturnal lo-fi chord bed without harsh high frequencies.",
        humanEdit: "Replaced drum transients with human-played brush samples and warm tape saturation.",
      },
    ],
    links: {
      youtube: "https://www.youtube.com/@themoondevs",
    },
  },
  {
    id: "glass-harbor",
    slug: "glass-harbor",
    catalogNo: "TMD-002",
    title: "Episode 03: Glass Harbor",
    italicWord: "Harbor",
    subtitle: "Coastal platform teaser for our spring animated series",
    kind: "Episodic Teaser",
    releaseDate: "2026-11-08",
    runtimeLabel: "01:54",
    aspectLabel: "24 FPS · 2.39:1",
    coverUrl: "/covers/glass-harbor.jpg",
    logline:
      "Teaser sequence for Episode 03 of Glass Harbor. A commuter misses the 5:10 coastal train and stays to watch amber light settle across the bay.",
    accentId: "sage",
    audio: {
      durationSec: 114,
      bpm: 78,
      musicalKey: "Cmaj7",
      chords: [
        [130.81, 196.0, 246.94, 293.66],
        [174.61, 220.0, 261.63, 329.63],
        [164.81, 246.94, 293.66, 392.0],
        [146.83, 220.0, 261.63, 329.63],
      ],
      melody: [523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 493.88],
    },
    stems: [
      { id: "chords", label: "Harbor Strings", detail: "Warm analog pad & cello swell" },
      { id: "melody", label: "Platform Chimes", detail: "Breezy celesta lead" },
      { id: "texture", label: "Sea Breeze & Rail", detail: "Coastal wind + soft pulse" },
    ],
    cues: [
      {
        timeSec: 0,
        label: "00:00 · Cold Open",
        text: "Harbor bell rings once as the last train pulls past the terracotta shelter.",
      },
      {
        timeSec: 28,
        label: "00:28 · Reveal",
        text: "Camera tilts over tall grass toward the calm amber-lit bay.",
      },
      {
        timeSec: 68,
        label: "01:08 · Title Card",
        text: "Full harmonic swell lands on the Episode 03 title lockup.",
      },
    ],
    credits: [
      { role: "Series Creator", name: "The Moon Devs" },
      { role: "Cinematography & Color", name: "Ananya Verma" },
      { role: "Teaser Score", name: "Aarav Sen" },
    ],
    provenance: [
      {
        layer: "Environment Lock",
        models: "Flux + Custom Coastal Palette LoRA",
        direction: "Terracotta platform roof, cream clouds, low late-afternoon sun glare.",
        humanEdit: "Color-graded water highlights and composited subtle wind movement in grass.",
      },
      {
        layer: "Dialogue & Soundstage",
        models: "ElevenLabs Foley + Reaper Mix",
        direction: "Gentle coastal wind bed and authentic station announcement reverb.",
        humanEdit: "Balanced mid-range clarity so chimes sit cleanly under voiceover.",
      },
    ],
    links: {
      youtube: "https://www.youtube.com/@themoondevs",
    },
  },
];

export const DEFAULT_REVIEW_PINS: ReviewPin[] = [
  {
    id: "pin-1",
    releaseId: "komorebi-signal",
    timestampSec: 24,
    category: "Visuals",
    author: "Meera",
    note: "Maple leaf shadow across the cassette lid feels great here. Let us hold 12 extra frames before cutting.",
    status: "Open",
    createdAt: "2026-12-16T14:20:00Z",
  },
  {
    id: "pin-2",
    releaseId: "komorebi-signal",
    timestampSec: 56,
    category: "Audio Mix",
    author: "Aarav",
    note: "Tucked the Rhodes down -2 dB under the bell entrance so the ceramic cup foley breathes.",
    status: "Resolved",
    createdAt: "2026-12-16T16:05:00Z",
  },
  {
    id: "pin-3",
    releaseId: "komorebi-signal",
    timestampSec: 98,
    category: "AI Artifact",
    author: "Advithya",
    note: "Tiny flicker on far rooftop window edge in frames 2350-2356; paint-fix queued before final master.",
    status: "Open",
    createdAt: "2026-12-17T04:40:00Z",
  },
  {
    id: "pin-4",
    releaseId: "paper-lanterns",
    timestampSec: 78,
    category: "Audio Mix",
    author: "Aarav",
    note: "Harmonic pluck sits nicely in the pocket now. Ready for Spotify master export.",
    status: "Resolved",
    createdAt: "2026-12-15T18:10:00Z",
  },
];
