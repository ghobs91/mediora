import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  FlatList,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { useServices, useSettings } from '../context';
import { useResponsiveColumns } from '../hooks';
import {
  applyAvailabilityOverrides,
  candidateKey,
  deriveGenres,
  filterCandidates,
  GeniusAvailability,
  GeniusBrowseService,
  describeGeniusError,
  GeniusCandidate,
  GeniusFilters,
  getCollectionById,
  pickBatch,
} from '../services/geniusBrowse';
import { FocusableButton } from '../components/FocusableButton';
import { FilterOption, FilterPills } from '../components/FilterPills';
import { GeniusResultCard } from '../components/GeniusResultCard';
import {
  RootStackParamList,
  TMDBMovie,
  TMDBTVShow,
} from '../types';
import { scaleFontSize, scaleSize } from '../utils/scaling';

type GeniusBrowseRouteProp = RouteProp<RootStackParamList, 'GeniusBrowse'>;

const PAGE_SIZE = 18;

const TYPE_OPTIONS: FilterOption[] = [
  { value: 'all', label: 'All' },
  { value: 'movie', label: 'Movies' },
  { value: 'tv', label: 'TV Shows' },
];

const AVAILABILITY_OPTIONS: FilterOption[] = [
  { value: 'all', label: 'All' },
  { value: 'available', label: 'Available Now' },
  { value: 'requestable', label: 'Requestable' },
];

const DEFAULT_FILTERS: GeniusFilters = {
  type: 'all',
  genreId: null,
  availability: 'all',
};

function toTMDBItem(candidate: GeniusCandidate): TMDBMovie | TMDBTVShow {
  const shared = {
    id: candidate.tmdbId,
    overview: candidate.overview,
    poster_path: candidate.posterPath,
    backdrop_path: candidate.backdropPath,
    vote_average: candidate.voteAverage,
    vote_count: candidate.voteCount,
    popularity: candidate.popularity,
    genre_ids: candidate.genreIds,
  };

  if (candidate.mediaType === 'movie') {
    return {
      ...shared,
      title: candidate.title,
      original_title: candidate.title,
      release_date: candidate.releaseDate,
      adult: false,
      media_type: 'movie',
    };
  }

  return {
    ...shared,
    name: candidate.title,
    original_name: candidate.title,
    first_air_date: candidate.releaseDate,
    origin_country: [],
    media_type: 'tv',
  };
}

function SkeletonGrid({
  columns,
  cardWidth,
  isMobile,
  gap,
}: {
  columns: number;
  cardWidth: number;
  isMobile: boolean;
  gap: number;
}) {
  const opacity = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.62,
          duration: 750,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.3,
          duration: 750,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <View style={[styles.skeletonGrid, { gap }]}>
      {Array.from({ length: columns * 2 }).map((_, index) => (
        <Animated.View
          key={index}
          style={{ width: cardWidth, opacity, marginBottom: gap }}>
          <View
            style={[
              styles.skeletonPoster,
              {
                width: cardWidth,
                height: cardWidth * 1.5,
                borderRadius: isMobile ? 10 : scaleSize(14),
              },
            ]}
          />
          <View style={[styles.skeletonLine, { width: cardWidth * 0.8 }]} />
          <View style={[styles.skeletonLine, styles.skeletonLineShort, { width: cardWidth * 0.45 }]} />
        </Animated.View>
      ))}
    </View>
  );
}

export function GeniusBrowseScreen() {
  const route = useRoute<GeniusBrowseRouteProp>();
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { isMobile, numColumns, windowWidth } = useResponsiveColumns();
  const {
    tmdb,
    jellyfin,
    radarr,
    sonarr,
  } = useServices();
  const { settings } = useSettings();

  const collection = route.params?.collectionId
    ? getCollectionById(route.params.collectionId)
    : undefined;
  const seed = route.params?.seed;
  const seedKey = seed ? `${seed.mediaType}:${seed.item.id}` : '';
  const seedTitle = seed
    ? (seed.item as TMDBMovie).title ??
      (seed.item as TMDBTVShow).name ??
      'this title'
    : '';

  const engine = useMemo(
    () =>
      tmdb ? new GeniusBrowseService(tmdb, jellyfin, radarr, sonarr) : null,
    [tmdb, jellyfin, radarr, sonarr],
  );
  const engineRef = useRef(engine);
  engineRef.current = engine;

  const [pool, setPool] = useState<GeniusCandidate[]>([]);
  const [filters, setFilters] = useState<GeniusFilters>(DEFAULT_FILTERS);
  const [visible, setVisible] = useState<GeniusCandidate[]>([]);
  const [seen, setSeen] = useState<string[]>([]);
  const [overrides, setOverrides] = useState<
    Record<string, GeniusAvailability>
  >({});
  const [pendingKeys, setPendingKeys] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [shuffleFocused, setShuffleFocused] = useState(false);
  const [backFocused, setBackFocused] = useState(false);
  const [seedFocused, setSeedFocused] = useState(false);
  const requestGeneration = useRef(0);

  const horizontalPadding = isMobile
    ? 16
    : Platform.isTV
      ? scaleSize(52)
      : 28;
  const gap = isMobile ? 12 : scaleSize(20);
  const columns = isMobile
    ? 2
    : Math.max(3, Math.min(6, numColumns));
  const availableWidth = windowWidth - horizontalPadding * 2;
  const cardWidth = Math.floor(
    (availableWidth - gap * (columns - 1)) / columns,
  );

  const load = useCallback(async () => {
    const generation = requestGeneration.current + 1;
    requestGeneration.current = generation;
    setLoading(true);
    setError(null);
    setNote(null);
    setPool([]);
    setVisible([]);
    setSeen([]);
    setOverrides({});
    setPendingKeys({});
    setFilters(DEFAULT_FILTERS);

    try {
      const currentEngine = engineRef.current;
      if (!currentEngine) {
        throw new Error('TMDB is not configured. Add an API key in Settings.');
      }
      let result: GeniusCandidate[];
      if (collection) {
        result = await currentEngine.loadCollectionPool(collection.id);
      } else if (seed) {
        result = await currentEngine.loadSeedPool(seed.item, seed.mediaType);
      } else if (route.params?.collectionId) {
        throw new Error('This collection is no longer available.');
      } else {
        throw new Error('No Genius Browse seed was provided.');
      }
      if (generation !== requestGeneration.current) return;

      setPool(result);
      const batch = pickBatch(
        filterCandidates(result, DEFAULT_FILTERS),
        [],
        PAGE_SIZE,
      );
      setVisible(batch.items);
      setSeen(batch.seenIds);
    } catch (err) {
      if (generation !== requestGeneration.current) return;
      setError(describeGeniusError(err));
    } finally {
      if (generation === requestGeneration.current) {
        setLoading(false);
      }
    }
    // `collection` is a stable object from GENIUS_COLLECTIONS.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collection, seedKey, seed]);

  useEffect(() => {
    load();
    return () => {
      requestGeneration.current += 1;
    };
  }, [load]);

  const effectivePool = useMemo(
    () => applyAvailabilityOverrides(pool, overrides),
    [pool, overrides],
  );
  const filteredPool = useMemo(
    () => filterCandidates(effectivePool, filters),
    [effectivePool, filters],
  );
  const genres = useMemo(() => deriveGenres(effectivePool), [effectivePool]);
  const genreOptions: FilterOption[] = useMemo(
    () => [
      { value: 'all', label: 'All Genres' },
      ...genres.map(genre => ({
        value: String(genre.id),
        label: genre.name,
      })),
    ],
    [genres],
  );
  const seenSet = useMemo(() => new Set(seen), [seen]);
  const displayItems = useMemo(
    () => applyAvailabilityOverrides(visible, overrides),
    [visible, overrides],
  );
  const hasMore = useMemo(
    () =>
      filteredPool.some(
        candidate => !seenSet.has(candidateKey(candidate)),
      ),
    [filteredPool, seenSet],
  );

  const applyFilters = useCallback(
    (nextFilters: GeniusFilters) => {
      setFilters(nextFilters);
      setNote(null);
      const nextPool = filterCandidates(
        applyAvailabilityOverrides(pool, overrides),
        nextFilters,
      );
      // Keep the session's seen set: switching filters must not replay titles
      // that were already surfaced a moment ago.
      const batch = pickBatch(nextPool, seen, PAGE_SIZE);
      setVisible(batch.items);
      setSeen(Array.from(new Set([...seen, ...batch.items.map(candidateKey)])));
    },
    [pool, overrides, seen],
  );

  const handleShuffle = useCallback(() => {
    if (loading || error) return;
    const batch = pickBatch(filteredPool, seen, PAGE_SIZE);
    const currentKeys = new Set(visible.map(candidateKey));
    let items = batch.items.filter(
      candidate => !currentKeys.has(candidateKey(candidate)),
    );
    let recycled = batch.recycled;

    if (items.length < PAGE_SIZE) {
      const chosen = new Set([...seen, ...items.map(candidateKey)]);
      for (const candidate of filteredPool) {
        if (items.length >= PAGE_SIZE) break;
        const key = candidateKey(candidate);
        if (chosen.has(key) || currentKeys.has(key)) continue;
        chosen.add(key);
        items.push(candidate);
        recycled = true;
      }
    }

    // A very narrow pool can leave no unseen title at all; repeating the
    // current slice is better than blanking the grid.
    if (items.length === 0) items = batch.items;

    setVisible(items);
    setSeen(Array.from(new Set([...seen, ...items.map(candidateKey)])));
    setNote(
      recycled
        ? 'Fresh picks are running low — cycling back through the top of this mix.'
        : null,
    );
  }, [loading, error, filteredPool, seen, visible]);

  const handleLoadMore = useCallback(() => {
    if (loading || error || !hasMore) return;
    const batch = pickBatch(filteredPool, seen, PAGE_SIZE);
    const currentKeys = new Set(visible.map(candidateKey));
    const additions = batch.items.filter(
      candidate => !currentKeys.has(candidateKey(candidate)),
    );
    if (additions.length === 0) return;
    setVisible(prev => [...prev, ...additions]);
    setSeen(Array.from(new Set([...seen, ...additions.map(candidateKey)])));
  }, [loading, error, hasMore, filteredPool, seen, visible]);

  const handlePress = useCallback(
    async (candidate: GeniusCandidate) => {
      const key = candidateKey(candidate);
      if (pendingKeys[key]) return;

      if (candidate.availability === 'available') {
        if (candidate.jellyfinItem) {
          navigation.navigate('ItemDetails', { item: candidate.jellyfinItem });
        } else {
          navigation.navigate('TMDBDetails', {
            item: toTMDBItem(candidate),
            mediaType: candidate.mediaType,
          });
        }
        return;
      }
      if (candidate.availability === 'requested') {
        navigation.navigate('TMDBDetails', {
          item: toTMDBItem(candidate),
          mediaType: candidate.mediaType,
        });
        return;
      }

      if (candidate.mediaType === 'movie' && !radarr) {
        Alert.alert(
          'Movie requests unavailable',
          'Connect Radarr in Settings to request movies.',
        );
        return;
      }
      if (candidate.mediaType === 'tv' && !sonarr) {
        Alert.alert(
          'TV requests unavailable',
          'Connect Sonarr in Settings to request shows.',
        );
        return;
      }

      setPendingKeys(prev => ({ ...prev, [key]: true }));
      try {
        const currentEngine = engineRef.current;
        if (!currentEngine) {
          throw new Error('TMDB is not configured. Add an API key in Settings.');
        }
        await currentEngine.requestTitle(candidate, { settings });
        setOverrides(prev => ({ ...prev, [key]: 'requested' }));
      } catch (err) {
        Alert.alert(
          'Request failed',
          err instanceof Error
            ? err.message
            : 'The request could not be sent. Check your server settings and try again.',
        );
      } finally {
        setPendingKeys(prev => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
      }
    },
    [navigation, pendingKeys, radarr, settings, sonarr],
  );

  const openSeed = useCallback(() => {
    if (!seed) return;
    navigation.navigate('TMDBDetails', {
      item: seed.item,
      mediaType: seed.mediaType,
    });
  }, [navigation, seed]);

  const resetFilters = useCallback(
    () => applyFilters(DEFAULT_FILTERS),
    [applyFilters],
  );

  const header = (
    <View>
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          onFocus={() => setBackFocused(true)}
          onBlur={() => setBackFocused(false)}
          style={[styles.backButton, backFocused && styles.circleFocused]}
          accessibilityRole="button"
          accessibilityLabel="Go back">
          <Icon
            name="chevron-back"
            size={isMobile ? 20 : scaleFontSize(26)}
            color="#f5f5f7"
          />
        </TouchableOpacity>
        <View style={styles.kickerRow}>
          <Icon name="sparkles" size={isMobile ? 12 : scaleFontSize(16)} color="#c084fc" />
          <Text style={[styles.kicker, { fontSize: isMobile ? 10 : scaleFontSize(13) }]}>
            GENIUS BROWSE
          </Text>
        </View>
        <TouchableOpacity
          onPress={handleShuffle}
          onFocus={() => setShuffleFocused(true)}
          onBlur={() => setShuffleFocused(false)}
          disabled={loading || !!error}
          style={[
            styles.shuffleButton,
            shuffleFocused && styles.shuffleButtonFocused,
            (loading || !!error) && styles.disabled,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Shuffle recommendations">
          <Icon name="shuffle" size={isMobile ? 15 : scaleFontSize(20)} color="#f3e8ff" />
          <Text style={[styles.shuffleText, { fontSize: isMobile ? 12 : scaleFontSize(16) }]}>
            Shuffle
          </Text>
        </TouchableOpacity>
      </View>

      <Text
        style={[
          styles.title,
          { fontSize: isMobile ? 24 : scaleFontSize(40), lineHeight: isMobile ? 29 : scaleFontSize(47) },
        ]}
        numberOfLines={2}>
        {collection ? collection.title : `Based on ${seedTitle}`}
      </Text>
      <Text
        style={[styles.subtitle, { fontSize: isMobile ? 12 : scaleFontSize(16) }]}>
        {collection
          ? collection.subtitle
          : 'Matched on shared tone, themes, cast, era and format.'}
      </Text>

      {seed ? (
        <TouchableOpacity
          onPress={openSeed}
          onFocus={() => setSeedFocused(true)}
          onBlur={() => setSeedFocused(false)}
          style={[styles.seedLink, seedFocused && styles.seedLinkFocused]}
          accessibilityRole="button"
          accessibilityLabel={`Open seed title ${seedTitle}`}>
          <Icon name="bookmark" size={isMobile ? 11 : scaleFontSize(14)} color="#c4b5fd" />
          <Text style={[styles.seedLinkText, { fontSize: isMobile ? 11 : scaleFontSize(14) }]}>
            View seed title
          </Text>
        </TouchableOpacity>
      ) : null}

      <View style={styles.filterBlock}>
        <FilterPills
          label="Type"
          options={TYPE_OPTIONS}
          value={filters.type}
          onChange={value =>
            applyFilters({ ...filters, type: value as GeniusFilters['type'] })
          }
          isMobile={isMobile}
        />
        <FilterPills
          label="Genre"
          options={genreOptions}
          value={filters.genreId == null ? 'all' : String(filters.genreId)}
          onChange={value =>
            applyFilters({
              ...filters,
              genreId: value === 'all' ? null : Number(value),
            })
          }
          isMobile={isMobile}
        />
        <FilterPills
          label="Availability"
          options={AVAILABILITY_OPTIONS}
          value={filters.availability}
          onChange={value =>
            applyFilters({
              ...filters,
              availability: value as GeniusFilters['availability'],
            })
          }
          isMobile={isMobile}
        />
      </View>

      {!loading && !error ? (
        <Text style={[styles.countLine, { fontSize: isMobile ? 11 : scaleFontSize(14) }]}>
          {filteredPool.length} {filteredPool.length === 1 ? 'match' : 'matches'} · showing{' '}
          {visible.length}
        </Text>
      ) : null}
      {note ? (
        <Text style={[styles.note, { fontSize: isMobile ? 11 : scaleFontSize(14) }]}>
          {note}
        </Text>
      ) : null}
    </View>
  );

  const emptyContent = loading ? (
    <SkeletonGrid
      columns={columns}
      cardWidth={cardWidth}
      isMobile={isMobile}
      gap={gap}
    />
  ) : error ? (
    <View style={styles.stateBox}>
      <Icon name="cloud-offline-outline" size={isMobile ? 30 : scaleFontSize(52)} color="#fca5a5" />
      <Text style={[styles.stateTitle, { fontSize: isMobile ? 16 : scaleFontSize(24) }]}>
        This mix didn't come together
      </Text>
      <Text style={[styles.stateBody, { fontSize: isMobile ? 12 : scaleFontSize(15) }]}>
        {error}
      </Text>
      <FocusableButton
        title={
          !tmdb || /api key/i.test(error) ? 'Open Settings' : 'Try Again'
        }
        icon={!tmdb || /api key/i.test(error) ? 'settings-outline' : 'refresh'}
        onPress={
          !tmdb || /api key/i.test(error)
            ? () => navigation.navigate('Settings')
            : load
        }
        variant="primary"
        size={isMobile ? 'small' : 'medium'}
        style={styles.stateButton}
      />
    </View>
  ) : (
    <View style={styles.stateBox}>
      <Icon name="options-outline" size={isMobile ? 30 : scaleFontSize(52)} color="#a1a1b5" />
      <Text style={[styles.stateTitle, { fontSize: isMobile ? 16 : scaleFontSize(24) }]}>
        No titles match these filters
      </Text>
      <Text style={[styles.stateBody, { fontSize: isMobile ? 12 : scaleFontSize(15) }]}>
        Try another genre or availability combination.
      </Text>
      <FocusableButton
        title="Reset Filters"
        icon="close-circle-outline"
        onPress={resetFilters}
        variant="secondary"
        size={isMobile ? 'small' : 'medium'}
        style={styles.stateButton}
      />
    </View>
  );

  return (
    <View style={styles.container}>
      <FlatList
        key={`genius-grid-${columns}`}
        data={displayItems}
        numColumns={columns}
        keyExtractor={candidateKey}
        renderItem={({ item, index }) => (
          <View style={{ width: cardWidth, marginBottom: gap }}>
            <GeniusResultCard
              candidate={item}
              width={cardWidth}
              isMobile={isMobile}
              pending={!!pendingKeys[candidateKey(item)]}
              hasTVPreferredFocus={index === 0 && !loading}
              onPress={() => handlePress(item)}
              onLongPress={() =>
                navigation.navigate('TMDBDetails', {
                  item: toTMDBItem(item),
                  mediaType: item.mediaType,
                })
              }
            />
          </View>
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={emptyContent}
        columnWrapperStyle={columns > 1 ? { gap } : undefined}
        contentContainerStyle={{
          paddingTop: isMobile ? insets.top + 12 : insets.top + scaleSize(24),
          paddingBottom: insets.bottom + scaleSize(48),
          paddingHorizontal: horizontalPadding,
        }}
        showsVerticalScrollIndicator={false}
        focusable={false}
        ListFooterComponent={
          loading ? null : error ? null : visible.length > 0 ? (
            <View style={styles.footer}>
              {hasMore ? (
                <FocusableButton
                  title="Load More"
                  icon="chevron-down"
                  onPress={handleLoadMore}
                  variant="secondary"
                  size={isMobile ? 'small' : 'medium'}
                />
              ) : (
                <Text
                  style={[
                    styles.endText,
                    { fontSize: isMobile ? 11 : scaleFontSize(14) },
                  ]}>
                  That's the whole mix. Shuffle to cycle through it again.
                </Text>
              )}
            </View>
          ) : null
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#07070b',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  circleFocused: {
    borderColor: '#c084fc',
    backgroundColor: 'rgba(168,85,247,0.3)',
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  kicker: {
    color: '#c084fc',
    fontWeight: '800',
    letterSpacing: 1.6,
  },
  shuffleButtonFocused: {
    borderColor: '#f3e8ff',
    backgroundColor: 'rgba(168,85,247,0.45)',
    transform: [{ scale: 1.04 }],
  },
  shuffleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 999,
    backgroundColor: 'rgba(168,85,247,0.25)',
    borderWidth: 1.5,
    borderColor: 'rgba(192,132,252,0.6)',
  },
  disabled: {
    opacity: 0.45,
  },
  shuffleText: {
    color: '#f3e8ff',
    fontWeight: '700',
  },
  title: {
    color: '#fdfdfd',
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  subtitle: {
    color: '#a7a7b6',
    marginTop: 6,
    fontWeight: '500',
  },
  seedLink: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(139,92,246,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(167,139,250,0.35)',
  },
  seedLinkFocused: {
    borderColor: '#c084fc',
    backgroundColor: 'rgba(139,92,246,0.32)',
  },
  seedLinkText: {
    color: '#ddd6fe',
    fontWeight: '600',
  },
  filterBlock: {
    marginTop: 6,
    marginBottom: 4,
  },
  countLine: {
    color: '#85859a',
    marginTop: 12,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  note: {
    color: '#d8b4fe',
    marginTop: 6,
    fontWeight: '600',
  },
  skeletonGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 18,
  },
  skeletonPoster: {
    backgroundColor: 'rgba(255,255,255,0.09)',
  },
  skeletonLine: {
    height: 10,
    borderRadius: 5,
    backgroundColor: 'rgba(255,255,255,0.09)',
    marginTop: 8,
  },
  skeletonLineShort: {
    marginTop: 6,
  },
  stateBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    paddingHorizontal: 24,
    marginTop: 18,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.035)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  stateTitle: {
    color: '#f4f4f8',
    fontWeight: '700',
    marginTop: 12,
    textAlign: 'center',
  },
  stateBody: {
    color: '#9b9ba7',
    marginTop: 6,
    textAlign: 'center',
    lineHeight: 20,
  },
  stateButton: {
    marginTop: 18,
  },
  footer: {
    alignItems: 'center',
    paddingTop: 24,
    paddingBottom: 8,
  },
  endText: {
    color: '#77778a',
    fontWeight: '500',
  },
});

export default GeniusBrowseScreen;
