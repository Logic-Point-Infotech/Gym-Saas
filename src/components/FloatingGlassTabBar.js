// src/components/FloatingGlassTabBar.js
// Floating translucent glass pill bottom navigation bar with elastic active pill & ripple feedback
import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Animated,
  Keyboard,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function FloatingGlassTabBar({
  state,
  descriptors,
  navigation,
  activeTintColor = '#E8E840',
  inactiveTintColor = '#8E8EA0',
}) {
  const insets = useSafeAreaInsets();
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [barWidth, setBarWidth] = useState(0);

  const tabCount = state.routes.length || 1;
  const activeIndex = state.index;
  const indicatorX = useRef(new Animated.Value(activeIndex)).current;
  const indicatorScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const s = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const h = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));
    return () => {
      s.remove();
      h.remove();
    };
  }, []);

  useEffect(() => {
    Animated.parallel([
      Animated.spring(indicatorX, {
        toValue: activeIndex,
        friction: 7,
        tension: 120,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.timing(indicatorScale, {
          toValue: 0.9,
          duration: 85,
          useNativeDriver: true,
        }),
        Animated.spring(indicatorScale, {
          toValue: 1,
          friction: 5,
          tension: 180,
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  }, [activeIndex, indicatorX, indicatorScale]);

  if (keyboardVisible) return null;

  const horizontalPadding = 6;
  const innerWidth = Math.max(0, barWidth - horizontalPadding * 2);
  const itemWidth = innerWidth / tabCount;
  const translateX = indicatorX.interpolate({
    inputRange: state.routes.map((_, i) => i),
    outputRange: state.routes.map((_, i) => i * itemWidth),
  });

  const bottomOffset = Math.max(insets.bottom, Platform.OS === 'ios' ? 16 : 8) + 6;

  return (
    <View style={[styles.outerWrap, { bottom: bottomOffset }]} pointerEvents="box-none">
      <View
        style={[
          styles.pill,
          {
            paddingHorizontal: horizontalPadding,
          },
        ]}
        onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
      >
        {/* Top specular glass highlight */}
        <View style={styles.specularLine} pointerEvents="none" />

        {/* Elastic active capsule indicator */}
        {innerWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.activeCapsule,
              {
                width: itemWidth,
                left: horizontalPadding,
                backgroundColor: activeTintColor + '1F',
                borderColor: activeTintColor + '44',
                transform: [{ translateX }, { scaleX: indicatorScale }],
              },
            ]}
          />
        )}

        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const label =
            options.tabBarLabel !== undefined
              ? options.tabBarLabel
              : options.title !== undefined
              ? options.title
              : route.name;

          const isFocused = state.index === index;

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              navigation.navigate(route.name);
            }
          };

          const onLongPress = () => {
            navigation.emit({
              type: 'tabLongPress',
              target: route.key,
            });
          };

          const color = isFocused ? activeTintColor : inactiveTintColor;

          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityState={isFocused ? { selected: true } : {}}
              accessibilityLabel={options.tabBarAccessibilityLabel}
              testID={options.tabBarTestID}
              onPress={onPress}
              onLongPress={onLongPress}
              android_ripple={{
                color: activeTintColor + '33',
                borderless: true,
                radius: 28,
              }}
              style={styles.tabBtn}
            >
              {options.tabBarIcon
                ? options.tabBarIcon({ focused: isFocused, color, size: 21 })
                : null}
              <Text
                numberOfLines={1}
                style={[
                  styles.label,
                  {
                    color,
                    fontWeight: isFocused ? '700' : '500',
                    opacity: isFocused ? 1 : 0.78,
                  },
                ]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerWrap: {
    position: 'absolute',
    left: 12,
    right: 12,
    alignItems: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    height: 62,
    borderRadius: 31,
    backgroundColor: 'rgba(18, 18, 28, 0.90)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.45,
    shadowRadius: 18,
    elevation: 14,
  },
  specularLine: {
    position: 'absolute',
    top: 0,
    left: 24,
    right: 24,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  activeCapsule: {
    position: 'absolute',
    top: 6,
    bottom: 6,
    borderRadius: 24,
    borderWidth: 1,
  },
  tabBtn: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 2,
  },
  label: {
    fontSize: 9.5,
    letterSpacing: 0.1,
  },
});
