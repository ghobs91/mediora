import React, { useRef, useState } from 'react';
import {
  Animated,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import { GeniusCollectionPreview } from '../services/geniusBrowse';
import { TMDBService } from '../services/tmdb';
import { scaleFontSize, scaleSize } from '../utils/scaling';

interface GeniusCollectionCardProps {
  preview: GeniusCollectionPreview;
  width: number;
  isMobile: boolean;
  onPress: () => void;
  hasTVPreferredFocus?: boolean;
}

const FALLBACK_GRADIENTS = [
  ['#3b0764', '#1e1b4b'],
  ['#0c4a6e', '#111827'],
  ['#4c1d95', '#0f172a'],
];

export function GeniusCollectionCard({
  preview,
  width,
  isMobile,
  onPress,
  hasTVPreferredFocus,
}: GeniusCollectionCardProps) {
  const [isFocused, setIsFocused] = useState(false);
  const scale = useRef(new Animated.Value(1)).current;
  const { collection, posterPaths } = preview;
  const height = width * 0.58;
  const posters = posterPaths.slice(0, 3);
  const gradientIndex =
    collection.id.split('').reduce((total, char) => total + char.charCodeAt(0), 0) %
    FALLBACK_GRADIENTS.length;
  const fallback = FALLBACK_GRADIENTS[gradientIndex];

  const animate = (toValue: number) => {
    Animated.spring(scale, {
      toValue,
      useNativeDriver: true,
      tension: 320,
      friction: 22,
    }).start();
  };

  return (
    <Animated.View style={{ width, transform: [{ scale }] }}>
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={onPress}
        onFocus={() => {
          setIsFocused(true);
          animate(1.045);
        }}
        onBlur={() => {
          setIsFocused(false);
          animate(1);
        }}
        hasTVPreferredFocus={hasTVPreferredFocus}
        accessibilityRole="button"
        accessibilityLabel={`${collection.title}. ${collection.subtitle}`}
        style={[
          styles.card,
          {
            width,
            height,
            borderRadius: isMobile ? 16 : scaleSize(22),
          },
          isFocused && styles.cardFocused,
        ]}>
        {posters.length > 0 ? (
          <View style={styles.collage}>
            {posters.map((path, index) => {
              const uri = TMDBService.getPosterUrl(path, 'w342');
              return (
                <View key={`${path}-${index}`} style={styles.collageCell}>
                  {uri ? (
                    <Image source={{ uri }} style={styles.collageImage} />
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : (
          <LinearGradient
            colors={fallback as [string, string]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        )}

        <LinearGradient
          colors={[
            'rgba(8,8,14,0.05)',
            'rgba(8,8,14,0.62)',
            'rgba(8,8,14,0.96)',
          ]}
          locations={[0, 0.48, 1]}
          style={StyleSheet.absoluteFill}
        />

        <View style={styles.content}>
          <View style={styles.kickerRow}>
            <Icon name="sparkles" size={isMobile ? 11 : scaleFontSize(14)} color="#d8b4fe" />
            <Text style={[styles.kicker, { fontSize: isMobile ? 9 : scaleFontSize(12) }]}>
              GENIUS BROWSE
            </Text>
          </View>
          <Text
            style={[
              styles.title,
              { fontSize: isMobile ? 19 : scaleFontSize(30), lineHeight: isMobile ? 23 : scaleFontSize(35) },
            ]}
            numberOfLines={2}>
            {collection.title}
          </Text>
          <Text
            style={[styles.subtitle, { fontSize: isMobile ? 11 : scaleFontSize(16) }]}
            numberOfLines={2}>
            {collection.subtitle}
          </Text>
        </View>

        <View style={[styles.chevron, isMobile && styles.chevronMobile]}>
          <Icon
            name="chevron-forward"
            size={isMobile ? 14 : scaleFontSize(20)}
            color="#f5f3ff"
          />
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    overflow: 'hidden',
    backgroundColor: '#141420',
    borderWidth: 2.5,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  cardFocused: {
    borderColor: '#c084fc',
    shadowColor: '#a855f7',
    shadowOpacity: 0.5,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 0 },
    elevation: 12,
  },
  collage: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    opacity: 0.72,
  },
  collageCell: {
    flex: 1,
    height: '100%',
  },
  collageImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  content: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: 16,
  },
  kickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 6,
  },
  kicker: {
    color: '#d8b4fe',
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  title: {
    color: '#ffffff',
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  subtitle: {
    color: '#d4d4e0',
    marginTop: 4,
    fontWeight: '500',
  },
  chevron: {
    position: 'absolute',
    right: 12,
    top: 12,
    width: scaleSize(34),
    height: scaleSize(34),
    borderRadius: 999,
    backgroundColor: 'rgba(168,85,247,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chevronMobile: {
    width: 24,
    height: 24,
    right: 8,
    top: 8,
  },
});

export default GeniusCollectionCard;
