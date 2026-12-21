// src/hooks/useFoodAnalysis.js
import { useState } from 'react';
import { Alert, Platform, PermissionsAndroid } from 'react-native';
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
    fats: 0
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
            message: 'Vyayamai needs access to your camera to scan and analyze your meals.',
            buttonNeutral: 'Ask Me Later',
            buttonNegative: 'Cancel',
            buttonPositive: 'OK',
          },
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
          [{ text: 'OK' }]
        );
        return;
      }
    }

    const options = {
      mediaType: 'photo',
      quality: 0.8,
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
        uri: asset.uri,
        type: asset.type || 'image/jpeg',
        name: asset.fileName || 'meal.jpg',
      });

      const res = await client.post('/nutrition/analyze-image', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 35000,
      });

      setIsAnalysing(false);

      if (res && res.data && res.data.success !== false && Array.isArray(res.data.detected_foods) && res.data.detected_foods.length > 0) {
        setDetectedItems(res.data.detected_foods);
        setAnalyzedNutrition({
          calories: res.data.calories ?? 0,
          protein: res.data.protein ?? 0,
          carbs: res.data.carbs ?? 0,
          fats: res.data.fats ?? 0
        });
        setAnalysisMeta({
          confidence: res.data.confidence ?? null,
          modelVersion: res.data.model_version ?? null,
          inferenceTimeMs: res.data.inference_time_ms ?? null,
          llmSummary: res.data.llm_summary ?? null,
          detections: Array.isArray(res.data.detections) ? res.data.detections : [],
        });
        setCameraStep('results');
      } else {
        const errorMsg = res?.data?.message || 'No food detected by the MealAI YOLO model.';
        setAnalysisError(errorMsg);
        setCameraStep('error');
      }
    } catch (err) {
      console.error('[AI Image Analysis Error]', err);
      setIsAnalysing(false);
      const errorMsg = err.message || 'Unable to connect to the MealAI YOLO food detection service.';
      setAnalysisError(errorMsg);
      setCameraStep('error');
    }
  };

  const confirmAndLog = () => {
    setCameraStep('success');
    setTimeout(() => {
      onSuccess(detectedItems, capturedImageUri, analyzedNutrition);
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
    resetFlow
  };
};

export default useFoodAnalysis;
