// src/components/SuccessCheckmark.js
// Animated spring-pop completion checkmark badge
import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';

export default function SuccessCheckmark({
  visible = false,
  size = 22,
  color = '#4CAF50',
  style,
}) {
  const scale = useRef(new Animated.Value(visible ? 1 : 0.2)).current;
  const opacity = useRef(new Animated.Value(visible ? 1 : 0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scale, {
        toValue: visible ? 1 : 0.2,
        friction: 4,
        tension: 200,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: visible ? 1 : 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start();
  }, [visible, scale, opacity]);

  return (
    <Animated.View
      style={[
        styles.wrap,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color + '22',
          borderColor: color,
          opacity,
          transform: [{ scale }],
        },
        style,
      ]}
    >
      <Icon name="check-bold" size={Math.round(size * 0.58)} color={color} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
});
