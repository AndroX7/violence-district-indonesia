/** Shape of the data produced by scripts/build-assets.mjs. */

export interface Social {
  platform: 'tiktok' | 'youtube';
  label: string;
  handle: string;
  /** Short purpose shown next to the handle, e.g. "Tournaments". */
  note: string;
  url: string;
}

export interface Site {
  title: string;
  tagline: string;
  intro: string;
  cta: string;
  discord: string;
  socials: Social[];
  logo: string | null;
}

export interface Winner {
  id: string;
  label: string;
  /** 1–3 = podium, 4 = MVP Killer */
  rank: number;
  image: string;
}

export interface Team {
  id: string;
  name: string;
  logo: string | null;
  members: string[];
}

export interface TournamentEvent {
  id: string;
  name: string;
  subtitle: string;
  status: 'complete' | 'tba';
  winners: Winner[];
  participants: Team[];
}

export type TipRole = 'killer' | 'survivor' | 'general' | 'mechanics';

export interface TipSection {
  role: TipRole;
  title: string;
  items: string[];
}

export interface SkillVariant {
  id: string;
  name: string;
  icon: string | null;
  title: string;
  text: string;
}

export interface Skill {
  id: string;
  name: string;
  icon: string | null;
  text: string;
  meta: { cooldown?: string };
  variants: SkillVariant[];
}

export interface Perk {
  id: string;
  name: string;
  icon: string | null;
  text: string;
  quote: string;
}

export interface Killer {
  id: string;
  name: string;
  icon: string | null;
  description: string[];
  skills: Skill[];
  perks: Perk[];
  tips: TipSection[];
}

export interface Item {
  id: string;
  name: string;
  icon: string | null;
  accent: string | null;
  description: string[];
  quote: string;
  tips: TipSection[];
}

export interface CheckerShot {
  id: string;
  /** Walkthrough stage label, e.g. "Scanning". */
  step: string;
  title: string;
  caption: string;
  image: string;
}

export interface Checker {
  version: string;
  download: string;
  contact: { username: string; url: string };
  shots: CheckerShot[];
}

export interface SiteData {
  site: Site;
  tournament: { logo: string | null; history: TournamentEvent[] };
  killers: Killer[];
  items: Item[];
  checker: Checker;
  /** Intrinsic [width, height] of every generated image, keyed by public path. */
  sizes: Record<string, [number, number]>;
}
