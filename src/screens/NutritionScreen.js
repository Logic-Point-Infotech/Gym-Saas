// src/screens/NutritionScreen.js
import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Image,
  Alert,
  Dimensions,
  Modal,
  TextInput,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getTodayLog, logMeal } from '../api/nutritionApi';
import client from '../api/client';
import { getCurrentMembership } from '../api/membershipApi';
import { getProfile } from '../api/profileApi';
import MealLogItem from '../components/MealLogItem';
import MembershipActivationCard from '../components/MembershipActivationCard';
import useFoodAnalysis from '../hooks/useFoodAnalysis';
import { useTheme } from '../constants/ThemeContext';
import { getClientAccountState, CLIENT_ACCOUNT_STATES } from '../utils/membershipState';

const { width } = Dimensions.get('window');

const NutritionScreen = ({ navigation }) => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState('log'); // 'log' or 'camera'
  const [logData, setLogData] = useState(null);
  const [membership, setMembership] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Manual food entry modal state
  const [manualModalVisible, setManualModalVisible] = useState(false);
  const [manualFoodName, setManualFoodName] = useState('');
  const [manualQuantity, setManualQuantity] = useState('1 serving');
  const [manualLoading, setManualLoading] = useState(false);
  const [manualError, setManualError] = useState('');
  const [manualResult, setManualResult] = useState(null);

  const handleEstimateManualMeal = async () => {
    const name = manualFoodName.trim();
    const qty = manualQuantity.trim() || '1 serving';
    if (!name) {
      setManualError('Please enter a food name.');
      return;
    }
    setManualLoading(true);
    setManualError('');
    setManualResult(null);
    try {
      const res = await client.post('/nutrition/estimate-text', {
        food_name: name,
        quantity: qty,
      });
      const data = res?.data;
      if (!data || data.success === false) {
        throw new Error(data?.message || 'Unable to calculate calories.');
      }
      setManualResult(data);
    } catch (err) {
      setManualError(err?.response?.data?.message || err?.message || 'Unable to calculate calories.');
    } finally {
      setManualLoading(false);
    }
  };

  const handleSaveManualMeal = async () => {
    if (!manualResult || isSaving) return;
    setIsSaving(true);
    try {
      await logMeal({
        meal_type: 'Manual Entry',
        detected_foods: manualResult.detected_foods || [`${manualFoodName.trim()} (${manualQuantity.trim()})`],
        total_calories: manualResult.calories || 0,
        total_protein: manualResult.protein || 0,
        total_carbs: manualResult.carbs || 0,
        total_fat: manualResult.fats || 0,
        image_url: '',
        source: manualResult.source || 'Member',
        confidence: manualResult.confidence ?? 1.0,
      });
      await fetchData();
      setManualModalVisible(false);
      setManualFoodName('');
      setManualQuantity('1 serving');
      setManualResult(null);
      setManualError('');
      setActiveTab('log');
      Alert.alert('Meal Logged', 'Your meal has been saved to your daily nutrition log.');
    } catch (err) {
      Alert.alert('Save Failed', err?.message || 'Failed to save meal.');
    } finally {
      setIsSaving(false);
    }
  };

  const fetchData = async () => {
    try {
      const [data, mem, prof] = await Promise.all([
        getTodayLog().catch(() => null),
        getCurrentMembership().catch(() => null),
        getProfile().catch(() => null)
      ]);
      setLogData(data);
      setMembership(mem);
      setProfile(prof);
    } catch (err) {
      console.error('[fetchLog Error]', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchData();
  }, []);

  const accountState = getClientAccountState(profile, membership, profile);
  const isInactive = accountState === CLIENT_ACCOUNT_STATES.MEMBERSHIP_INACTIVE;

  const onMealSavedSuccess = async (foods, imageUri, nutrition, meta) => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      await logMeal({
        meal_type: 'AI Camera Scan',
        detected_foods: foods,
        total_calories: nutrition.calories,
        total_protein: nutrition.protein,
        total_carbs: nutrition.carbs,
        total_fat: nutrition.fats,
        image_url: imageUri,
        source: 'Image Recognition Model',
        confidence: meta?.confidence ?? 0.75,
      });
      await fetchData();
      setActiveTab('log');
      Alert.alert('Meal Logged', 'Your meal scan has been saved to your daily nutrition log.');
    } catch (err) {
      console.error('[onMealSavedSuccess Error]', err.message);
      Alert.alert('Save Failed', err.message || 'Failed to save meal log. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const {
    cameraStep,
    capturedImageUri,
    detectedItems,
    analyzedNutrition,
    analysisMeta,
    analysisError,
    isAnalysing,
    handleCapture,
    confirmAndLog,
    resetFlow
  } = useFoodAnalysis(onMealSavedSuccess);

  if (loading) {
    return (
      <View style={[styles.container, styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  // If Membership Inactive, show Activation Requirement Card
  if (isInactive) {
    return (
      <ScrollView
        style={[styles.container, { backgroundColor: theme.background }]}
        contentContainerStyle={{ paddingTop: 60 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
      >
        <MembershipActivationCard
          featureName="Daily Nutrition Tracking & AI Meal Vision Camera"
          onActivate={() => navigation?.navigate('Memberships')}
        />
      </ScrollView>
    );
  }

  const renderDailyLog = () => (
    <ScrollView
      style={styles.tabContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
    >
      <View style={[styles.progressCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Text style={[styles.cardTitle, { color: theme.heading }]}>Daily Calorie Tracker</Text>
        <View style={styles.kcalInfo}>
          <Text style={[styles.kcalVal, { color: theme.primary }]}>{logData?.total_calories || 0}</Text>
          <Text style={[styles.kcalTarget, { color: theme.textSecondary }]}>/ 2200 kcal today</Text>
        </View>
        <View style={[styles.barBg, { backgroundColor: theme.background }]}>
          <View style={[styles.barFill, { backgroundColor: theme.primary, width: `${Math.min(((logData?.total_calories || 0) / 2200) * 100, 100)}%` }]} />
        </View>
      </View>

      <View style={styles.mealList}>
        <Text style={[styles.sectionTitle, { color: theme.heading }]}>Meals Today</Text>
        {logData?.meals?.length > 0 ? (
          logData.meals.map(meal => <MealLogItem key={meal.id} meal={meal} />)
        ) : (
          <View style={styles.center}>
            <MaterialCommunityIcons name="food-off" size={48} color={theme.muted} />
            <Text style={[styles.emptyText, { color: theme.textSecondary }]}>No meals logged today yet.</Text>
          </View>
        )}
      </View>
      <View style={{ height: 100 }} />
    </ScrollView>
  );

  const renderMealCamera = () => (
    <View style={styles.cameraContainer}>
      {cameraStep === 'capture' && (
        <View style={styles.center}>
          <View style={[styles.cameraCircle, { backgroundColor: theme.surface, borderColor: theme.primary }]}>
            <MaterialCommunityIcons name="camera-iris" size={64} color={theme.primary} />
          </View>
          <Text style={[styles.cameraHint, { color: theme.heading }]}>AI Meal Vision Camera</Text>
          <Text style={[styles.cameraSub, { color: theme.textSecondary }]}>
            Snap a photo of your meal for instant food recognition & macro calculation
          </Text>

          <View style={styles.buttonRow}>
            <TouchableOpacity
              style={[styles.captureBtn, { backgroundColor: theme.primary }]}
              onPress={() => handleCapture(false)}
            >
              <MaterialCommunityIcons name="camera" size={20} color={theme.onPrimary} />
              <Text style={[styles.captureBtnText, { color: theme.onPrimary }]}>Take Photo</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.galleryBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
              onPress={() => handleCapture(true)}
            >
              <MaterialCommunityIcons name="image" size={20} color={theme.heading} />
              <Text style={[styles.galleryBtnText, { color: theme.heading }]}>Gallery</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={{
              marginTop: 14,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              paddingVertical: 12,
              paddingHorizontal: 22,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: theme.border,
              backgroundColor: theme.surface,
            }}
            onPress={() => {
              setManualError('');
              setManualResult(null);
              setManualModalVisible(true);
            }}
          >
            <MaterialCommunityIcons name="pencil-outline" size={18} color={theme.primary} />
            <Text style={{ color: theme.heading, fontWeight: '600', fontSize: 14 }}>Type Food Manually</Text>
          </TouchableOpacity>
        </View>
      )}

      {(cameraStep === 'preview' || cameraStep === 'analysing') && (
        <View style={styles.center}>
          {capturedImageUri && (
            <Image source={{ uri: capturedImageUri }} style={styles.previewImage} />
          )}
          {isAnalysing ? (
            <View style={styles.analyzingOverlay}>
              <ActivityIndicator size="large" color={theme.primary} />
              <Text style={[styles.analyzingText, { color: theme.primary }]}>Analyzing Meal Image...</Text>
            </View>
          ) : null}
        </View>
      )}

      {cameraStep === 'error' && (
        <ScrollView contentContainerStyle={styles.errorContainer}>
          {capturedImageUri && (
            <Image source={{ uri: capturedImageUri }} style={styles.resultsImage} />
          )}
          <View style={[styles.errorCard, { backgroundColor: theme.surface, borderColor: theme.error || '#FF5252' }]}>
            <MaterialCommunityIcons name="alert-circle-outline" size={44} color={theme.error || '#FF5252'} />
            <Text style={[styles.errorTitle, { color: theme.heading }]}>MealAI Detection Error</Text>
            <Text style={[styles.errorMessage, { color: theme.textPrimary }]}>
              {analysisError || 'An unknown error occurred while analyzing your meal.'}
            </Text>
            <View style={styles.buttonRow}>
              <TouchableOpacity
                style={[styles.captureBtn, { backgroundColor: theme.primary }]}
                onPress={resetFlow}
              >
                <MaterialCommunityIcons name="refresh" size={18} color={theme.onPrimary} />
                <Text style={[styles.captureBtnText, { color: theme.onPrimary }]}>Try Again</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.galleryBtn, { backgroundColor: theme.background, borderColor: theme.border }]}
                onPress={() => {
                  setManualError('');
                  setManualResult(null);
                  setManualModalVisible(true);
                }}
              >
                <MaterialCommunityIcons name="pencil-outline" size={18} color={theme.heading} />
                <Text style={[styles.galleryBtnText, { color: theme.heading }]}>Type Manually</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      )}

      {cameraStep === 'results' && (
        <ScrollView style={styles.resultsContainer}>
          {capturedImageUri && (
            <Image source={{ uri: capturedImageUri }} style={styles.resultsImage} />
          )}
          <View style={[styles.resultsCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.cardTitle, { color: theme.heading }]}>Detected Foods</Text>
            {(analysisMeta?.modelVersion || analysisMeta?.confidence !== null) && (
              <Text style={[styles.modelMetaText, { color: theme.textSecondary }]}>
                {analysisMeta.modelVersion ? `${analysisMeta.modelVersion}` : 'MealAI YOLO'}
                {analysisMeta.confidence !== null ? ` · ${(analysisMeta.confidence * 100).toFixed(1)}% conf` : ''}
                {analysisMeta.inferenceTimeMs !== null ? ` · ${Math.round(analysisMeta.inferenceTimeMs)} ms` : ''}
              </Text>
            )}
            {detectedItems.map((item, index) => (
              <View key={index} style={styles.detectedRow}>
                <MaterialCommunityIcons name="check-circle" size={18} color={theme.success} />
                <Text style={[styles.detectedText, { color: theme.textPrimary }]}>{item}</Text>
              </View>
            ))}

            {analysisMeta?.llmSummary ? (
              <View style={[styles.llmSummaryBox, { backgroundColor: theme.background, borderColor: theme.border }]}>
                <Text style={[styles.llmSummaryLabel, { color: theme.primary }]}>NUTRITION INSIGHT</Text>
                <Text style={[styles.llmSummaryText, { color: theme.textPrimary }]}>{analysisMeta.llmSummary}</Text>
              </View>
            ) : null}

            <View style={[styles.divider, { backgroundColor: theme.border }]} />

            <Text style={[styles.cardTitle, { color: theme.heading }]}>Nutritional Summary</Text>
            <View style={styles.macroSummaryRow}>
              <View style={styles.macroItem}>
                <Text style={[styles.macroVal, { color: theme.primary }]}>{analyzedNutrition.calories}</Text>
                <Text style={[styles.macroLbl, { color: theme.textSecondary }]}>Calories</Text>
              </View>
              <View style={styles.macroItem}>
                <Text style={[styles.macroVal, { color: theme.success }]}>{analyzedNutrition.protein}g</Text>
                <Text style={[styles.macroLbl, { color: theme.textSecondary }]}>Protein</Text>
              </View>
              <View style={styles.macroItem}>
                <Text style={[styles.macroVal, { color: theme.warning }]}>{analyzedNutrition.carbs}g</Text>
                <Text style={[styles.macroLbl, { color: theme.textSecondary }]}>Carbs</Text>
              </View>
              <View style={styles.macroItem}>
                <Text style={[styles.macroVal, { color: theme.error }]}>{analyzedNutrition.fats}g</Text>
                <Text style={[styles.macroLbl, { color: theme.textSecondary }]}>Fats</Text>
              </View>
            </View>

            <TouchableOpacity
              style={[styles.saveLogBtn, { backgroundColor: theme.primary }, isSaving && { opacity: 0.6 }]}
              onPress={confirmAndLog}
              disabled={isSaving}
            >
              {isSaving ? (
                <ActivityIndicator color={theme.onPrimary} />
              ) : (
                <>
                  <MaterialCommunityIcons name="content-save-check" size={20} color={theme.onPrimary} />
                  <Text style={[styles.saveLogBtnText, { color: theme.onPrimary }]}>Save to Nutrition Logs</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity style={styles.retakeBtn} onPress={resetFlow} disabled={isSaving}>
              <Text style={[styles.retakeBtnText, { color: theme.textSecondary }]}>Retake Photo</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}

      {cameraStep === 'success' && (
        <View style={styles.center}>
          <MaterialCommunityIcons name="check-circle-outline" size={72} color={theme.success} />
          <Text style={[styles.successTitle, { color: theme.heading }]}>Meal Logged!</Text>
        </View>
      )}
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.background, paddingTop: Math.max(insets.top, 8) + 6 }]}>
      <View style={[styles.tabHeader, { borderBottomColor: theme.border }]}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'log' && { borderBottomColor: theme.primary, borderBottomWidth: 3 }]}
          onPress={() => setActiveTab('log')}
        >
          <Text style={[styles.tabBtnText, { color: activeTab === 'log' ? theme.primary : theme.textSecondary }]}>
            Daily Log
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'camera' && { borderBottomColor: theme.primary, borderBottomWidth: 3 }]}
          onPress={() => setActiveTab('camera')}
        >
          <Text style={[styles.tabBtnText, { color: activeTab === 'camera' ? theme.primary : theme.textSecondary }]}>
            AI Meal Camera
          </Text>
        </TouchableOpacity>
      </View>

      {activeTab === 'log' ? renderDailyLog() : renderMealCamera()}

      {/* Manual Meal Entry & Calorie Calculator Modal */}
      <Modal
        visible={manualModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setManualModalVisible(false)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' }}>
          <View
            style={{
              backgroundColor: theme.surface,
              borderTopLeftRadius: 22,
              borderTopRightRadius: 22,
              borderWidth: 1,
              borderColor: theme.border,
              padding: 20,
              paddingBottom: Math.max(insets.bottom, 20) + 8,
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <Text style={{ fontSize: 18, fontWeight: '700', color: theme.heading }}>Add Meal Manually</Text>
              <TouchableOpacity onPress={() => setManualModalVisible(false)}>
                <MaterialCommunityIcons name="close" size={24} color={theme.heading} />
              </TouchableOpacity>
            </View>

            <Text style={{ fontSize: 12, fontWeight: '600', color: theme.textSecondary, marginBottom: 6 }}>FOOD NAME</Text>
            <TextInput
              style={{
                height: 46,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: theme.border,
                backgroundColor: theme.background,
                color: theme.heading,
                paddingHorizontal: 14,
                fontSize: 14,
                marginBottom: 12,
              }}
              placeholder="e.g., Paneer Bhurji, Samosa, Dal Tadka"
              placeholderTextColor={theme.textSecondary}
              value={manualFoodName}
              onChangeText={setManualFoodName}
            />

            <Text style={{ fontSize: 12, fontWeight: '600', color: theme.textSecondary, marginBottom: 6 }}>QUANTITY</Text>
            <TextInput
              style={{
                height: 46,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: theme.border,
                backgroundColor: theme.background,
                color: theme.heading,
                paddingHorizontal: 14,
                fontSize: 14,
                marginBottom: 12,
              }}
              placeholder="e.g., 2 pieces, 150g, 1 katori, 1 bowl"
              placeholderTextColor={theme.textSecondary}
              value={manualQuantity}
              onChangeText={setManualQuantity}
            />

            {manualError ? (
              <Text style={{ color: theme.error || '#FF5252', fontSize: 12.5, marginBottom: 10 }}>{manualError}</Text>
            ) : null}

            <TouchableOpacity
              style={{
                height: 48,
                borderRadius: 12,
                backgroundColor: theme.primary,
                justifyContent: 'center',
                alignItems: 'center',
                marginBottom: manualResult ? 14 : 0,
                opacity: manualLoading ? 0.65 : 1,
              }}
              onPress={handleEstimateManualMeal}
              disabled={manualLoading}
            >
              {manualLoading ? (
                <ActivityIndicator color={theme.onPrimary} />
              ) : (
                <Text style={{ color: theme.onPrimary, fontWeight: '700', fontSize: 15 }}>Calculate Calories</Text>
              )}
            </TouchableOpacity>

            {manualResult && (
              <View
                style={{
                  backgroundColor: theme.background,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: theme.border,
                  padding: 14,
                }}
              >
                <Text style={{ fontSize: 14.5, fontWeight: '700', color: theme.heading, marginBottom: 8 }}>
                  {(manualResult.detected_foods || []).join(', ')}
                </Text>
                <View style={styles.macroSummaryRow}>
                  <View style={styles.macroItem}>
                    <Text style={[styles.macroVal, { color: theme.primary }]}>{manualResult.calories}</Text>
                    <Text style={[styles.macroLbl, { color: theme.textSecondary }]}>Calories</Text>
                  </View>
                  <View style={styles.macroItem}>
                    <Text style={[styles.macroVal, { color: theme.success }]}>{manualResult.protein}g</Text>
                    <Text style={[styles.macroLbl, { color: theme.textSecondary }]}>Protein</Text>
                  </View>
                  <View style={styles.macroItem}>
                    <Text style={[styles.macroVal, { color: theme.warning }]}>{manualResult.carbs}g</Text>
                    <Text style={[styles.macroLbl, { color: theme.textSecondary }]}>Carbs</Text>
                  </View>
                  <View style={styles.macroItem}>
                    <Text style={[styles.macroVal, { color: theme.error }]}>{manualResult.fats}g</Text>
                    <Text style={[styles.macroLbl, { color: theme.textSecondary }]}>Fats</Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={{
                    height: 46,
                    borderRadius: 12,
                    backgroundColor: theme.primary,
                    justifyContent: 'center',
                    alignItems: 'center',
                    marginTop: 12,
                  }}
                  onPress={handleSaveManualMeal}
                  disabled={isSaving}
                >
                  {isSaving ? (
                    <ActivityIndicator color={theme.onPrimary} />
                  ) : (
                    <Text style={{ color: theme.onPrimary, fontWeight: '700', fontSize: 14.5 }}>Save to Nutrition Logs</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  tabHeader: { flexDirection: 'row', borderBottomWidth: 1 },
  tabBtn: { flex: 1, paddingVertical: 14, alignItems: 'center' },
  tabBtnText: { fontSize: 15, fontWeight: 'bold' },
  tabContent: { flex: 1, padding: 16 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  progressCard: { padding: 20, borderRadius: 20, borderWidth: 1, marginBottom: 20 },
  cardTitle: { fontSize: 16, fontWeight: 'bold' },
  kcalInfo: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginVertical: 12 },
  kcalVal: { fontSize: 32, fontWeight: 'bold' },
  kcalTarget: { fontSize: 14 },
  barBg: { height: 10, borderRadius: 5, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 5 },
  mealList: { marginTop: 10 },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 12 },
  emptyText: { marginTop: 12, fontSize: 14 },
  cameraContainer: { flex: 1 },
  cameraCircle: { width: 120, height: 120, borderRadius: 60, borderWidth: 2, justifyContent: 'center', alignItems: 'center', marginBottom: 20 },
  cameraHint: { fontSize: 20, fontWeight: 'bold', marginBottom: 8 },
  cameraSub: { fontSize: 13, textAlign: 'center', paddingHorizontal: 30, marginBottom: 24, lineHeight: 18 },
  buttonRow: { flexDirection: 'row', gap: 12 },
  captureBtn: { flexDirection: 'row', gap: 8, paddingHorizontal: 24, paddingVertical: 14, borderRadius: 14, alignItems: 'center' },
  captureBtnText: { fontSize: 15, fontWeight: 'bold' },
  galleryBtn: { flexDirection: 'row', gap: 8, paddingHorizontal: 20, paddingVertical: 14, borderRadius: 14, borderWidth: 1, alignItems: 'center' },
  galleryBtnText: { fontSize: 15, fontWeight: 'bold' },
  previewImage: { width: width - 40, height: 260, borderRadius: 20 },
  analyzingOverlay: { marginTop: 20, alignItems: 'center', gap: 10 },
  analyzingText: { fontSize: 15, fontWeight: 'bold' },
  resultsContainer: { flex: 1, padding: 16 },
  resultsImage: { width: '100%', height: 200, borderRadius: 16, marginBottom: 16 },
  resultsCard: { padding: 20, borderRadius: 20, borderWidth: 1, marginBottom: 40 },
  detectedRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  detectedText: { fontSize: 14, fontWeight: '500' },
  divider: { height: 1, marginVertical: 16 },
  macroSummaryRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14, marginBottom: 20 },
  macroItem: { alignItems: 'center' },
  macroVal: { fontSize: 18, fontWeight: 'bold' },
  macroLbl: { fontSize: 11, marginTop: 2 },
  saveLogBtn: { flexDirection: 'row', gap: 8, height: 50, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  saveLogBtnText: { fontSize: 15, fontWeight: 'bold' },
  retakeBtn: { marginTop: 12, alignItems: 'center', padding: 10 },
  retakeBtnText: { fontSize: 14 },
  successTitle: { fontSize: 22, fontWeight: 'bold', marginTop: 16 },
  errorContainer: { flexGrow: 1, padding: 16, justifyContent: 'center' },
  errorCard: { padding: 24, borderRadius: 20, borderWidth: 1.5, alignItems: 'center', gap: 12 },
  errorTitle: { fontSize: 18, fontWeight: 'bold', textAlign: 'center' },
  errorMessage: { fontSize: 14, textAlign: 'center', lineHeight: 20, marginBottom: 8 },
  modelMetaText: { fontSize: 11, marginTop: 4, marginBottom: 4 },
  llmSummaryBox: { marginTop: 14, padding: 12, borderRadius: 12, borderWidth: 1 },
  llmSummaryLabel: { fontSize: 10, fontWeight: 'bold', letterSpacing: 0.8, marginBottom: 4 },
  llmSummaryText: { fontSize: 13, lineHeight: 18 }
});

export default NutritionScreen;
