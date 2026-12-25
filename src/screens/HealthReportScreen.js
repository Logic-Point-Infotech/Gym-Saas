// src/screens/HealthReportScreen.js
import React, { useState, useEffect, useRef, useContext } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useTheme } from '../constants/ThemeContext';
import { SIZES } from '../constants/theme';
import ReportInsightItem from '../components/ReportInsightItem';
import { launchImageLibrary } from 'react-native-image-picker';
import { uploadBloodReport, logHealthMetrics, getHealthMetrics } from '../api/healthApi';
import { AuthContext } from '../context/AuthContext';
import APP_CONFIG from '../config/appConfig';

const HealthReportScreen = ({ navigation }) => {
  const { theme } = useTheme();
  const { user, logout } = useContext(AuthContext);
  const [weight, setWeight] = useState(user?.weight_kg ? String(user.weight_kg) : '');
  const [height, setHeight] = useState(user?.height_cm ? String(user.height_cm) : '');
  const [bmi, setBmi] = useState(user?.bmi ? String(user.bmi) : '—');

  const [selectedFile, setSelectedFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [reportInsights, setReportInsights] = useState([]);
  const [historyReports, setHistoryReports] = useState([]);

  const scrollViewRef = useRef(null);

  useEffect(() => {
    getHealthMetrics()
      .then((res) => {
        const list = Array.isArray(res) ? res : (res?.metrics || res?.data || []);
        const reports = list
          .filter((entry) => entry?.blood_report_json || entry?.notes)
          .slice(0, 10)
          .map((entry, idx) => ({
            id: String(entry.id || idx),
            title: entry.notes || 'Lab Wellness Summary',
            date: entry.recorded_at || entry.created_at
              ? new Date(entry.recorded_at || entry.created_at).toLocaleDateString()
              : 'Recorded',
            size: entry.weight_kg ? `${entry.weight_kg} kg` : 'Synced',
          }));
        setHistoryReports(reports);
      })
      .catch(() => setHistoryReports([]));
  }, []);

  useEffect(() => {
    calculateBMI();
  }, [weight, height]);

  const calculateBMI = () => {
    const w = parseFloat(weight);
    const h = parseFloat(height) / 100;
    if (w > 0 && h > 0) {
      setBmi((w / (h * h)).toFixed(1));
    } else {
      setBmi('0');
    }
  };

  const handleSaveBiometrics = async () => {
    const parsedWeight = parseFloat(weight);
    if (!Number.isFinite(parsedWeight) || parsedWeight <= 0) {
      Alert.alert('Invalid Weight', 'Please enter a valid weight in kg.');
      return;
    }
    try {
      await logHealthMetrics({
        weight_kg: parsedWeight,
        notes: 'Biometrics recorded via Health Center'
      });
      Alert.alert('Success', 'Biometrics updated successfully in database.');
    } catch (e) {
      Alert.alert('Save Failed', e.message || 'Unable to save biometrics. Please try again.');
    }
  };

  const handleSelectFile = async () => {
    try {
      const result = await launchImageLibrary({ mediaType: 'photo', quality: 0.8 });
      if (result.didCancel) return;
      if (result.errorCode) {
        Alert.alert('Selection Error', result.errorMessage || 'Unable to select document.');
        return;
      }
      if (result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        setSelectedFile({
          uri: asset.uri,
          name: asset.fileName || 'health_report.jpg',
          type: asset.type || 'image/jpeg'
        });
        setUploadSuccess(false);
      }
    } catch (err) {
      Alert.alert('Selection Error', err.message || 'Unable to open photo picker.');
    }
  };

  const handleUpload = async () => {
    if (!selectedFile) return;
    setIsUploading(true);
    try {
      const res = await uploadBloodReport(selectedFile);
      const rawInsights = res?.insights || res?.data?.insights;
      setIsUploading(false);
      if (rawInsights && typeof rawInsights === 'object') {
        const mapped = Object.entries(rawInsights).map(([k, v], idx) => ({
          id: String(idx),
          name: k.replace(/_/g, ' ').toUpperCase(),
          value: typeof v === 'object' ? `${v.value} ${v.unit || ''}`.trim() : String(v),
          status: typeof v === 'object' ? v.status || 'Normal' : 'Normal',
        }));
        setReportInsights(mapped);
        setUploadSuccess(true);
        setTimeout(() => scrollViewRef.current?.scrollToEnd({ animated: true }), 100);
      } else {
        Alert.alert('Upload Failed', res?.message || 'Could not extract lab summary from this document.');
      }
    } catch (err) {
      setIsUploading(false);
      setUploadSuccess(false);
      Alert.alert('Service Unavailable', err.message || 'Unable to analyze report right now. Please try again later.');
    }
  };

  const handleLogout = async () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', onPress: async () => { await logout(); } }
    ]);
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.topRow}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <MaterialCommunityIcons name="arrow-left" size={24} color={theme.primary} />
          </TouchableOpacity>
          <Text style={[styles.appTitle, { color: theme.heading }]}>VyayamAI Health Center</Text>
          <View style={[styles.avatarSmall, { backgroundColor: theme.surface }]}>
            <MaterialCommunityIcons name="account" size={20} color={theme.textSecondary} />
          </View>
        </View>
      </View>

      <ScrollView
        ref={scrollViewRef}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Wellness Disclaimer */}
        <View style={[styles.disclaimerBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <MaterialCommunityIcons name="information-outline" size={18} color={theme.primary} />
          <Text style={[styles.disclaimerText, { color: theme.textSecondary }]}>{APP_CONFIG.WELLNESS_DISCLAIMER}</Text>
        </View>

        {/* Biometrics Management */}
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.cardTitle, { color: theme.heading }]}>Body Biometrics</Text>
          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>WEIGHT</Text>
              <Text style={[styles.statValue, { color: theme.primary }]}>{weight} kg</Text>
            </View>
            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            <View style={styles.statItem}>
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>BMI</Text>
              <Text style={[styles.statValue, { color: theme.primary }]}>{bmi}</Text>
            </View>
          </View>
          <View style={styles.inputRow}>
            <TextInput style={[styles.input, { backgroundColor: theme.background, borderColor: theme.border, color: theme.textPrimary }]} keyboardType="numeric" value={weight} onChangeText={setWeight} placeholder="Kg" placeholderTextColor={theme.muted} />
            <TextInput style={[styles.input, { backgroundColor: theme.background, borderColor: theme.border, color: theme.textPrimary }]} keyboardType="numeric" value={height} onChangeText={setHeight} placeholder="Cm" placeholderTextColor={theme.muted} />
            <TouchableOpacity style={[styles.saveBtn, { backgroundColor: theme.primary }]} onPress={handleSaveBiometrics}>
              <MaterialCommunityIcons name="check-bold" size={20} color={theme.onPrimary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Upload Health Document */}
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: theme.heading }]}>Lab Document Wellness Upload</Text>
          <MaterialCommunityIcons name="robot" size={20} color={theme.primary} />
        </View>

        <TouchableOpacity
          style={[
            styles.uploadBox,
            { borderColor: theme.border },
            selectedFile && { borderColor: theme.primary, backgroundColor: theme.primary + '1A', borderStyle: 'solid' }
          ]}
          onPress={handleSelectFile}
        >
          {selectedFile ? (
            <View style={styles.fileInfo}>
              <MaterialCommunityIcons name="file-check" size={40} color={theme.primary} />
              <Text style={[styles.fileName, { color: theme.heading }]}>{selectedFile.name}</Text>
            </View>
          ) : (
            <View style={styles.placeholderInfo}>
              <MaterialCommunityIcons name="file-upload-outline" size={48} color={theme.muted} />
              <Text style={[styles.uploadText, { color: theme.textSecondary }]}>Tap to select Health Document PDF / Image</Text>
            </View>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.uploadButton, { backgroundColor: theme.primary }, !selectedFile && { opacity: 0.5 }]}
          onPress={handleUpload}
          disabled={!selectedFile || isUploading}
        >
          {isUploading ? (
            <ActivityIndicator color={theme.onPrimary} />
          ) : (
            <Text style={[styles.uploadButtonText, { color: theme.onPrimary }]}>Run AI Health Analysis</Text>
          )}
        </TouchableOpacity>

        {/* AI Results Rendering */}
        {uploadSuccess && (
          <View style={[styles.resultsCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.cardTitle, { color: theme.heading, marginBottom: 12 }]}>Report Insights</Text>
            <View style={styles.insightsList}>
              {reportInsights.map(item => <ReportInsightItem key={item.id} item={item} />)}
            </View>
          </View>
        )}

        {/* Historical Reports */}
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: theme.heading, flex: 1 }]}>Recent Health Records</Text>
          <TouchableOpacity style={styles.addReportBtn} onPress={handleSelectFile}>
            <MaterialCommunityIcons name="plus-circle" size={18} color={theme.primary} />
            <Text style={[styles.addReportText, { color: theme.primary }]}>Upload Report</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.reportList}>
          {historyReports.length === 0 ? (
            <View style={[styles.historyItem, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[styles.reportMeta, { color: theme.textSecondary, fontSize: 12 }]}>
                No health records uploaded yet. Save your biometrics or upload a lab report above.
              </Text>
            </View>
          ) : historyReports.map(item => (
            <View key={item.id} style={[styles.historyItem, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <View style={styles.reportMain}>
                <View style={[styles.pdfIconContainer, { backgroundColor: theme.primary + '1A' }]}>
                  <MaterialCommunityIcons name="file-document-outline" size={24} color={theme.primary} />
                </View>
                <View>
                  <Text style={[styles.reportTitle, { color: theme.heading }]}>{item.title}</Text>
                  <Text style={[styles.reportMeta, { color: theme.textSecondary }]}>Recorded {item.date} • {item.size}</Text>
                </View>
              </View>
            </View>
          ))}
        </View>

        {/* Action Buttons */}
        <View style={styles.actionGrid}>
          <TouchableOpacity style={[styles.mainActionBtn, { backgroundColor: theme.primary }]} onPress={() => navigation.navigate('Profile')}>
            <MaterialCommunityIcons name="account-cog" size={20} color={theme.onPrimary} />
            <Text style={[styles.mainActionBtnText, { color: theme.onPrimary }]}>Profile Settings</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.outlineActionBtn, { borderColor: theme.border }]} onPress={handleLogout}>
            <MaterialCommunityIcons name="logout" size={20} color={theme.textSecondary} />
            <Text style={[styles.outlineActionBtnText, { color: theme.textSecondary }]}>Sign Out</Text>
          </TouchableOpacity>
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: SIZES.padding, paddingTop: 60, paddingBottom: 10 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  appTitle: { fontSize: 18, fontWeight: 'bold', flex: 1, marginLeft: 15 },
  avatarSmall: { width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center' },
  scrollContent: { padding: SIZES.padding },
  card: { borderRadius: 20, padding: 20, marginBottom: 24, borderWidth: 1 },
  cardTitle: { fontSize: 16, fontWeight: 'bold' },
  statsRow: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', marginBottom: 20 },
  statItem: { alignItems: 'center', flex: 1 },
  statLabel: { fontSize: 10, fontWeight: 'bold', opacity: 0.7 },
  statValue: { fontSize: 22, fontWeight: 'bold', marginTop: 4 },
  divider: { width: 1, height: 30 },
  inputRow: { flexDirection: 'row', gap: 10, alignItems: 'center', marginTop: 10 },
  input: { flex: 1, height: 44, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12 },
  saveBtn: { width: 44, height: 44, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16, marginTop: 10 },
  sectionTitle: { fontSize: 18, fontWeight: 'bold' },
  uploadBox: { height: 120, borderWidth: 2, borderStyle: 'dashed', borderRadius: 20, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  placeholderInfo: { alignItems: 'center' },
  uploadText: { fontSize: 11, marginTop: 8, fontWeight: '600' },
  fileInfo: { alignItems: 'center' },
  fileName: { fontWeight: 'bold', fontSize: 13, marginTop: 6 },
  uploadButton: { height: 50, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginBottom: 32 },
  uploadButtonText: { fontWeight: 'bold', fontSize: 15 },
  resultsCard: { borderRadius: 20, padding: 20, borderWidth: 1, marginBottom: 32 },
  insightsList: { gap: 4 },
  reportList: { gap: 12 },
  historyItem: { padding: 16, borderRadius: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderWidth: 1 },
  reportMain: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pdfIconContainer: { width: 40, height: 40, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  reportTitle: { fontSize: 14, fontWeight: 'bold' },
  reportMeta: { fontSize: 10, marginTop: 2 },
  downloadBtn: { padding: 8 },
  addReportBtn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  addReportText: { fontSize: 12, fontWeight: 'bold' },
  actionGrid: { gap: 12, marginTop: 32 },
  mainActionBtn: { height: 52, borderRadius: 14, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  mainActionBtnText: { fontWeight: 'bold', fontSize: 16 },
  outlineActionBtn: { height: 52, borderRadius: 14, borderWidth: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  outlineActionBtnText: { fontWeight: 'bold', fontSize: 16 },
  disclaimerBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 12, borderRadius: 14, borderWidth: 1, marginBottom: 18 },
  disclaimerText: { flex: 1, fontSize: 12, lineHeight: 17 },
});

export default HealthReportScreen;
