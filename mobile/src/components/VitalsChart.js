// Trend chart for recent vitals, shown on the dashboard in place of the old
// flat "Recent Readings" list. Built directly on react-native-svg (already a
// dependency) rather than pulling in a charting library - the shapes needed
// here are a polyline, an area fill and a few labels.
//
// Readings arrive newest-first from the API; everything below works
// oldest-to-newest so the x-axis reads left-to-right like a normal timeline.

import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import { colors, radius, spacing } from '../theme';

const CHART_HEIGHT = 150;
const PADDING = { top: 14, right: 12, bottom: 22, left: 34 };
const MAX_POINTS = 24;

// Each series knows how to pull its own value off a reading, so adding a metric
// later is one entry here rather than changes threaded through the component.
const SERIES = {
  heartRate: {
    key: 'heartRate',
    label: 'Heart Rate',
    unit: 'bpm',
    color: colors.coral,
    valueOf: (r) => r.heartRate,
    format: (v) => String(Math.round(v)),
  },
  bloodOxygen: {
    key: 'bloodOxygen',
    label: 'SpO₂',
    unit: '%',
    color: colors.softBlueText,
    valueOf: (r) => r.bloodOxygen,
    format: (v) => String(Math.round(v)),
  },
  bloodPressure: {
    key: 'bloodPressure',
    label: 'Blood Pressure',
    unit: 'mmHg',
    color: colors.amber,
    valueOf: (r) => r.bloodPressureSystolic,
    // Diastolic rides along as a second line so BP reads as a range, which is
    // how it's actually interpreted clinically.
    secondaryValueOf: (r) => r.bloodPressureDiastolic,
    secondaryColor: '#C98A2E',
    format: (v) => String(Math.round(v)),
  },
};

function buildPoints(readings, valueOf) {
  return readings
    .map((r) => ({ value: valueOf(r), timestamp: r.timestamp }))
    .filter((p) => typeof p.value === 'number' && Number.isFinite(p.value));
}

// Maps values to y-pixels with a little headroom, and guards the flat-line case
// (every reading identical) which would otherwise divide by zero.
function makeScale(values, width, height) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = max === min ? Math.max(1, Math.abs(max) * 0.05) : (max - min) * 0.15;
  const lo = min - pad;
  const hi = max + pad;
  const span = hi - lo || 1;

  return {
    lo,
    hi,
    x: (i, count) => {
      if (count <= 1) return PADDING.left + width / 2;
      return PADDING.left + (i / (count - 1)) * width;
    },
    y: (v) => PADDING.top + height - ((v - lo) / span) * height,
  };
}

function toPath(points, scale) {
  return points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${scale.x(i, points.length)} ${scale.y(p.value)}`)
    .join(' ');
}

function timeLabel(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function VitalsChart({ readings = [], width }) {
  const [active, setActive] = useState('heartRate');
  const series = SERIES[active];

  // Oldest-first, capped so a long history stays readable rather than turning
  // into a solid block of pixels.
  const ordered = useMemo(
    () => [...readings].reverse().slice(-MAX_POINTS),
    [readings]
  );

  const points = useMemo(
    () => buildPoints(ordered, series.valueOf),
    [ordered, series]
  );
  const secondaryPoints = useMemo(
    () => (series.secondaryValueOf ? buildPoints(ordered, series.secondaryValueOf) : []),
    [ordered, series]
  );

  const innerWidth = Math.max(40, width - PADDING.left - PADDING.right);
  const innerHeight = CHART_HEIGHT - PADDING.top - PADDING.bottom;

  const allValues = [...points, ...secondaryPoints].map((p) => p.value);
  const scale = allValues.length ? makeScale(allValues, innerWidth, innerHeight) : null;
  const latest = points.length ? points[points.length - 1] : null;

  return (
    <View style={s.card}>
      <View style={s.headRow}>
        <Text style={s.title}>Vitals Trend</Text>
        {latest && (
          <Text style={[s.latest, { color: series.color }]}>
            {series.format(latest.value)}
            {series.secondaryValueOf && secondaryPoints.length
              ? `/${series.format(secondaryPoints[secondaryPoints.length - 1].value)}`
              : ''}
            <Text style={s.latestUnit}> {series.unit}</Text>
          </Text>
        )}
      </View>

      <View style={s.tabs}>
        {Object.values(SERIES).map((sr) => (
          <TouchableOpacity
            key={sr.key}
            style={[s.tab, active === sr.key && { backgroundColor: sr.color, borderColor: sr.color }]}
            onPress={() => setActive(sr.key)}
            activeOpacity={0.8}
          >
            <Text style={[s.tabText, active === sr.key && s.tabTextActive]}>{sr.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {points.length === 0 ? (
        <Text style={s.empty}>
          No {series.label.toLowerCase()} readings yet. Sync your band to start building this trend.
        </Text>
      ) : (
        <Svg width={width} height={CHART_HEIGHT}>
          {/* Horizontal gridlines + y-axis labels at the range's edges and middle */}
          {[0, 0.5, 1].map((t) => {
            const value = scale.hi - t * (scale.hi - scale.lo);
            const y = PADDING.top + t * innerHeight;
            return (
              <React.Fragment key={t}>
                <Line
                  x1={PADDING.left} y1={y} x2={PADDING.left + innerWidth} y2={y}
                  stroke={colors.border} strokeWidth={1}
                />
                <SvgText
                  x={PADDING.left - 6} y={y + 3} fontSize={9}
                  fill={colors.textMuted} textAnchor="end"
                >
                  {Math.round(value)}
                </SvgText>
              </React.Fragment>
            );
          })}

          {secondaryPoints.length > 1 && (
            <Path
              d={toPath(secondaryPoints, scale)}
              stroke={series.secondaryColor} strokeWidth={2} fill="none"
              strokeLinejoin="round" strokeLinecap="round" strokeDasharray="4 3"
            />
          )}

          {points.length > 1 && (
            <Path
              d={toPath(points, scale)}
              stroke={series.color} strokeWidth={2.5} fill="none"
              strokeLinejoin="round" strokeLinecap="round"
            />
          )}

          {points.map((p, i) => (
            <Circle
              key={p.timestamp || i}
              cx={scale.x(i, points.length)} cy={scale.y(p.value)}
              // Only the newest point is emphasised - drawing every marker at
              // full size turns a dense series into noise.
              r={i === points.length - 1 ? 4 : 2}
              fill={i === points.length - 1 ? series.color : colors.white}
              stroke={series.color} strokeWidth={1.5}
            />
          ))}

          {/* Only the first and last timestamps - intermediate labels overlap. */}
          <SvgText x={PADDING.left} y={CHART_HEIGHT - 6} fontSize={9} fill={colors.textMuted}>
            {timeLabel(points[0].timestamp)}
          </SvgText>
          <SvgText
            x={PADDING.left + innerWidth} y={CHART_HEIGHT - 6} fontSize={9}
            fill={colors.textMuted} textAnchor="end"
          >
            {timeLabel(points[points.length - 1].timestamp)}
          </SvgText>
        </Svg>
      )}

      {series.secondaryValueOf && secondaryPoints.length > 0 && (
        <View style={s.legend}>
          <View style={s.legendItem}>
            <View style={[s.legendSwatch, { backgroundColor: series.color }]} />
            <Text style={s.legendText}>Systolic</Text>
          </View>
          <View style={s.legendItem}>
            <View style={[s.legendSwatch, { backgroundColor: series.secondaryColor }]} />
            <Text style={s.legendText}>Diastolic</Text>
          </View>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    marginHorizontal: spacing.md, marginTop: spacing.sm, backgroundColor: colors.white,
    borderRadius: radius.lg, padding: spacing.md,
  },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  latest: { fontSize: 18, fontWeight: '800' },
  latestUnit: { fontSize: 11, fontWeight: '600', color: colors.textSecondary },

  tabs: { flexDirection: 'row', gap: 6, marginTop: 10, marginBottom: 4 },
  tab: {
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background,
  },
  tabText: { fontSize: 11, fontWeight: '600', color: colors.textSecondary },
  tabTextActive: { color: colors.white },

  empty: {
    fontSize: 12.5, color: colors.textMuted, textAlign: 'center',
    paddingVertical: 34, paddingHorizontal: 16, lineHeight: 19,
  },

  legend: { flexDirection: 'row', gap: 14, marginTop: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendSwatch: { width: 9, height: 3, borderRadius: 2 },
  legendText: { fontSize: 10.5, color: colors.textSecondary, fontWeight: '600' },
});
