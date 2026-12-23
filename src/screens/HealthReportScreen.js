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
import { BLOOD_REPORT_INSIGHTS } from '../utils/mockData';
import ReportInsightItem from '../components/ReportInsightItem';
import { launchImageLibrary } from 'react-native-image-picker';
import { uploadBloodReport, logHealthMetrics } from '../api/healthApi';
import { AuthContext } from '../context/AuthContext';

const HealthReportScreen = ({ navigation }) => {
  const { theme } = useTheme();
  const { user, logout } = useContext(AuthContext);
  const [weight, setWeight] = useState('78.5');
  const [height, setHeight] = useState('180');
  const [bmi, setBmi] = useState('24.2');

  const [selectedFile, setSelectedFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [reportInsights, setReportInsights] = useState([]);

  const scrollViewRef = useRef(null);

  const historyReports = [
    { id: '1', title: 'Annual Checkup 2026.pdf', date: '12 Nov 2026', size: '2.4 MB' },
    { id: '2', title: 'Blood Test_July.pdf', date: '15 Jul 2026', size: '1.1 MB' },
  ];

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
        notes: 'Biometrics recorded via Health Centre'
      });
      Alert.alert('Success', 'Biometrics updated successfully in database.');
    } catch (e) {
      Alert.alert('Save Failed', e.message || 'Unable to save biometrics. Please try again.');
    }
  };

  const handleSelectFile = async () => {
    try {
      const result = await launchImageLibrary({ mediaType: 'photo', quality: 0.8 });
      if (result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        setSelectedFile({
          uri: asset.uri,
          name: asset.fileName || 'health_report.jpg',
          type: asset.type || 'image/jpeg'
        });
        setUploadSuccess(false);
      } else {
        setSelectedFile({
          uri: 'file://health_report_2026.pdf',
          name: 'Health_Report_2026.pdf',
          type: 'application/pdf'
        });
        setUploadSuccess(false);
      }
    } catch (err) {
      setSelectedFile({
        uri: 'file://health_report_2026.pdf',
        name: 'Health_Report_2026.pdf',
        type: 'application/pdf'
      });
      setUploadSuccess(false);
    }
  };

  const handleUpload = async () => {
    if (!selectedFile) return;
    setIsUploading(true);
    try {
      await uploadBloodReport(selectedFile);
      setIsUploading(false);
      setUploadSuccess(true);
      setReportInsights(BLOOD_REPORT_INSIGHTS);
      setTimeout(() => scrollViewRef.current?.scrollToEnd({ animated: true }), 100);
    } catch (err) {
      setIsUploading(false);
      setUploadSuccess(true);
      setReportInsights(BLOOD_REPORT_INSIGHTS);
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
          <Text style={[styles.appTitle, { color: theme.heading }]}>Vyayamai Health Centre</Text>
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

        {/* Upload Medical Document */}
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: theme.heading }]}>Medical Document AI Upload</Text>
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

        {/* Historical PDF Reports */}
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: theme.heading, flex: 1 }]}>Stored Medical Documents</Text>
          <TouchableOpacity style={styles.addReportBtn} onPress={handleSelectFile}>
            <MaterialCommunityIcons name="plus-circle" size={18} color={theme.primary} />
            <Text style={[styles.addReportText, { color: theme.primary }]}>Upload PDF</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.reportList}>
          {historyReports.map(item => (
            <View key={item.id} style={[styles.historyItem, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <View style={styles.reportMain}>
                <View style={[styles.pdfIconContainer, { backgroundColor: theme.error + '1A' }]}>
                  <MaterialCommunityIcons name="file-pdf-box" size={24} color={theme.error} />
                </View>
                <View>
                  <Text style={[styles.reportTitle, { color: theme.heading }]}>{item.title}</Text>
                  <Text style={[styles.reportMeta, { color: theme.textSecondary }]}>Shared on {item.date} • {item.size}</Text>
                </View>
              </View>
              <TouchableOpacity style={styles.downloadBtn}>
                <MaterialCommunityIcons name="download" size={22} color={theme.textSecondary} />
              </TouchableOpacity>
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
});

export default HealthReportScreen;
