import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { GeniusCandidate } from '../services/geniusBrowse';
import { TMDBService } from '../services/tmdb';
import { scaleFontSize, scaleSize } from '../utils/scaling';

interface GeniusResultCardProps {
  candidate: GeniusCandidate;
  width: number;
  isMobile: boolean;
  pending?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
  hasTVPreferredFocus?: boolean;
}

interface StatusStyle {
  icon: string;
  label: string;
  background: string;
  color: string;
}

function statusStyle(candidate: GeniusCandidate, pending: boolean): StatusStyle {
  if (pending) {
    return {
      icon: 'ellipsis-horizontal',
      label: 'Requesting',
      background: 'rgba(147, 51, 234, 0.92)',
      color: '#fff',
    };
  }
  switch (candidate.availability) {
    case 'available':
      return {
        icon: 'play-circle',
        label: 'Play',
        background: 'rgba(48, 209, 88, 0.94)',
        color: '#04140a',
      };
    case 'requested':
      return {
        icon: 'time',
        label: 'Requested',
        background: 'rgba(255, 159, 10, 0.94)',
        color: '#1c1200',
      };
    default:
      return {
        icon: 'add-circle',
        label: 'Request',
        background: 'rgba(18, 18, 24, 0.82)',
        color: '#fff',
      };
  }
}

export function GeniusResultCard({
  candidate,
  width,
  isMobile,
  pending = false,
  onPress,
  onLongPress,
  hasTVPreferredFocus,
}: GeniusResultCardProps) {
  const [isFocused, setIsFocused] = useState(false);
  const scale = useRef(new Animated.Value(1)).current;
  const status = statusStyle(candidate, pending);
  const posterUrl = TMDBService.getPosterUrl(candidate.posterPath, 'w342');
  const year = candidate.releaseYear;
  const reason = candidate.matchReasons[0];
  const metaSize = isMobile ? 11 : scaleFontSize(15);
  const titleSize = isMobile ? 13 : scaleFontSize(19);
  const badgeSize = isMobile ? 9 : scaleFontSize(12);

  const animate = (toValue: number) => {
    Animated.spring(scale, {
      toValue,
      useNativeDriver: true,
      tension: 300,
      friction: 20,
    }).start();
  };

  return (
    <Animated.View style={{ width, transform: [{ scale }] }}>
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={onPress}
        onLongPress={onLongPress}
        delayLongPress={450}
        onFocus={() => {
          setIsFocused(true);
          animate(1.06);
        }}
        onBlur={() => {
          setIsFocused(false);
          animate(1);
        }}
        hasTVPreferredFocus={hasTVPreferredFocus}
        accessibilityRole="button"
        accessibilityLabel={`${candidate.title}${
          year ? `, ${year}` : ''
        }, ${status.label}`}
        style={[
          styles.card,
          { borderRadius: isMobile ? 12 : scaleSize(18) },
          isFocused && styles.cardFocused,
        ]}>
        <View
          style={[
            styles.posterWrap,
            { height: width * 1.5, borderRadius: isMobile ? 10 : scaleSize(14) },
          ]}>
          {posterUrl ? (
            <Image source={{ uri: posterUrl }} style={styles.poster} />
          ) : (
            <View style={[styles.poster, styles.posterFallback]}>
              <Icon
                name="film-outline"
                size={isMobile ? 26 : scaleSize(46)}
                color="#5a5a68"
              />
            </View>
          )}

          {reason ? (
            <View style={[styles.reasonBadge, isMobile && styles.badgeMobile]}>
              <Icon
                name="sparkles"
                size={badgeSize + 1}
                color="#e9d5ff"
              />
              <Text
                style={[styles.reasonText, { fontSize: badgeSize }]}
                numberOfLines={1}>
                {reason}
              </Text>
            </View>
          ) : null}

          <View
            style={[
              styles.statusBadge,
              isMobile && styles.statusBadgeMobile,
              { backgroundColor: status.background },
            ]}>
            {pending ? (
              <ActivityIndicator size="small" color={status.color} />
            ) : (
              <Icon name={status.icon} size={badgeSize + 3} color={status.color} />
            )}
            <Text style={[styles.statusText, { fontSize: badgeSize, color: status.color }]}>
              {status.label}
            </Text>
          </View>
        </View>

        <Text
          style={[styles.title, { fontSize: titleSize }]}
          numberOfLines={1}>
          {candidate.title}
        </Text>
        <View style={styles.metaRow}>
          <Text style={[styles.meta, { fontSize: metaSize }]}>
            {candidate.mediaType === 'tv' ? 'TV' : 'Film'}
            {year ? ` · ${year}` : ''}
          </Text>
          <View style={styles.rating}>
            <Icon name="star" size={metaSize} color="#fbbf24" />
            <Text style={[styles.meta, { fontSize: metaSize }]}>
              {candidate.voteAverage > 0 ? candidate.voteAverage.toFixed(1) : '—'}
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 2.5,
    borderColor: 'transparent',
    padding: 6,
  },
  cardFocused: {
    borderColor: '#a855f7',
    shadowColor: '#a855f7',
    shadowOpacity: 0.55,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 0 },
    elevation: 10,
  },
  posterWrap: {
    overflow: 'hidden',
    backgroundColor: '#17171f',
  },
  poster: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  posterFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  reasonBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    maxWidth: '92%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(76, 29, 149, 0.88)',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignSelf: 'flex-start',
  },
  badgeMobile: {
    top: 6,
    left: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  statusBadgeMobile: {
    left: 6,
    bottom: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  reasonText: {
    color: '#f3e8ff',
    fontWeight: '700',
    flexShrink: 1,
  },
  statusBadge: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(18, 18, 24, 0.82)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  statusText: {
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  title: {
    color: '#f5f5f7',
    fontWeight: '600',
    marginTop: 8,
    paddingHorizontal: 2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 3,
    paddingHorizontal: 2,
  },
  meta: {
    color: '#9b9ba7',
    fontWeight: '500',
  },
  rating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
});

export default GeniusResultCard;
