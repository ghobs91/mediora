import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  ScrollView,
  FlatList,
  StyleSheet,
  Text,
  RefreshControl,
  Platform,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useServices } from '../context';
import { MediaRow, MediaCard, LoadingScreen, FeaturedCarousel, GeniusShelf } from '../components';
import { JellyfinItem, LocalMediaItem, TMDBMovie, TMDBTVShow } from '../types';
import { scaleSize, scaleFontSize } from '../utils/scaling';
import { useDeviceType } from '../hooks/useResponsive';
import { TMDBService } from '../services';

export function HomeScreen() {
  const navigation = useNavigation();
  const { jellyfin, localMedia, isJellyfinConnected, isLocalFilesEnabled } = useServices();
  const { isMobile } = useDeviceType();
  const insets = useSafeAreaInsets();
  const [resumeItems, setResumeItems] = useState<JellyfinItem[]>([]);
  const [nextUpItems, setNextUpItems] = useState<JellyfinItem[]>([]);
  const [latestMovies, setLatestMovies] = useState<JellyfinItem[]>([]);
  const [latestShows, setLatestShows] = useState<JellyfinItem[]>([]);
  const [localItems, setLocalItems] = useState<LocalMediaItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seriesBackdrops, setSeriesBackdrops] = useState<Map<string, string>>(new Map());

  const dynamicStyles = {
    contentContainer: {
      paddingTop: isMobile ? insets.top + 60 : scaleSize(52),
      // Clear the floating tab bar (bottom offset + 60pt bar + breathing room).
      paddingBottom: isMobile ? insets.bottom + 100 : scaleSize(64),
    },
    emptyContainer: {
      paddingTop: isMobile ? insets.top + 60 : scaleSize(52),
      padding: isMobile ? 24 : scaleSize(52),
    },
  };

  // The featured hero sits flush against the top of the screen, so pull it up
  // by the content container's top padding (which keeps the rest of the feed
  // clear of the window chrome).
  const topPadding = isMobile ? insets.top + 60 : scaleSize(52);

  const loadLocalMedia = useCallback(async () => {
    if (!localMedia) return;
    try {
      const items = await localMedia.scanAllDirectories();
      setLocalItems(items);
      console.log(`[HomeScreen] Loaded ${items.length} local media items`);
    } catch (err) {
      console.error('[HomeScreen] Failed to load local media:', err);
    }
  }, [localMedia]);

  const loadData = useCallback(async () => {
    if (!jellyfin) return;

    let isCancelled = false;
    setError(null);

    try {
      // Settle all three independently: a single failing/stalled endpoint
      // (e.g. an auth challenge on /Shows/NextUp) must not blank the whole
      // home screen. Only surface an error when every request failed.
      const results = await Promise.allSettled([
        jellyfin.getResumeItems(10),
        jellyfin.getNextUp(10),
        jellyfin.getLatestMedia(undefined, 20),
      ]);

      if (isCancelled) return;

      const [resumeResult, nextUpResult, latestResult] = results;
      if (results.every(result => result.status === 'rejected')) {
        const reason = results.find(
          (result): result is PromiseRejectedResult => result.status === 'rejected',
        )?.reason;
        throw reason instanceof Error ? reason : new Error('Failed to load media.');
      }

      const resume = resumeResult.status === 'fulfilled' ? resumeResult.value ?? [] : [];
      const nextUp = nextUpResult.status === 'fulfilled' ? nextUpResult.value ?? [] : [];
      const latest = latestResult.status === 'fulfilled' ? latestResult.value ?? [] : [];

      // Combine resume and next up candidates
      const allResumeCandidates = [...resume, ...nextUp];

      // Deduplicate items by SeriesId, keeping only the latest episode
      const seriesBestEpisodeMap = new Map<string, JellyfinItem>();
      const processedSeriesIds = new Set<string>();
      const processedItemIds = new Set<string>();

      // First pass: Find the "best" (latest) episode for each series
      allResumeCandidates.forEach(item => {
        if (item.Type !== 'Episode' || !item.SeriesId) return;

        const existingBest = seriesBestEpisodeMap.get(item.SeriesId);
        if (!existingBest) {
          seriesBestEpisodeMap.set(item.SeriesId, item);
        } else {
          // Compare to see which is "later"
          const currentSeason = item.ParentIndexNumber ?? -1;
          const currentEpisode = item.IndexNumber ?? -1;
          const bestSeason = existingBest.ParentIndexNumber ?? -1;
          const bestEpisode = existingBest.IndexNumber ?? -1;

          if (
            currentSeason > bestSeason ||
            (currentSeason === bestSeason && currentEpisode > bestEpisode)
          ) {
            seriesBestEpisodeMap.set(item.SeriesId, item);
          }
        }
      });

      // Second pass: Build final list preserving order of first appearance
      const finalResumeItems: JellyfinItem[] = [];

      allResumeCandidates.forEach(item => {
        // Skip if we've already included this specific item ID (handle exact duplicates)
        if (processedItemIds.has(item.Id)) return;

        if (item.Type === 'Episode' && item.SeriesId) {
          // Check if this series has already been added to the final list
          if (processedSeriesIds.has(item.SeriesId)) return;

          // Add the BEST episode for this series
          const bestEpisode = seriesBestEpisodeMap.get(item.SeriesId);
          if (bestEpisode) {
            finalResumeItems.push(bestEpisode);
            processedSeriesIds.add(item.SeriesId);
            processedItemIds.add(bestEpisode.Id);
            // Also mark the original item as processed so we don't try to add it again
            if (bestEpisode.Id !== item.Id) {
              processedItemIds.add(item.Id);
            }
          }
        } else {
          // Not an episode (or no SeriesId), just add it
          finalResumeItems.push(item);
          processedItemIds.add(item.Id);
        }
      });

      const finalResumeSlice = finalResumeItems.slice(0, 15);
      setResumeItems(finalResumeSlice);
      setNextUpItems([]);

      // Separate movies and episodes
      const movies = latest.filter(item => item.Type === 'Movie');
      const episodes = latest.filter(item => item.Type === 'Episode' || item.Type === 'Series');
      const episodesSlice = episodes.slice(0, 10);

      const moviesSlice = movies.slice(0, 10);
      setLatestMovies(moviesSlice);
      setLatestShows(episodesSlice);
      
      // Fetch TMDB backdrops in background (non-blocking)
      setTimeout(() => {
        fetchMediaBackdrops([...finalResumeSlice, ...episodesSlice, ...moviesSlice]);
      }, 100);
    } catch (err) {
      console.error('Failed to load home data:', err);
      if (!isCancelled) {
        if (err instanceof Error && err.message.includes('timed out')) {
          setError('Your Jellyfin server did not respond. Make sure it is running and reachable from this Apple TV, then try again.');
        } else if (err instanceof Error && err.message.includes('Network request failed')) {
          setError('Unable to connect to your Jellyfin server. Please check your network connection and server settings.');
        } else if (err instanceof Error && err.message) {
          setError(`Failed to load media: ${err.message}`);
        } else {
          setError('Failed to load media. Please try again.');
        }
      }
    } finally {
      if (!isCancelled) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }

    return () => {
      isCancelled = true;
    };
  }, [jellyfin]);

  useEffect(() => {
    if (isJellyfinConnected) {
      loadData();
    } else if (isLocalFilesEnabled) {
      // No Jellyfin but local files available - load local media
      setIsLoading(true);
      loadLocalMedia().finally(() => setIsLoading(false));
    } else {
      setIsLoading(false);
    }
  }, [isJellyfinConnected, isLocalFilesEnabled, loadData, loadLocalMedia]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    if (isJellyfinConnected) {
      loadData();
    } else if (isLocalFilesEnabled) {
      loadLocalMedia().finally(() => setIsRefreshing(false));
    }
  };

  const handleItemPress = (item: JellyfinItem | LocalMediaItem) => {
    if ('ServerId' in item) {
      // JellyfinItem - navigate to details
      // @ts-ignore - navigation typing
      navigation.navigate('ItemDetails', { item });
    } else {
      // LocalMediaItem - navigate to player directly with local path
      // @ts-ignore - navigation typing
      navigation.navigate('Player', {
        itemId: item.id,
        localPath: item.path,
        title: item.name,
      });
    }
  };

  const handleRecommendationPress = (
    item: TMDBMovie | TMDBTVShow,
    mediaType: 'movie' | 'tv',
  ) => {
    // @ts-ignore - navigation typing
    navigation.navigate('TMDBDetails', { item, mediaType });
  };

  const getImageUrl = (item: JellyfinItem | LocalMediaItem): string | null => {
    if ('ServerId' in item) {
      // JellyfinItem
      if (!jellyfin) return null;
      return jellyfin.getImageUrl(item.Id, 'Primary', { maxWidth: 400 });
    }
    // LocalMediaItem - no image available
    return null;
  };

  const getImageUrlWithBackdrop = (item: JellyfinItem): string | null => {
    if (!jellyfin) return null;

    // Episodes preview the specific episode (Continue Watching / New Episodes),
    // so prefer the episode's own still over the parent series' artwork.
    if (item.Type === 'Episode') {
      if (item.ImageTags?.Primary) {
        return jellyfin.getImageUrl(item.Id, 'Primary', { maxWidth: 780 });
      }
      if (item.ImageTags?.Thumb) {
        return jellyfin.getImageUrl(item.Id, 'Thumb', { maxWidth: 780 });
      }
      // No episode still available - fall back to the series artwork.
      if (item.SeriesId) {
        const backdropUrl = seriesBackdrops.get(item.SeriesId);
        if (backdropUrl) return backdropUrl;
        return jellyfin.getImageUrl(item.SeriesId, 'Primary', { maxWidth: 400 });
      }
      return null;
    }

    // Check if we have a TMDB backdrop for this item (Series or Movie)
    if ((item.Type === 'Series' || item.Type === 'Movie') && seriesBackdrops.has(item.Id)) {
      const backdropUrl = seriesBackdrops.get(item.Id);
      return backdropUrl || null;
    }
    
    // Fall back to a Jellyfin backdrop for Series/Movies (wide aspect ratio).
    if (item.Type === 'Series' || item.Type === 'Movie') {
      // Try Backdrop first, then Thumb, finally Primary
      if (item.BackdropImageTags && item.BackdropImageTags.length > 0) {
        return jellyfin.getImageUrl(item.Id, 'Backdrop', { maxWidth: 780 });
      }
      return jellyfin.getImageUrl(item.Id, 'Thumb', { maxWidth: 780 }) || 
             jellyfin.getImageUrl(item.Id, 'Primary', { maxWidth: 400 });
    }
    
    // Fallback for anything else
    return jellyfin.getImageUrl(item.Id, 'Primary', { maxWidth: 400 });
  };

  const fetchMediaBackdrops = async (items: JellyfinItem[]) => {
    if (!jellyfin) return;
    
    const tmdb = new TMDBService();
    const newBackdrops = new Map<string, string>();
    
    // Get unique series IDs and movie IDs
    const seriesIds = new Set<string>();
    const movieIds = new Set<string>();
    
    items.forEach(item => {
      if (item.Type === 'Episode' && item.SeriesId) {
        seriesIds.add(item.SeriesId);
      } else if (item.Type === 'Movie') {
        movieIds.add(item.Id);
      }
    });
    
    // Helper function to process items in batches to avoid overwhelming the network
    const processBatch = async (ids: string[], processFn: (id: string) => Promise<void>) => {
      const batchSize = 3; // Process 3 at a time
      const batches = [];
      const idArray = Array.from(ids);
      
      for (let i = 0; i < idArray.length; i += batchSize) {
        batches.push(idArray.slice(i, i + batchSize));
      }
      
      for (const batch of batches) {
        await Promise.all(batch.map(processFn));
        // Small delay between batches
        if (batches.indexOf(batch) < batches.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 100));
        }
      }
    };
    
    // Process series
    await processBatch(seriesIds, async (seriesId) => {
      try {
        const seriesItem = await jellyfin.getItem(seriesId);
        const tmdbId = seriesItem?.ProviderIds?.Tmdb;
        
        if (tmdbId) {
          const images = await tmdb.getTVImages(tmdbId);
          if (images.backdrops && images.backdrops.length > 0) {
            const backdrop = images.backdrops.find(b => b.aspect_ratio >= 1.7 && b.aspect_ratio <= 1.8) || images.backdrops[0];
            const backdropUrl = TMDBService.getBackdropUrl(backdrop.file_path, 'w780');
            if (backdropUrl) {
              newBackdrops.set(seriesId, backdropUrl);
              return;
            }
          }
        }
        
        // Fallback to Jellyfin backdrop
        if (seriesItem?.BackdropImageTags && seriesItem.BackdropImageTags.length > 0) {
          const jellyfinBackdrop = jellyfin.getImageUrl(seriesId, 'Backdrop', { maxWidth: 780 });
          newBackdrops.set(seriesId, jellyfinBackdrop);
        }
      } catch (error) {
        // Silently fail for individual items
      }
    });
    
    // Process movies
    await processBatch(movieIds, async (movieId) => {
      try {
        const movieItem = await jellyfin.getItem(movieId);
        const tmdbId = movieItem?.ProviderIds?.Tmdb;
        
        if (tmdbId) {
          const images = await tmdb.getMovieImages(tmdbId);
          if (images.backdrops && images.backdrops.length > 0) {
            const backdrop = images.backdrops.find(b => b.aspect_ratio >= 1.7 && b.aspect_ratio <= 1.8) || images.backdrops[0];
            const backdropUrl = TMDBService.getBackdropUrl(backdrop.file_path, 'w780');
            if (backdropUrl) {
              newBackdrops.set(movieId, backdropUrl);
              return;
            }
          }
        }
        
        // Fallback to Jellyfin backdrop
        if (movieItem?.BackdropImageTags && movieItem.BackdropImageTags.length > 0) {
          const jellyfinBackdrop = jellyfin.getImageUrl(movieId, 'Backdrop', { maxWidth: 780 });
          newBackdrops.set(movieId, jellyfinBackdrop);
        }
      } catch (error) {
        // Silently fail for individual items
      }
    });
    
    setSeriesBackdrops(newBackdrops);
  };

  const handleRemoveFromContinueWatching = async (item: JellyfinItem) => {
    if (!jellyfin) return;

    try {
      const success = await jellyfin.removeFromContinueWatching(item.Id);
      if (success) {
        setResumeItems(prev => prev.filter(i => i.Id !== item.Id));
      }
    } catch (err) {
      console.error('Failed to remove item from continue watching:', err);
    }
  };

  const handleMarkAsWatched = async (item: JellyfinItem) => {
    if (!jellyfin) return;

    try {
      const success = await jellyfin.markPlayed(item.Id);
      if (success) {
        // Remove from continue watching list
        setResumeItems(prev => prev.filter(i => i.Id !== item.Id));
      }
    } catch (err) {
      console.error('Failed to mark item as watched:', err);
    }
  };

  const handleToggleFavorite = async (item: JellyfinItem, isFavorite: boolean) => {
    if (!jellyfin) return;

    try {
      const success = await jellyfin.toggleFavorite(item.Id, isFavorite);
      if (success) {
        // Update the item in all lists
        const updateItem = (i: JellyfinItem) => {
          if (i.Id === item.Id && i.UserData) {
            return { ...i, UserData: { ...i.UserData, IsFavorite: isFavorite } };
          }
          return i;
        };
        
        setResumeItems(prev => prev.map(updateItem));
        setNextUpItems(prev => prev.map(updateItem));
        setLatestMovies(prev => prev.map(updateItem));
        setLatestShows(prev => prev.map(updateItem));
      }
    } catch (err) {
      console.error('Failed to toggle favorite:', err);
    }
  };


  if (!isJellyfinConnected && !isLocalFilesEnabled) {
    return (
      <View style={[styles.emptyContainer, dynamicStyles.emptyContainer]}>
        <Text style={[styles.emptyTitle, isMobile && styles.emptyTitleMobile]}>Welcome to Mediora</Text>
        <Text style={[styles.emptyText, isMobile && styles.emptyTextMobile]}>
          Connect to your Jellyfin server in Settings to get started
        </Text>
      </View>
    );
  }

  if (isLoading) {
    return <LoadingScreen message="Loading your media..." />;
  }

  if (error) {
    return (
      <View style={[styles.emptyContainer, dynamicStyles.emptyContainer]}>
        <Text style={[styles.errorText, isMobile && styles.errorTextMobile]}>
          {error}
        </Text>
      </View>
    );
  }

  const hasContent =
    resumeItems.length > 0 ||
    nextUpItems.length > 0 ||
    latestMovies.length > 0 ||
    latestShows.length > 0 ||
    localItems.length > 0;


  return (
    <View style={styles.container}>
      <LinearGradient
        colors={['#1e2a3a', '#0f1419', '#000000']}
        style={StyleSheet.absoluteFillObject}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
      />
      <ScrollView
        style={styles.scrollContainer}
        contentContainerStyle={dynamicStyles.contentContainer}
        focusable={false}
        refreshControl={
          Platform.select({
            ios: (Platform.constants as any).interfaceIdiom === 'phone' ? (
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={handleRefresh}
                tintColor="#fff"
              />
            ) : undefined,
            default: (
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={handleRefresh}
                tintColor="#fff"
              />
            ),
          })
        }>
      {!hasContent && (
        <View style={styles.emptyContentContainer}>
          <Text style={[styles.emptyText, isMobile && styles.emptyTextMobile]}>
            {isJellyfinConnected
              ? 'No media found. Add some content to your Jellyfin server.'
              : 'No media found. Add video files to your device or connect a Jellyfin server.'}
          </Text>
        </View>
      )}

      {isJellyfinConnected && (
        <>
          <FeaturedCarousel
            onItemPress={handleRecommendationPress}
            style={{ marginTop: -topPadding }}
          />

          <MediaRow
            title="Continue Watching"
            items={resumeItems}
            onItemPress={handleItemPress}
            onItemRemove={handleRemoveFromContinueWatching}
            onItemMarkWatched={handleMarkAsWatched}
            onItemToggleFavorite={handleToggleFavorite}
            getImageUrl={getImageUrlWithBackdrop}
            landscape={true}
            showDetailsBelow={!isMobile}
            size={isMobile ? undefined : 'large'}
          />

          <MediaRow
            title="New Episodes"
            items={latestShows}
            onItemPress={handleItemPress}
            onItemToggleFavorite={handleToggleFavorite}
            getImageUrl={getImageUrlWithBackdrop}
            landscape={true}
            useSeriesThumbnail={true}
          />

          <MediaRow
            title="New Movies"
            items={latestMovies}
            onItemPress={handleItemPress}
            onItemToggleFavorite={handleToggleFavorite}
            getImageUrl={getImageUrlWithBackdrop}
            landscape={true}
          />
        </>
      )}

      <GeniusShelf />

      {isLocalFilesEnabled && localItems.length > 0 && (
        <View style={[localMediaStyles.container, isMobile && localMediaStyles.containerMobile]}>
          <View style={[localMediaStyles.titleContainer, isMobile && localMediaStyles.titleContainerMobile]}>
            <Text style={[localMediaStyles.title, isMobile && localMediaStyles.titleMobile]}>
              Local Files ({localItems.length})
            </Text>
          </View>
          <FlatList
            horizontal
            data={localItems.slice(0, 50)}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <MediaCard
                title={item.name}
                imageUrl={null}
                subtitle={item.type === 'episode' ? 'TV Episode' : item.type === 'movie' ? 'Movie' : 'Video'}
                onPress={() => handleItemPress(item)}
                landscape={false}
              />
            )}
            showsHorizontalScrollIndicator={false}
            ItemSeparatorComponent={() => <View style={{ width: isMobile ? 12 : scaleSize(16) }} />}
            contentContainerStyle={[
              localMediaStyles.listContent,
              isMobile && localMediaStyles.listContentMobile,
            ]}
            removeClippedSubviews={true}
          />
        </View>
      )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContainer: {
    flex: 1,
  },
  contentContainer: {
    paddingTop: scaleSize(52),
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: scaleSize(52),
    backgroundColor: '#000',
    minHeight: scaleSize(640),
  },
  emptyContentContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: scaleSize(52),
    minHeight: scaleSize(440),
  },
  emptyTitle: {
    color: 'rgba(255, 255, 255, 0.95)',
    fontSize: scaleFontSize(48),
    fontWeight: '700',
    marginBottom: scaleSize(24),
    letterSpacing: 0.6,
    textAlign: 'center',
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 16,
  },
  emptyTitleMobile: {
    fontSize: 28,
    marginBottom: 16,
  },
  errorText: {
    color: 'rgba(255, 69, 58, 1)',
    fontSize: scaleFontSize(22),
    textAlign: 'center',
    fontWeight: '600',
    lineHeight: scaleSize(32),
    textShadowColor: 'rgba(255, 69, 58, 0.5)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 12,
  },
  errorTextMobile: {
    fontSize: 16,
    lineHeight: 24,
  },
  emptyText: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: scaleFontSize(22),
    textAlign: 'center',
    fontWeight: '500',
    lineHeight: scaleSize(32),
  },
  emptyTextMobile: {
    fontSize: 16,
    lineHeight: 24,
  },
});

const localMediaStyles = StyleSheet.create({
  container: {
    marginBottom: scaleSize(36),
    marginTop: scaleSize(10),
  },
  containerMobile: {
    marginBottom: 24,
    marginTop: 8,
  },
  titleContainer: {
    marginLeft: scaleSize(52),
    marginBottom: scaleSize(24),
  },
  titleContainerMobile: {
    marginLeft: 16,
    marginBottom: 16,
  },
  title: {
    color: '#ffffff',
    fontSize: scaleFontSize(28),
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  titleMobile: {
    fontSize: 20,
  },
  listContent: {
    paddingLeft: scaleSize(52),
    paddingRight: scaleSize(52),
  },
  listContentMobile: {
    paddingLeft: 16,
    paddingRight: 16,
  },
});
