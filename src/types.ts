// Shared vocabulary between the AI story generator (scripts/) and the video renderer (src/).
// Gemini is only allowed to pick from these lists, so the renderer never receives an unknown value.

export const BACKGROUNDS = [
  "bedroom", "office", "street", "kitchen", "classroom", "lab",
  "space", "night_city", "market", "park", "vault",
  "grad_navy", "grad_purple", "grad_tan", "grad_teal", "grad_green", "grad_pink",
] as const;
export const EMOTIONS = [
  "happy", "sad", "angry", "shocked", "thinking",
  "laughing", "scared", "smug", "confused", "excited",
] as const;
export const ACTIONS = [
  "idle", "wave", "point", "facepalm", "jump", "shrug", "walk", "celebrate",
  "run", "sit", "reach", "hold", "inspect", "duck", "stumble", "dance", "think", "listen",
] as const;
export const SHOTS = ["wide", "medium", "close", "insert", "action", "two_shot"] as const;
export type Shot = (typeof SHOTS)[number];
export const CAMERAS = [
  "zoom_in", "zoom_out", "pan_left", "pan_right", "push_face", "shake", "tilt", "static",
] as const;
export const TRANSITIONS = [
  "slide_left", "slide_right", "wipe", "iris", "zoom", "flash", "fade", "whip",
] as const;
export const PROPS = [
  "money", "bulb", "brain", "rocket", "clock", "phone", "heart", "question", "exclaim",
  "key", "magnifier", "book", "flask", "star", "laptop", "pizza", "ghost", "trophy",
  "cup", "door", "box", "bag", "apple", "coin", "envelope", "water", "ball", "battery",
] as const;
export const SFX = [
  "pop", "whoosh", "ding", "boing", "thud", "sparkle", "scratch", "fail", "sting", "tick",
] as const;
export const MUSIC_MOODS = ["funny", "mystery", "inspire", "science", "chill"] as const;
export const TINTS = ["none", "warm", "cool", "dark", "golden", "green"] as const;
export const HAIR_STYLES = ["short", "long", "bun", "curly", "bald", "spiky", "cap"] as const;
export const OUTFITS = ["shirt", "kurta", "dress", "hoodie"] as const;
export const ACCESSORIES = ["none", "glasses", "tie", "mustache", "bindi", "headband"] as const;
export const SLOTS = ["left", "center", "right"] as const;
export const VOICE_KINDS = ["narrator", "male", "female", "child", "elder"] as const;

export type Background = (typeof BACKGROUNDS)[number];
export type Emotion = (typeof EMOTIONS)[number];
export type Action = (typeof ACTIONS)[number];
export type CameraMove = (typeof CAMERAS)[number];
export type TransitionKind = (typeof TRANSITIONS)[number];
export type PropIcon = (typeof PROPS)[number];
export type SfxName = (typeof SFX)[number];
export type MusicMood = (typeof MUSIC_MOODS)[number];
export type Tint = (typeof TINTS)[number];
export type HairStyle = (typeof HAIR_STYLES)[number];
export type Outfit = (typeof OUTFITS)[number];
export type Accessory = (typeof ACCESSORIES)[number];
export type Slot = (typeof SLOTS)[number];
export type VoiceKind = (typeof VOICE_KINDS)[number];

export interface CharacterDef {
  id: string;
  name: string;
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  shirt: string;
  pants: string;
  outfit: Outfit;
  accessory: Accessory;
  voice: VoiceKind;
}

export interface SceneCharacter {
  id: string;
  slot: Slot;
  emotion: Emotion;
  action: Action;
  speaking: boolean;
  nextAction?: Action;
  actionWord?: number;
  nextEmotion?: Emotion;
  heldProp?: PropIcon;
}

export interface ScenePropCue {
  icon: PropIcon;
  wordIndex: number;
  slot: Slot;
}

export interface SceneSfxCue {
  name: SfxName;
  wordIndex: number;
}

export interface Word {
  hi: string; // Devanagari, sent to ElevenLabs
  rom: string; // Roman Hindi (Hinglish), retained for internal timing
}

export interface Scene {
  bg: Background;
  shot?: Shot;
  visual?: string;
  tint: Tint;
  camera: CameraMove;
  transition: TransitionKind;
  speaker: string; // "narrator" or a character id
  tag: string; // optional ElevenLabs v3 audio tag such as "excited" (without brackets)
  words: Word[];
  characters: SceneCharacter[];
  props: ScenePropCue[];
  sfx: SceneSfxCue[];
}

export interface Story {
  title: string;
  topicKey: string;
  topicSummary: string;
  category: string;
  hookText: string;
  hookSmall: string;
  badgeText: string;
  ctaText: string;
  musicMood: MusicMood;
  characters: CharacterDef[];
  scenes: Scene[];
  youtubeTitle: string;
  description: string;
  hashtags: string[];
  factNote: string;
}

// ---------- Timed data handed to Remotion ----------

export interface TimedWord {
  rom: string;
  start: number; // seconds
  end: number;
}

export interface TimedScene extends Omit<Scene, "words"> {
  startSec: number;
  endSec: number;
  words: TimedWord[];
}

export interface SfxPlacement {
  name: SfxName;
  atSec: number;
  volume: number;
}

export type VideoProps = {
  title: string;
  hookText: string;
  hookSmall: string;
  badgeText: string;
  handle: string;
  ctaText: string;
  characters: CharacterDef[];
  scenes: TimedScene[];
  durationInFrames: number;
  fps: number;
  voiceFile: string; // path relative to the public dir
  musicFile: string;
  sfx: SfxPlacement[];
  speechIntervals: Array<[number, number]>;
};
