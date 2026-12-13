import {
  applyAvailabilityOverrides,
  buildSeedProfile,
  candidateKey,
  deriveGenres,
  filterCandidates,
  GeniusCandidate,
  GeniusCollection,
  GeniusFilters,
  pickBatch,
  scoreCandidate,
} from '../src/services/geniusBrowse';

function candidate(
  overrides: Partial<GeniusCandidate> & { tmdbId: number },
): GeniusCandidate {
  return {
    mediaType: 'movie',
    title: `Title ${overrides.tmdbId}`,
    overview: '',
    posterPath: '/poster.jpg',
    backdropPath: null,
    releaseDate: '2005-01-01',
    releaseYear: 2005,
    voteAverage: 7.5,
    voteCount: 500,
    popularity: 30,
    genreIds: [18],
    runtime: 110,
    seasonCount: null,
    tvdbId: null,
    keywordIds: [],
    castIds: [],
    directorIds: [],
    source: 'discover',
    matchReasons: [],
    score: 0,
    availability: 'requestable',
    ...overrides,
  };
}

const profile = {
  genres: [18, 53],
  keywords: [100, 200, 300],
  castIds: [1, 2, 3],
  directorIds: [42],
  decade: 2000,
  runtime: 110,
  seasonCount: null,
  voteAverage: 8,
};

describe('scoreCandidate', () => {
  it('is deterministic for identical inputs', () => {
    const item = candidate({ tmdbId: 1, keywordIds: [100], genreIds: [18] });
    const first = scoreCandidate(item, profile, 'recommendation');
    const second = scoreCandidate(item, profile, 'recommendation');
    expect(first).toEqual(second);
  });

  it('rewards a shared director with an explainable reason', () => {
    const shared = scoreCandidate(
      candidate({ tmdbId: 2, directorIds: [42], genreIds: [18] }),
      profile,
      'recommendation',
    );
    const unrelated = scoreCandidate(
      candidate({ tmdbId: 3, directorIds: [99], genreIds: [18] }),
      profile,
      'recommendation',
    );
    expect(shared.score).toBeGreaterThan(unrelated.score);
    expect(shared.reasons).toContain('Same director');
  });

  it('boosts keyword and recommendation-list overlap', () => {
    const aligned = scoreCandidate(
      candidate({
        tmdbId: 4,
        keywordIds: [100, 200, 300],
        genreIds: [18, 53],
      }),
      profile,
      'recommendation',
    );
    const loose = scoreCandidate(
      candidate({ tmdbId: 5, keywordIds: [], genreIds: [18] }),
      profile,
      'similar',
    );
    expect(aligned.score).toBeGreaterThan(loose.score);
    expect(aligned.reasons).toContain('Similar themes');
  });

  it('adds the collection vibe reason when a theme bonus applies', () => {
    const result = scoreCandidate(candidate({ tmdbId: 6 }), profile, 'discover', 1.2);
    expect(result.reasons).toContain('Matches this vibe');
  });
});

describe('filterCandidates', () => {
  const pool = [
    candidate({ tmdbId: 1, mediaType: 'movie', genreIds: [18], availability: 'available' }),
    candidate({ tmdbId: 2, mediaType: 'tv', genreIds: [35], availability: 'requested' }),
    candidate({ tmdbId: 3, mediaType: 'movie', genreIds: [53], availability: 'requestable' }),
  ];

  it('filters by media type', () => {
    const filters: GeniusFilters = { type: 'tv', genreId: null, availability: 'all' };
    expect(filterCandidates(pool, filters).map(item => item.tmdbId)).toEqual([2]);
  });

  it('filters by genre id', () => {
    const filters: GeniusFilters = { type: 'all', genreId: 53, availability: 'all' };
    expect(filterCandidates(pool, filters).map(item => item.tmdbId)).toEqual([3]);
  });

  it('filters by availability, keeping requested titles requestable', () => {
    const available: GeniusFilters = {
      type: 'all',
      genreId: null,
      availability: 'available',
    };
    const requestable: GeniusFilters = {
      type: 'all',
      genreId: null,
      availability: 'requestable',
    };
    expect(filterCandidates(pool, available).map(item => item.tmdbId)).toEqual([1]);
    expect(filterCandidates(pool, requestable).map(item => item.tmdbId)).toEqual([2, 3]);
  });
});

describe('pickBatch', () => {
  const pool = [1, 2, 3, 4, 5].map(tmdbId => candidate({ tmdbId }));

  it('returns fresh slices before recycling', () => {
    const first = pickBatch(pool, [], 2);
    expect(first.items.map(item => item.tmdbId)).toEqual([1, 2]);
    expect(first.recycled).toBe(false);

    const second = pickBatch(pool, first.seenIds, 2);
    expect(second.items.map(item => item.tmdbId)).toEqual([3, 4]);
    expect(second.recycled).toBe(false);
  });

  it('tops up with older candidates once the pool is exhausted', () => {
    const seen = ['movie:1', 'movie:2', 'movie:3', 'movie:4'];
    const batch = pickBatch(pool, seen, 2);
    expect(batch.recycled).toBe(true);
    expect(batch.items.map(item => item.tmdbId)).toEqual([5, 1]);
  });

  it('does not repeat within a session until it recycles', () => {
    let seen: string[] = [];
    const shown: number[] = [];
    for (let index = 0; index < 2; index += 1) {
      const batch = pickBatch(pool, seen, 2);
      batch.items.forEach(item => shown.push(item.tmdbId));
      seen = batch.seenIds;
    }
    expect(new Set(shown).size).toBe(shown.length);
  });
});

describe('availability overrides', () => {
  it('returns a new pool with optimistic states applied', () => {
    const pool = [candidate({ tmdbId: 1 }), candidate({ tmdbId: 2 })];
    const next = applyAvailabilityOverrides(pool, { 'movie:1': 'requested' });
    expect(next[0].availability).toBe('requested');
    expect(next[1].availability).toBe('requestable');
    expect(pool[0].availability).toBe('requestable');
  });
});

describe('deriveGenres', () => {
  it('orders genres by frequency and labels known ids', () => {
    const pool = [
      candidate({ tmdbId: 1, genreIds: [18, 53] }),
      candidate({ tmdbId: 2, genreIds: [18] }),
      candidate({ tmdbId: 3, genreIds: [35] }),
    ];
    const genres = deriveGenres(pool);
    expect(genres[0]).toEqual({ id: 18, name: 'Drama' });
    expect(genres.map(genre => genre.id)).toEqual([18, 35, 53]);
  });
});

describe('seed profile', () => {
  it('extracts keywords, credits, era and format from TMDB details', () => {
    const details = {
      id: 9,
      title: 'Seed',
      overview: '',
      release_date: '1994-09-10',
      genres: [{ id: 18, name: 'Drama' }],
      vote_average: 8.4,
      runtime: 142,
      credits: {
        cast: [{ id: 7 }, { id: 8 }],
        crew: [{ id: 11, job: 'Director' }, { id: 12, job: 'Writer' }],
      },
      keywords: { keywords: [{ id: 500, name: 'prison' }] },
    } as any;

    const result = buildSeedProfile(details);
    expect(result.genres).toEqual([18]);
    expect(result.keywords).toEqual([500]);
    expect(result.castIds).toEqual([7, 8]);
    expect(result.directorIds).toEqual([11]);
    expect(result.decade).toBe(1990);
    expect(result.runtime).toBe(142);
  });
});

describe('collection definitions', () => {
  it('exposes unique ids and non-empty vibe copy', () => {
    // Imported lazily to keep the pure-function tests independent of the class.
    const { GENIUS_COLLECTIONS } = require('../src/services/geniusBrowse');
    const ids = new Set<string>();
    (GENIUS_COLLECTIONS as GeniusCollection[]).forEach(collection => {
      expect(collection.title.length).toBeGreaterThan(0);
      expect(collection.subtitle.length).toBeGreaterThan(0);
      expect(ids.has(collection.id)).toBe(false);
      ids.add(collection.id);
    });
  });

  it('builds stable candidate keys', () => {
    expect(candidateKey(candidate({ tmdbId: 12, mediaType: 'tv' }))).toBe('tv:12');
  });
});

describe('requestTitle', () => {
  const settings = {
    radarr: { rootFolderPath: '/movies', qualityProfileId: 4 },
    sonarr: { rootFolderPath: '/tv', qualityProfileId: 7 },
  } as any;

  it('adds a movie with the seeded Radarr defaults', async () => {
    const radarr = {
      checkMovieExists: jest.fn().mockResolvedValue(null),
      lookupMovieByTmdbId: jest.fn().mockResolvedValue({ title: 'Seed movie' }),
      addMovie: jest.fn().mockResolvedValue(undefined),
      getRootFolders: jest.fn(),
      getQualityProfiles: jest.fn(),
    };
    const { GeniusBrowseService } = require('../src/services/geniusBrowse');
    const service = new GeniusBrowseService({} as any, null, radarr as any, null);

    await service.requestTitle(candidate({ tmdbId: 11 }), { settings });

    expect(radarr.checkMovieExists).toHaveBeenCalledWith(11);
    expect(radarr.lookupMovieByTmdbId).toHaveBeenCalledWith(11);
    expect(radarr.addMovie).toHaveBeenCalledWith(
      { title: 'Seed movie' },
      {
        rootFolderPath: '/movies',
        qualityProfileId: 4,
        searchForMovie: true,
      },
    );
    expect(radarr.getRootFolders).not.toHaveBeenCalled();
  });

  it('falls back to the server defaults when settings are empty', async () => {
    const radarr = {
      checkMovieExists: jest.fn().mockResolvedValue(null),
      lookupMovieByTmdbId: jest.fn().mockResolvedValue({ title: 'Seed movie' }),
      addMovie: jest.fn(),
      getRootFolders: jest.fn().mockResolvedValue([{ path: '/server/movies' }]),
      getQualityProfiles: jest.fn().mockResolvedValue([{ id: 9 }]),
    };
    const { GeniusBrowseService } = require('../src/services/geniusBrowse');
    const service = new GeniusBrowseService({} as any, null, radarr as any, null);

    await service.requestTitle(candidate({ tmdbId: 12 }), { settings: {} as any });

    expect(radarr.addMovie).toHaveBeenCalledWith(
      { title: 'Seed movie' },
      {
        rootFolderPath: '/server/movies',
        qualityProfileId: 9,
        searchForMovie: true,
      },
    );
  });

  it('does not re-add a movie that is already tracked', async () => {
    const radarr = {
      checkMovieExists: jest.fn().mockResolvedValue({ id: 5 }),
      lookupMovieByTmdbId: jest.fn(),
      addMovie: jest.fn(),
    };
    const { GeniusBrowseService } = require('../src/services/geniusBrowse');
    const service = new GeniusBrowseService({} as any, null, radarr as any, null);

    await service.requestTitle(candidate({ tmdbId: 13 }), { settings });

    expect(radarr.addMovie).not.toHaveBeenCalled();
  });

  it('adds a show by TVDB id with season monitoring', async () => {
    const sonarr = {
      checkSeriesExists: jest.fn().mockResolvedValue(null),
      lookupSeriesByTvdbId: jest.fn().mockResolvedValue([{ title: 'Show' }]),
      addSeriesWithSeasons: jest.fn(),
      getRootFolders: jest.fn(),
      getQualityProfiles: jest.fn(),
    };
    const tmdb = { getTVDetails: jest.fn() };
    const { GeniusBrowseService } = require('../src/services/geniusBrowse');
    const service = new GeniusBrowseService(tmdb as any, null, null, sonarr as any);

    await service.requestTitle(
      candidate({ tmdbId: 14, mediaType: 'tv', tvdbId: 4242 }),
      { settings },
    );

    expect(sonarr.checkSeriesExists).toHaveBeenCalledWith(4242);
    expect(sonarr.lookupSeriesByTvdbId).toHaveBeenCalledWith(4242);
    expect(sonarr.addSeriesWithSeasons).toHaveBeenCalledWith(
      { title: 'Show' },
      {
        rootFolderPath: '/tv',
        qualityProfileId: 7,
        searchForMissingEpisodes: true,
      },
    );
    expect(tmdb.getTVDetails).not.toHaveBeenCalled();
  });

  it('refuses to request a title already in Jellyfin', async () => {
    const { GeniusBrowseService } = require('../src/services/geniusBrowse');
    const service = new GeniusBrowseService({} as any, null, null, null);
    await expect(
      service.requestTitle(candidate({ tmdbId: 15, availability: 'available' }), {
        settings,
      }),
    ).rejects.toThrow('already in your library');
  });
});
