// src/services/mealAiOnDevice.js
// Cross-platform (Android & iOS) on-device YOLO11s food detection using onnxruntime-react-native.
// Zero external server required and zero mock/fallback predictions.

import { Platform } from 'react-native';
import { InferenceSession, Tensor } from 'onnxruntime-react-native';
import RNFS from 'react-native-fs';
import ImageResizer from '@bam.tech/react-native-image-resizer';
import { toByteArray } from 'base64-js';
import jpeg from 'jpeg-js';
import CLASS_NAMES from '../data/mealAiClasses.json';
import NUTRITION_TABLE from '../data/mealAiNutrition.json';

const MODEL_INPUT_SIZE = 640;
const PAD_VALUE = 114 / 255;
const ANDROID_ASSET_PATH = 'mealai/best.onnx';
const LOCAL_MODEL_FILENAME = 'mealai_yolo11s_v5_18cls.onnx';
const LEGACY_MODEL_FILENAME = 'mealai_yolo11s_v5_best.onnx';
const MODEL_VERSION = 'YOLO11s-v5-ONNX (On-Device)';

let cachedSession = null;
let sessionPromise = null;

function stripFileScheme(uri) {
  if (!uri) return '';
  return uri.startsWith('file://') ? uri.replace('file://', '') : uri;
}

async function resolveModelPath() {
  if (Platform.OS === 'android') {
    const destPath = `${RNFS.DocumentDirectoryPath}/${LOCAL_MODEL_FILENAME}`;
    const legacyPath = `${RNFS.DocumentDirectoryPath}/${LEGACY_MODEL_FILENAME}`;
    const legacyExists = await RNFS.exists(legacyPath);
    if (legacyExists) {
      await RNFS.unlink(legacyPath).catch(() => {});
    }
    const exists = await RNFS.exists(destPath);
    if (exists) {
      const stat = await RNFS.stat(destPath);
      if (Number(stat.size) > 0) {
        return destPath;
      }
      await RNFS.unlink(destPath);
    }
    await RNFS.copyFileAssets(ANDROID_ASSET_PATH, destPath);
    return destPath;
  }

  // iOS: best.onnx must be bundled in Xcode app resources
  const iosBundlePath = `${RNFS.MainBundlePath}/best.onnx`;
  const exists = await RNFS.exists(iosBundlePath);
  if (!exists) {
    throw new Error(
      'On-device model file best.onnx was not found in the iOS app bundle. Add mealai/models/exports/best.onnx to your Xcode project Resources.'
    );
  }
  return iosBundlePath;
}

export async function ensureMealAiSession() {
  if (cachedSession) return cachedSession;
  if (sessionPromise) return sessionPromise;

  sessionPromise = (async () => {
    const modelPath = await resolveModelPath();
    const session = await InferenceSession.create(modelPath);
    cachedSession = session;
    return session;
  })();

  try {
    return await sessionPromise;
  } catch (err) {
    sessionPromise = null;
    throw new Error(`Failed to load on-device YOLO model: ${err.message || String(err)}`);
  }
}

async function buildInputTensor(imageUri) {
  if (!imageUri) {
    throw new Error('No image URI provided for on-device analysis.');
  }

  const resized = await ImageResizer.createResizedImage(
    imageUri,
    MODEL_INPUT_SIZE,
    MODEL_INPUT_SIZE,
    'JPEG',
    95,
    0,
    undefined,
    false,
    { mode: 'contain', onlyScaleDown: false }
  );

  const resizedPath = stripFileScheme(resized.uri);

  try {
    const base64Data = await RNFS.readFile(resizedPath, 'base64');
    const jpegBytes = toByteArray(base64Data);
    const decoded = jpeg.decode(jpegBytes, { useTArray: true, formatAsRGBA: true });

    const srcW = decoded.width;
    const srcH = decoded.height;
    const rgba = decoded.data;

    if (!srcW || !srcH || !rgba || rgba.length === 0) {
      throw new Error('Decoded image is empty or corrupted.');
    }

    const scale = Math.min(MODEL_INPUT_SIZE / srcW, MODEL_INPUT_SIZE / srcH);
    const scaledW = Math.max(1, Math.round(srcW * scale));
    const scaledH = Math.max(1, Math.round(srcH * scale));
    const padX = Math.floor((MODEL_INPUT_SIZE - scaledW) / 2);
    const padY = Math.floor((MODEL_INPUT_SIZE - scaledH) / 2);

    const planeSize = MODEL_INPUT_SIZE * MODEL_INPUT_SIZE;
    const floatData = new Float32Array(3 * planeSize);
    floatData.fill(PAD_VALUE);

    const gOffset = planeSize;
    const bOffset = 2 * planeSize;
    const inv255 = 1 / 255;

    for (let y = 0; y < scaledH; y++) {
      const sy = Math.min(srcH - 1, Math.floor(y / scale));
      const dstRow = (y + padY) * MODEL_INPUT_SIZE + padX;
      const srcRow = sy * srcW;

      for (let x = 0; x < scaledW; x++) {
        const sx = Math.min(srcW - 1, Math.floor(x / scale));
        const srcIdx = (srcRow + sx) * 4;
        const dstIdx = dstRow + x;

        floatData[dstIdx] = rgba[srcIdx] * inv255;
        floatData[gOffset + dstIdx] = rgba[srcIdx + 1] * inv255;
        floatData[bOffset + dstIdx] = rgba[srcIdx + 2] * inv255;
      }
    }

    return {
      tensor: new Tensor('float32', floatData, [1, 3, MODEL_INPUT_SIZE, MODEL_INPUT_SIZE]),
      width: srcW,
      height: srcH,
      scale,
      padX,
      padY,
    };
  } finally {
    if (resizedPath && resizedPath !== stripFileScheme(imageUri)) {
      RNFS.unlink(resizedPath).catch(() => {});
    }
  }
}

function computeIoU(a, b) {
  const x1 = Math.max(a.x1, b.x1);
  const y1 = Math.max(a.y1, b.y1);
  const x2 = Math.min(a.x2, b.x2);
  const y2 = Math.min(a.y2, b.y2);

  const interW = Math.max(0, x2 - x1);
  const interH = Math.max(0, y2 - y1);
  const interArea = interW * interH;
  if (interArea <= 0) return 0;

  const areaA = Math.max(0, a.x2 - a.x1) * Math.max(0, a.y2 - a.y1);
  const areaB = Math.max(0, b.x2 - b.x1) * Math.max(0, b.y2 - b.y1);
  const union = areaA + areaB - interArea;
  return union > 0 ? interArea / union : 0;
}

function applyNms(boxes, iouThreshold) {
  const sorted = [...boxes].sort((a, b) => b.confidence - a.confidence);
  const kept = [];

  for (let i = 0; i < sorted.length; i++) {
    const candidate = sorted[i];
    let suppressed = false;
    for (let j = 0; j < kept.length; j++) {
      if (
        kept[j].classId === candidate.classId &&
        computeIoU(kept[j].bounding_box, candidate.bounding_box) > iouThreshold
      ) {
        suppressed = true;
        break;
      }
    }
    if (!suppressed) kept.push(candidate);
  }
  return kept;
}

function parseYoloOutput(outputTensor, meta, confThreshold, iouThreshold) {
  const dims = outputTensor.dims;
  const data = outputTensor.data;
  const numClasses = Object.keys(CLASS_NAMES).length;
  const expectedFeatures = 4 + numClasses;

  if (!dims || dims.length !== 3) {
    throw new Error(`Unexpected YOLO output tensor shape: [${(dims || []).join(', ')}]`);
  }

  let isChannelsFirst = true;
  let numBoxes = 0;
  let numFeatures = 0;

  if (dims[1] === expectedFeatures) {
    isChannelsFirst = true;
    numFeatures = dims[1];
    numBoxes = dims[2];
  } else if (dims[2] === expectedFeatures) {
    isChannelsFirst = false;
    numBoxes = dims[1];
    numFeatures = dims[2];
  } else {
    throw new Error(
      `YOLO output dimensions [${dims.join(', ')}] do not match expected ${expectedFeatures} features (4 box + ${numClasses} classes).`
    );
  }

  const getVal = (featureIdx, boxIdx) =>
    isChannelsFirst ? data[featureIdx * numBoxes + boxIdx] : data[boxIdx * numFeatures + featureIdx];

  const candidates = [];

  for (let i = 0; i < numBoxes; i++) {
    let bestClassId = -1;
    let bestScore = 0;

    for (let c = 0; c < numClasses; c++) {
      const score = getVal(4 + c, i);
      if (score > bestScore) {
        bestScore = score;
        bestClassId = c;
      }
    }

    if (bestScore < confThreshold || bestClassId < 0) continue;

    const cx = getVal(0, i);
    const cy = getVal(1, i);
    const bw = getVal(2, i);
    const bh = getVal(3, i);

    const x1 = Math.max(0, Math.min(meta.width, Math.round((cx - bw / 2 - meta.padX) / meta.scale)));
    const y1 = Math.max(0, Math.min(meta.height, Math.round((cy - bh / 2 - meta.padY) / meta.scale)));
    const x2 = Math.max(0, Math.min(meta.width, Math.round((cx + bw / 2 - meta.padX) / meta.scale)));
    const y2 = Math.max(0, Math.min(meta.height, Math.round((cy + bh / 2 - meta.padY) / meta.scale)));

    if (x2 <= x1 || y2 <= y1) continue;

    const foodKey = CLASS_NAMES[String(bestClassId)] || `class_${bestClassId}`;
    const nutrition = NUTRITION_TABLE[foodKey] || null;

    candidates.push({
      classId: bestClassId,
      food_name: foodKey,
      confidence: Number(bestScore.toFixed(4)),
      uncertain: bestScore < 0.45,
      bounding_box: { x1, y1, x2, y2 },
      default_nutrition_hint: nutrition,
    });
  }

  return applyNms(candidates, iouThreshold);
}

export async function detectFoodOnDevice(imageUri, options = {}) {
  const confThreshold = options.confThreshold ?? 0.25;
  const iouThreshold = options.iouThreshold ?? 0.45;
  const startedAt = Date.now();

  const session = await ensureMealAiSession();
  const inputName = session.inputNames[0];
  const outputName = session.outputNames[0];

  const meta = await buildInputTensor(imageUri);
  const feeds = { [inputName]: meta.tensor };
  const results = await session.run(feeds);
  const outputTensor = results[outputName];

  if (!outputTensor) {
    throw new Error(`Model output tensor '${outputName}' was missing from ONNX Runtime result.`);
  }

  const detections = parseYoloOutput(outputTensor, meta, confThreshold, iouThreshold);
  const inferenceTimeMs = Date.now() - startedAt;

  if (detections.length === 0) {
    throw new Error(
      'No food items were detected by the on-device YOLO model. Try taking a clearer photo with better lighting.'
    );
  }

  const detectedFoods = detections.map((d) => d.default_nutrition_hint?.display_name || d.food_name);

  let totalCal = 0;
  let totalP = 0;
  let totalC = 0;
  let totalF = 0;
  let totalFiber = 0;

  detections.forEach((d) => {
    const hint = d.default_nutrition_hint;
    if (hint && hint.supported !== false) {
      totalCal += Number(hint.calories_kcal) || 0;
      totalP += Number(hint.protein_g) || 0;
      totalC += Number(hint.carbs_g) || 0;
      totalF += Number(hint.fat_g) || 0;
      totalFiber += Number(hint.fiber_g) || 0;
    }
  });

  return {
    success: true,
    image_url: imageUri,
    detected_foods: detectedFoods,
    detections,
    calories: Math.round(totalCal),
    protein: Math.round(totalP),
    carbs: Math.round(totalC),
    fats: Math.round(totalF),
    fiber: Math.round(totalFiber),
    confidence: detections[0]?.confidence ?? null,
    inference_time_ms: inferenceTimeMs,
    model_version: MODEL_VERSION,
    llm_summary: null,
  };
}
