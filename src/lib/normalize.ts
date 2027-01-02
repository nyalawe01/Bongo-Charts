export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80);
}

export function artistProfileSlug(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

const ARTIST_ALIASES: Record<string, string> = {
  "barnaba classic": "barnaba",
  mwanafa: "mwana fa",
  "platform tz": "platform",
  "mczo morfan big": "mczo morfan",
  "mczo morfani": "mczo morfan",
  "chege chigunda": "chege",
  "stamina shorwebwenzi": "stamina",
  "stamina tz": "stamina",
  babalevo: "baba levo",
  "g nako": "gnako",
  "g nako warawara": "gnako",
  "mr blue": "mr blue byser",
  "mr blue tz": "mr blue byser",
  "young killer": "young killer msodoki",
  "msodoki young killer": "young killer msodoki",
  "toxic fuvu": "toxic",
  "msomali vitamin": "msomali",
  "msomali vitaminii": "msomali",
  "nandy the african princess": "nandy",
  mariooofficial: "marioo",
  "form seven": "formseven",
  "formseven mc": "formseven",
  "a i c neema gospel choir": "neema gospel choir",
  "aic neema gospel choir": "neema gospel choir",
  "henric mruma": "henrick mruma",
  "juma jux": "jux",
  "roma": "roma mkatoliki",
  "fid q": "fid q",
  "linex sunday mjeda": "linex",
  "inspector haroun": "inspekta haroun",
  "professor jay": "professor jay",
  "prof jay": "professor jay",
  "q chief": "q chillah",
  "q chilla": "q chillah",
  "tid": "t i d",
  "mnyama tid": "t i d",
  "jay moe": "j moe",
  "cpwaa": "c pwaa",
  "kala jeremiah": "kala jeremiah",
  "marco chali": "marco chali",
};

export function normalizeArtistName(name: string): string {
  const cleaned = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s*-\s*topic\b/g, "")
    .replace(/\bofficial\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return ARTIST_ALIASES[cleaned] ?? cleaned;
}

const VIDEO_NOISE_PATTERNS = [
  /\(\s*(?:official\s*)?(?:music\s*)?video[^)]*\)/gi,
  /\[\s*(?:official\s*)?(?:music\s*)?video[^\]]*\]/gi,
  /\(\s*(?:official\s*)?(?:lyric|lyrics|letra)\s*(?:video)?[^)]*\)/gi,
  /\[\s*(?:official\s*)?(?:lyric|lyrics|letra)\s*(?:video)?[^\]]*\]/gi,
  /\(\s*(?:official\s*)?audio[^)]*\)/gi,
  /\[\s*(?:official\s*)?audio[^\]]*\]/gi,
  /\(\s*(?:official\s*)?visualizer[^)]*\)/gi,
  /\[\s*(?:official\s*)?visualizer[^\]]*\]/gi,
  /\(\s*(?:feat\.?|ft\.?|featuring)\s+[^)]+\)/gi,
  /\[\s*(?:feat\.?|ft\.?|featuring)\s+[^\]]+\]/gi,
  /\b(?:feat\.?|ft\.?|featuring)\s+.+$/gi,
  /\|\s*official.*$/gi,
];

export function stripTitleNoise(rawTitle: string): string {
  let cleaned = rawTitle;
  for (const pattern of VIDEO_NOISE_PATTERNS) {
    cleaned = cleaned.replace(pattern, " ");
  }
  return cleaned.replace(/\s+/g, " ").trim();
}

export function normalizeTitle(title: string): string {
  const stripped = stripTitleNoise(title);
  return stripped
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const ALBUM_EDITION_PATTERNS: Array<{ tag: string; regex: RegExp }> = [
  { tag: "deluxe", regex: /\b(deluxe(?:\s+edition|\s+version)?)\b/i },
  { tag: "expanded", regex: /\b(expanded(?:\s+edition)?)\b/i },
  { tag: "remastered", regex: /\b(remaster(?:ed)?(?:\s+\d{4})?)\b/i },
  { tag: "live", regex: /\b(live(?:\s+in\s+[a-z]+|\s+at\s+[a-z]+|\s+album|\s+session)?)\b/i },
  { tag: "acoustic", regex: /\b(acoustic(?:\s+version|\s+sessions?)?)\b/i },
  { tag: "reloaded", regex: /\b(reloaded|reissue|special\s+edition|anniversary\s+edition|collector'?s\s+edition|bonus\s+track\s+version)\b/i },
  { tag: "instrumental", regex: /\b(instrumentals?)\b/i },
];

/**
 * Extracts explicit edition / re-release markers so distinct album editions
 * (e.g., Standard vs Deluxe vs Live vs Remastered) are never falsely merged.
 */
export function extractAlbumEditionTag(rawTitle: string): string | null {
  for (const { tag, regex } of ALBUM_EDITION_PATTERNS) {
    if (regex.test(rawTitle)) {
      return tag;
    }
  }
  const volMatch = rawTitle.match(/\b(?:vol(?:ume)?\.?|part|pt\.?)\s*(\d+|[ivx]+)\b/i);
  if (volMatch) {
    return `vol_${volMatch[1].toLowerCase()}`;
  }
  return null;
}

export function inferAlbumFormat(rawTitle: string, trackCount?: number | null): "EP" | "Album" {
  if (/\bep\b|-\s*ep$/i.test(rawTitle)) return "EP";
  if (typeof trackCount === "number" && trackCount >= 3 && trackCount <= 6) return "EP";
  return "Album";
}

export function cleanAlbumDisplayTitle(rawTitle: string): string {
  return stripTitleNoise(rawTitle)
    .replace(/\s*-\s*Single$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Edition-preserving normalized album key:
 * Keeps Deluxe, Live, Remastered, Acoustic, Volume numbers, and EP editions distinct.
 */
export function normalizeAlbumTitle(rawTitle: string): string {
  const edition = extractAlbumEditionTag(rawTitle);
  const isEp = /\bep\b|-\s*ep$/i.test(rawTitle);
  const base = cleanAlbumDisplayTitle(rawTitle)
    .replace(/\s*-\s*EP$/i, "")
    .replace(/\((?:deluxe|expanded|remaster(?:ed)?|special|bonus\s+track)[^)]*\)/gi, " ")
    .replace(/\[(?:deluxe|expanded|remaster(?:ed)?|special|bonus\s+track)[^\]]*\]/gi, " ")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

  const qualifiers: string[] = [];
  if (isEp) qualifiers.push("ep");
  if (edition) qualifiers.push(edition);
  return qualifiers.length > 0 ? `${base} [${qualifiers.join(":")}]` : base;
}

export interface ParsedArtistTitle {
  leadArtist: string;
  featuredArtists: string[];
  allArtists: string[];
  cleanTitle: string;
  rawArtist: string;
  rawTitle: string;
}

export function extractArtistsFromCredit(artistCredit: string, title = ""): {
  leadArtist: string;
  featuredArtists: string[];
  allArtists: string[];
} {
  const featMatches: string[] = [];
  const featRegex = /(?:\(|\[|\b)(?:feat\.?|ft\.?|featuring)\s+([^)\]]+)/gi;
  let match: RegExpExecArray | null;
  while ((match = featRegex.exec(title)) !== null) {
    featMatches.push(match[1]);
  }
  while ((match = featRegex.exec(artistCredit)) !== null) {
    featMatches.push(match[1]);
  }

  const baseCredit = artistCredit
    .replace(/(?:\(|\[|\b)(?:feat\.?|ft\.?|featuring)\s+[^)\]]+(?:\)|\])?/gi, "")
    .trim();

  const splitTokens = (str: string) =>
    str
      .split(/\s*(?:,|&|\bx\b|\bwith\b|\band\b)\s*/i)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

  const creditParts = splitTokens(baseCredit);
  const leadArtist = creditParts[0] || artistCredit.trim() || "Unknown Artist";
  const extraLead = creditParts.slice(1);
  const featParts = featMatches.flatMap(splitTokens);

  const seen = new Set<string>([normalizeArtistName(leadArtist)]);
  const featuredArtists: string[] = [];
  for (const candidate of [...extraLead, ...featParts]) {
    const norm = normalizeArtistName(candidate);
    if (norm && !seen.has(norm)) {
      seen.add(norm);
      featuredArtists.push(candidate);
    }
  }

  return {
    leadArtist,
    featuredArtists,
    allArtists: [leadArtist, ...featuredArtists],
  };
}

export function splitCombinedArtistTitle(combined: string): ParsedArtistTitle {
  const dashIdx = combined.indexOf(" - ");
  let rawArtist = "Unknown Artist";
  let rawTitle = combined.trim();
  if (dashIdx !== -1) {
    rawArtist = combined.slice(0, dashIdx).trim();
    rawTitle = combined.slice(dashIdx + 3).trim();
  }
  const { leadArtist, featuredArtists, allArtists } = extractArtistsFromCredit(rawArtist, rawTitle);
  return {
    leadArtist,
    featuredArtists,
    allArtists,
    cleanTitle: stripTitleNoise(rawTitle) || rawTitle,
    rawArtist,
    rawTitle,
  };
}

/**
 * Computes the Thursday week-ending date (YYYY-MM-DD) for a Billboard-style
 * Friday–Thursday tracking week.
 */
export function getTrackingWeekEndingThursday(dateInput: Date | string = new Date()): string {
  const d = typeof dateInput === "string" ? new Date(dateInput) : new Date(dateInput.getTime());
  const day = d.getUTCDay();
  const daysUntilThursday = (4 - day + 7) % 7;
  const thursday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + daysUntilThursday));
  return thursday.toISOString().slice(0, 10);
}

export function getWeekStartFriday(weekEndingThursday: string): string {
  const end = new Date(`${weekEndingThursday}T00:00:00Z`);
  const start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate() - 6));
  return start.toISOString().slice(0, 10);
}

export function getMonthlyPeriodKey(dateInput: Date | string = new Date()): string {
  const d = typeof dateInput === "string" ? new Date(dateInput) : new Date(dateInput.getTime());
  return d.toISOString().slice(0, 7);
}

export function getMonthBounds(monthKey: string): { start: string; end: string } {
  const [yStr, mStr] = monthKey.split("-");
  const year = parseInt(yStr, 10) || 2026;
  const monthIdx = (parseInt(mStr, 10) || 1) - 1;
  const start = new Date(Date.UTC(year, monthIdx, 1));
  const end = new Date(Date.UTC(year, monthIdx + 1, 0));
  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
  };
}

export function tokenSimilarity(a: string, b: string): number {
  const na = normalizeTitle(a);
  const nb = normalizeTitle(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) {
    const ratio = Math.min(na.length, nb.length) / Math.max(na.length, nb.length);
    return Math.max(0.84, ratio);
  }
  const setA = new Set(na.split(" ").filter(Boolean));
  const setB = new Set(nb.split(" ").filter(Boolean));
  if (!setA.size || !setB.size) return 0;
  let intersection = 0;
  for (const tok of setA) {
    if (setB.has(tok)) intersection++;
  }
  return (2 * intersection) / (setA.size + setB.size);
}
