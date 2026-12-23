// src/screens/TrainerDiscoveryScreen.js
import React, { useState, useEffect, useContext } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Modal,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { getTrainersApi, requestTrainerAssignmentApi } from '../api/trainerDiscoveryApi';
import { getProfile } from '../api/profileApi';
import { AuthContext } from '../context/AuthContext';
import theme, { SIZES } from '../constants/theme';

const TrainerDiscoveryScreen = ({ navigation }) => {
  const { user } = useContext(AuthContext);
  const [gymId, setGymId] = useState(user?.gym_id || '');
  const [trainers, setTrainers] = useState([]);
  const [search, setSearch] = useState('');
  const [selectedSpecialization, setSelectedSpecialization] = useState('All');
  const [loading, setLoading] = useState(true);
  const [selectedTrainer, setSelectedTrainer] = useState(null);
  const [assigning, setAssigning] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const prof = await getProfile().catch(() => null);
        if (active && prof?.gym_id) {
          setGymId(prof.gym_id);
        }
      } catch (e) {}
    })();
    return () => { active = false; };
  }, []);

  const fetchTrainers = async () => {
    try {
      setLoading(true);
      if (!gymId) {
        setTrainers([]);
        return;
      }
      const spec = selectedSpecialization === 'All' ? '' : selectedSpecialization;
      const res = await getTrainersApi(search.trim(), gymId, spec);
      setTrainers(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      console.warn('[TrainerDiscovery Error]', err.message);
      setTrainers([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTrainers();
  }, [search, selectedSpecialization, gymId]);

  const handleSelectTrainer = async (trainer) => {
    setAssigning(true);
    try {
      await requestTrainerAssignmentApi(trainer.id || trainer.trainer_id);
      Alert.alert('Coach Assigned ✨', `${trainer.name} is now your personal trainer!`, [
        { text: 'Awesome', onPress: () => { setSelectedTrainer(null); navigation.goBack(); } }
      ]);
    } catch (err) {
      Alert.alert('Assignment Failed', err.message || 'Unable to assign trainer. Make sure you are both in the same gym.');
    } finally {
      setAssigning(false);
    }
  };

  const specializations = ['All', 'Hypertrophy', 'Fat Loss', 'Functional', 'Strength'];

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={theme.primary} />
        </TouchableOpacity>
        <Text style={[styles.appTitle, { color: theme.heading }]}>Find Personal Trainer</Text>
        <View style={{ width: 24 }} />
      </View>

      {/* Search Input */}
      <View style={styles.searchSection}>
        <View style={[styles.searchBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <MaterialCommunityIcons name="magnify" size={20} color={theme.muted} />
          <TextInput
            style={[styles.searchInput, { color: theme.textPrimary }]}
            placeholder="Search coach by name or specialty..."
            placeholderTextColor={theme.muted}
            value={search}
            onChangeText={setSearch}
          />
        </View>

        {/* Specialization Filter Chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
          {specializations.map(spec => (
            <TouchableOpacity
              key={spec}
              style={[
                styles.filterChip,
                {
                  backgroundColor: selectedSpecialization === spec ? theme.primary : theme.surface,
                  borderColor: selectedSpecialization === spec ? theme.primary : theme.border
                }
              ]}
              onPress={() => setSelectedSpecialization(spec)}
            >
              <Text style={{ color: selectedSpecialization === spec ? theme.onPrimary : theme.textPrimary, fontSize: 12, fontWeight: 'bold' }}>
                {spec}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          {trainers.length === 0 ? (
            <View style={styles.center}>
              <MaterialCommunityIcons name="account-search-outline" size={48} color={theme.muted} />
              <Text style={{ color: theme.heading, fontSize: 16, fontWeight: 'bold', marginTop: 12, textAlign: 'center' }}>
                {!gymId ? 'Connect to a Gym First' : 'No Matching Trainers Found'}
              </Text>
              <Text style={{ color: theme.textSecondary, fontSize: 13, marginTop: 6, textAlign: 'center', paddingHorizontal: 24 }}>
                {!gymId
                  ? 'Share your permanent Member ID with your gym owner to get recruited before choosing a coach.'
                  : 'Try clearing your search or switching specialization filter.'}
              </Text>
            </View>
          ) : trainers.map(tr => (
            <TouchableOpacity
              key={tr.id}
              style={[styles.trainerCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
              activeOpacity={0.88}
              onPress={() => setSelectedTrainer(tr)}
            >
              <View style={styles.cardHeader}>
                <View style={[styles.avatarBox, { backgroundColor: theme.primary + '1A', borderColor: theme.primary }]}>
                  <MaterialCommunityIcons name="account-tie" size={40} color={theme.primary} />
                </View>
                <View style={styles.infoBox}>
                  <View style={styles.nameRow}>
                    <Text style={[styles.trainerName, { color: theme.heading }]}>{tr.name}</Text>
                    <View style={[styles.ratingBadge, { backgroundColor: theme.primary }]}>
                      <MaterialCommunityIcons name="star" size={12} color={theme.onPrimary} />
                      <Text style={[styles.ratingText, { color: theme.onPrimary }]}>{tr.rating || 4.9}</Text>
                    </View>
                  </View>

                  <Text style={[styles.trainerTitle, { color: theme.primary }]}>{tr.title}</Text>
                  <Text style={[styles.specialtyTag, { color: theme.textSecondary }]}>{tr.specialization}</Text>

                  <View style={styles.metaRow}>
                    <View style={styles.metaItem}>
                      <MaterialCommunityIcons name="history" size={14} color={theme.muted} />
                      <Text style={[styles.metaText, { color: theme.textSecondary }]}>{tr.experience_years} Years Exp</Text>
                    </View>
                    <View style={styles.metaItem}>
                      <MaterialCommunityIcons name="home-city" size={14} color={theme.muted} />
                      <Text style={[styles.metaText, { color: theme.textSecondary }]}>{tr.gym_name}</Text>
                    </View>
                  </View>
                </View>
              </View>

              <TouchableOpacity
                style={[styles.selectBtn, { backgroundColor: theme.primary }]}
                onPress={() => setSelectedTrainer(tr)}
              >
                <Text style={[styles.selectBtnText, { color: theme.onPrimary }]}>View Profile & Select</Text>
                <MaterialCommunityIcons name="arrow-right" size={18} color={theme.onPrimary} />
              </TouchableOpacity>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {/* Trainer Detail Modal */}
      <Modal visible={selectedTrainer !== null} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={[styles.modalContent, { backgroundColor: theme.surface }]}>
            {selectedTrainer && (
              <>
                <View style={styles.modalHeader}>
                  <View style={[styles.avatarLarge, { backgroundColor: theme.primary + '1A', borderColor: theme.primary }]}>
                    <MaterialCommunityIcons name="account-tie" size={54} color={theme.primary} />
                  </View>
                  <Text style={[styles.modalName, { color: theme.heading }]}>{selectedTrainer.name}</Text>
                  <Text style={[styles.modalTitle, { color: theme.primary }]}>{selectedTrainer.title}</Text>
                </View>

                <View style={styles.detailsGrid}>
                  <View style={[styles.detailItem, { backgroundColor: theme.background, borderColor: theme.border }]}>
                    <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>EXPERIENCE</Text>
                    <Text style={[styles.detailVal, { color: theme.heading }]}>{selectedTrainer.experience_years} Years</Text>
                  </View>
                  <View style={[styles.detailItem, { backgroundColor: theme.background, borderColor: theme.border }]}>
                    <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>RATING</Text>
                    <Text style={[styles.detailVal, { color: theme.primary }]}>★ {selectedTrainer.rating}</Text>
                  </View>
                </View>

                <Text style={[styles.bioHeader, { color: theme.heading }]}>About Coach:</Text>
                <Text style={[styles.bioText, { color: theme.textSecondary }]}>{selectedTrainer.bio}</Text>

                <View style={styles.modalActions}>
                  <TouchableOpacity style={styles.cancelBtn} onPress={() => setSelectedTrainer(null)}>
                    <Text style={{ color: theme.textSecondary, fontWeight: 'bold' }}>Close</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.confirmBtn, { backgroundColor: theme.primary }]}
                    onPress={() => handleSelectTrainer(selectedTrainer)}
                    disabled={assigning}
                  >
                    {assigning ? (
                      <ActivityIndicator color={theme.onPrimary} />
                    ) : (
                      <Text style={[styles.confirmBtnText, { color: theme.onPrimary }]}>Select Coach</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 60, paddingBottom: 12 },
  backBtn: { padding: 4 },
  appTitle: { fontSize: 20, fontWeight: 'bold' },
  searchSection: { paddingHorizontal: 20, marginBottom: 16 },
  searchBox: { flexDirection: 'row', alignItems: 'center', height: 48, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, gap: 10 },
  searchInput: { flex: 1, fontSize: 14 },
  filterScroll: { gap: 8, marginTop: 12 },
  filterChip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 12, borderWidth: 1 },
  content: { padding: SIZES.padding, gap: 16 },
  trainerCard: { padding: 18, borderRadius: 20, borderWidth: 1, gap: 16 },
  cardHeader: { flexDirection: 'row', gap: 14 },
  avatarBox: { width: 64, height: 64, borderRadius: 20, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  infoBox: { flex: 1 },
  nameRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  trainerName: { fontSize: 18, fontWeight: 'bold' },
  ratingBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, gap: 2 },
  ratingText: { fontSize: 11, fontWeight: 'bold' },
  trainerTitle: { fontSize: 12, fontWeight: 'bold', marginTop: 2 },
  specialtyTag: { fontSize: 12, marginTop: 4 },
  metaRow: { flexDirection: 'row', gap: 12, marginTop: 8 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontSize: 11 },
  selectBtn: { height: 46, borderRadius: 12, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  selectBtnText: { fontSize: 14, fontWeight: 'bold' },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'center', padding: 20 },
  modalContent: { padding: 24, borderRadius: 24 },
  modalHeader: { alignItems: 'center', marginBottom: 20 },
  avatarLarge: { width: 88, height: 88, borderRadius: 30, borderWidth: 2, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  modalName: { fontSize: 22, fontWeight: 'bold' },
  modalTitle: { fontSize: 13, fontWeight: 'bold', marginTop: 2 },
  detailsGrid: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  detailItem: { flex: 1, padding: 12, borderRadius: 12, borderWidth: 1, alignItems: 'center' },
  detailLabel: { fontSize: 10, fontWeight: 'bold' },
  detailVal: { fontSize: 16, fontWeight: 'bold', marginTop: 2 },
  bioHeader: { fontSize: 14, fontWeight: 'bold', marginBottom: 6 },
  bioText: { fontSize: 13, lineHeight: 20, marginBottom: 24 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 16 },
  cancelBtn: { padding: 12 },
  confirmBtn: { paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12 },
  confirmBtnText: { fontSize: 15, fontWeight: 'bold' },
});

export default TrainerDiscoveryScreen;
