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
    setCameraStep('analysing');

    try {
      const formData = new FormData();
      formData.append('image', {
        uri: asset.uri,
        type: asset.type || 'image/jpeg',
        name: asset.fileName || 'meal.jpg',
      });

      const res = await client.post('/nutrition/analyze-image', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      setIsAnalysing(false);

      if (res && res.data && res.data.detected_foods && Array.isArray(res.data.detected_foods) && res.data.detected_foods.length > 0) {
        setDetectedItems(res.data.detected_foods);
        setAnalyzedNutrition({
          calories: res.data.calories || 0,
          protein: res.data.protein || 0,
          carbs: res.data.carbs || 0,
          fats: res.data.fats || 0
        });
        setCameraStep('results');
      } else {
        const errorMsg = res?.data?.message || 'Invalid output: No food detected in image.';
        Alert.alert('AI Analysis Failed', errorMsg, [{ text: 'Try Again', onPress: resetFlow }]);
        setCameraStep('preview');
      }
    } catch (err) {
      console.error('[AI Image Analysis Error]', err);
      setIsAnalysing(false);
      const errorMsg = err.message || 'Backend API not working. Unable to connect to AI food detection service.';
      Alert.alert('Backend API Error', errorMsg, [{ text: 'OK', onPress: resetFlow }]);
      setCameraStep('preview');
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
    setIsAnalysing(false);
  };

  return {
    cameraStep,
    capturedImageUri,
    detectedItems,
    analyzedNutrition,
    isAnalysing,
    handleCapture,
    confirmAndLog,
    resetFlow
  };
};

export default useFoodAnalysis;
