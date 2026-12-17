export type ReleaseKind = "Short Film + OST" | "Music Single" | "Episodic Teaser";

export const MAX_TITLE_LENGTH = 36;

export type AccentId = "terracotta" | "amber" | "sage" | "berry";

export interface AccentPreset {
  id: AccentId;
  label: string;
  hex: string;
  hoverHex: string;
  softBg: string;
}

export interface CreditItem {
  role: string;
  name: string;
}

export interface ProvenanceStep {
  layer: string;
  models: string;
  direction: string;
  humanEdit: string;
}

export interface TimelineCue {
  timeSec: number;
  label: string;
  text: string;
}

export interface StemTrack {
  id: "chords" | "melody" | "texture";
  label: string;
  detail: string;
}

export interface AudioProfile {
  durationSec: number;
  bpm: number;
  musicalKey: string;
  /** Chord progression frequencies in Hz for the built-in Web Audio engine. */
  chords: number[][];
  /** Melody pattern frequencies in Hz played over the chords. */
  melody: number[];
  /** Optional external audio file URL (MP3/WAV/OGG). */
  audioUrl?: string;
  /** IndexedDB key when a local audio file is stored offline in this browser. */
  localAudioKey?: string;
}

export interface ReleaseLinks {
  youtube?: string;
  spotify?: string;
  appleMusic?: string;
  soundCloud?: string;
  discord?: string;
}

export interface ReleaseItem {
  id: string;
  slug: string;
  catalogNo: string;
  title: string;
  italicWord?: string;
  subtitle: string;
  kind: ReleaseKind;
  releaseDate: string;
  runtimeLabel: string;
  aspectLabel: string;
  coverUrl: string;
  youtubeUrl?: string;
  /** Direct or uploaded short film video URL (MP4/WebM/MOV). */
  videoUrl?: string;
  /** IndexedDB key when a local video file is stored offline in this browser. */
  localVideoKey?: string;
  logline: string;
  accentId: AccentId;
  audio: AudioProfile;
  stems: StemTrack[];
  cues: TimelineCue[];
  credits: CreditItem[];
  provenance: ProvenanceStep[];
  links: ReleaseLinks;
}

export type ReviewCategory = "Visuals" | "Audio Mix" | "Pacing" | "AI Artifact" | "Copy";

export interface ReviewPin {
  id: string;
  releaseId: string;
  timestampSec: number;
  category: ReviewCategory;
  author: string;
  note: string;
  status: "Open" | "Resolved";
  createdAt: string;
}

export type StudioMode = "premiere" | "review";
