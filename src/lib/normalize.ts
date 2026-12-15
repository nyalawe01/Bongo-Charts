export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80);
}

export function normalizeArtistName(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\bofficial\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const VIDEO_NOISE_PATTERNS = [
  /\((?:official\s*)?(?:music\s*)?video[^)]*\)/gi,
  /\[(?:official\s*)?(?:music\s*)?video[^\]]*\]/gi,
  /\((?:official\s*)?(?:lyric|lyrics|letra)\s*(?:video)?[^)]*\)/gi,
  /\[(?:official\s*)?(?:lyric|lyrics|letra)\s*(?:video)?[^\]]*\]/gi,
  /\((?:official\s*)?audio[^)]*\)/gi,
  /\[(?:official\s*)?audio[^\]]*\]/gi,
  /\((?:official\s*)?visualizer[^)]*\)/gi,
  /\[(?:official\s*)?visualizer[^\]]*\]/gi,
  /\((?:feat\.?|ft\.?|featuring)\s+[^)]+\)/gi,
  /\[(?:feat\.?|ft\.?|featuring)\s+[^\]]+\]/gi,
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
  // Extract feat from title too, e.g. "Wewe (feat. Diamond Platnumz)"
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
  // Standard Kworb & YouTube format: "Artist - Title"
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
  // UTC day: 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat
  const day = d.getUTCDay();
  // Distance forward to Thursday (4):
  // Fri(5)->+6, Sat(6)->+5, Sun(0)->+4, Mon(1)->+3, Tue(2)->+2, Wed(3)->+1, Thu(4)->0
  const daysUntilThursday = (4 - day + 7) % 7;
  const thursday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + daysUntilThursday));
  return thursday.toISOString().slice(0, 10);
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
