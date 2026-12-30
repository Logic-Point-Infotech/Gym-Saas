// src/components/ParticleBurst.js
// Lightweight native-driver particle burst for workout completions & vitals sync
import React, { useEffect, useRef } from 'react';
import { View, Animated, StyleSheet } from 'react-native';

const PARTICLE_COUNT = 12;
const COLORS = ['#E8E840', '#4CAF50', '#9C88FF', '#FF9800', '#4FC3F7', '#F5F5F7'];

export default function ParticleBurst({ trigger = 0, radius = 48, style }) {
  const progress = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!trigger) return;
    progress.setValue(0);
    opacity.setValue(1);
    Animated.parallel([
      Animated.timing(progress, {
        toValue: 1,
        duration: 620,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(220),
        Animated.timing(opacity, {
          toValue: 0,
          duration: 400,
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  }, [trigger, progress, opacity]);

  if (!trigger) return null;

  return (
    <View style={[styles.container, style]} pointerEvents="none">
      {Array.from({ length: PARTICLE_COUNT }).map((_, i) => {
        const angle = (i / PARTICLE_COUNT) * Math.PI * 2;
        const dist = radius * (i % 2 === 0 ? 1 : 0.72);
        const tx = progress.interpolate({
          inputRange: [0, 1],
          outputRange: [0, Math.cos(angle) * dist],
        });
        const ty = progress.interpolate({
          inputRange: [0, 1],
          outputRange: [0, Math.sin(angle) * dist],
        });
        const scale = progress.interpolate({
          inputRange: [0, 0.35, 1],
          outputRange: [0.3, 1.15, 0.25],
        });
        const size = i % 2 === 0 ? 6 : 4;
        return (
          <Animated.View
            key={i}
            style={{
              position: 'absolute',
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: COLORS[i % COLORS.length],
              opacity,
              transform: [{ translateX: tx }, { translateY: ty }, { scale }],
            }}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
});
