// src/components/MuscleMap.js
// Lightweight offline Front & Back SVG muscle highlighter powered by react-native-svg
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Ellipse, Rect, Path, Circle } from 'react-native-svg';

const BASE_BODY = '#222230';
const STROKE = '#3A3A4E';
const PRIMARY_FILL = '#E8E840';
const SECONDARY_FILL = 'rgba(232, 232, 64, 0.36)';

function normalizeMuscle(m) {
  const s = String(m || '').toLowerCase();
  if (s.includes('chest') || s.includes('pec')) return 'chest';
  if (s.includes('front delt') || s.includes('shoulder') || s.includes('delt')) return 'shoulders';
  if (s.includes('bicep')) return 'biceps';
  if (s.includes('tricep')) return 'triceps';
  if (s.includes('forearm')) return 'forearms';
  if (s.includes('ab') || s.includes('core') || s.includes('oblique')) return 'abdominals';
  if (s.includes('quad')) return 'quadriceps';
  if (s.includes('adductor')) return 'adductors';
  if (s.includes('abductor')) return 'abductors';
  if (s.includes('lat')) return 'lats';
  if (s.includes('trap')) return 'traps';
  if (s.includes('middle back') || s.includes('rhomboid') || s.includes('upper back') || s === 'back') return 'middle_back';
  if (s.includes('lower back') || s.includes('erector')) return 'lower_back';
  if (s.includes('glute')) return 'glutes';
  if (s.includes('hamstring')) return 'hamstrings';
  if (s.includes('calv') || s.includes('calf')) return 'calves';
  if (s.includes('neck')) return 'neck';
  return s;
}

export default function MuscleMap({ primaryMuscle = '', secondaryMuscles = [], height = 156 }) {
  const primarySet = new Set([normalizeMuscle(primaryMuscle)].filter(Boolean));
  const secondarySet = new Set((Array.isArray(secondaryMuscles) ? secondaryMuscles : []).map(normalizeMuscle).filter(Boolean));

  const fillFor = (key) => {
    if (primarySet.has(key)) return PRIMARY_FILL;
    if (secondarySet.has(key)) return SECONDARY_FILL;
    return BASE_BODY;
  };

  const w = Math.round(height * 0.56);

  return (
    <View style={styles.wrap}>
      {/* FRONT VIEW */}
      <View style={styles.col}>
        <Svg width={w} height={height} viewBox="0 0 100 180">
          {/* Head & Neck */}
          <Circle cx="50" cy="18" r="11" fill={BASE_BODY} stroke={STROKE} strokeWidth="1.2" />
          <Rect x="45" y="29" width="10" height="8" rx="3" fill={fillFor('neck')} stroke={STROKE} strokeWidth="1" />

          {/* Shoulders */}
          <Ellipse cx="27" cy="46" rx="9" ry="8" fill={fillFor('shoulders')} stroke={STROKE} strokeWidth="1" />
          <Ellipse cx="73" cy="46" rx="9" ry="8" fill={fillFor('shoulders')} stroke={STROKE} strokeWidth="1" />

          {/* Chest */}
          <Path d="M35 39 Q50 37 65 39 L67 59 Q50 63 33 59 Z" fill={fillFor('chest')} stroke={STROKE} strokeWidth="1" />

          {/* Abs / Core */}
          <Rect x="37" y="61" width="26" height="32" rx="6" fill={fillFor('abdominals')} stroke={STROKE} strokeWidth="1" />

          {/* Biceps */}
          <Ellipse cx="22" cy="66" rx="6" ry="12" fill={fillFor('biceps')} stroke={STROKE} strokeWidth="1" />
          <Ellipse cx="78" cy="66" rx="6" ry="12" fill={fillFor('biceps')} stroke={STROKE} strokeWidth="1" />

          {/* Forearms */}
          <Ellipse cx="18" cy="90" rx="4.8" ry="13" fill={fillFor('forearms')} stroke={STROKE} strokeWidth="1" />
          <Ellipse cx="82" cy="90" rx="4.8" ry="13" fill={fillFor('forearms')} stroke={STROKE} strokeWidth="1" />

          {/* Quads */}
          <Ellipse cx="40" cy="118" rx="9.5" ry="22" fill={fillFor('quadriceps')} stroke={STROKE} strokeWidth="1" />
          <Ellipse cx="60" cy="118" rx="9.5" ry="22" fill={fillFor('quadriceps')} stroke={STROKE} strokeWidth="1" />

          {/* Adductors (subtle inner thigh) */}
          <Ellipse cx="48" cy="114" rx="2.8" ry="13" fill={fillFor('adductors')} />
          <Ellipse cx="52" cy="114" rx="2.8" ry="13" fill={fillFor('adductors')} />

          {/* Calves / Lower Legs */}
          <Ellipse cx="40" cy="156" rx="6.2" ry="16" fill={fillFor('calves')} stroke={STROKE} strokeWidth="1" />
          <Ellipse cx="60" cy="156" rx="6.2" ry="16" fill={fillFor('calves')} stroke={STROKE} strokeWidth="1" />
        </Svg>
        <Text style={styles.label}>FRONT</Text>
      </View>

      {/* BACK VIEW */}
      <View style={styles.col}>
        <Svg width={w} height={height} viewBox="0 0 100 180">
          {/* Head & Traps */}
          <Circle cx="50" cy="18" r="11" fill={BASE_BODY} stroke={STROKE} strokeWidth="1.2" />
          <Path d="M36 37 L50 28 L64 37 L59 48 L41 48 Z" fill={fillFor('traps')} stroke={STROKE} strokeWidth="1" />

          {/* Rear Shoulders */}
          <Ellipse cx="27" cy="46" rx="9" ry="8" fill={fillFor('shoulders')} stroke={STROKE} strokeWidth="1" />
          <Ellipse cx="73" cy="46" rx="9" ry="8" fill={fillFor('shoulders')} stroke={STROKE} strokeWidth="1" />

          {/* Middle Back & Lats */}
          <Path d="M35 48 L65 48 L61 72 L39 72 Z" fill={fillFor('middle_back')} stroke={STROKE} strokeWidth="1" />
          <Path d="M31 48 L39 48 L39 75 L34 70 Z" fill={fillFor('lats')} stroke={STROKE} strokeWidth="0.9" />
          <Path d="M61 48 L69 48 L66 70 L61 75 Z" fill={fillFor('lats')} stroke={STROKE} strokeWidth="0.9" />

          {/* Lower Back */}
          <Rect x="39" y="72" width="22" height="15" rx="4" fill={fillFor('lower_back')} stroke={STROKE} strokeWidth="1" />

          {/* Triceps */}
          <Ellipse cx="22" cy="66" rx="6" ry="12" fill={fillFor('triceps')} stroke={STROKE} strokeWidth="1" />
          <Ellipse cx="78" cy="66" rx="6" ry="12" fill={fillFor('triceps')} stroke={STROKE} strokeWidth="1" />

          {/* Forearms */}
          <Ellipse cx="18" cy="90" rx="4.8" ry="13" fill={fillFor('forearms')} stroke={STROKE} strokeWidth="1" />
          <Ellipse cx="82" cy="90" rx="4.8" ry="13" fill={fillFor('forearms')} stroke={STROKE} strokeWidth="1" />

          {/* Glutes */}
          <Ellipse cx="42" cy="96" rx="9.5" ry="9" fill={fillFor('glutes')} stroke={STROKE} strokeWidth="1" />
          <Ellipse cx="58" cy="96" rx="9.5" ry="9" fill={fillFor('glutes')} stroke={STROKE} strokeWidth="1" />

          {/* Hamstrings */}
          <Ellipse cx="40" cy="122" rx="8.8" ry="19" fill={fillFor('hamstrings')} stroke={STROKE} strokeWidth="1" />
          <Ellipse cx="60" cy="122" rx="8.8" ry="19" fill={fillFor('hamstrings')} stroke={STROKE} strokeWidth="1" />

          {/* Calves */}
          <Ellipse cx="40" cy="156" rx="6.2" ry="16" fill={fillFor('calves')} stroke={STROKE} strokeWidth="1" />
          <Ellipse cx="60" cy="156" rx="6.2" ry="16" fill={fillFor('calves')} stroke={STROKE} strokeWidth="1" />
        </Svg>
        <Text style={styles.label}>BACK</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    alignItems: 'center',
    paddingVertical: 8,
  },
  col: {
    alignItems: 'center',
    gap: 4,
  },
  label: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: '#8E8EA0',
  },
});
