// src/components/ProgressCharts.js
// Real progress-since-joining visualizations built with react-native-svg (zero extra dependencies)
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Rect, Line, Path, Circle, Text as SvgText } from 'react-native-svg';
import CountUpNumber from './CountUpNumber';

export default function ProgressCharts({ progress, theme }) {
  if (!progress) return null;

  const surface = theme?.surface || '#14141F';
  const border = theme?.border || '#272738';
  const bg = theme?.background || '#0A0A12';
  const accent = theme?.primary || '#E8E840';
  const heading = theme?.heading || '#F5F5F7';
  const muted = theme?.textSecondary || '#8E8EA0';
  const success = theme?.success || '#4CAF50';

  const daysJoined = progress.days_since_joining || 1;
  const totalWorkouts = progress.total_workouts || 0;
  const totalMeals = progress.total_meals || 0;
  const weightDelta = progress.weight_change_kg;
  const targetKcal = progress.daily_calorie_target || 2200;

  const calories7d = Array.isArray(progress.calories_7d) ? progress.calories_7d : [];
  const maxCal = Math.max(targetKcal * 1.15, ...calories7d.map((d) => d.calories || 0), 500);

  const workouts4w = Array.isArray(progress.workouts_4w) ? progress.workouts_4w : [];
  const maxWk = Math.max(5, ...workouts4w.map((w) => w.count || 0));

  const weightTrend = Array.isArray(progress.weight_trend) ? progress.weight_trend : [];

  // Build SVG path for weight line chart
  const W_WIDTH = 280;
  const W_HEIGHT = 96;
  const PAD_X = 16;
  const PAD_Y = 14;
  let weightPath = '';
  let weightPoints = [];
  if (weightTrend.length >= 2) {
    const vals = weightTrend.map((w) => w.weight_kg);
    const minW = Math.min(...vals);
    const maxW = Math.max(...vals);
    const range = Math.max(maxW - minW, 1);
    weightPoints = weightTrend.map((w, i) => {
      const x = PAD_X + (i / (weightTrend.length - 1)) * (W_WIDTH - PAD_X * 2);
      const y = W_HEIGHT - PAD_Y - ((w.weight_kg - minW) / range) * (W_HEIGHT - PAD_Y * 2);
      return { x, y, val: w.weight_kg };
    });
    weightPath = weightPoints.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ');
  }

  return (
    <View style={styles.wrap}>
      <Text style={[styles.sectionTitle, { color: heading }]}>Progress Since Joining</Text>

      {/* KPI Summary Row */}
      <View style={styles.kpiRow}>
        <View style={[styles.kpiCard, { backgroundColor: surface, borderColor: border }]}>
          <CountUpNumber value={daysJoined} style={[styles.kpiVal, { color: accent }]} />
          <Text style={[styles.kpiLbl, { color: muted }]}>DAYS</Text>
        </View>
        <View style={[styles.kpiCard, { backgroundColor: surface, borderColor: border }]}>
          <CountUpNumber value={totalWorkouts} style={[styles.kpiVal, { color: success }]} />
          <Text style={[styles.kpiLbl, { color: muted }]}>WORKOUTS</Text>
        </View>
        <View style={[styles.kpiCard, { backgroundColor: surface, borderColor: border }]}>
          <CountUpNumber value={totalMeals} style={[styles.kpiVal, { color: heading }]} />
          <Text style={[styles.kpiLbl, { color: muted }]}>MEALS</Text>
        </View>
        <View style={[styles.kpiCard, { backgroundColor: surface, borderColor: border }]}>
          <Text style={[styles.kpiVal, { color: weightDelta !== null && weightDelta < 0 ? success : accent }]}>
            {weightDelta !== null ? `${weightDelta > 0 ? '+' : ''}${weightDelta}` : '—'}
          </Text>
          <Text style={[styles.kpiLbl, { color: muted }]}>KG Δ</Text>
        </View>
      </View>

      {/* 7-Day Calorie Trend Bar Chart */}
      <View style={[styles.chartCard, { backgroundColor: surface, borderColor: border }]}>
        <View style={styles.chartHeader}>
          <Text style={[styles.chartTitle, { color: heading }]}>Calories (Last 7 Days)</Text>
          <Text style={[styles.chartMeta, { color: muted }]}>Target: {targetKcal} kcal</Text>
        </View>
        <Svg width="100%" height={116} viewBox="0 0 280 116">
          {/* Target line */}
          {(() => {
            const ty = 92 - (targetKcal / maxCal) * 78;
            return (
              <Line
                x1="8"
                y1={ty}
                x2="272"
                y2={ty}
                stroke={accent}
                strokeWidth="1"
                strokeDasharray="4,4"
                opacity="0.6"
              />
            );
          })()}
          {calories7d.map((item, idx) => {
            const barW = 24;
            const gap = (264 - barW * 7) / 6;
            const x = 8 + idx * (barW + gap);
            const h = Math.max(3, (item.calories / maxCal) * 78);
            const y = 92 - h;
            const barColor = item.calories > 0 ? accent : '#272738';
            return (
              <React.Fragment key={item.date}>
                <Rect x={x} y={y} width={barW} height={h} rx="4" fill={barColor} opacity={item.calories > 0 ? 0.92 : 0.7} />
                <SvgText x={x + barW / 2} y="108" fontSize="9.5" fill={muted} textAnchor="middle">
                  {item.label}
                </SvgText>
              </React.Fragment>
            );
          })}
        </Svg>
      </View>

      {/* 4-Week Workout Consistency */}
      <View style={[styles.chartCard, { backgroundColor: surface, borderColor: border }]}>
        <View style={styles.chartHeader}>
          <Text style={[styles.chartTitle, { color: heading }]}>Workout Days (Last 4 Weeks)</Text>
          <Text style={[styles.chartMeta, { color: success }]}>Weekly check-ins</Text>
        </View>
        <Svg width="100%" height={106} viewBox="0 0 280 106">
          {workouts4w.map((wk, idx) => {
            const barW = 44;
            const gap = (248 - barW * 4) / 3;
            const x = 16 + idx * (barW + gap);
            const h = Math.max(4, (wk.count / maxWk) * 66);
            const y = 84 - h;
            return (
              <React.Fragment key={wk.week_start}>
                <Rect x={x} y={y} width={barW} height={h} rx="6" fill={wk.count > 0 ? success : '#272738'} />
                <SvgText x={x + barW / 2} y={y - 4} fontSize="9.5" fontWeight="bold" fill={wk.count > 0 ? heading : muted} textAnchor="middle">
                  {wk.count}
                </SvgText>
                <SvgText x={x + barW / 2} y="100" fontSize="9.5" fill={muted} textAnchor="middle">
                  {wk.label}
                </SvgText>
              </React.Fragment>
            );
          })}
        </Svg>
      </View>

      {/* Weight Trend Line Chart */}
      <View style={[styles.chartCard, { backgroundColor: surface, borderColor: border }]}>
        <View style={styles.chartHeader}>
          <Text style={[styles.chartTitle, { color: heading }]}>Weight Trend</Text>
          <Text style={[styles.chartMeta, { color: muted }]}>
            {weightTrend.length > 0 ? `Latest: ${weightTrend[weightTrend.length - 1].weight_kg} kg` : 'No weigh-ins'}
          </Text>
        </View>
        {weightTrend.length >= 2 ? (
          <Svg width="100%" height={W_HEIGHT} viewBox={`0 0 ${W_WIDTH} ${W_HEIGHT}`}>
            <Path d={weightPath} stroke={accent} strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            {weightPoints.map((pt, i) => (
              <Circle key={i} cx={pt.x} cy={pt.y} r="3.8" fill={bg} stroke={accent} strokeWidth="2" />
            ))}
          </Svg>
        ) : (
          <Text style={[styles.emptyNote, { color: muted }]}>
            Log at least 2 weight updates in Profile to view your trend line.
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 20, marginBottom: 16 },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 12 },
  kpiRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  kpiCard: { flex: 1, paddingVertical: 12, borderRadius: 14, borderWidth: 1, alignItems: 'center' },
  kpiVal: { fontSize: 19, fontWeight: 'bold' },
  kpiLbl: { fontSize: 9, fontWeight: '700', letterSpacing: 0.6, marginTop: 2 },
  chartCard: { padding: 14, borderRadius: 18, borderWidth: 1, marginBottom: 12 },
  chartHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  chartTitle: { fontSize: 13.5, fontWeight: '700' },
  chartMeta: { fontSize: 11, fontWeight: '600' },
  emptyNote: { fontSize: 12.5, paddingVertical: 14, textAlign: 'center' },
});
