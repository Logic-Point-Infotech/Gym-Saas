// src/screens/RoleSelectionScreen.js
import React, { useContext } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import theme, { SIZES } from '../constants/theme';
import { AuthContext } from '../context/AuthContext';

const RoleSelectionScreen = () => {
  const { selectRole } = useContext(AuthContext);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: theme.primary }]}>VyayamAI</Text>
          <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
            Select your portal to continue
          </Text>
        </View>

        <View style={styles.cardContainer}>
          {/* Client Role Option */}
          <TouchableOpacity
            style={[styles.roleCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
            activeOpacity={0.88}
            onPress={() => selectRole('client')}
          >
            <View style={[styles.iconBox, { backgroundColor: theme.primary + '1A', borderColor: theme.primary + '33' }]}>
              <MaterialCommunityIcons name="account-heart" size={38} color={theme.primary} />
            </View>
            <View style={styles.cardInfo}>
              <Text style={[styles.roleTitle, { color: theme.heading }]}>Client Portal</Text>
              <Text style={[styles.roleDesc, { color: theme.textSecondary }]}>
                Track daily calories, AI meal camera scans, workout set logging, blood reports & assigned coach plans.
              </Text>
            </View>
            <View style={[styles.actionBtn, { backgroundColor: theme.primary }]}>
              <Text style={[styles.actionBtnText, { color: theme.onPrimary }]}>Continue as Client</Text>
              <MaterialCommunityIcons name="arrow-right" size={20} color={theme.onPrimary} />
            </View>
          </TouchableOpacity>

          {/* Trainer Role Option */}
          <TouchableOpacity
            style={[styles.roleCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
            activeOpacity={0.88}
            onPress={() => selectRole('trainer')}
          >
            <View style={[styles.iconBox, { backgroundColor: theme.secondary + '1A', borderColor: theme.secondary + '33' }]}>
              <MaterialCommunityIcons name="account-tie-hat" size={38} color={theme.secondary} />
            </View>
            <View style={styles.cardInfo}>
              <Text style={[styles.roleTitle, { color: theme.heading }]}>Trainer Portal</Text>
              <Text style={[styles.roleDesc, { color: theme.textSecondary }]}>
                Manage member clients, assign workout routines, AI daily briefings, and automated risk scoring.
              </Text>
            </View>
            <View style={[styles.actionBtn, { backgroundColor: theme.surface, borderColor: theme.secondary, borderWidth: 1 }]}>
              <Text style={[styles.actionBtnText, { color: theme.heading }]}>Continue as Trainer</Text>
              <MaterialCommunityIcons name="arrow-right" size={20} color={theme.heading} />
            </View>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: SIZES.padding, paddingTop: 40, flexGrow: 1, justifyContent: 'center' },
  header: { marginBottom: 36, alignItems: 'center' },
  title: { fontSize: 38, fontWeight: 'bold', letterSpacing: 0.5 },
  subtitle: { fontSize: 16, marginTop: 8 },
  cardContainer: { gap: 20 },
  roleCard: { padding: 24, borderRadius: 24, borderWidth: 1 },
  iconBox: { width: 68, height: 68, borderRadius: 22, borderWidth: 1, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  cardInfo: { marginBottom: 20 },
  roleTitle: { fontSize: 22, fontWeight: 'bold', marginBottom: 8 },
  roleDesc: { fontSize: 14, lineHeight: 22 },
  actionBtn: { height: 52, borderRadius: 14, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  actionBtnText: { fontSize: 16, fontWeight: 'bold' },
});

export default RoleSelectionScreen;
