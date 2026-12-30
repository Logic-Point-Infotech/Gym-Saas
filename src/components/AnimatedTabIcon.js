// src/components/AnimatedTabIcon.js
// Spring-animated tab bar icon for crisp, tactile navigation feedback
import React, { useEffect, useRef } from 'react';
import { Animated } from 'react-native';

export default function AnimatedTabIcon({ focused, children }) {
  const scale = useRef(new Animated.Value(focused ? 1.12 : 1)).current;
  const translateY = useRef(new Animated.Value(focused ? -2 : 0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scale, {
        toValue: focused ? 1.14 : 1,
        friction: 5,
        tension: 180,
        useNativeDriver: true,
      }),
      Animated.spring(translateY, {
        toValue: focused ? -2 : 0,
        friction: 6,
        tension: 160,
        useNativeDriver: true,
      }),
    ]).start();
  }, [focused, scale, translateY]);

  return (
    <Animated.View style={{ transform: [{ scale }, { translateY }] }}>
      {children}
    </Animated.View>
  );
}
