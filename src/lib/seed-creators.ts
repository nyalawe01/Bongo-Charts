export type CreatorCategory =
  | "Music"
  | "Comedy"
  | "Media & Podcasts"
  | "Lifestyle"
  | "Entertainment"
  | "Sports"
  | "Gospel";

export interface SeedCreator {
  name: string;
  ig_username: string;
  category: CreatorCategory;
  bio_note?: string;
}

/**
 * Starter registry of well-known public Tanzanian Instagram creators.
 * Contains ONLY identity metadata (no follower/view counts).
 * All metrics are fetched exclusively from the official Meta Instagram Business Discovery API.
 */
export const SEED_CREATORS: SeedCreator[] = [
  // Music
  { name: "Diamond Platnumz", ig_username: "diamondplatnumz", category: "Music" },
  { name: "Zuchu", ig_username: "officialzuchu", category: "Music" },
  { name: "Harmonize", ig_username: "harmonize_tz", category: "Music" },
  { name: "Rayvanny", ig_username: "rayvanny", category: "Music" },
  { name: "Alikiba", ig_username: "officialalikiba", category: "Music" },
  { name: "Marioo", ig_username: "marioo_tz", category: "Music" },
  { name: "Mbosso", ig_username: "mbosso_", category: "Music" },
  { name: "Nandy", ig_username: "officialnandy", category: "Music" },
  { name: "Jux", ig_username: "juma_jux", category: "Music" },
  { name: "Jay Melody", ig_username: "jaymelodyofficial", category: "Music" },
  { name: "Ibraah", ig_username: "ibraah_tz", category: "Music" },
  { name: "D Voice", ig_username: "dvoice_tz", category: "Music" },
  { name: "Lava Lava", ig_username: "iamlavalava", category: "Music" },
  { name: "Billnass", ig_username: "billnass", category: "Music" },
  { name: "Abigail Chams", ig_username: "abigailchams", category: "Music" },
  { name: "Whozu", ig_username: "whozu_", category: "Music" },

  // Media, Entertainment & Podcasts
  { name: "Millard Ayo", ig_username: "millardayo", category: "Media & Podcasts" },
  { name: "Mwijaku", ig_username: "mwijaku", category: "Media & Podcasts" },
  { name: "Baba Levo", ig_username: "officialbabalevo", category: "Entertainment" },
  { name: "Lil Ommy", ig_username: "lilommy", category: "Media & Podcasts" },
  { name: "Dizzim Online", ig_username: "dizzimonline", category: "Media & Podcasts" },
  { name: "Wasafi Media", ig_username: "wasafitv", category: "Media & Podcasts" },
  { name: "Clouds FM", ig_username: "cloudsfmtz", category: "Media & Podcasts" },

  // Comedy & Skits
  { name: "Idris Sultan", ig_username: "idrissultan", category: "Comedy" },
  { name: "Joti", ig_username: "jotiofficial", category: "Comedy" },
  { name: "Mpoki", ig_username: "mpokicomedyofficial", category: "Comedy" },
  { name: "Ebitoke", ig_username: "ebitoke", category: "Comedy" },
  { name: "Whish", ig_username: "mkaliwenuoriginal", category: "Comedy" },
  { name: "Jaymondy", ig_username: "jaymondy_", category: "Comedy" },
  { name: "Coy Mzungu", ig_username: "coy_mzungu", category: "Comedy" },

  // Lifestyle, Fashion & Film
  { name: "Wema Sepetu", ig_username: "wemasepetu", category: "Lifestyle" },
  { name: "Hamisa Mobetto", ig_username: "hamisamobetto", category: "Lifestyle" },
  { name: "Jokate Mwegelo", ig_username: "jokatemwegelo", category: "Lifestyle" },
  { name: "Elizabeth Michael (Lulu)", ig_username: "elizabethmichaelofficial", category: "Entertainment" },
  { name: "Vanessa Mdee", ig_username: "vanessamdee", category: "Lifestyle" },
  { name: "Irene Uwoya", ig_username: "ireneuwoya8", category: "Entertainment" },
  { name: "Wolper Stylish", ig_username: "wolperstylish", category: "Lifestyle" },

  // Sports
  { name: "Mbwana Samatta", ig_username: "samagoal77", category: "Sports" },
  { name: "Simon Msuva", ig_username: "msuva27", category: "Sports" },

  // Gospel
  { name: "Christina Shusho", ig_username: "christinashusho", category: "Gospel" },
  { name: "Joel Lwaga", ig_username: "joellwaga", category: "Gospel" },
];
