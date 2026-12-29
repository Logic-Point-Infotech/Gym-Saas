// src/components/ExerciseDetailModal.js
// Reusable visual form guide modal: animated start/end images + SVG muscle highlight + instructions
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  Image,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import client from '../api/client';
import MuscleMap from './MuscleMap';

const COLORS = {
  bg: '#0A0A12',
  surface: '#14141F',
  border: '#272738',
  accent: '#E8E840',
  heading: '#F5F5F7',
  text: '#C8C8D4',
  muted: '#8E8EA0',
};

export default function ExerciseDetailModal({ visible, exercise, onClose }) {
  const insets = useSafeAreaInsets();
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [frameIdx, setFrameIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [imgLoading, setImgLoading] = useState(false);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    if (!visible || !exercise) {
      setDetail(null);
      setFrameIdx(0);
      setImgError(false);
      return;
    }

    // If exercise already has images & secondary_muscles, use immediately
    if (Array.isArray(exercise.images) && exercise.images.length > 0 && exercise.instructions) {
      setDetail(exercise);
      setLoading(false);
      return;
    }

    let active = true;
    setDetail(exercise);
    setLoading(true);
    (async () => {
      try {
        const res = await client.get(`/exercises/lookup?name=${encodeURIComponent(exercise.name || '')}`);
        if (active && res?.data?.data) {
          setDetail({ ...exercise, ...res.data.data, name: exercise.name || res.data.data.name });
        }
      } catch {
        // Keep base exercise details cleanly
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => { active = false; };
  }, [visible, exercise?.name]);

  const images = Array.isArray(detail?.images) && detail.images.length > 0
    ? detail.images
    : (detail?.media_url ? [detail.media_url] : []);

  useEffect(() => {
    if (!visible || !playing || images.length < 2) return;
    const id = setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % images.length);
    }, 1150);
    return () => clearInterval(id);
  }, [visible, playing, images.length]);

  if (!visible || !exercise) return null;

  const currentImg = images[frameIdx] || images[0] || null;
  const primaryMuscle = detail?.muscle_group || 'Full Body';
  const secondaryMuscles = Array.isArray(detail?.secondary_muscles) ? detail.secondary_muscles : [];
  const steps = String(detail?.instructions || '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
          <View style={styles.handle} />

          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.title} numberOfLines={2}>{detail?.name || exercise.name}</Text>
              <Text style={styles.subtitle}>
                {primaryMuscle}
                {detail?.equipment ? ` · ${detail.equipment}` : ''}
                {detail?.difficulty ? ` · ${detail.difficulty}` : ''}
              </Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Icon name="close" size={20} color={COLORS.heading} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 16 }}>
            {/* Animated Start/End Form Preview */}
            {currentImg && !imgError ? (
              <View style={styles.imageCard}>
                <Image
                  source={{ uri: currentImg }}
                  style={styles.previewImage}
                  resizeMode="contain"
                  onLoadStart={() => setImgLoading(true)}
                  onLoadEnd={() => setImgLoading(false)}
                  onError={() => {
                    setImgLoading(false);
                    setImgError(true);
                  }}
                />
                {imgLoading && (
                  <View style={styles.imgLoaderOverlay}>
                    <ActivityIndicator color={COLORS.accent} size="large" />
                  </View>
                )}
                {images.length > 1 && (
                  <View style={styles.mediaControls}>
                    <TouchableOpacity
                      style={styles.playBtn}
                      onPress={() => setPlaying((p) => !p)}
                    >
                      <Icon name={playing ? 'pause' : 'play'} size={16} color={COLORS.bg} />
                      <Text style={styles.playText}>{playing ? 'Pause' : 'Play'}</Text>
                    </TouchableOpacity>
                    <Text style={styles.frameLabel}>
                      Step {frameIdx + 1} / {images.length}
                    </Text>
                  </View>
                )}
              </View>
            ) : loading ? (
              <View style={styles.imagePlaceholder}>
                <ActivityIndicator color={COLORS.accent} />
                <Text style={styles.placeholderText}>Loading form guide...</Text>
              </View>
            ) : (
              <View style={styles.imagePlaceholder}>
                <Icon name="dumbbell" size={32} color={COLORS.muted} />
                <Text style={styles.placeholderText}>Form preview unavailable for this custom exercise.</Text>
              </View>
            )}

            {/* Target Muscles SVG Highlight */}
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Target Muscles</Text>
              <MuscleMap primaryMuscle={primaryMuscle} secondaryMuscles={secondaryMuscles} height={154} />

              <View style={styles.pillWrap}>
                <View style={styles.primaryPill}>
                  <View style={styles.primaryDot} />
                  <Text style={styles.primaryPillText}>Primary: {primaryMuscle}</Text>
                </View>
                {secondaryMuscles.map((m, idx) => (
                  <View key={idx} style={styles.secondaryPill}>
                    <View style={styles.secondaryDot} />
                    <Text style={styles.secondaryPillText}>{m}</Text>
                  </View>
                ))}
              </View>
            </View>

            {/* Form Instructions */}
            {steps.length > 0 && (
              <View style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>How to Perform</Text>
                {steps.map((step, i) => (
                  <View key={i} style={styles.stepRow}>
                    <View style={styles.stepNum}>
                      <Text style={styles.stepNumText}>{i + 1}</Text>
                    </View>
                    <Text style={styles.stepText}>{step}</Text>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderBottomWidth: 0,
    maxHeight: '86%',
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    alignSelf: 'center',
    marginBottom: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.heading,
  },
  subtitle: {
    fontSize: 12.5,
    color: COLORS.accent,
    marginTop: 3,
    fontWeight: '600',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.bg,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.border,
  },
  imageCard: {
    backgroundColor: COLORS.bg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    marginBottom: 14,
  },
  previewImage: {
    width: '100%',
    height: 220,
    backgroundColor: COLORS.bg,
  },
  imgLoaderOverlay: {
    ...StyleSheet.absoluteFillObject,
    bottom: 40,
    backgroundColor: 'rgba(10,10,18,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  mediaControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: COLORS.bg,
  },
  playBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.accent,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  playText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.bg,
  },
  frameLabel: {
    fontSize: 11.5,
    color: COLORS.muted,
    fontWeight: '600',
  },
  imagePlaceholder: {
    height: 150,
    borderRadius: 16,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
    paddingHorizontal: 20,
  },
  placeholderText: {
    fontSize: 12.5,
    color: COLORS.muted,
    textAlign: 'center',
  },
  sectionCard: {
    backgroundColor: COLORS.bg,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.border,
    padding: 14,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.heading,
    marginBottom: 8,
  },
  pillWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  primaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: 'rgba(232,232,64,0.16)',
    borderWidth: 1,
    borderColor: COLORS.accent,
  },
  primaryDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.accent,
  },
  primaryPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.accent,
  },
  secondaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  secondaryDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(232,232,64,0.45)',
  },
  secondaryPillText: {
    fontSize: 11.5,
    color: COLORS.text,
    fontWeight: '500',
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 10,
  },
  stepNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 1,
  },
  stepNumText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.accent,
  },
  stepText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.text,
  },
});
