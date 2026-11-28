import React, { useEffect, useRef, memo } from 'react';
import { View, Animated, StyleSheet } from 'react-native';
import { useTheme } from '../src/theme/ThemeContext';

function SkeletonCardComponent() {
  const { theme } = useTheme();
  const shimmer = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(shimmer, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(shimmer, { toValue: 0, duration: 900, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  const opacity = shimmer.interpolate({ inputRange: [0, 1], outputRange: [0.4, 0.85] });

  return (
    <Animated.View style={[styles.card, { opacity, backgroundColor: theme.skeletonBase, borderColor: theme.border }]}>
      <View style={[styles.coverBlock, { backgroundColor: theme.skeletonShimmer }]} />
      <View style={[styles.avatarBlock, { backgroundColor: theme.skeletonShimmer, borderColor: theme.skeletonBase }]} />
      <View style={styles.info}>
        <View style={[styles.nameBlock, { backgroundColor: theme.skeletonShimmer }]} />
        <View style={[styles.nicheBlock, { backgroundColor: theme.skeletonShimmer }]} />
        <View style={[styles.statsBlock, { backgroundColor: theme.skeletonShimmer }]} />
        <View style={[styles.btnBlock, { backgroundColor: theme.skeletonShimmer }]} />
      </View>
    </Animated.View>
  );
}

export const SkeletonCard = memo(SkeletonCardComponent);

const styles = StyleSheet.create({
  card: {
    width: 160, borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  coverBlock: { height: 100 },
  avatarBlock: {
    width: 56, height: 56, borderRadius: 28,
    alignSelf: 'center',
    marginTop: -28, marginBottom: 8,
    borderWidth: 3,
  },
  info: { paddingHorizontal: 10, paddingBottom: 12, gap: 6, paddingTop: 4 },
  nameBlock: { height: 14, borderRadius: 6, marginHorizontal: 8 },
  nicheBlock: { height: 10, borderRadius: 6, marginHorizontal: 20 },
  statsBlock: { height: 32, borderRadius: 6, marginTop: 4 },
  btnBlock: { height: 34, borderRadius: 10, marginTop: 4 },
});
