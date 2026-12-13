import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { scaleFontSize, scaleSize } from '../utils/scaling';

export interface FilterOption {
  value: string;
  label: string;
}

interface FilterPillsProps {
  label: string;
  options: FilterOption[];
  value: string;
  onChange: (value: string) => void;
  isMobile: boolean;
  hasTVPreferredFocus?: boolean;
}

export function FilterPills({
  label,
  options,
  value,
  onChange,
  isMobile,
  hasTVPreferredFocus,
}: FilterPillsProps) {
  const [focusedValue, setFocusedValue] = useState<string | null>(null);
  const fontSize = isMobile ? 12 : scaleFontSize(16);
  const labelSize = isMobile ? 9 : scaleFontSize(12);

  return (
    <View style={styles.group}>
      <Text style={[styles.label, { fontSize: labelSize }]}>{label}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        focusable={false}>
        {options.map((option, index) => {
          const active = option.value === value;
          const focused = option.value === focusedValue;
          return (
            <TouchableOpacity
              key={option.value}
              activeOpacity={0.8}
              onPress={() => onChange(option.value)}
              onFocus={() => setFocusedValue(option.value)}
              onBlur={() => setFocusedValue(null)}
              hasTVPreferredFocus={hasTVPreferredFocus && index === 0}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${label}: ${option.label}`}
              style={[
                styles.pill,
                isMobile ? styles.pillMobile : styles.pillTV,
                active && styles.pillActive,
                focused && styles.pillFocused,
              ]}>
              <Text
                style={[
                  styles.pillText,
                  { fontSize },
                  active && styles.pillTextActive,
                ]}
                numberOfLines={1}>
                {option.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    width: '100%',
    marginTop: 10,
  },
  label: {
    color: '#8e8e9c',
    fontWeight: '700',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    marginBottom: 6,
    marginLeft: 2,
  },
  row: {
    gap: 8,
    paddingRight: 8,
  },
  pill: {
    borderRadius: 999,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: 'rgba(255,255,255,0.07)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillTV: {
    paddingHorizontal: scaleSize(20),
    minHeight: scaleSize(42),
  },
  pillMobile: {
    paddingHorizontal: 14,
    minHeight: 34,
  },
  pillActive: {
    backgroundColor: 'rgba(168,85,247,0.24)',
    borderColor: '#a855f7',
  },
  pillFocused: {
    borderColor: '#f5f3ff',
    backgroundColor: 'rgba(168,85,247,0.38)',
  },
  pillText: {
    color: '#c8c8d4',
    fontWeight: '600',
  },
  pillTextActive: {
    color: '#faf5ff',
  },
});

export default FilterPills;
