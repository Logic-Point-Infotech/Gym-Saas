import React, { useContext } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, SafeAreaView } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import theme from '../../constants/theme';
import { AuthContext } from '../../context/AuthContext';

const TrainerAuthUnavailableScreen = () => {
  const { selectRole } = useContext(AuthContext);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.content}>
        <View style={[styles.iconBox, { backgroundColor: theme.warning + '1A', borderColor: theme.warning }]}>
          <MaterialCommunityIcons name="account-lock-outline" size={54} color={theme.warning} />
        </View>

        <Text style={[styles.title, { color: theme.heading }]}>Trainer Authentication Unavailable</Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          The Trainer Module authentication portal is temporarily undergoing system maintenance and has been disabled.
        </Text>

        <TouchableOpacity
          style={[styles.backBtn, { backgroundColor: theme.primary }]}
          onPress={() => selectRole(null)}
          activeOpacity={0.88}
        >
          <MaterialCommunityIcons name="arrow-left" size={20} color={theme.onPrimary} />
          <Text style={[styles.backBtnText, { color: theme.onPrimary }]}>Back to Portal Selection</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { flex: 1, padding: 24, justifyContent: 'center', alignItems: 'center' },
  iconBox: { width: 90, height: 90, borderRadius: 30, borderWidth: 1.5, justifyContent: 'center', alignItems: 'center', marginBottom: 20 },
  title: { fontSize: 22, fontWeight: 'bold', textAlign: 'center', marginBottom: 10 },
  subtitle: { fontSize: 14, lineHeight: 20, textAlign: 'center', marginBottom: 28, paddingHorizontal: 16 },
  backBtn: { height: 50, paddingHorizontal: 24, borderRadius: 14, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  backBtnText: { fontSize: 15, fontWeight: 'bold' },
});

export default TrainerAuthUnavailableScreen;
