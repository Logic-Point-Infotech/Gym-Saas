// src/hooks/useFoodAnalysis.js
import { useState } from 'react';
import { Alert, Platform, PermissionsAndroid, Linking } from 'react-native';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import { detectFoodOnDevice } from '../services/mealAiOnDevice';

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
            message: 'VyayamAI needs access to your camera to scan and analyze your meals.',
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
      const result = await detectFoodOnDevice(asset.uri, {
        confThreshold: 0.25,
        iouThreshold: 0.45,
      });

      setIsAnalysing(false);
      setDetectedItems(result.detected_foods);
      setAnalyzedNutrition({
        calories: result.calories,
        protein: result.protein,
        carbs: result.carbs,
        fats: result.fats,
      });
      setAnalysisMeta({
        confidence: result.confidence,
        modelVersion: result.model_version,
        inferenceTimeMs: result.inference_time_ms,
        llmSummary: result.llm_summary,
        detections: result.detections,
      });
      setCameraStep('results');
    } catch (err) {
      console.error('[On-Device MealAI Error]', err);
      setIsAnalysing(false);
      const errorMsg = err.message || 'Unable to run on-device YOLO food detection.';
      setAnalysisError(errorMsg);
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
    resetFlow
  };
};

export default useFoodAnalysis;
