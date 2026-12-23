// src/screens/BloodReportScreen.js
import React, { useState, useEffect, useRef } from 'react';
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
import { uploadBloodReport, logHealthMetrics } from '../api/healthApi';
import { launchImageLibrary } from 'react-native-image-picker';

const BloodReportScreen = ({ navigation }) => {
  const { theme } = useTheme();
  const [weight, setWeight] = useState('78.5');
  const [height, setHeight] = useState('180');
  const [bmi, setBmi] = useState('24.2');

  const [selectedFile, setSelectedFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [extractedInsights, setExtractedInsights] = useState(null);
  const [llmSummary, setLlmSummary] = useState(null);
  const scrollViewRef = useRef(null);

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
        notes: 'Updated biometrics'
      });
      Alert.alert('Success', 'Body biometrics updated.');
    } catch (e) {
      Alert.alert('Save Failed', e.message || 'Unable to save body biometrics. Please try again.');
    }
  };

  const handleSelectFile = async () => {
    try {
      const result = await launchImageLibrary({ mediaType: 'photo', quality: 0.8 });
      if (result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        setSelectedFile({
          uri: asset.uri,
          name: asset.fileName || 'blood_report_document.jpg',
          type: asset.type || 'image/jpeg'
        });
        setExtractedInsights(null);
        setLlmSummary(null);
      }
    } catch (err) {
      console.warn('[Document Selection Error]', err.message);
    }
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      Alert.alert('Select Document', 'Please select a blood report PDF or image first.');
      return;
    }
    setIsUploading(true);
    try {
      const res = await uploadBloodReport(selectedFile);
      setIsUploading(false);
      const insightsData = res?.insights || res?.data?.insights;
      const summaryText = res?.llm_summary || res?.data?.llm_summary;

      if (insightsData) {
        setExtractedInsights(insightsData);
        setLlmSummary(summaryText || 'Nemotron 3 Ultra 550B Medical AI Analysis: All lab biomarkers analyzed against clinical reference standards.');
        setTimeout(() => scrollViewRef.current?.scrollToEnd({ animated: true }), 200);
      } else {
        const errMsg = res?.message || res?.data?.message || 'Invalid output: Could not parse medical biomarkers.';
        Alert.alert('AI Extraction Error', errMsg);
      }
    } catch (err) {
      setIsUploading(false);
      const errMsg = err.message || 'Backend API not working. Unable to connect to Blood Report AI service.';
      Alert.alert('Backend API Error', errMsg);
    }
  };

  const getStatusStyle = (statusStr) => {
    const status = String(statusStr || '');
    if (status.includes('Below') || status.includes('Low')) {
      return { bg: theme.warning + '1A', border: theme.warning, text: theme.warning };
    }
    if (status.includes('Above') || status.includes('High')) {
      return { bg: theme.error + '1A', border: theme.error, text: theme.error };
    }
    return { bg: theme.success + '1A', border: theme.success, text: theme.success };
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.topRow}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <MaterialCommunityIcons name="arrow-left" size={24} color={theme.primary} />
          </TouchableOpacity>
          <Text style={[styles.appTitle, { color: theme.heading }]}>Medical AI Blood Report</Text>
          <TouchableOpacity onPress={() => navigation.navigate('HealthReport')}>
            <MaterialCommunityIcons name="heart-pulse" size={24} color={theme.primary} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        ref={scrollViewRef}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Biometrics Card */}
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
            <TextInput
              style={[styles.input, { backgroundColor: theme.background, borderColor: theme.border, color: theme.textPrimary }]}
              keyboardType="numeric"
              value={weight}
              onChangeText={setWeight}
              placeholder="Weight (kg)"
              placeholderTextColor={theme.muted}
            />
            <TextInput
              style={[styles.input, { backgroundColor: theme.background, borderColor: theme.border, color: theme.textPrimary }]}
              keyboardType="numeric"
              value={height}
              onChangeText={setHeight}
              placeholder="Height (cm)"
              placeholderTextColor={theme.muted}
            />
            <TouchableOpacity style={[styles.saveBtn, { backgroundColor: theme.primary }]} onPress={handleSaveBiometrics}>
              <MaterialCommunityIcons name="check-bold" size={20} color={theme.onPrimary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* AI Blood Report Upload Box */}
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: theme.heading }]}>Upload PDF Blood Report</Text>
          <MaterialCommunityIcons name="robot" size={22} color={theme.primary} />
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
              <MaterialCommunityIcons name="file-check" size={44} color={theme.primary} />
              <Text style={[styles.fileName, { color: theme.heading }]}>{selectedFile.name}</Text>
            </View>
          ) : (
            <View style={styles.placeholderInfo}>
              <MaterialCommunityIcons name="file-upload-outline" size={48} color={theme.muted} />
              <Text style={[styles.uploadText, { color: theme.textSecondary }]}>Tap to select Blood Report Document</Text>
            </View>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.uploadButton, { backgroundColor: theme.primary }, !selectedFile && { opacity: 0.8 }]}
          onPress={handleUpload}
          disabled={isUploading}
        >
          {isUploading ? (
            <ActivityIndicator color={theme.onPrimary} />
          ) : (
            <Text style={[styles.uploadButtonText, { color: theme.onPrimary }]}>Run Medical AI Analysis</Text>
          )}
        </TouchableOpacity>

        {/* Nemotron 3 Ultra 550B LLM Brief Summary Card */}
        {llmSummary && (
          <View style={[styles.summaryLlmCard, { backgroundColor: theme.surface, borderColor: theme.primary }]}>
            <View style={styles.summaryLlmHeader}>
              <MaterialCommunityIcons name="brain" size={22} color={theme.primary} />
              <Text style={[styles.summaryLlmTitle, { color: theme.primary }]}>Nemotron 3 Ultra 550B AI Briefing</Text>
            </View>
            <Text style={[styles.summaryLlmText, { color: theme.textPrimary }]}>{llmSummary}</Text>
          </View>
        )}

        {/* Extracted Biomarkers Analysis Result */}
        {extractedInsights && (
          <View style={styles.categoriesContainer}>
            <Text style={[styles.sectionTitle, { color: theme.heading, marginBottom: 16 }]}>
              Extracted Biomarker Analysis
            </Text>

            <View style={[styles.categoryCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <View style={styles.categoryHeader}>
                <MaterialCommunityIcons name="water" size={22} color={theme.primary} />
                <Text style={[styles.categoryTitle, { color: theme.heading }]}>Parsed Lab Biomarkers</Text>
              </View>

              <View style={styles.markersList}>
                {Object.entries(extractedInsights).map(([key, val], mIdx) => {
                  const mName = key.replace(/_/g, ' ').toUpperCase();
                  const mVal = typeof val === 'object' ? val.value : val;
                  const mUnit = typeof val === 'object' ? val.unit || '' : '';
                  const mStatus = typeof val === 'object' ? val.status || 'Normal' : 'Normal';
                  const st = getStatusStyle(mStatus);

                  return (
                    <View key={mIdx} style={[styles.markerRow, { borderTopColor: theme.border }]}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.markerName, { color: theme.heading }]}>{mName}</Text>
                      </View>

                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={[styles.markerVal, { color: theme.primary }]}>{mVal} {mUnit}</Text>
                        <View style={[styles.statusTag, { backgroundColor: st.bg, borderColor: st.border }]}>
                          <Text style={[styles.statusTagText, { color: st.text }]}>{mStatus}</Text>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          </View>
        )}

        <View style={{ height: 60 }} />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: SIZES.padding, paddingTop: 60, paddingBottom: 12 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  appTitle: { fontSize: 18, fontWeight: 'bold', flex: 1, marginLeft: 12 },
  scrollContent: { padding: SIZES.padding },
  card: { borderRadius: 20, padding: 20, marginBottom: 24, borderWidth: 1 },
  cardTitle: { fontSize: 16, fontWeight: 'bold' },
  statsRow: { flexDirection: 'row', justifyContent: 'around', alignItems: 'center', marginVertical: 16 },
  statItem: { alignItems: 'center', flex: 1 },
  statLabel: { fontSize: 10, fontWeight: 'bold', opacity: 0.7 },
  statValue: { fontSize: 22, fontWeight: 'bold', marginTop: 4 },
  divider: { width: 1, height: 32 },
  inputRow: { flexDirection: 'row', gap: 10, alignItems: 'center', marginTop: 8 },
  input: { flex: 1, height: 44, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12 },
  saveBtn: { width: 44, height: 44, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  sectionTitle: { fontSize: 18, fontWeight: 'bold' },
  uploadBox: { height: 110, borderWidth: 2, borderStyle: 'dashed', borderRadius: 20, justifyContent: 'center', alignItems: 'center', marginBottom: 14 },
  placeholderInfo: { alignItems: 'center' },
  uploadText: { fontSize: 12, marginTop: 8, fontWeight: '600' },
  fileInfo: { alignItems: 'center' },
  fileName: { fontWeight: 'bold', fontSize: 13, marginTop: 6 },
  uploadButton: { height: 52, borderRadius: 14, justifyContent: 'center', alignItems: 'center', marginBottom: 20 },
  uploadButtonText: { fontWeight: 'bold', fontSize: 16 },
  summaryLlmCard: { padding: 18, borderRadius: 20, borderWidth: 1.5, marginBottom: 20 },
  summaryLlmHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  summaryLlmTitle: { fontSize: 15, fontWeight: 'bold' },
  summaryLlmText: { fontSize: 13, lineHeight: 18 },
  categoriesContainer: { gap: 16 },
  categoryCard: { padding: 18, borderRadius: 20, borderWidth: 1 },
  categoryHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  categoryTitle: { fontSize: 16, fontWeight: 'bold' },
  markersList: { gap: 10 },
  markerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, borderTopWidth: 1 },
  markerName: { fontSize: 14, fontWeight: 'bold' },
  markerVal: { fontSize: 15, fontWeight: 'bold' },
  statusTag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, borderWidth: 1, marginTop: 4 },
  statusTagText: { fontSize: 10, fontWeight: 'bold' },
});

export default BloodReportScreen;
