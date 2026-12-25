import { parse } from 'yaml';
import { z } from 'astro/zod';
import raw from '../data/lounges.yaml?raw';
import { AIRPORTS } from '../data/airports';

export interface LoungeAccess {
  /** Name of a file in src/assets/logos, or a two-letter airline code. Empty for plain words. */
  logo: string;
  /** What the logo stands for, for screen readers: "oneworld", "American Express", an airline. */
  brand: string;
  word: string;
  /** Colour of the word: see .tone-… in RouteMap.astro. */
  tone: string;
}

export interface AirportLounge {
  name: string;
  terminal?: string;
  access: LoungeAccess[];
}

const loungeSchema = z.object({
  airport: z.string().transform((s) => s.toUpperCase()).refine((c) => c in AIRPORTS, 'unknown airport code'),
  name: z.string(),
  terminal: z.coerce.string().optional(),
  access: z.array(z.string()).default([]),
});

const TONES: Record<string, string> = {
  first: 'first',
  business: 'business',
  'premium economy': 'premium',
  economy: 'economy',
  emerald: 'emerald',
  sapphire: 'sapphire',
  ruby: 'ruby',
  gold: 'gold',
  'elite plus': 'sapphire',
  platinum: 'platinum',
};
const BRANDS: [RegExp, string, string][] = [
  [/^oneworld\s+/i, 'ONEWORLD', 'oneworld'],
  [/^star alliance\s+/i, 'STAR', 'Star Alliance'],
  [/^skyteam\s+/i, 'SKYTEAM', 'SkyTeam'],
  [/^amex\s+/i, 'AMEX', 'American Express'],
];
// Memberships shown as a logo with their own name as the word.
const PASSES: [RegExp, string, string][] = [[/^dragonpass$/i, 'DRAGONPASS', 'DragonPass']];

/** "CX First", "oneworld Emerald" or "Amex Platinum" → a logo and a coloured word. */
export function parseAccess(text: string, airlines: Map<string, string> = new Map()): LoungeAccess {
  const s = text.trim();
  const make = (logo: string, brand: string, word: string) => ({
    logo,
    brand,
    word,
    tone: TONES[word.toLowerCase()] ?? 'plain',
  });
  for (const [pattern, logo, brand] of BRANDS) {
    if (pattern.test(s)) return make(logo, brand, s.replace(pattern, ''));
  }
  for (const [pattern, logo, brand] of PASSES) {
    if (pattern.test(s)) return { logo, brand, word: brand, tone: 'plain' };
  }
  const airline = s.match(/^([A-Z0-9]{2})\s+(.+)$/);
  if (airline) return make(airline[1], airlines.get(airline[1]) ?? airline[1], airline[2]);
  return make('', '', s);
}

/** Lounges visited, by airport code. `flown` is every airport in the flight log. */
export function getLounges(flown: string[], airlines?: Map<string, string>): Record<string, AirportLounge[]> {
  const list = parse(raw) ?? [];
  if (!Array.isArray(list)) throw new Error('src/data/lounges.yaml should be a list of lounges.');
  const byAirport: Record<string, AirportLounge[]> = {};
  list.forEach((entry, i) => {
    const result = loungeSchema.safeParse(entry);
    if (!result.success) {
      throw new Error(`Lounge #${i + 1} in src/data/lounges.yaml has a problem: ${result.error.issues.map((x) => `${x.path.join('.')}: ${x.message}`).join('; ')}`);
    }
    const { airport, name, terminal, access } = result.data;
    if (!flown.includes(airport)) {
      throw new Error(`Lounge #${i + 1} (${name}) is at ${airport}, which isn't in the flight log, so it has no dot on the globe.`);
    }
    (byAirport[airport] ??= []).push({ name, terminal, access: access.map((a) => parseAccess(a, airlines)) });
  });
  return byAirport;
}
