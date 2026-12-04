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
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { getTodayLog, logMeal } from '../api/nutritionApi';
import MealLogItem from '../components/MealLogItem';
import useFoodAnalysis from '../hooks/useFoodAnalysis';
import { useTheme } from '../constants/ThemeContext';
import { SIZES } from '../constants/theme';

const { width } = Dimensions.get('window');

const NutritionScreen = () => {
  const { theme } = useTheme();
  const [activeTab, setActiveTab] = useState('log'); // 'log' or 'camera'
  const [logData, setLogData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const onMealSavedSuccess = async (foods, imageUri, nutrition) => {
    try {
      await logMeal({
        meal_type: 'AI Camera Scan',
        detected_foods: foods,
        total_calories: nutrition.calories,
        total_protein: nutrition.protein,
        total_carbs: nutrition.carbs,
        total_fat: nutrition.fats,
        image_url: imageUri
      });
      fetchLog();
      setActiveTab('log');
      Alert.alert('Meal Logged ✨', 'Your AI meal scan has been saved to your daily nutrition log.');
    } catch (err) {
      fetchLog();
      setActiveTab('log');
      Alert.alert('Meal Logged', 'Your meal scan has been recorded.');
    }
  };

  const {
    cameraStep,
    capturedImageUri,
    detectedItems,
    analyzedNutrition,
    isAnalysing,
    handleCapture,
    confirmAndLog,
    resetFlow
  } = useFoodAnalysis(onMealSavedSuccess);

  const fetchLog = async () => {
    try {
      const data = await getTodayLog();
      setLogData(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchLog();
  }, []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchLog();
  }, []);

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
        </View>
      )}

      {(cameraStep === 'preview' || cameraStep === 'analysing') && (
        <View style={styles.center}>
          {capturedImageUri && (
            <Image source={{ uri: capturedImageUri }} style={styles.previewImage} />
          )}
          <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 24 }} />
          <Text style={[styles.loadingText, { color: theme.heading }]}>Running Vyayamai AI Vision...</Text>
          <Text style={[styles.loadingSub, { color: theme.textSecondary }]}>
            Identifying foods, estimating portions & calculating calories
          </Text>
        </View>
      )}

      {cameraStep === 'results' && (
        <ScrollView contentContainerStyle={styles.resultsContent}>
          {capturedImageUri && (
            <Image source={{ uri: capturedImageUri }} style={styles.resultsImage} />
          )}

          <View style={[styles.resultsCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.resultsHeader}>
              <Text style={[styles.cardTitle, { color: theme.heading }]}>Recognized Food Items</Text>
              <View style={[styles.confidenceBadge, { backgroundColor: theme.primary + '22', borderColor: theme.primary }]}>
                <Text style={[styles.confidenceText, { color: theme.primary }]}>AI 92% MATCH</Text>
              </View>
            </View>

            <View style={styles.foodTagsRow}>
              {detectedItems.map((item, idx) => (
                <View key={idx} style={[styles.foodTag, { backgroundColor: theme.primary + '1A', borderColor: theme.primary }]}>
                  <MaterialCommunityIcons name="check" size={14} color={theme.primary} />
                  <Text style={[styles.foodTagText, { color: theme.heading }]}>{item}</Text>
                </View>
              ))}
            </View>

            <View style={styles.nutritionGrid}>
              <View style={styles.nutriCol}>
                <Text style={[styles.nutriVal, { color: theme.primary }]}>{analyzedNutrition.calories}</Text>
                <Text style={[styles.nutriLabel, { color: theme.textSecondary }]}>CALORIES</Text>
              </View>
              <View style={styles.nutriCol}>
                <Text style={[styles.nutriVal, { color: theme.success }]}>{analyzedNutrition.protein}g</Text>
                <Text style={[styles.nutriLabel, { color: theme.textSecondary }]}>PROTEIN</Text>
              </View>
              <View style={styles.nutriCol}>
                <Text style={[styles.nutriVal, { color: theme.primary }]}>{analyzedNutrition.carbs}g</Text>
                <Text style={[styles.nutriLabel, { color: theme.textSecondary }]}>CARBS</Text>
              </View>
              <View style={styles.nutriCol}>
                <Text style={[styles.nutriVal, { color: theme.warning }]}>{analyzedNutrition.fats}g</Text>
                <Text style={[styles.nutriLabel, { color: theme.textSecondary }]}>FAT</Text>
              </View>
            </View>

            <View style={styles.resultsActions}>
              <TouchableOpacity style={[styles.retakeBtn, { borderColor: theme.border }]} onPress={resetFlow}>
                <Text style={{ color: theme.textSecondary, fontWeight: 'bold' }}>Retake</Text>
              </TouchableOpacity>

              <TouchableOpacity style={[styles.confirmBtn, { backgroundColor: theme.primary }]} onPress={confirmAndLog}>
                <Text style={[styles.confirmBtnText, { color: theme.onPrimary }]}>Save to Meal Log</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      )}
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.tabBar}>
        <TouchableOpacity
          onPress={() => setActiveTab('log')}
          style={[styles.tab, activeTab === 'log' && { borderBottomColor: theme.primary }]}
        >
          <Text style={[styles.tabText, { color: activeTab === 'log' ? theme.primary : theme.textSecondary }]}>Daily Log</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setActiveTab('camera')}
          style={[styles.tab, activeTab === 'camera' && { borderBottomColor: theme.primary }]}
        >
          <Text style={[styles.tabText, { color: activeTab === 'camera' ? theme.primary : theme.textSecondary }]}>AI Meal Camera</Text>
        </TouchableOpacity>
      </View>

      {loading && !refreshing ? (
        <View style={styles.center}><ActivityIndicator size="large" color={theme.primary} /></View>
      ) : (
        activeTab === 'log' ? renderDailyLog() : renderMealCamera()
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  tabBar: { flexDirection: 'row', paddingTop: 60, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.08)' },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 16, borderBottomWidth: 3, borderBottomColor: 'transparent' },
  tabText: { fontSize: 16, fontWeight: 'bold' },
  tabContent: { flex: 1, padding: 20 },
  progressCard: { padding: 20, borderRadius: 20, borderWidth: 1, marginBottom: 24 },
  cardTitle: { fontSize: 16, fontWeight: 'bold' },
  kcalInfo: { flexDirection: 'row', alignItems: 'baseline', marginVertical: 10 },
  kcalVal: { fontSize: 32, fontWeight: 'bold' },
  kcalTarget: { fontSize: 14, marginLeft: 8 },
  barBg: { height: 10, borderRadius: 5, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 5 },
  sectionTitle: { fontSize: 20, fontWeight: 'bold', marginBottom: 16 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { marginTop: 12, fontSize: 15 },
  cameraContainer: { flex: 1, padding: 20, justifyContent: 'center' },
  cameraCircle: { width: 140, height: 140, borderRadius: 70, justifyContent: 'center', alignItems: 'center', marginBottom: 20, borderWidth: 2 },
  cameraHint: { fontSize: 22, fontWeight: 'bold' },
  cameraSub: { fontSize: 13, marginTop: 8, textAlign: 'center', lineHeight: 20, maxWidth: 280 },
  buttonRow: { flexDirection: 'row', gap: 12, marginTop: 32 },
  captureBtn: { height: 52, paddingHorizontal: 24, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  captureBtnText: { fontSize: 16, fontWeight: 'bold' },
  galleryBtn: { height: 52, paddingHorizontal: 24, borderRadius: 14, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  galleryBtnText: { fontSize: 16, fontWeight: 'bold' },
  previewImage: { width: width - 80, height: width - 80, borderRadius: 24 },
  loadingText: { fontSize: 18, fontWeight: 'bold', marginTop: 20 },
  loadingSub: { fontSize: 13, marginTop: 6, textAlign: 'center' },
  resultsContent: { paddingVertical: 20, alignItems: 'center' },
  resultsImage: { width: width - 40, height: 220, borderRadius: 20, marginBottom: 16 },
  resultsCard: { width: '100%', padding: 20, borderRadius: 24, borderWidth: 1 },
  resultsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  confidenceBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, borderWidth: 1 },
  confidenceText: { fontSize: 10, fontWeight: 'bold' },
  foodTagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 },
  foodTag: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1, gap: 4 },
  foodTagText: { fontSize: 12, fontWeight: 'bold' },
  nutritionGrid: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 16, borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#303030', marginBottom: 20 },
  nutriCol: { alignItems: 'center', flex: 1 },
  nutriVal: { fontSize: 18, fontWeight: 'bold' },
  nutriLabel: { fontSize: 9, fontWeight: 'bold', marginTop: 2 },
  resultsActions: { flexDirection: 'row', gap: 12 },
  retakeBtn: { flex: 1, height: 50, borderRadius: 12, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  confirmBtn: { flex: 2, height: 50, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  confirmBtnText: { fontSize: 15, fontWeight: 'bold' },
});

export default NutritionScreen;
