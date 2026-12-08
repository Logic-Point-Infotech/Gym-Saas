// src/components/MembershipActivationCard.js
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useTheme } from '../constants/ThemeContext';

const MembershipActivationCard = ({ featureName = 'this feature', onActivate }) => {
  const { theme } = useTheme();

  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.primary }]}>
      <View style={[styles.iconCircle, { backgroundColor: theme.primary + '1A' }]}>
        <MaterialCommunityIcons name="lock-clock" size={48} color={theme.primary} />
      </View>
      <Text style={[styles.title, { color: theme.heading }]}>Membership Activation Required</Text>
      <Text style={[styles.body, { color: theme.textSecondary }]}>
        Please activate your Vyayamai membership to unlock {featureName}, personalized AI tracking, workout routines, and trainer interactions.
      </Text>
      <TouchableOpacity
        style={[styles.button, { backgroundColor: theme.primary }]}
        onPress={onActivate}
        activeOpacity={0.88}
      >
        <MaterialCommunityIcons name="star-circle" size={20} color={theme.onPrimary} />
        <Text style={[styles.buttonText, { color: theme.onPrimary }]}>Activate Membership</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    margin: 20,
    padding: 24,
    borderRadius: 24,
    borderWidth: 1.5,
    alignItems: 'center',
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 10,
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 20,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 14,
    width: '100%',
  },
  buttonText: {
    fontSize: 16,
    fontWeight: 'bold',
  },
});

export default MembershipActivationCard;
