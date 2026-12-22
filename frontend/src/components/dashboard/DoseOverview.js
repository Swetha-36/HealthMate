import { useGuideHighlight } from '../../hooks/useGuidedSections';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { ArrowRight, ChartNoAxesColumn, Clock3, Check } from 'lucide-react-native';
import { useAppTheme, createThemedStyles } from '../../constants/theme';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { formatTime12h } from '../../utils/dateUtils';
import { doseOverview } from '../../utils/doseOverview';
import CareSurface from '../common/CareSurface';

const point = (degrees, r) => {
  const a = ((degrees - 90) * Math.PI) / 180;
  return [80 + r * Math.cos(a), 80 + r * Math.sin(a)].join(' ');
};
const ticks = Array.from(
  { length: 60 },
  (_, i) => 'M' + point(i * 6, 79) + 'L' + point(i * 6, i % 5 ? 76 : 73),
).join(' ');

function Dial({ doses, taken, size, onPress }) {
  const { COLORS } = useAppTheme();
  const s = useStyles();
  const total = doses.length;
  const step = 360 / Math.max(total, 1);
  const gap = Math.min(6, step * 0.14);
  const arcs = ['', ''];
  doses.forEach((dose, i) => {
    arcs[dose.status === 'Taken' ? 1 : 0] +=
      `M${point(i * step + gap, 64)} A64 64 0 ${step > 180 ? 1 : 0} 1 ${point((i + 1) * step - gap, 64)} `;
  });
  return (
    <TouchableOpacity
      style={[s.dial, { width: size, height: size }]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${taken} of ${total} taken. View adherence history`}
    >
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width="100%" height="100%" viewBox="0 0 160 160">
          <Path d={ticks} stroke={COLORS.tealOnDark} strokeOpacity={0.55} strokeWidth={1.2} />
          <Circle cx={80} cy={80} r={53} fill="#193652" stroke="#0d203b" strokeWidth={4} />
          {!!arcs[0] && (
            <Path
              d={arcs[0]}
              fill="none"
              strokeWidth={11}
              strokeLinecap={total > 6 ? 'butt' : 'round'}
              stroke="#46617C"
            />
          )}
          {!!arcs[1] && (
            <Path
              d={arcs[1]}
              fill="none"
              strokeWidth={11}
              strokeLinecap={total > 6 ? 'butt' : 'round'}
              stroke={COLORS.tealProgress}
            />
          )}
        </Svg>
      </View>
      <Text style={[s.count, { fontSize: size * (total > 9 ? 0.16 : 0.21) }]}>
        {taken} / {total}
      </Text>
      <Text style={s.small}>taken</Text>
    </TouchableOpacity>
  );
}

export default function DoseOverview({ doses, activeCount, onHistory, onReview, onAdd }) {
  const { COLORS, SHADOWS } = useAppTheme();
  const s = useStyles();
  const highlight = useGuideHighlight('Home');
  const [selectedKey, select] = useState(null);
  const { width, fontScale } = useWindowDimensions();
  const reduce = useReducedMotion();
  const [transition] = useState(() => new Animated.Value(1));
  const { selected, taken, pending, percent } = doseOverview(doses, selectedKey);
  const narrow = width < 370;
  const rail = useRef(null);
  const [railWidth, setRailWidth] = useState(0);
  const cell = Math.max(49 * fontScale, (railWidth - 8) / Math.max(doses.length, 1));
  const index = doses.indexOf(selected);
  const depth = isVisualDepthEnabled();

  useEffect(() => {
    if (railWidth && index >= 0) {
      rail.current?.scrollTo({
        x: Math.max(0, (index + 0.5) * cell - railWidth / 2),
        animated: !reduce,
      });
    }
  }, [index, railWidth, cell, reduce]);

  useEffect(() => {
    if (reduce) {
      transition.setValue(1);
      return;
    }
    transition.setValue(0);
    const animation = Animated.timing(transition, {
      toValue: 1,
      duration: 165,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [selected?.doseKey, reduce, transition]);

  return (
    <View style={s.stack}>
      {depth && (
        <>
          <View style={[s.plate, s.low]} />
          <View style={s.plate} />
        </>
      )}
      <View style={[s.face, depth && SHADOWS.card, width >= 960 && s.spacious]}>
        <CareSurface radius={25} />
        <View style={s.row}>
          <View style={s.copy}>
            <Animated.View
              accessibilityLiveRegion="polite"
              style={{
                opacity: transition.interpolate({ inputRange: [0, 1], outputRange: [0.72, 1] }),
                transform: [
                  {
                    translateY: transition.interpolate({ inputRange: [0, 1], outputRange: [5, 0] }),
                  },
                ],
              }}
            >
              <View style={s.caption}>
                <Clock3 size={16} color={COLORS.tealOnDark} />
                <Text style={s.kicker}>
                  {selected
                    ? formatTime12h(selected.scheduledTime) +
                      ' · ' +
                      (selected.status === 'Scheduled' ? 'Upcoming' : selected.status)
                    : 'Today'}
                </Text>
              </View>
              <Text style={[s.title, narrow && { fontSize: 21 }, width >= 960 && { fontSize: 32 }]}>
                {selected?.medicineName || 'No doses scheduled'}
              </Text>
              {!!selected && <Text style={s.dosage}>{selected.dosage}</Text>}
            </Animated.View>
            <TouchableOpacity
              accessibilityRole="button"
              style={s.review}
              onPress={selected ? () => onReview(selected.doseKey) : onAdd}
            >
              <Text style={s.reviewText}>{selected ? 'Review dose' : 'Add medicine'}</Text>
              <ArrowRight color={COLORS.reviewInk} size={18} />
            </TouchableOpacity>
          </View>
          {!!selected && fontScale <= 1.25 && (
            <Dial
              doses={doses}
              taken={taken}
              onPress={onHistory}
              size={narrow ? 86 : width >= 960 ? 148 : 110}
            />
          )}
        </View>
        {!!selected && (
          <ScrollView
            horizontal
            ref={rail}
            showsHorizontalScrollIndicator={false}
            style={[s.rail, highlight(0, true)]}
            contentContainerStyle={{ padding: 4 }}
            onLayout={(e) => setRailWidth(e.nativeEvent.layout.width)}
          >
            {doses.map((d) => {
              const active = selected.doseKey === d.doseKey;
              const color = active ? COLORS.reviewInk : COLORS.textMutedOnDark;
              return (
                <React.Fragment key={d.doseKey}>
                  <TouchableOpacity
                    style={[s.time, { width: cell }, active && s.active]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`${formatTime12h(d.scheduledTime)}, ${d.medicineName}, ${d.status}`}
                    onPress={() => select(d.doseKey)}
                  >
                    {d.status === 'Taken' ? (
                      <Check
                        size={narrow ? 10 : 13}
                        strokeWidth={3}
                        color={active ? COLORS.primaryFill : COLORS.tealProgress}
                      />
                    ) : (
                      !narrow && (
                        <View
                          style={{
                            width: 4,
                            height: 4,
                            borderRadius: 2,
                            marginRight: 2,
                            backgroundColor: active ? COLORS.primaryFill : '#7792a9',
                          }}
                        />
                      )
                    )}
                    <Text style={[s.timeText, { color, fontSize: narrow ? 12 : 13 }]}>
                      {d.scheduledTime}
                    </Text>
                  </TouchableOpacity>
                </React.Fragment>
              );
            })}
          </ScrollView>
        )}
        <TouchableOpacity
          style={[s.stats, highlight(1, true)]}
          onPress={onHistory}
          accessibilityRole="button"
          accessibilityHint="Open adherence history"
        >
          {width / fontScale >= 370 && <ChartNoAxesColumn size={16} color={COLORS.tealOnDark} />}
          <Text style={s.small}>
            {activeCount} active · {pending} pending · {percent}% taken
          </Text>
          <Text
            style={{
              marginLeft: 'auto',
              flexShrink: 0,
              color: COLORS.tealOnDark,
              fontSize: 12,
              fontWeight: '700',
            }}
          >
            History ›
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS }) => StyleSheet.create({
  stack: { marginBottom: 30 },
  plate: {
    position: 'absolute',
    top: 20,
    bottom: -6,
    left: '4%',
    right: '4%',
    borderRadius: 24,
    backgroundColor: COLORS.overviewPlateTeal,
  },
  low: { bottom: -12, left: '8%', right: '8%', backgroundColor: COLORS.overviewPlateMint },
  face: {
    backgroundColor: COLORS.navyPrimary,
    borderRadius: 25,
    paddingHorizontal: 16,
    paddingTop: 19,
    paddingBottom: 2,
  },
  spacious: { paddingHorizontal: 26, paddingTop: 24 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  copy: { flex: 1, minWidth: 0 },
  caption: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kicker: {
    textTransform: 'uppercase',
    flexShrink: 1,
    color: COLORS.tealOnDark,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.85,
  },
  title: {
    color: COLORS.textInverse,
    fontSize: 25,
    fontWeight: '700',
    marginTop: 9,
    letterSpacing: -0.6,
  },
  dosage: { color: COLORS.textMutedOnDark, fontSize: 15, marginTop: 4 },
  review: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 9,
    minHeight: 46,
    marginTop: 16,
    borderRadius: 14,
    backgroundColor: COLORS.reviewFill,
    borderBottomWidth: 3,
    borderBottomColor: COLORS.mintBorder,
  },
  reviewText: { fontWeight: '700', fontSize: 15, color: COLORS.reviewInk, flexShrink: 1 },
  dial: { justifyContent: 'center', alignItems: 'center' },
  count: { fontWeight: '700', color: COLORS.textInverse, letterSpacing: -0.6 },
  small: { color: COLORS.textMutedOnDark, fontSize: 12, fontWeight: '600', flexShrink: 1 },
  rail: { marginTop: 18, flexGrow: 0, backgroundColor: 'rgba(7,25,51,.56)', borderRadius: 17 },
  time: {
    minHeight: 44,
    flexDirection: 'row',
    gap: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  active: {
    backgroundColor: COLORS.selectedTime,
    borderRadius: 12,
    borderBottomColor: COLORS.selectedRim,
    borderBottomWidth: 2,
  },
  timeText: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  stats: { flexDirection: 'row', gap: 7, alignItems: 'center', minHeight: 44 },
}));
