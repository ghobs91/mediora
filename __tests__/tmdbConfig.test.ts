import { TMDBService } from '../src/services/tmdb';

describe('TMDBService configuration', () => {
  it('is unconfigured when no key is supplied', () => {
    expect(new TMDBService().isConfigured).toBe(false);
  });

  it('reports configured when a key is supplied', () => {
    expect(new TMDBService('abc123').isConfigured).toBe(true);
  });

  it('fails with a readable error before touching the network without a key', async () => {
    await expect(new TMDBService().searchMovies('dune')).rejects.toThrow(
      'TMDB API key is not configured',
    );
  });
});
