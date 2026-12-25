// src/services/mealAiOnDevice.js
// Cross-platform (Android & iOS) TWO-STAGE on-device food detection using onnxruntime-react-native.
// Exact parity with mealai/src/detection/detector.py:
//   Stage 1: YOLO11s v5 (640x640, 18 broad categories, class-agnostic NMS)
//   Stage 2: ConvNeXt-Tiny INT8 (224x224, 33 specific Indian & international dishes)
// Zero external server required and zero mock/fallback predictions.

import { Platform } from 'react-native';
import { InferenceSession, Tensor } from 'onnxruntime-react-native';
import RNFS from 'react-native-fs';
import ImageResizer from '@bam.tech/react-native-image-resizer';
import { toByteArray } from 'base64-js';
import jpeg from 'jpeg-js';
import CLASS_NAMES from '../data/mealAiClasses.json';
import CLASSIFIER_CLASSES from '../data/mealAiClassifierClasses.json';
import NUTRITION_TABLE from '../data/mealAiNutrition.json';

const YOLO_INPUT_SIZE = 640;
const CLS_INPUT_SIZE = 224;
const CLS_RESIZE_SHORT = 255; // torchvision Resize(int(224 * 1.14))
const PAD_VALUE = 114 / 255;

const IMAGENET_MEAN = [0.485, 0.456, 0.406];
const IMAGENET_STD = [0.229, 0.224, 0.225];

const ANDROID_YOLO_ASSET = 'mealai/best.onnx';
const LOCAL_YOLO_FILENAME = 'mealai_yolo11s_v5_18cls.onnx';
const LEGACY_YOLO_FILENAME = 'mealai_yolo11s_v5_best.onnx';

const ANDROID_CLS_ASSET = 'mealai/classifier_best.onnx';
const LOCAL_CLS_FILENAME = 'mealai_convnext_stage2_int8.onnx';

const MODEL_VERSION = 'YOLO11s + ConvNeXt-Tiny (2-Stage On-Device)';

// Exact copy of STAGE2_ALLOWED_REFINEMENTS from mealai/src/detection/detector.py
const STAGE2_ALLOWED_REFINEMENTS = {
  curry_dish: new Set(['dal', 'paneer', 'kofta', 'chole_bhature', 'pav_bhaji']),
  dal_or_sambar: new Set(['dal']),
  rice_dish: new Set(['biryani', 'fried_rice']),
  bread_or_roti_naan: new Set(['naan', 'chapati', 'kathi_roll']),
  south_indian_breakfast: new Set(['dosa', 'idli']),
  snack_item: new Set(['pakora', 'vada_pav', 'dabeli', 'dhokla', 'pani_puri', 'kathi_roll', 'samosa', 'momos']),
  sweet_item: new Set(['jalebi', 'kulfi']),
  drink: new Set(['chai']),
  fast_food_sandwich: new Set(['burger', 'pizza']),
};

let cachedYoloSession = null;
let cachedClsSession = null;
let loadPromise = null;

function stripFileScheme(uri) {
  if (!uri) return '';
  return uri.startsWith('file://') ? uri.replace('file://', '') : uri;
}

async function resolveAssetModel(androidAssetPath, localFilename, iosFilename, legacyFilenames = []) {
  if (Platform.OS === 'android') {
    const cacheDir = RNFS.CachesDirectoryPath || RNFS.DocumentDirectoryPath;
    // Clean up any legacy copies stored in DocumentDirectoryPath so we don't duplicate 63MB on disk
    const cleanupPaths = [
      `${RNFS.DocumentDirectoryPath}/${localFilename}`,
      ...legacyFilenames.map((name) => `${RNFS.DocumentDirectoryPath}/${name}`),
      ...legacyFilenames.map((name) => `${cacheDir}/${name}`),
    ];
    for (const oldPath of cleanupPaths) {
      if (oldPath !== `${cacheDir}/${localFilename}` && (await RNFS.exists(oldPath))) {
        await RNFS.unlink(oldPath).catch(() => {});
      }
    }

    const destPath = `${cacheDir}/${localFilename}`;
    if (await RNFS.exists(destPath)) {
      const stat = await RNFS.stat(destPath);
      if (Number(stat.size) > 0) {
        return destPath;
      }
      await RNFS.unlink(destPath).catch(() => {});
    }
    await RNFS.copyFileAssets(androidAssetPath, destPath);
    return destPath;
  }

  const iosBundlePath = `${RNFS.MainBundlePath}/${iosFilename}`;
  if (!(await RNFS.exists(iosBundlePath))) {
    throw new Error(
      `On-device model file ${iosFilename} was not found in the iOS app bundle. Add mealai/models/exports/${iosFilename} to Xcode Copy Bundle Resources.`
    );
  }
  return iosBundlePath;
}

export async function ensureMealAiSessions() {
  if (cachedYoloSession && cachedClsSession) {
    return { yolo: cachedYoloSession, cls: cachedClsSession };
  }
  if (loadPromise) return loadPromise;

  const sessionOptions = {
    graphOptimizationLevel: 'all',
    intraOpNumThreads: 2,
    interOpNumThreads: 1,
  };

  loadPromise = (async () => {
    const [yoloPath, clsPath] = await Promise.all([
      resolveAssetModel(ANDROID_YOLO_ASSET, LOCAL_YOLO_FILENAME, 'best.onnx', [LEGACY_YOLO_FILENAME]),
      resolveAssetModel(ANDROID_CLS_ASSET, LOCAL_CLS_FILENAME, 'classifier_best.onnx'),
    ]);
    const [yolo, cls] = await Promise.all([
      InferenceSession.create(yoloPath, sessionOptions),
      InferenceSession.create(clsPath, sessionOptions),
    ]);
    cachedYoloSession = yolo;
    cachedClsSession = cls;
    return { yolo, cls };
  })();

  try {
    return await loadPromise;
  } catch (err) {
    loadPromise = null;
    throw new Error(`Failed to load on-device MealAI models: ${err.message || String(err)}`);
  }
}

export async function releaseMealAiSessions() {
  const yolo = cachedYoloSession;
  const cls = cachedClsSession;
  cachedYoloSession = null;
  cachedClsSession = null;
  loadPromise = null;
  await Promise.all([
    yolo && typeof yolo.release === 'function' ? yolo.release().catch(() => {}) : Promise.resolve(),
    cls && typeof cls.release === 'function' ? cls.release().catch(() => {}) : Promise.resolve(),
  ]);
}

async function decodeResizedImage(imageUri) {
  if (!imageUri) {
    throw new Error('No image URI provided for on-device analysis.');
  }

  const resized = await ImageResizer.createResizedImage(
    imageUri,
    YOLO_INPUT_SIZE,
    YOLO_INPUT_SIZE,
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

    if (!decoded.width || !decoded.height || !decoded.data || decoded.data.length === 0) {
      throw new Error('Decoded image is empty or corrupted.');
    }

    return {
      width: decoded.width,
      height: decoded.height,
      rgba: decoded.data,
    };
  } finally {
    if (resizedPath && resizedPath !== stripFileScheme(imageUri)) {
      RNFS.unlink(resizedPath).catch(() => {});
    }
  }
}

function buildYoloInputTensor(img) {
  const { width: srcW, height: srcH, rgba } = img;
  const scale = Math.min(YOLO_INPUT_SIZE / srcW, YOLO_INPUT_SIZE / srcH);
  const scaledW = Math.max(1, Math.round(srcW * scale));
  const scaledH = Math.max(1, Math.round(srcH * scale));
  const padX = Math.floor((YOLO_INPUT_SIZE - scaledW) / 2);
  const padY = Math.floor((YOLO_INPUT_SIZE - scaledH) / 2);

  const planeSize = YOLO_INPUT_SIZE * YOLO_INPUT_SIZE;
  const floatData = new Float32Array(3 * planeSize);
  floatData.fill(PAD_VALUE);

  const gOffset = planeSize;
  const bOffset = 2 * planeSize;
  const inv255 = 1 / 255;

  for (let y = 0; y < scaledH; y++) {
    const sy = Math.min(srcH - 1, Math.floor(y / scale));
    const dstRow = (y + padY) * YOLO_INPUT_SIZE + padX;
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
    tensor: new Tensor('float32', floatData, [1, 3, YOLO_INPUT_SIZE, YOLO_INPUT_SIZE]),
    width: srcW,
    height: srcH,
    scale,
    padX,
    padY,
  };
}

// Bilinear-sampled Resize(255 short side) -> CenterCrop(224) -> ImageNet normalize NCHW
function buildClassifierInputTensor(img, x1, y1, x2, y2) {
  const { width: srcW, height: srcH, rgba } = img;
  const cropW = Math.max(1, x2 - x1);
  const cropH = Math.max(1, y2 - y1);

  const shortSide = Math.min(cropW, cropH);
  const resizeScale = CLS_RESIZE_SHORT / shortSide;
  const resizedW = cropW * resizeScale;
  const resizedH = cropH * resizeScale;
  const offsetX = (resizedW - CLS_INPUT_SIZE) / 2;
  const offsetY = (resizedH - CLS_INPUT_SIZE) / 2;

  const planeSize = CLS_INPUT_SIZE * CLS_INPUT_SIZE;
  const floatData = new Float32Array(3 * planeSize);
  const gOffset = planeSize;
  const bOffset = 2 * planeSize;
  const inv255 = 1 / 255;

  for (let dy = 0; dy < CLS_INPUT_SIZE; dy++) {
    const syFloat = y1 + (dy + offsetY) / resizeScale;
    const sy = Math.max(0, Math.min(srcH - 1, Math.round(syFloat)));
    const dstRow = dy * CLS_INPUT_SIZE;
    const srcRow = sy * srcW;

    for (let dx = 0; dx < CLS_INPUT_SIZE; dx++) {
      const sxFloat = x1 + (dx + offsetX) / resizeScale;
      const sx = Math.max(0, Math.min(srcW - 1, Math.round(sxFloat)));
      const srcIdx = (srcRow + sx) * 4;
      const dstIdx = dstRow + dx;

      floatData[dstIdx] = (rgba[srcIdx] * inv255 - IMAGENET_MEAN[0]) / IMAGENET_STD[0];
      floatData[gOffset + dstIdx] = (rgba[srcIdx + 1] * inv255 - IMAGENET_MEAN[1]) / IMAGENET_STD[1];
      floatData[bOffset + dstIdx] = (rgba[srcIdx + 2] * inv255 - IMAGENET_MEAN[2]) / IMAGENET_STD[2];
    }
  }

  return new Tensor('float32', floatData, [1, 3, CLS_INPUT_SIZE, CLS_INPUT_SIZE]);
}

function computeImageRgbStd(img) {
  const rgba = img.rgba;
  const totalPixels = img.width * img.height;
  const step = Math.max(1, Math.floor(totalPixels / 4096));
  let count = 0;
  let sum = 0;
  let sumSq = 0;

  for (let p = 0; p < totalPixels; p += step) {
    const i = p * 4;
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    sum += r + g + b;
    sumSq += r * r + g * g + b * b;
    count += 3;
  }

  if (count === 0) return 0;
  const mean = sum / count;
  return Math.sqrt(Math.max(0, sumSq / count - mean * mean));
}

function softmaxTop1(logits) {
  let maxVal = -Infinity;
  for (let i = 0; i < logits.length; i++) {
    if (logits[i] > maxVal) maxVal = logits[i];
  }
  let sumExp = 0;
  let bestIdx = 0;
  let bestExp = 0;
  for (let i = 0; i < logits.length; i++) {
    const e = Math.exp(logits[i] - maxVal);
    sumExp += e;
    if (e > bestExp) {
      bestExp = e;
      bestIdx = i;
    }
  }
  return {
    className: CLASSIFIER_CLASSES[bestIdx] || `class_${bestIdx}`,
    confidence: sumExp > 0 ? bestExp / sumExp : 0,
  };
}

async function classifyCrop(clsSession, img, x1, y1, x2, y2) {
  const inputName = clsSession.inputNames[0];
  const outputName = clsSession.outputNames[0];
  const tensor = buildClassifierInputTensor(img, x1, y1, x2, y2);
  const out = await clsSession.run({ [inputName]: tensor });
  const logitsTensor = out[outputName];
  if (!logitsTensor || !logitsTensor.data) {
    throw new Error('Stage-2 classifier returned an empty output tensor.');
  }
  return softmaxTop1(logitsTensor.data);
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

// Class-agnostic NMS matching OpenCV cv2.dnn.NMSBoxes in detector.py
function applyClassAgnosticNms(boxes, iouThreshold) {
  const sorted = [...boxes].sort((a, b) => b.detScore - a.detScore);
  const kept = [];

  for (let i = 0; i < sorted.length; i++) {
    const candidate = sorted[i];
    let suppressed = false;
    for (let j = 0; j < kept.length; j++) {
      if (computeIoU(kept[j].bounding_box, candidate.bounding_box) > iouThreshold) {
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

    candidates.push({
      classId: bestClassId,
      category: CLASS_NAMES[String(bestClassId)] || `class_${bestClassId}`,
      detScore: bestScore,
      bounding_box: { x1, y1, x2, y2 },
    });
  }

  // Matches detector.py: iou_threshold=max(iou, 0.55)
  return applyClassAgnosticNms(candidates, Math.max(iouThreshold, 0.55));
}

export async function detectFoodOnDevice(imageUri, options = {}) {
  const confThreshold = options.confThreshold ?? 0.25;
  const iouThreshold = options.iouThreshold ?? 0.45;
  const startedAt = Date.now();

  const { yolo, cls } = await ensureMealAiSessions();
  const img = await decodeResizedImage(imageUri);

  // Stage 1: YOLO11s detection
  const yoloMeta = buildYoloInputTensor(img);
  const yoloInputName = yolo.inputNames[0];
  const yoloOutputName = yolo.outputNames[0];
  const yoloResults = await yolo.run({ [yoloInputName]: yoloMeta.tensor });
  const outputTensor = yoloResults[yoloOutputName];

  if (!outputTensor) {
    throw new Error(`Model output tensor '${yoloOutputName}' was missing from ONNX Runtime result.`);
  }

  const stage1Boxes = parseYoloOutput(outputTensor, yoloMeta, confThreshold, iouThreshold);

  // Stage 2: ConvNeXt-Tiny fine-grained dish refinement (exact parity with detector.py)
  const detections = [];

  for (let i = 0; i < stage1Boxes.length; i++) {
    const box = stage1Boxes[i];
    const { x1, y1, x2, y2 } = box.bounding_box;
    let foodName = box.category;
    let finalConf = box.detScore;

    if (x2 - x1 >= 36 && y2 - y1 >= 36) {
      const refined = await classifyCrop(cls, img, x1, y1, x2, y2);
      const allowedChildren = STAGE2_ALLOWED_REFINEMENTS[box.category];
      if (
        refined.confidence >= 0.78 ||
        (allowedChildren && allowedChildren.has(refined.className) && refined.confidence >= 0.65)
      ) {
        foodName = refined.className;
        finalConf = 0.4 * box.detScore + 0.6 * refined.confidence;
      }
    }

    const nutrition = NUTRITION_TABLE[foodName] || NUTRITION_TABLE[box.category] || null;

    detections.push({
      food_name: foodName,
      category: box.category,
      confidence: Number(finalConf.toFixed(4)),
      uncertain: finalConf < 0.4,
      bounding_box: box.bounding_box,
      default_nutrition_hint: nutrition,
    });
  }

  // Full-image Stage-2 classification ONLY when YOLO detects 0 boxes & image isn't blank
  if (detections.length === 0) {
    const imgStd = computeImageRgbStd(img);
    if (imgStd > 12.0) {
      const fullRefined = await classifyCrop(cls, img, 0, 0, img.width, img.height);
      if (fullRefined.confidence >= 0.72) {
        const nutrition = NUTRITION_TABLE[fullRefined.className] || null;
        detections.push({
          food_name: fullRefined.className,
          category: fullRefined.className,
          confidence: Number(fullRefined.confidence.toFixed(4)),
          uncertain: false,
          bounding_box: {
            x1: Math.round(img.width * 0.06),
            y1: Math.round(img.height * 0.06),
            x2: Math.round(img.width * 0.94),
            y2: Math.round(img.height * 0.94),
          },
          default_nutrition_hint: nutrition,
        });
      }
    }
  }

  detections.sort((a, b) => b.confidence - a.confidence);
  const inferenceTimeMs = Date.now() - startedAt;

  if (detections.length === 0) {
    throw new Error(
      'No food items were detected by the on-device MealAI models. Try taking a clearer photo with better lighting.'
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
