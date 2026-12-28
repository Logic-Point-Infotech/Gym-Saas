// src/hooks/useFoodAnalysis.js
import { useState } from 'react';
import { Alert, Platform, PermissionsAndroid, Linking } from 'react-native';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import client from '../api/client';

const useFoodAnalysis = (onSuccess) => {
  const [cameraStep, setCameraStep] = useState('capture');
  const [capturedImageUri, setCapturedImageUri] = useState(null);
  const [detectedItems, setDetectedItems] = useState([]);
  const [analyzedNutrition, setAnalyzedNutrition] = useState({
    calories: 0,
    protein: 0,
    carbs: 0,
    fats: 0,
  });
  const [analysisMeta, setAnalysisMeta] = useState({
    confidence: null,
    modelVersion: null,
    inferenceTimeMs: null,
    llmSummary: null,
    detections: [],
  });
  const [analysisError, setAnalysisError] = useState(null);
  const [isAnalysing, setIsAnalysing] = useState(false);

  const requestCameraPermission = async () => {
    if (Platform.OS === 'android') {
      try {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.CAMERA,
          {
            title: 'Camera Permission Required',
            message: 'VyayamAI needs access to your camera to scan and analyze your meals.',
            buttonNeutral: 'Ask Me Later',
            buttonNegative: 'Cancel',
            buttonPositive: 'OK',
          }
        );
        return granted === PermissionsAndroid.RESULTS.GRANTED;
      } catch (err) {
        console.warn(err);
        return false;
      }
    }
    return true;
  };

  const handleCapture = async (useLibrary = false) => {
    if (!useLibrary) {
      const hasPermission = await requestCameraPermission();
      if (!hasPermission) {
        Alert.alert(
          'Camera Permission Required',
          'Camera permission is needed to scan meals. Please enable it in Android Settings.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open Settings', onPress: () => Linking.openSettings() },
          ]
        );
        return;
      }
    }

    const options = {
      mediaType: 'photo',
      quality: 0.75,
      maxWidth: 1280,
      maxHeight: 1280,
      includeBase64: false,
    };

    const result = useLibrary
      ? await launchImageLibrary(options)
      : await launchCamera(options);

    if (result.didCancel) return;
    if (result.errorCode) {
      Alert.alert('Error', result.errorMessage || 'Failed to open camera');
      return;
    }

    if (result.assets && result.assets.length > 0) {
      const asset = result.assets[0];
      setCapturedImageUri(asset.uri);
      setCameraStep('preview');
      triggerAnalysis(asset);
    }
  };

  const triggerAnalysis = async (asset) => {
    setIsAnalysing(true);
    setAnalysisError(null);
    setCameraStep('analysing');

    try {
      const formData = new FormData();
      formData.append('image', {
        uri: Platform.OS === 'ios' ? asset.uri.replace('file://', '') : asset.uri,
        type: asset.type || 'image/jpeg',
        name: asset.fileName || `meal_${Date.now()}.jpg`,
      });

      const response = await client.post('/nutrition/analyze-image', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const data = response?.data;
      if (!data || data.success === false || !Array.isArray(data.detected_foods) || data.detected_foods.length === 0) {
        throw new Error(data?.message || 'No food items detected. Please try again with a clearer photo.');
      }

      setIsAnalysing(false);
      setDetectedItems(data.detected_foods);
      setAnalyzedNutrition({
        calories: Math.round(data.calories || 0),
        protein: Math.round(data.protein || 0),
        carbs: Math.round(data.carbs || 0),
        fats: Math.round(data.fats || 0),
      });
      setAnalysisMeta({
        confidence: data.confidence ?? null,
        modelVersion: data.model_version || 'gemma-3-27b-it',
        inferenceTimeMs: data.inference_time_ms ?? null,
        llmSummary: data.llm_summary || null,
        detections: Array.isArray(data.detections) ? data.detections : [],
      });
      setCameraStep('results');
    } catch (err) {
      console.error('[Meal Vision Error]', err?.message || err);
      setIsAnalysing(false);
      const serverMsg = err?.response?.data?.message || err?.message;
      setAnalysisError(serverMsg || 'Unable to analyze meal photo right now. Please try again.');
      setCameraStep('error');
    }
  };

  const confirmAndLog = () => {
    setCameraStep('success');
    setTimeout(() => {
      onSuccess(detectedItems, capturedImageUri, analyzedNutrition, analysisMeta);
      resetFlow();
    }, 1200);
  };

  const resetFlow = () => {
    setCameraStep('capture');
    setCapturedImageUri(null);
    setDetectedItems([]);
    setAnalyzedNutrition({ calories: 0, protein: 0, carbs: 0, fats: 0 });
    setAnalysisMeta({
      confidence: null,
      modelVersion: null,
      inferenceTimeMs: null,
      llmSummary: null,
      detections: [],
    });
    setAnalysisError(null);
    setIsAnalysing(false);
  };

  return {
    cameraStep,
    capturedImageUri,
    detectedItems,
    analyzedNutrition,
    analysisMeta,
    analysisError,
    isAnalysing,
    handleCapture,
    confirmAndLog,
    resetFlow,
  };
};

export default useFoodAnalysis;
