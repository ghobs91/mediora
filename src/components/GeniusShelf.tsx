import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  FlatList,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import { useServices } from '../context';
import { useResponsiveColumns } from '../hooks';
import {
  describeGeniusError,
  GeniusBrowseService,
  GeniusCollectionPreview,
} from '../services/geniusBrowse';
import { scaleFontSize, scaleSize } from '../utils/scaling';
import { GeniusCollectionCard } from './GeniusCollectionCard';

function ShelfSeparator() {
  return <View style={styles.shelfSeparator} />;
}

export function GeniusShelf() {
  const navigation = useNavigation<any>();
  const { tmdb } = useServices();
  const { isMobile, windowWidth } = useResponsiveColumns();
  const [previews, setPreviews] = useState<GeniusCollectionPreview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [needsSettings, setNeedsSettings] = useState(false);
  const skeletonOpacity = useRef(new Animated.Value(0.35)).current;

  const engine = useMemo(
    () => (tmdb ? new GeniusBrowseService(tmdb) : null),
    [tmdb],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNeedsSettings(false);
    if (!engine) {
      setError('Genius Browse needs a TMDB API key.');
      setNeedsSettings(true);
      setLoading(false);
      return;
    }
    try {
      const result = await engine.getCollectionPreviews();
      setPreviews(result);
    } catch (err) {
      const message = describeGeniusError(err);
      setError(message);
      setNeedsSettings(/api key/i.test(message));
    } finally {
      setLoading(false);
    }
  }, [engine]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!loading) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(skeletonOpacity, {
          toValue: 0.7,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(skeletonOpacity, {
          toValue: 0.35,
          duration: 700,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [loading, skeletonOpacity]);

  const horizontalPadding = isMobile
    ? 16
    : Platform.isTV
      ? scaleSize(52)
      : 28;
  const cardWidth = isMobile
    ? Math.min(300, Math.max(248, windowWidth - 64))
    : Math.min(scaleSize(520), Math.max(320, windowWidth - 96));

  if (!loading && !error && previews.length === 0) {
    return null;
  }

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingHorizontal: horizontalPadding }]}>
        <View style={styles.titleRow}>
          <View style={styles.iconBadge}>
            <Icon name="sparkles" size={isMobile ? 14 : scaleFontSize(20)} color="#e9d5ff" />
          </View>
          <Text style={[styles.title, { fontSize: isMobile ? 18 : scaleFontSize(26) }]}>
            Genius Browse
          </Text>
        </View>
        <Text style={[styles.subtitle, { fontSize: isMobile ? 11 : scaleFontSize(15) }]}>
          Pick a vibe. We blend tone, themes, cast and era into a fresh mix.
        </Text>
      </View>

      {loading ? (
        <View style={[styles.skeletonRow, { paddingHorizontal: horizontalPadding }]}>
          {[0, 1, 2].map(index => (
            <Animated.View
              key={index}
              style={[
                styles.skeletonCard,
                {
                  width: cardWidth,
                  height: cardWidth * 0.58,
                  opacity: skeletonOpacity,
                },
              ]}
            />
          ))}
        </View>
      ) : error ? (
        <TouchableOpacity
          style={[styles.errorBox, { marginHorizontal: horizontalPadding }]}
          onPress={
            needsSettings ? () => navigation.navigate('Settings') : load
          }
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={
            needsSettings
              ? 'Open Settings to add a TMDB API key'
              : 'Retry loading Genius Browse collections'
          }>
          <Icon name="warning-outline" size={isMobile ? 16 : scaleFontSize(20)} color="#fca5a5" />
          <Text style={[styles.errorText, { fontSize: isMobile ? 12 : scaleFontSize(15) }]}>
            {error} · {needsSettings ? 'Tap to open Settings' : 'Tap to retry'}
          </Text>
        </TouchableOpacity>
      ) : (
        <FlatList
          horizontal
          data={previews}
          keyExtractor={item => item.collection.id}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: horizontalPadding }}
          ItemSeparatorComponent={ShelfSeparator}
          renderItem={({ item }) => (
            <GeniusCollectionCard
              preview={item}
              width={cardWidth}
              isMobile={isMobile}
              onPress={() => navigation.navigate('GeniusBrowse', { collectionId: item.collection.id })}
            />
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 22,
    marginBottom: 8,
  },
  header: {
    marginBottom: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBadge: {
    width: 30,
    height: 30,
    borderRadius: 999,
    backgroundColor: 'rgba(168,85,247,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(192,132,252,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: '#f5f5f7',
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  subtitle: {
    color: '#9b9ba7',
    marginTop: 4,
    fontWeight: '500',
  },
  skeletonRow: {
    flexDirection: 'row',
    overflow: 'hidden',
  },
  shelfSeparator: {
    width: 16,
  },
  skeletonCard: {
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.09)',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(248,113,113,0.35)',
    backgroundColor: 'rgba(127,29,29,0.18)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  errorText: {
    color: '#fecaca',
    flexShrink: 1,
    fontWeight: '600',
  },
});

export default GeniusShelf;
