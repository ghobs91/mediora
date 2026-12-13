import {
  AppSettings,
  JellyfinItem,
  TMDBKeyword,
  TMDBMovie,
  TMDBMovieDetails,
  TMDBTVDetails,
  TMDBTVShow,
} from '../types';
import { JellyfinService } from './jellyfin';
import { RadarrService } from './radarr';
import { SonarrService } from './sonarr';
import { TMDBService } from './tmdb';

export type GeniusMediaType = 'movie' | 'tv';
export type GeniusTypeFilter = 'all' | GeniusMediaType;
export type GeniusAvailability = 'available' | 'requested' | 'requestable';
export type GeniusAvailabilityFilter = 'all' | 'available' | 'requestable';

export interface GeniusFilters {
  type: GeniusTypeFilter;
  genreId: number | null;
  availability: GeniusAvailabilityFilter;
}

export interface GeniusCandidate {
  tmdbId: number;
  mediaType: GeniusMediaType;
  title: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  releaseDate: string;
  releaseYear: number | null;
  voteAverage: number;
  voteCount: number;
  popularity: number;
  genreIds: number[];
  runtime: number | null;
  seasonCount: number | null;
  tvdbId: number | null;
  /** Signals used by the deterministic scorer. Populated by detail enrichment. */
  keywordIds: number[];
  castIds: number[];
  directorIds: number[];
  /** Which TMDB list surfaced this candidate; feeds the deterministic score. */
  source: ListSource;
  matchReasons: string[];
  score: number;
  availability: GeniusAvailability;
  jellyfinItem?: JellyfinItem;
}

export interface GeniusCollection {
  id: string;
  title: string;
  subtitle: string;
  mediaType: 'movie' | 'tv' | 'mixed';
  /** Human-readable TMDB keyword queries, resolved to ids lazily. */
  keywordQueries: string[];
  genreIds: number[];
  releaseDateGte?: string;
  releaseDateLte?: string;
  minVoteCount: number;
  minVoteAverage: number;
  accent: string;
}

export interface GeniusCollectionPreview {
  collection: GeniusCollection;
  posterPaths: string[];
}

/** Rank inputs that make a seed or a collection explainable. */
export interface GeniusProfile {
  genres: number[];
  keywords: number[];
  castIds: number[];
  directorIds: number[];
  decade: number | null;
  runtime: number | null;
  seasonCount: number | null;
  voteAverage: number;
}

type ListSource = 'recommendation' | 'similar' | 'discover';

const SOURCE_WEIGHT: Record<ListSource, number> = {
  recommendation: 1,
  similar: 0.7,
  discover: 0.4,
};

const AVAILABILITY_TTL_MS = 60_000;
const COLLECTION_PREVIEW_TTL_MS = 30 * 60_000;

// The Home shelf remounts whenever the user switches tabs, so these caches live
// at module scope to keep remounts from re-firing dozens of TMDB requests.
const previewCache = new Map<
  string,
  { at: number; preview: GeniusCollectionPreview }
>();
const keywordQueriesResolved = new Map<string, number>();
const collectionKeywordCache = new Map<string, number[]>();

/** Vote floor for seed-based candidates: filters out obscure noise. */
const SEED_MIN_VOTE_COUNT = 30;
const SEED_MIN_VOTE_AVERAGE = 5;

const ENRICH_CONCURRENCY = 5;
const ENRICH_PER_TYPE = 18;
const COLLECTION_POOL_SIZE = 60;
const SEED_POOL_SIZE = 60;

/** TMDB genre ids are stable; used to label the dynamic genre pills. */
export const TMDB_GENRE_NAMES: Record<number, string> = {
  12: 'Adventure',
  14: 'Fantasy',
  16: 'Animation',
  18: 'Drama',
  27: 'Horror',
  28: 'Action',
  35: 'Comedy',
  36: 'History',
  37: 'Western',
  53: 'Thriller',
  80: 'Crime',
  99: 'Documentary',
  878: 'Sci-Fi',
  9648: 'Mystery',
  10402: 'Music',
  10749: 'Romance',
  10751: 'Family',
  10752: 'War',
  10759: 'Action & Adventure',
  10762: 'Kids',
  10763: 'News',
  10764: 'Reality',
  10765: 'Sci-Fi & Fantasy',
  10766: 'Soap',
  10767: 'Talk',
  10768: 'War & Politics',
  10770: 'TV Movie',
};

export function genreName(id: number): string {
  return TMDB_GENRE_NAMES[id] ?? `Genre ${id}`;
}

/**
 * Turns transport-level failures (missing key, revoked key) into something a
 * person can act on instead of a bare HTTP status.
 */
export function describeGeniusError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err ?? '');
  if (/401|invalid api key|rejected this api key/i.test(message)) {
    return 'TMDB rejected your API key. Update it in Settings → TMDB.';
  }
  if (/not configured|api key is not configured/i.test(message)) {
    return 'Add a TMDB API key in Settings → TMDB to use Genius Browse.';
  }
  return message || 'Could not build a Genius Browse mix right now.';
}

export const GENIUS_COLLECTIONS: GeniusCollection[] = [
  {
    id: 'clever-heists',
    title: 'Clever Heists & Capers',
    subtitle: 'Slick crews, double-crosses, and one last job.',
    mediaType: 'mixed',
    keywordQueries: ['heist', 'con artist', 'caper'],
    genreIds: [80, 53, 35],
    minVoteCount: 150,
    minVoteAverage: 6.2,
    accent: '#f5a524',
  },
  {
    id: 'slow-burn-sci-fi',
    title: 'Slow-Burn Sci-Fi',
    subtitle: 'Big ideas, quiet dread, worlds that unfold slowly.',
    mediaType: 'mixed',
    keywordQueries: ['dystopia', 'artificial intelligence', 'space'],
    genreIds: [878, 9648],
    minVoteCount: 200,
    minVoteAverage: 6.5,
    accent: '#5ac8fa',
  },
  {
    id: 'cozy-weekend',
    title: 'Cozy Weekend Watches',
    subtitle: 'Warm, low-stakes comfort for a slow afternoon.',
    mediaType: 'mixed',
    keywordQueries: ['feel good', 'small town', 'friendship'],
    genreIds: [35, 10749, 10751],
    minVoteCount: 200,
    minVoteAverage: 6.5,
    accent: '#ff9f7f',
  },
  {
    id: '90s-thrillers',
    title: '90s Thrillers',
    subtitle: 'Neon-lit paranoia and VHS-era chills.',
    mediaType: 'movie',
    keywordQueries: [],
    genreIds: [53, 80, 9648],
    releaseDateGte: '1990-01-01',
    releaseDateLte: '1999-12-31',
    minVoteCount: 200,
    minVoteAverage: 6.3,
    accent: '#bf5af2',
  },
  {
    id: 'mind-bending',
    title: 'Mind-Bending Mysteries',
    subtitle: 'Puzzles, unreliable narrators, realities that slip.',
    mediaType: 'mixed',
    keywordQueries: ['plot twist', 'surrealism', 'psychological thriller'],
    genreIds: [9648, 53, 878],
    minVoteCount: 200,
    minVoteAverage: 6.6,
    accent: '#ff6b6b',
  },
  {
    id: 'epic-adventures',
    title: 'Epic Adventures',
    subtitle: 'Sweeping quests and worlds worth getting lost in.',
    mediaType: 'mixed',
    keywordQueries: ['epic', 'quest', 'adventure'],
    genreIds: [12, 14, 878],
    minVoteCount: 300,
    minVoteAverage: 6.4,
    accent: '#30d158',
  },
];

export function getCollectionById(id: string): GeniusCollection | undefined {
  return GENIUS_COLLECTIONS.find(collection => collection.id === id);
}

export function candidateKey(candidate: {
  mediaType: GeniusMediaType;
  tmdbId: number;
}): string {
  return `${candidate.mediaType}:${candidate.tmdbId}`;
}

function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function titleYearKey(title: string, year: number | null): string {
  return `${normalizeTitle(title)}|${year ?? ''}`;
}

export function releaseYearOf(date: string | null | undefined): number | null {
  if (!date || date.length < 4) return null;
  const year = Number(date.slice(0, 4));
  return Number.isFinite(year) ? year : null;
}

export function decadeOf(year: number | null): number | null {
  return year ? Math.floor(year / 10) * 10 : null;
}

function candidateFromMovie(item: TMDBMovie): GeniusCandidate {
  const releaseDate = item.release_date || '';
  const releaseYear = releaseYearOf(releaseDate);
  return {
    tmdbId: item.id,
    mediaType: 'movie',
    title: item.title,
    overview: item.overview || '',
    posterPath: item.poster_path,
    backdropPath: item.backdrop_path,
    releaseDate,
    releaseYear,
    voteAverage: item.vote_average || 0,
    voteCount: item.vote_count || 0,
    popularity: item.popularity || 0,
    genreIds: item.genre_ids || [],
    runtime: null,
    seasonCount: null,
    tvdbId: null,
    keywordIds: [],
    castIds: [],
    directorIds: [],
    source: 'discover',
    matchReasons: [],
    score: 0,
    availability: 'requestable',
  };
}

function candidateFromTV(item: TMDBTVShow): GeniusCandidate {
  const releaseDate = item.first_air_date || '';
  const releaseYear = releaseYearOf(releaseDate);
  return {
    tmdbId: item.id,
    mediaType: 'tv',
    title: item.name,
    overview: item.overview || '',
    posterPath: item.poster_path,
    backdropPath: item.backdrop_path,
    releaseDate,
    releaseYear,
    voteAverage: item.vote_average || 0,
    voteCount: item.vote_count || 0,
    popularity: item.popularity || 0,
    genreIds: item.genre_ids || [],
    runtime: null,
    seasonCount: null,
    tvdbId: null,
    keywordIds: [],
    castIds: [],
    directorIds: [],
    source: 'discover',
    matchReasons: [],
    score: 0,
    availability: 'requestable',
  };
}

export function candidateFromTMDB(
  item: TMDBMovie | TMDBTVShow,
  mediaType: GeniusMediaType,
): GeniusCandidate {
  return mediaType === 'movie'
    ? candidateFromMovie(item as TMDBMovie)
    : candidateFromTV(item as TMDBTVShow);
}

function applyDetails(
  candidate: GeniusCandidate,
  details: TMDBMovieDetails | TMDBTVDetails,
): void {
  const keywords: TMDBKeyword[] =
    details.keywords?.keywords ?? details.keywords?.results ?? [];

  candidate.keywordIds = keywords.map(keyword => keyword.id);
  candidate.castIds = (details.credits?.cast ?? [])
    .slice(0, 8)
    .map(member => member.id);
  const creators =
    'created_by' in details ? details.created_by?.map(person => person.id) ?? [] : [];
  candidate.directorIds = Array.from(
    new Set([
      ...(details.credits?.crew ?? [])
        .filter(member => member.job === 'Director')
        .map(member => member.id),
      ...creators,
    ]),
  );

  if ('runtime' in details) {
    candidate.runtime = details.runtime ?? null;
  }
  if ('number_of_seasons' in details) {
    candidate.seasonCount = details.number_of_seasons ?? null;
  }
  if (
    details.genres?.length &&
    candidate.genreIds.length === 0
  ) {
    candidate.genreIds = details.genres.map(genre => genre.id);
  }

  const tvdbId = details.external_ids?.tvdb_id;
  candidate.tvdbId = typeof tvdbId === 'number' ? tvdbId : null;
}

export function buildSeedProfile(
  details: TMDBMovieDetails | TMDBTVDetails,
): GeniusProfile {
  const keywords: TMDBKeyword[] =
    details.keywords?.keywords ?? details.keywords?.results ?? [];
  const year = releaseYearOf(
    'release_date' in details ? details.release_date : details.first_air_date,
  );

  const creators =
    'created_by' in details ? details.created_by?.map(person => person.id) ?? [] : [];

  return {
    genres: (details.genres ?? []).map(genre => genre.id),
    keywords: keywords.map(keyword => keyword.id),
    castIds: (details.credits?.cast ?? []).slice(0, 8).map(member => member.id),
    directorIds: Array.from(
      new Set([
        ...(details.credits?.crew ?? [])
          .filter(member => member.job === 'Director')
          .map(member => member.id),
        ...creators,
      ]),
    ),
    decade: decadeOf(year),
    runtime: 'runtime' in details ? details.runtime ?? null : null,
    seasonCount:
      'number_of_seasons' in details ? details.number_of_seasons ?? null : null,
    voteAverage: details.vote_average || 0,
  };
}

function overlapCount<T>(a: T[], b: T[]): number {
  if (!a.length || !b.length) return 0;
  const set = new Set(b);
  let shared = 0;
  for (const value of a) {
    if (set.has(value)) shared += 1;
  }
  return shared;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/**
 * Deterministic multi-signal score. Same candidate + profile always produces
 * the same number, so a session's ordering is reproducible.
 */
export function scoreCandidate(
  candidate: GeniusCandidate,
  profile: GeniusProfile,
  source: ListSource = 'discover',
  themeBonus = 0,
): { score: number; reasons: string[] } {
  const reasons: string[] = [];

  const keywordOverlap = overlapCount(candidate.keywordIds, profile.keywords);
  const keywordScore = clamp01(keywordOverlap / Math.min(3, Math.max(1, profile.keywords.length)));

  const genreOverlap = overlapCount(candidate.genreIds, profile.genres);
  const genreScore = clamp01(genreOverlap / Math.max(1, profile.genres.length));

  const directorMatch = overlapCount(candidate.directorIds, profile.directorIds);
  const castOverlap = overlapCount(candidate.castIds, profile.castIds);
  const peopleScore = directorMatch > 0 ? 1 : clamp01(castOverlap / 3);

  const candidateDecade = decadeOf(candidate.releaseYear);
  const eraScore =
    candidateDecade != null && profile.decade != null
      ? clamp01(1 - Math.abs(candidateDecade - profile.decade) / 50)
      : 0.5;

  let formatScore = 0.4;
  if (
    candidate.mediaType === 'movie' &&
    candidate.runtime != null &&
    profile.runtime != null
  ) {
    formatScore = clamp01(1 - Math.abs(candidate.runtime - profile.runtime) / 60);
  } else if (
    candidate.mediaType === 'tv' &&
    candidate.seasonCount != null &&
    profile.seasonCount != null
  ) {
    formatScore = clamp01(1 - Math.abs(candidate.seasonCount - profile.seasonCount) / 5);
  }

  const qualityScore =
    clamp01((candidate.voteAverage - 5) / 5) *
    clamp01(candidate.voteCount / 500);
  const popularityScore = clamp01(Math.log10(candidate.popularity + 1) / 3);
  const sourceScore = SOURCE_WEIGHT[source];

  const score =
    3 * keywordScore +
    2 * genreScore +
    1.6 * peopleScore +
    1 * eraScore +
    0.5 * formatScore +
    0.9 * qualityScore +
    0.3 * popularityScore +
    0.6 * sourceScore +
    themeBonus;

  if (directorMatch > 0) reasons.push('Same director');
  else if (castOverlap >= 2) reasons.push('Familiar cast');
  else if (castOverlap === 1) reasons.push('Shared cast');

  if (keywordOverlap >= 2) reasons.push('Similar themes');
  else if (keywordOverlap === 1) reasons.push('Related themes');

  if (
    reasons.length < 2 &&
    genreOverlap > 0 &&
    candidateDecade != null &&
    profile.decade != null &&
    Math.abs(candidateDecade - profile.decade) <= 10
  ) {
    reasons.push('Same tone & era');
  }
  if (themeBonus > 0) reasons.push('Matches this vibe');

  return { score, reasons: reasons.slice(0, 2) };
}

/** Genre ids present in the pool, most common first, with readable labels. */
export function deriveGenres(
  pool: GeniusCandidate[],
): { id: number; name: string }[] {
  const counts = new Map<number, number>();
  for (const candidate of pool) {
    for (const id of candidate.genreIds) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .map(([id]) => ({ id, name: genreName(id) }));
}

export function filterCandidates(
  pool: GeniusCandidate[],
  filters: GeniusFilters,
): GeniusCandidate[] {
  return pool.filter(candidate => {
    if (filters.type !== 'all' && candidate.mediaType !== filters.type) {
      return false;
    }
    if (filters.genreId != null && !candidate.genreIds.includes(filters.genreId)) {
      return false;
    }
    if (
      filters.availability === 'available' &&
      candidate.availability !== 'available'
    ) {
      return false;
    }
    if (
      filters.availability === 'requestable' &&
      candidate.availability === 'available'
    ) {
      return false;
    }
    return true;
  });
}

export interface GeniusBatch {
  items: GeniusCandidate[];
  seenIds: string[];
  recycled: boolean;
}

/**
 * Pick the next non-duplicate slice. Fresh candidates always win; once the
 * pool is exhausted the batch is topped up with older candidates so Refresh
 * never returns an empty grid.
 */
export function pickBatch(
  pool: GeniusCandidate[],
  seenIds: string[],
  size: number,
): GeniusBatch {
  const seen = new Set(seenIds);
  const picked = pool.filter(candidate => !seen.has(candidateKey(candidate))).slice(0, size);
  const pickedKeys = new Set(picked.map(candidateKey));
  let recycled = false;

  if (picked.length < size) {
    recycled = true;
    for (const candidate of pool) {
      if (picked.length >= size) break;
      const key = candidateKey(candidate);
      if (!pickedKeys.has(key)) {
        picked.push(candidate);
        pickedKeys.add(key);
      }
    }
  }

  return {
    items: picked,
    seenIds: Array.from(new Set([...seenIds, ...picked.map(candidateKey)])),
    recycled,
  };
}

export function applyAvailabilityOverrides(
  pool: GeniusCandidate[],
  overrides: Record<string, GeniusAvailability>,
): GeniusCandidate[] {
  if (Object.keys(overrides).length === 0) return pool;
  return pool.map(candidate => {
    const override = overrides[candidateKey(candidate)];
    return override ? { ...candidate, availability: override } : candidate;
  });
}

interface AvailabilityIndex {
  moviesByTmdb: Map<string, JellyfinItem>;
  moviesByTitleYear: Map<string, JellyfinItem>;
  seriesByTvdb: Map<string, JellyfinItem>;
  seriesByTitleYear: Map<string, JellyfinItem>;
  requestedMovieTmdb: Set<number>;
  requestedSeriesTvdb: Set<number>;
  requestedSeriesTitleYear: Set<string>;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;

  const runners = Array.from(
    { length: Math.min(concurrency, items.length) },
    async () => {
      while (cursor < items.length) {
        const index = cursor;
        cursor += 1;
        results[index] = await worker(items[index]);
      }
    },
  );

  await Promise.all(runners);
  return results;
}

export interface GeniusRequestOptions {
  settings: AppSettings;
}

export class GeniusBrowseService {
  private availabilityCache: { at: number; data: AvailabilityIndex } | null = null;

  constructor(
    private tmdb: TMDBService,
    private jellyfin?: JellyfinService | null,
    private radarr?: RadarrService | null,
    private sonarr?: SonarrService | null,
  ) {}

  clearAvailabilityCache(): void {
    this.availabilityCache = null;
  }

  private async resolveKeywordIds(queries: string[]): Promise<number[]> {
    if (!queries.length) return [];

    const ids: number[] = [];
    for (const query of queries) {
      const cached = keywordQueriesResolved.get(query);
      if (cached != null) {
        ids.push(cached);
        continue;
      }
      try {
        const { results } = await this.tmdb.searchKeywords(query);
        const best = results?.[0];
        if (best) {
          keywordQueriesResolved.set(query, best.id);
          ids.push(best.id);
        }
      } catch (error) {
        console.warn('[GeniusBrowse] Keyword lookup failed:', query, error);
      }
    }
    return ids;
  }

  private async collectionKeywordIds(
    collection: GeniusCollection,
  ): Promise<number[]> {
    const cacheKey = collection.keywordQueries.join('|');
    const cached = collectionKeywordCache.get(cacheKey);
    if (cached) return cached;

    const resolved = await this.resolveKeywordIds(collection.keywordQueries);
    collectionKeywordCache.set(cacheKey, resolved);
    return resolved;
  }

  private collectionProfile(
    collection: GeniusCollection,
    keywordIds: number[],
  ): GeniusProfile {
    return {
      genres: collection.genreIds,
      keywords: keywordIds,
      castIds: [],
      directorIds: [],
      decade: null,
      runtime: null,
      seasonCount: null,
      voteAverage: collection.minVoteAverage,
    };
  }

  private async discoverCollectionCandidates(
    collection: GeniusCollection,
    keywordIds: number[],
  ): Promise<GeniusCandidate[]> {
    const baseOptions = {
      genreIds: collection.genreIds,
      genreMode: 'any' as const,
      keywordIds,
      keywordMode: 'any' as const,
      releaseDateGte: collection.releaseDateGte,
      releaseDateLte: collection.releaseDateLte,
      minVoteCount: collection.minVoteCount,
      minVoteAverage: collection.minVoteAverage,
    };

    // Mix popularity with vote-count so the pool has both fresh and canonically
    // loved titles; scoring below reranks them deterministically.
    const sortVariants = ['popularity.desc', 'vote_count.desc'];
    const requests: Promise<GeniusCandidate[]>[] = [];

    if (collection.mediaType !== 'tv') {
      requests.push(
        Promise.all(
          sortVariants.map(sortBy =>
            this.tmdb.discoverMoviesAdvanced({
              ...baseOptions,
              sortBy,
              page: 1,
            }),
          ),
        ).then(pages =>
          pages.flatMap(page =>
            (page.results as TMDBMovie[]).map(item =>
              candidateFromMovie(item),
            ),
          ),
        ),
      );
    }

    if (collection.mediaType !== 'movie') {
      requests.push(
        Promise.all(
          sortVariants.map(sortBy =>
            this.tmdb.discoverTVAdvanced({
              ...baseOptions,
              sortBy,
              page: 1,
            }),
          ),
        ).then(pages =>
          pages.flatMap(page =>
            (page.results as TMDBTVShow[]).map(item => candidateFromTV(item)),
          ),
        ),
      );
    }

    const settled = await Promise.allSettled(requests);
    const candidates: GeniusCandidate[] = [];
    for (const result of settled) {
      if (result.status === 'fulfilled') candidates.push(...result.value);
      else console.warn('[GeniusBrowse] Collection discover failed:', result.reason);
    }
    if (candidates.length === 0) {
      throw new Error('Could not load recommendations for this collection.');
    }
    return candidates;
  }

  async loadCollectionPool(collectionId: string): Promise<GeniusCandidate[]> {
    const collection = getCollectionById(collectionId);
    if (!collection) throw new Error('Unknown Genius Browse collection.');

    const keywordIds = await this.collectionKeywordIds(collection);
    const profile = this.collectionProfile(collection, keywordIds);
    const candidates = await this.discoverCollectionCandidates(
      collection,
      keywordIds,
    );

    const deduped = this.dedupe(
      candidates.filter(candidate => this.passesFloor(candidate, 100, 6)),
      new Set<string>(),
    );

    const scored = deduped.map(candidate => {
      const { score, reasons } = scoreCandidate(candidate, profile, 'discover', 1.2);
      return { ...candidate, score, matchReasons: reasons };
    });

    scored.sort(compareCandidates);
    const pool = scored.slice(0, COLLECTION_POOL_SIZE);

    await this.resolveAvailability(pool);
    return pool;
  }

  async loadSeedPool(
    seedItem: TMDBMovie | TMDBTVShow,
    mediaType: GeniusMediaType,
  ): Promise<GeniusCandidate[]> {
    const details =
      mediaType === 'movie'
        ? await this.tmdb.getMovieDetails(seedItem.id)
        : await this.tmdb.getTVDetails(seedItem.id);
    const profile = buildSeedProfile(details);

    const seedCandidate = candidateFromTMDB(seedItem, mediaType);
    if (seedCandidate.genreIds.length === 0) {
      seedCandidate.genreIds = profile.genres;
    }

    const listRequests: Promise<{ source: ListSource; items: GeniusCandidate[] }>[] =
      [];

    if (mediaType === 'movie') {
      listRequests.push(
        this.tmdb
          .getMovieRecommendations(seedItem.id, 1)
          .then(page => ({
            source: 'recommendation' as const,
            items: (page.results as TMDBMovie[]).map(candidateFromMovie),
          }))
          .catch(() => ({ source: 'recommendation' as const, items: [] })),
        this.tmdb
          .getSimilarMovies(seedItem.id, 1)
          .then(page => ({
            source: 'similar' as const,
            items: (page.results as TMDBMovie[]).map(candidateFromMovie),
          }))
          .catch(() => ({ source: 'similar' as const, items: [] })),
      );
    } else {
      listRequests.push(
        this.tmdb
          .getTVRecommendations(seedItem.id, 1)
          .then(page => ({
            source: 'recommendation' as const,
            items: (page.results as TMDBTVShow[]).map(candidateFromTV),
          }))
          .catch(() => ({ source: 'recommendation' as const, items: [] })),
        this.tmdb
          .getSimilarTV(seedItem.id, 1)
          .then(page => ({
            source: 'similar' as const,
            items: (page.results as TMDBTVShow[]).map(candidateFromTV),
          }))
          .catch(() => ({ source: 'similar' as const, items: [] })),
      );
    }

    const crossType = mediaType === 'movie' ? 'tv' : 'movie';

    const crossListPromise: Promise<{ source: ListSource; items: GeniusCandidate[] }> =
      crossType === 'movie'
        ? this.tmdb
            .discoverMoviesAdvanced({
              genreIds: profile.genres,
              genreMode: 'any',
              keywordIds: profile.keywords,
              keywordMode: 'any',
              minVoteCount: 100,
              minVoteAverage: 6,
              page: 1,
            })
            .then(page => ({
              source: 'discover' as const,
              items: (page.results as TMDBMovie[]).map(candidateFromMovie),
            }))
            .catch(() => ({ source: 'discover' as const, items: [] }))
        : this.tmdb
            .discoverTVAdvanced({
              genreIds: profile.genres,
              genreMode: 'any',
              keywordIds: profile.keywords,
              keywordMode: 'any',
              minVoteCount: 100,
              minVoteAverage: 6,
              page: 1,
            })
            .then(page => ({
              source: 'discover' as const,
              items: (page.results as TMDBTVShow[]).map(candidateFromTV),
            }))
            .catch(() => ({ source: 'discover' as const, items: [] }));

    // crossListPromise is the single authoritative cross-media query.

    const [sameTypeLists, crossList] = await Promise.all([
      Promise.all(listRequests),
      crossListPromise,
    ]);

    const seedKey = candidateKey(seedCandidate);
    const seenKeys = new Set<string>([seedKey]);
    const poolsByType: Record<GeniusMediaType, GeniusCandidate[]> = {
      movie: [],
      tv: [],
    };

    const addCandidates = (items: GeniusCandidate[], source: ListSource) => {
      for (const candidate of items) {
        const key = candidateKey(candidate);
        if (seenKeys.has(key)) continue;
        if (!this.passesFloor(candidate, SEED_MIN_VOTE_COUNT, SEED_MIN_VOTE_AVERAGE)) {
          continue;
        }
        if (!candidate.posterPath) continue;
        seenKeys.add(key);
        const { score, reasons } = scoreCandidate(candidate, profile, source);
        poolsByType[candidate.mediaType].push({
          ...candidate,
          source,
          score,
          matchReasons: reasons,
        });
      }
    };

    for (const list of sameTypeLists) addCandidates(list.items, list.source);
    addCandidates(crossList.items, crossList.source);

    const enriched: GeniusCandidate[] = [];
    for (const type of ['movie', 'tv'] as GeniusMediaType[]) {
      const ranked = poolsByType[type].sort(compareCandidates);
      const slice = ranked.slice(0, ENRICH_PER_TYPE);
      const enrichedSlice = await mapWithConcurrency(
        slice,
        ENRICH_CONCURRENCY,
        async candidate => {
          try {
            const candidateDetails =
              candidate.mediaType === 'movie'
                ? await this.tmdb.getMovieDetails(candidate.tmdbId)
                : await this.tmdb.getTVDetails(candidate.tmdbId);
            applyDetails(candidate, candidateDetails);
          } catch (error) {
            console.warn(
              '[GeniusBrowse] Enrichment failed:',
              candidate.title,
              error,
            );
          }
          const { score, reasons } = scoreCandidate(
            candidate,
            profile,
            candidate.source,
          );
          return { ...candidate, score, matchReasons: reasons };
        },
      );
      enriched.push(...enrichedSlice);
    }

    const pool = enriched
      .sort(compareCandidates)
      .slice(0, SEED_POOL_SIZE);

    await this.resolveAvailability(pool);
    return pool;
  }

  async getCollectionPreviews(
    collections: GeniusCollection[] = GENIUS_COLLECTIONS,
  ): Promise<GeniusCollectionPreview[]> {
    const failureMessages: string[] = [];
    const previews = await mapWithConcurrency(
      collections,
      2,
      async collection => {
        const cached = previewCache.get(collection.id);
        if (cached && Date.now() - cached.at < COLLECTION_PREVIEW_TTL_MS) {
          return cached.preview;
        }

        let posterPaths: string[] = [];
        try {
          posterPaths = await this.previewPosterPaths(collection);
        } catch (error) {
          failureMessages.push(
            error instanceof Error ? error.message : String(error),
          );
          console.warn(
            '[GeniusBrowse] Preview failed:',
            collection.id,
            error,
          );
        }

        const preview: GeniusCollectionPreview = { collection, posterPaths };
        // Do not cache an empty collage: a transient TMDB failure would leave
        // the shelf blank for the whole TTL.
        if (posterPaths.length > 0) {
          previewCache.set(collection.id, { at: Date.now(), preview });
        }
        return preview;
      },
    );

    if (previews.every(preview => preview.posterPaths.length === 0)) {
      // Surface an auth failure instead of the generic "empty" message: a
      // revoked or mistyped key is the one cause the user can actually fix.
      if (failureMessages.some(message => /401|rejected your api key/i.test(message))) {
        throw new Error(
          'TMDB rejected your API key. Update it in Settings → TMDB.',
        );
      }
      throw new Error('Could not load Genius Browse collections.');
    }
    return previews;
  }

  /**
   * One popularity-sorted discover page per allowed media type is enough for a
   * four-poster collage, and keeps the home shelf from firing dozens of calls.
   */
  private async previewPosterPaths(
    collection: GeniusCollection,
  ): Promise<string[]> {
    const keywordIds = await this.collectionKeywordIds(collection);
    const profile = this.collectionProfile(collection, keywordIds);
    const options = {
      genreIds: collection.genreIds,
      genreMode: 'any' as const,
      keywordIds,
      keywordMode: 'any' as const,
      releaseDateGte: collection.releaseDateGte,
      releaseDateLte: collection.releaseDateLte,
      minVoteCount: collection.minVoteCount,
      minVoteAverage: collection.minVoteAverage,
      sortBy: 'popularity.desc',
      page: 1,
    };

    const requests: Promise<GeniusCandidate[]>[] = [];
    if (collection.mediaType !== 'tv') {
      requests.push(
        this.tmdb
          .discoverMoviesAdvanced(options)
          .then(page => (page.results as TMDBMovie[]).map(candidateFromMovie)),
      );
    }
    if (collection.mediaType !== 'movie') {
      requests.push(
        this.tmdb
          .discoverTVAdvanced(options)
          .then(page => (page.results as TMDBTVShow[]).map(candidateFromTV)),
      );
    }

    const settled = await Promise.allSettled(requests);
    const candidates = settled.flatMap(result =>
      result.status === 'fulfilled' ? result.value : [],
    );

    // allSettled hides why a request failed; keep the 401 so the shelf can
    // point at Settings instead of showing a blank "no collections" state.
    if (candidates.length === 0) {
      const authFailure = settled.some(
        result =>
          result.status === 'rejected' &&
          /401/.test(
            result.reason instanceof Error
              ? result.reason.message
              : String(result.reason),
          ),
      );
      if (authFailure) {
        throw new Error(
          'TMDB rejected your API key. Update it in Settings → TMDB.',
        );
      }
    }

    return candidates
      .filter(candidate => candidate.posterPath)
      .map(candidate => ({
        candidate,
        ...scoreCandidate(candidate, profile, 'discover', 1.2),
      }))
      .sort(
        (a, b) =>
          b.score - a.score || compareCandidates(a.candidate, b.candidate),
      )
      .slice(0, 4)
      .map(({ candidate }) => candidate.posterPath)
      .filter((path): path is string => !!path);
  }

  private passesFloor(
    candidate: GeniusCandidate,
    minVoteCount: number,
    minVoteAverage: number,
  ): boolean {
    if (!candidate.title) return false;
    if (candidate.voteCount < minVoteCount) return false;
    if (candidate.voteAverage < minVoteAverage) return false;
    return true;
  }

  private dedupe(
    candidates: GeniusCandidate[],
    seen: Set<string>,
  ): GeniusCandidate[] {
    const result: GeniusCandidate[] = [];
    for (const candidate of candidates) {
      const key = candidateKey(candidate);
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(candidate);
    }
    return result;
  }

  private async getAvailabilityIndex(): Promise<AvailabilityIndex> {
    if (
      this.availabilityCache &&
      Date.now() - this.availabilityCache.at < AVAILABILITY_TTL_MS
    ) {
      return this.availabilityCache.data;
    }

    const [libraryItems, movies, series] = await Promise.all([
      this.jellyfin
        ? this.jellyfin.getLibraryMediaIndex().catch(error => {
            console.warn('[GeniusBrowse] Jellyfin index failed:', error);
            return [] as JellyfinItem[];
          })
        : Promise.resolve([] as JellyfinItem[]),
      this.radarr
        ? this.radarr.getAllMovies().catch(error => {
            console.warn('[GeniusBrowse] Radarr list failed:', error);
            return [];
          })
        : Promise.resolve([]),
      this.sonarr
        ? this.sonarr.getAllSeries().catch(error => {
            console.warn('[GeniusBrowse] Sonarr list failed:', error);
            return [];
          })
        : Promise.resolve([]),
    ]);

    const index: AvailabilityIndex = {
      moviesByTmdb: new Map(),
      moviesByTitleYear: new Map(),
      seriesByTvdb: new Map(),
      seriesByTitleYear: new Map(),
      requestedMovieTmdb: new Set(),
      requestedSeriesTvdb: new Set(),
      requestedSeriesTitleYear: new Set(),
    };

    for (const item of libraryItems) {
      const year = item.ProductionYear ?? null;
      if (item.Type === 'Movie') {
        if (item.ProviderIds?.Tmdb) {
          index.moviesByTmdb.set(item.ProviderIds.Tmdb, item);
        }
        index.moviesByTitleYear.set(titleYearKey(item.Name, year), item);
      } else if (item.Type === 'Series') {
        if (item.ProviderIds?.Tvdb) {
          index.seriesByTvdb.set(item.ProviderIds.Tvdb, item);
        }
        index.seriesByTitleYear.set(titleYearKey(item.Name, year), item);
      }
    }

    for (const movie of movies) {
      index.requestedMovieTmdb.add(movie.tmdbId);
    }
    for (const show of series) {
      if (show.tvdbId != null) index.requestedSeriesTvdb.add(show.tvdbId);
      index.requestedSeriesTitleYear.add(
        titleYearKey(show.title, show.year ?? null),
      );
    }

    this.availabilityCache = { at: Date.now(), data: index };
    return index;
  }

  private async resolveAvailability(pool: GeniusCandidate[]): Promise<void> {
    if (pool.length === 0) return;
    const index = await this.getAvailabilityIndex();

    for (const candidate of pool) {
      const yearKey = titleYearKey(candidate.title, candidate.releaseYear);

      if (candidate.mediaType === 'movie') {
        const jellyfinItem =
          index.moviesByTmdb.get(String(candidate.tmdbId)) ??
          index.moviesByTitleYear.get(yearKey);
        if (jellyfinItem) {
          candidate.availability = 'available';
          candidate.jellyfinItem = jellyfinItem;
          continue;
        }
        if (index.requestedMovieTmdb.has(candidate.tmdbId)) {
          candidate.availability = 'requested';
        }
      } else {
        const jellyfinItem =
          (candidate.tvdbId != null
            ? index.seriesByTvdb.get(String(candidate.tvdbId))
            : undefined) ?? index.seriesByTitleYear.get(yearKey);
        if (jellyfinItem) {
          candidate.availability = 'available';
          candidate.jellyfinItem = jellyfinItem;
          continue;
        }
        if (
          (candidate.tvdbId != null &&
            index.requestedSeriesTvdb.has(candidate.tvdbId)) ||
          index.requestedSeriesTitleYear.has(yearKey)
        ) {
          candidate.availability = 'requested';
        }
      }
    }
  }

  private async resolveRequestDefaults(
    mediaType: GeniusMediaType,
    settings: AppSettings,
  ): Promise<{ rootFolderPath: string; qualityProfileId: number }> {
    if (mediaType === 'movie') {
      const service = this.radarr;
      if (!service) {
        throw new Error(
          'Configure Radarr or Mediora Server in Settings to request movies.',
        );
      }
      const configured = settings.radarr;
      if (configured?.rootFolderPath && configured?.qualityProfileId) {
        return {
          rootFolderPath: configured.rootFolderPath,
          qualityProfileId: configured.qualityProfileId,
        };
      }
      const [folders, profiles] = await Promise.all([
        service.getRootFolders(),
        service.getQualityProfiles(),
      ]);
      if (!folders.length || !profiles.length) {
        throw new Error(
          'No movie root folder or quality profile is configured on the server.',
        );
      }
      return {
        rootFolderPath: folders[0].path,
        qualityProfileId: profiles[0].id,
      };
    }

    const service = this.sonarr;
    if (!service) {
      throw new Error(
        'Configure Sonarr or Mediora Server in Settings to request TV shows.',
      );
    }
    const configured = settings.sonarr;
    if (configured?.rootFolderPath && configured?.qualityProfileId) {
      return {
        rootFolderPath: configured.rootFolderPath,
        qualityProfileId: configured.qualityProfileId,
      };
    }
    const [folders, profiles] = await Promise.all([
      service.getRootFolders(),
      service.getQualityProfiles(),
    ]);
    if (!folders.length || !profiles.length) {
      throw new Error(
        'No TV root folder or quality profile is configured on the server.',
      );
    }
    return {
      rootFolderPath: folders[0].path,
      qualityProfileId: profiles[0].id,
    };
  }

  /**
   * Submit a request through the configured backend. In mediora-server mode
   * the radarr/sonarr services already point at the server's Radarr/Sonarr v3
   * compatible endpoints, so this path is identical for both modes.
   */
  async requestTitle(
    candidate: GeniusCandidate,
    { settings }: GeniusRequestOptions,
  ): Promise<void> {
    if (candidate.availability === 'available') {
      throw new Error('This title is already in your library.');
    }

    if (candidate.mediaType === 'movie') {
      const radarr = this.radarr;
      if (!radarr) {
        throw new Error(
          'Configure Radarr or Mediora Server in Settings to request movies.',
        );
      }
      const existing = await radarr.checkMovieExists(candidate.tmdbId);
      if (existing) return;

      const defaults = await this.resolveRequestDefaults('movie', settings);
      const lookup = await radarr.lookupMovieByTmdbId(candidate.tmdbId);
      await radarr.addMovie(lookup, {
        rootFolderPath: defaults.rootFolderPath,
        qualityProfileId: defaults.qualityProfileId,
        searchForMovie: true,
      });
    } else {
      const sonarr = this.sonarr;
      if (!sonarr) {
        throw new Error(
          'Configure Sonarr or Mediora Server in Settings to request TV shows.',
        );
      }

      let tvdbId = candidate.tvdbId;
      if (tvdbId == null) {
        try {
          const details = await this.tmdb.getTVDetails(candidate.tmdbId);
          tvdbId = details.external_ids?.tvdb_id ?? null;
          candidate.tvdbId = tvdbId;
        } catch (error) {
          console.warn('[GeniusBrowse] TVDB lookup failed:', error);
        }
      }
      if (tvdbId == null) {
        throw new Error(
          'This show has no TVDB id, so Sonarr cannot match it yet.',
        );
      }

      const existing = await sonarr.checkSeriesExists(tvdbId);
      if (existing) return;

      const defaults = await this.resolveRequestDefaults('tv', settings);
      const results = await sonarr.lookupSeriesByTvdbId(tvdbId);
      if (!results.length) {
        throw new Error('The server could not find this show by TVDB id.');
      }
      await sonarr.addSeriesWithSeasons(results[0], {
        rootFolderPath: defaults.rootFolderPath,
        qualityProfileId: defaults.qualityProfileId,
        searchForMissingEpisodes: true,
      });
    }

    this.clearAvailabilityCache();
  }
}

function compareCandidates(a: GeniusCandidate, b: GeniusCandidate): number {
  if (b.score !== a.score) return b.score - a.score;
  if (b.voteCount !== a.voteCount) return b.voteCount - a.voteCount;
  if (b.voteAverage !== a.voteAverage) return b.voteAverage - a.voteAverage;
  return a.tmdbId - b.tmdbId;
}
