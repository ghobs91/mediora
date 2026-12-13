import {
  TMDBSearchResult,
  TMDBMovie,
  TMDBTVShow,
  TMDBMovieDetails,
  TMDBTVDetails,
  TMDBSeasonDetails,
  TMDBImagesResponse,
  TMDBKeyword,
} from '../types';
import { fetchWithTimeout } from '../utils/http';

const BASE_URL = 'https://api.themoviedb.org/3';
const IMAGE_BASE_URL = 'https://image.tmdb.org/t/p';
// TMDB revoked the previously embedded key, so there is no usable default.
// The key is supplied by the user in Settings and stored in AppSettings.tmdb.
const DEFAULT_TMDB_API_KEY = '';
const TMDB_TIMEOUT_MS = 15000;
const TMDB_MAX_ATTEMPTS = 3;

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/** Filters accepted by the Genius Browse discover queries. */
export interface TMDBDiscoverOptions {
  page?: number;
  genreIds?: number[];
  /** `all` joins with `,` (AND); `any` joins with `|` (OR). Default `all`. */
  genreMode?: 'any' | 'all';
  keywordIds?: number[];
  keywordMode?: 'any' | 'all';
  releaseDateGte?: string;
  releaseDateLte?: string;
  minVoteCount?: number;
  minVoteAverage?: number;
  sortBy?: string;
}

export class TMDBService {
  private apiKey: string;

  constructor(apiKey?: string) {
    this.apiKey = (apiKey ?? DEFAULT_TMDB_API_KEY).trim();
  }

  /** True when a TMDB API key has been supplied. */
  get isConfigured(): boolean {
    return this.apiKey.length > 0;
  }

  private addApiKey(params: URLSearchParams): URLSearchParams {
    if (!this.apiKey) {
      throw new Error(
        'TMDB API key is not configured. Add one in Settings → TMDB.',
      );
    }
    params.append('api_key', this.apiKey);
    return params;
  }

  /**
   * Validates the configured key against TMDB's cheapest endpoint.
   * Throws a readable error when the key is missing, revoked, or the
   * request fails.
   */
  async validateApiKey(): Promise<void> {
    if (!this.apiKey) {
      throw new Error('Enter a TMDB API key first.');
    }
    const response = await this.fetchWithPolicy(
      `${BASE_URL}/configuration?${this.addApiKey(new URLSearchParams())}`,
    );
    if (response.status === 401) {
      throw new Error('TMDB rejected this API key (401). Check the key and try again.');
    }
    if (!response.ok) {
      throw new Error(`TMDB returned ${response.status}. Try again shortly.`);
    }
  }

  // Timeout + retry with Retry-After respect. Returns the final response so
  // callers keep their existing error messages; 429/5xx are retried first.
  private async fetchWithPolicy(url: string, attempt = 0): Promise<Response> {
    let response: Response;
    try {
      response = await fetchWithTimeout(url, {}, TMDB_TIMEOUT_MS);
    } catch (error) {
      if (attempt + 1 < TMDB_MAX_ATTEMPTS) {
        await sleep(500 * 2 ** attempt);
        return this.fetchWithPolicy(url, attempt + 1);
      }
      throw error;
    }
    if (response.status === 429 && attempt + 1 < TMDB_MAX_ATTEMPTS) {
      const retryAfterSec = Number(response.headers.get('Retry-After')) || 2;
      await sleep(Math.min(Math.max(retryAfterSec, 1), 10) * 1000);
      return this.fetchWithPolicy(url, attempt + 1);
    }
    if (response.status >= 500 && attempt + 1 < TMDB_MAX_ATTEMPTS) {
      await sleep(500 * 2 ** attempt);
      return this.fetchWithPolicy(url, attempt + 1);
    }
    return response;
  }

  // Search
  async searchMovies(
    query: string,
    page: number = 1,
  ): Promise<TMDBSearchResult> {
    const params = this.addApiKey(new URLSearchParams({
      query,
      page: String(page),
      include_adult: 'false',
    }));

    const response = await this.fetchWithPolicy(`${BASE_URL}/search/movie?${params}`);

    if (!response.ok) {
      throw new Error(`Failed to search movies: ${response.status}`);
    }

    const data = await response.json();
    return {
      ...data,
      results: data.results.map((item: TMDBMovie) => ({
        ...item,
        media_type: 'movie' as const,
      })),
    };
  }

  async searchTV(query: string, page: number = 1): Promise<TMDBSearchResult> {
    const params = this.addApiKey(new URLSearchParams({
      query,
      page: String(page),
      include_adult: 'false',
    }));

    const response = await this.fetchWithPolicy(`${BASE_URL}/search/tv?${params}`);

    if (!response.ok) {
      throw new Error(`Failed to search TV shows: ${response.status}`);
    }

    const data = await response.json();
    return {
      ...data,
      results: data.results.map((item: TMDBTVShow) => ({
        ...item,
        media_type: 'tv' as const,
      })),
    };
  }

  async searchMulti(
    query: string,
    page: number = 1,
  ): Promise<TMDBSearchResult> {
    const params = this.addApiKey(new URLSearchParams({
      query,
      page: String(page),
      include_adult: 'false',
    }));

    const response = await this.fetchWithPolicy(`${BASE_URL}/search/multi?${params}`);

    if (!response.ok) {
      throw new Error(`Failed to search: ${response.status}`);
    }

    const data = await response.json();
    // Filter out people results
    return {
      ...data,
      results: data.results.filter(
        (item: { media_type: string }) =>
          item.media_type === 'movie' || item.media_type === 'tv',
      ),
    };
  }

  async findByExternalId(
    externalId: string,
    source: 'imdb_id' | 'tvdb_id',
  ): Promise<TMDBSearchResult> {
    const params = this.addApiKey(new URLSearchParams({
      external_source: source,
    }));

    const response = await this.fetchWithPolicy(`${BASE_URL}/find/${externalId}?${params}`);

    if (!response.ok) {
      throw new Error(`Failed to find by external ID: ${response.status}`);
    }

    const data = await response.json();

    // Combine results from different arrays into a single results array
    const results = [
      ...(data.movie_results || []).map((m: any) => ({ ...m, media_type: 'movie' })),
      ...(data.tv_results || []).map((t: any) => ({ ...t, media_type: 'tv' })),
    ];

    return {
      page: 1,
      results,
      total_pages: 1,
      total_results: results.length,
    };
  }

  // Details
  async getMovieDetails(movieId: number): Promise<TMDBMovieDetails> {
    const params = this.addApiKey(new URLSearchParams({
      append_to_response: 'external_ids,credits,recommendations,keywords',
    }));

    const response = await this.fetchWithPolicy(`${BASE_URL}/movie/${movieId}?${params}`);

    if (!response.ok) {
      throw new Error(`Failed to get movie details: ${response.status}`);
    }

    return response.json();
  }

  async getTVDetails(tvId: number): Promise<TMDBTVDetails> {
    const params = this.addApiKey(new URLSearchParams({
      append_to_response: 'external_ids,credits,recommendations,keywords',
    }));

    const response = await this.fetchWithPolicy(`${BASE_URL}/tv/${tvId}?${params}`);

    if (!response.ok) {
      throw new Error(`Failed to get TV details: ${response.status}`);
    }

    return response.json();
  }

  async getSeasonDetails(tvId: number, seasonNumber: number): Promise<TMDBSeasonDetails> {
    const params = this.addApiKey(new URLSearchParams());

    const response = await this.fetchWithPolicy(`${BASE_URL}/tv/${tvId}/season/${seasonNumber}?${params}`);

    if (!response.ok) {
      throw new Error(`Failed to get season details: ${response.status}`);
    }

    return response.json();
  }

  async getTVImages(tvId: number | string): Promise<TMDBImagesResponse> {
    const params = this.addApiKey(new URLSearchParams());

    const response = await this.fetchWithPolicy(`${BASE_URL}/tv/${tvId}/images?${params}`);

    if (!response.ok) {
      throw new Error(`Failed to get TV images: ${response.status}`);
    }

    return response.json();
  }

  async getMovieImages(movieId: number | string): Promise<TMDBImagesResponse> {
    const params = this.addApiKey(new URLSearchParams());

    const response = await this.fetchWithPolicy(`${BASE_URL}/movie/${movieId}/images?${params}`);

    if (!response.ok) {
      throw new Error(`Failed to get movie images: ${response.status}`);
    }

    return response.json();
  }

  // Trending
  async getTrending(
    mediaType: 'movie' | 'tv' | 'all' = 'all',
    timeWindow: 'day' | 'week' = 'week',
    page: number = 1,
  ): Promise<TMDBSearchResult> {
    const params = this.addApiKey(new URLSearchParams({
      page: String(page),
    }));

    const response = await this.fetchWithPolicy(
      `${BASE_URL}/trending/${mediaType}/${timeWindow}?${params}`,
    );

    if (!response.ok) {
      throw new Error(`Failed to get trending: ${response.status}`);
    }

    return response.json();
  }

  // Popular
  async getPopularMovies(page: number = 1): Promise<TMDBSearchResult> {
    const params = this.addApiKey(new URLSearchParams({
      page: String(page),
    }));

    const response = await this.fetchWithPolicy(`${BASE_URL}/movie/popular?${params}`);

    if (!response.ok) {
      throw new Error(`Failed to get popular movies: ${response.status}`);
    }

    const data = await response.json();
    return {
      ...data,
      results: data.results.map((item: TMDBMovie) => ({
        ...item,
        media_type: 'movie' as const,
      })),
    };
  }

  async getPopularTV(page: number = 1): Promise<TMDBSearchResult> {
    const params = this.addApiKey(new URLSearchParams({
      page: String(page),
    }));

    const response = await this.fetchWithPolicy(`${BASE_URL}/tv/popular?${params}`);

    if (!response.ok) {
      throw new Error(`Failed to get popular TV: ${response.status}`);
    }

    const data = await response.json();
    return {
      ...data,
      results: data.results.map((item: TMDBTVShow) => ({
        ...item,
        media_type: 'tv' as const,
      })),
    };
  }

  // Genres
  async getMovieGenres(): Promise<{ genres: { id: number; name: string }[] }> {
    const params = this.addApiKey(new URLSearchParams());

    const response = await this.fetchWithPolicy(`${BASE_URL}/genre/movie/list?${params}`);

    if (!response.ok) {
      throw new Error(`Failed to get movie genres: ${response.status}`);
    }

    return response.json();
  }

  async getTVGenres(): Promise<{ genres: { id: number; name: string }[] }> {
    const params = this.addApiKey(new URLSearchParams());

    const response = await this.fetchWithPolicy(`${BASE_URL}/genre/tv/list?${params}`);

    if (!response.ok) {
      throw new Error(`Failed to get TV genres: ${response.status}`);
    }

    return response.json();
  }

  // Keywords + recommendation lists (used by Genius Browse)
  async searchKeywords(
    query: string,
  ): Promise<{ results: TMDBKeyword[] }> {
    const params = this.addApiKey(new URLSearchParams({ query }));
    const response = await this.fetchWithPolicy(`${BASE_URL}/search/keyword?${params}`);

    if (!response.ok) {
      throw new Error(`Failed to search keywords: ${response.status}`);
    }

    return response.json();
  }

  async getMovieKeywords(movieId: number): Promise<TMDBKeyword[]> {
    const params = this.addApiKey(new URLSearchParams());
    const response = await this.fetchWithPolicy(`${BASE_URL}/movie/${movieId}/keywords?${params}`);

    if (!response.ok) {
      throw new Error(`Failed to get movie keywords: ${response.status}`);
    }

    const data = await response.json();
    return data?.keywords || [];
  }

  async getTVKeywords(tvId: number): Promise<TMDBKeyword[]> {
    const params = this.addApiKey(new URLSearchParams());
    const response = await this.fetchWithPolicy(`${BASE_URL}/tv/${tvId}/keywords?${params}`);

    if (!response.ok) {
      throw new Error(`Failed to get TV keywords: ${response.status}`);
    }

    const data = await response.json();
    return data?.results || [];
  }

  private async getMediaList(
    path: string,
    mediaType: 'movie' | 'tv',
    page: number,
  ): Promise<TMDBSearchResult> {
    const params = this.addApiKey(new URLSearchParams({ page: String(page) }));
    const response = await this.fetchWithPolicy(`${BASE_URL}${path}?${params}`);

    if (!response.ok) {
      throw new Error(`Failed to load TMDB list: ${response.status}`);
    }

    const data = await response.json();
    return {
      ...data,
      results: (data.results || []).map((item: TMDBMovie | TMDBTVShow) => ({
        ...item,
        media_type: mediaType,
      })),
    };
  }

  getMovieRecommendations(movieId: number, page = 1) {
    return this.getMediaList(`/movie/${movieId}/recommendations`, 'movie', page);
  }

  getTVRecommendations(tvId: number, page = 1) {
    return this.getMediaList(`/tv/${tvId}/recommendations`, 'tv', page);
  }

  getSimilarMovies(movieId: number, page = 1) {
    return this.getMediaList(`/movie/${movieId}/similar`, 'movie', page);
  }

  getSimilarTV(tvId: number, page = 1) {
    return this.getMediaList(`/tv/${tvId}/similar`, 'tv', page);
  }

  // Discover
  private buildDiscoverParams(options: TMDBDiscoverOptions): URLSearchParams {
    const params = this.addApiKey(new URLSearchParams({
      page: String(options.page ?? 1),
      sort_by: options.sortBy ?? 'popularity.desc',
      include_adult: 'false',
    }));

    if (options.genreIds?.length) {
      params.append(
        'with_genres',
        options.genreIds.join(options.genreMode === 'all' ? ',' : '|'),
      );
    }
    if (options.keywordIds?.length) {
      params.append(
        'with_keywords',
        options.keywordIds.join(options.keywordMode === 'all' ? ',' : '|'),
      );
    }
    if (options.minVoteCount != null) {
      params.append('vote_count.gte', String(options.minVoteCount));
    }
    if (options.minVoteAverage != null) {
      params.append('vote_average.gte', String(options.minVoteAverage));
    }

    return params;
  }

  async discoverMoviesAdvanced(
    options: TMDBDiscoverOptions = {},
  ): Promise<TMDBSearchResult> {
    const params = this.buildDiscoverParams(options);
    if (options.releaseDateGte) {
      params.append('primary_release_date.gte', options.releaseDateGte);
    }
    if (options.releaseDateLte) {
      params.append('primary_release_date.lte', options.releaseDateLte);
    }

    const response = await this.fetchWithPolicy(`${BASE_URL}/discover/movie?${params}`);

    if (!response.ok) {
      throw new Error(`Failed to discover movies: ${response.status}`);
    }

    const data = await response.json();
    return {
      ...data,
      results: (data.results || []).map((item: TMDBMovie) => ({
        ...item,
        media_type: 'movie' as const,
      })),
    };
  }

  async discoverTVAdvanced(
    options: TMDBDiscoverOptions = {},
  ): Promise<TMDBSearchResult> {
    const params = this.buildDiscoverParams(options);
    if (options.releaseDateGte) {
      params.append('first_air_date.gte', options.releaseDateGte);
    }
    if (options.releaseDateLte) {
      params.append('first_air_date.lte', options.releaseDateLte);
    }

    const response = await this.fetchWithPolicy(`${BASE_URL}/discover/tv?${params}`);

    if (!response.ok) {
      throw new Error(`Failed to discover TV shows: ${response.status}`);
    }

    const data = await response.json();
    return {
      ...data,
      results: (data.results || []).map((item: TMDBTVShow) => ({
        ...item,
        media_type: 'tv' as const,
      })),
    };
  }

  async discoverMovies(
    genreId?: number,
    page: number = 1,
  ): Promise<TMDBSearchResult> {
    const params = this.addApiKey(new URLSearchParams({
      page: String(page),
      sort_by: 'popularity.desc',
      include_adult: 'false',
    }));

    if (genreId) {
      params.append('with_genres', String(genreId));
    }

    const response = await this.fetchWithPolicy(`${BASE_URL}/discover/movie?${params}`);

    if (!response.ok) {
      throw new Error(`Failed to discover movies: ${response.status}`);
    }

    const data = await response.json();
    return {
      ...data,
      results: data.results.map((item: TMDBMovie) => ({
        ...item,
        media_type: 'movie' as const,
      })),
    };
  }

  async discoverTV(
    genreId?: number,
    page: number = 1,
  ): Promise<TMDBSearchResult> {
    const params = this.addApiKey(new URLSearchParams({
      page: String(page),
      sort_by: 'popularity.desc',
      include_adult: 'false',
    }));

    if (genreId) {
      params.append('with_genres', String(genreId));
    }

    const response = await this.fetchWithPolicy(`${BASE_URL}/discover/tv?${params}`);

    if (!response.ok) {
      throw new Error(`Failed to discover TV shows: ${response.status}`);
    }

    const data = await response.json();
    return {
      ...data,
      results: data.results.map((item: TMDBTVShow) => ({
        ...item,
        media_type: 'tv' as const,
      })),
    };
  }

  // Image URLs
  static getPosterUrl(
    posterPath: string | null,
    size: 'w92' | 'w154' | 'w185' | 'w342' | 'w500' | 'w780' | 'original' = 'w500',
  ): string | null {
    if (!posterPath) return null;
    return `${IMAGE_BASE_URL}/${size}${posterPath}`;
  }

  static getBackdropUrl(
    backdropPath: string | null,
    size: 'w300' | 'w780' | 'w1280' | 'original' = 'w1280',
  ): string | null {
    if (!backdropPath) return null;
    return `${IMAGE_BASE_URL}/${size}${backdropPath}`;
  }

  static getProfileUrl(
    profilePath: string | null,
    size: 'w45' | 'w185' | 'h632' | 'original' = 'w185',
  ): string | null {
    if (!profilePath) return null;
    return `${IMAGE_BASE_URL}/${size}${profilePath}`;
  }

  static getStillUrl(
    stillPath: string | null,
    size: 'w92' | 'w185' | 'w300' | 'original' = 'w300',
  ): string | null {
    if (!stillPath) return null;
    return `${IMAGE_BASE_URL}/${size}${stillPath}`;
  }

  static getLogoUrl(
    logoPath: string | null,
    size: 'w45' | 'w92' | 'w154' | 'w185' | 'w300' | 'w500' | 'original' = 'w500',
  ): string | null {
    if (!logoPath) return null;
    return `${IMAGE_BASE_URL}/${size}${logoPath}`;
  }
}
