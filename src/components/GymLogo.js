// src/components/GymLogo.js
// Displays the recruited gym's logo_url, or falls back cleanly to the official VyayamAI logo.
import React, { useState, useEffect } from 'react';
import { Image, StyleSheet, View } from 'react-native';

const VYAYAMAI_LOGO = require('../assets/vyayamai_logo.jpg');

export default function GymLogo({ logoUrl, size = 38, borderRadius = 10, style }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [logoUrl]);

  const useRemote = Boolean(logoUrl && typeof logoUrl === 'string' && logoUrl.trim().startsWith('http') && !failed);

  return (
    <View style={[styles.wrap, { width: size, height: size, borderRadius }, style]}>
      <Image
        source={useRemote ? { uri: logoUrl.trim() } : VYAYAMAI_LOGO}
        style={{ width: size, height: size, borderRadius }}
        resizeMode="cover"
        onError={() => setFailed(true)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    backgroundColor: '#141418',
    borderWidth: 1,
    borderColor: '#303030',
  },
});
