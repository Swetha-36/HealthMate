import React, { useState, useCallback, useRef } from 'react';
import {
  Text,
  View,
  Pressable,
  TextInput,
  ScrollView,
  Alert,
  Modal,
  Linking,
  Image,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Picker from 'expo-image-picker';
import { ChevronLeft, Phone, Camera, Check, X } from 'lucide-react-native';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../constants/theme';
import { locationService } from '../../services/locationService';
import { life, remote } from './service';

export { timeAgo } from './helpers';

export function useLayout() {
  const { width, height, fontScale } = useWindowDimensions();
  const safeWidth = Number.isFinite(width) && width > 0 ? width : 390;
  const safeScale = Number.isFinite(fontScale) && fontScale > 0 ? fontScale : 1;
  return {
    width: safeWidth,
    height: Number.isFinite(height) && height > 0 ? height : 844,
    fontScale: safeScale,
    isTablet: safeWidth >= 680,
    isWide: safeWidth >= 900,
    isLargeText: safeScale >= 1.3,
    isNarrow: safeWidth < 360,
  };
}

export const useStyles = createThemedStyles(({ COLORS: C, TYPOGRAPHY: T, SHADOWS: S }) => ({
  root: { flex: 1, backgroundColor: C.background },
  safeRoot: { flex: 1, backgroundColor: C.surface },
  pageScroll: { flex: 1, backgroundColor: C.background },
  page: {
    padding: SPACING.lg,
    gap: 15,
    maxWidth: 860,
    width: '100%',
    alignSelf: 'center',
    paddingBottom: 120,
  },
  pageWide: {
    maxWidth: 1180,
    paddingHorizontal: SPACING.xl,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  rowNoWrap: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  grow: { flex: 1, minWidth: 0 },
  stack: { gap: 10 },
  stackSm: { gap: 6 },
  twoColStack: { gap: 15 },
  twoColWide: { flexDirection: 'row', alignItems: 'flex-start', gap: 18 },
  colCellStack: { width: '100%', minWidth: 0, gap: 15 },
  colCellWide: { flex: 1, minWidth: 0, gap: 15 },
  colCellWide115: { flex: 1.15, minWidth: 0, gap: 15 },
  colCellWide125: { flex: 1.25, minWidth: 0, gap: 15 },
  colCellWide135: { flex: 1.35, minWidth: 0, gap: 15 },
  top: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm + 2,
    backgroundColor: C.surface,
    borderBottomWidth: 1,
    borderColor: C.borderLight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    maxWidth: 1180,
    width: '100%',
  },
  topInnerModal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    maxWidth: 860,
    width: '100%',
  },
  backBtn: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 10,
    borderRadius: RADIUS.full,
    backgroundColor: C.primarySoft,
    borderWidth: 1,
    borderColor: C.mintBorder,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  panel: {
    padding: 17,
    gap: 12,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: RADIUS.lg,
    backgroundColor: C.surface,
    ...S.subtle,
  },
  panelMuted: {
    padding: 14,
    gap: 8,
    borderWidth: 1,
    borderColor: C.borderLight,
    borderRadius: RADIUS.md,
    backgroundColor: C.surfaceSubtle,
  },
  panelMint: {
    padding: 16,
    gap: 10,
    borderWidth: 1,
    borderColor: C.mintBorder,
    borderRadius: RADIUS.lg,
    backgroundColor: C.primarySoft,
  },
  panelWarn: {
    padding: 14,
    gap: 8,
    borderWidth: 1,
    borderColor: C.warningBorder,
    borderRadius: RADIUS.md,
    backgroundColor: C.warningBg,
  },
  panelDanger: {
    padding: 14,
    gap: 8,
    borderWidth: 1,
    borderColor: C.pinkBorder,
    borderRadius: RADIUS.md,
    backgroundColor: C.dangerBg,
  },
  hero: {
    padding: SPACING.xl,
    gap: 10,
    backgroundColor: C.waveStart,
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
    position: 'relative',
  },
  heroText: { ...T.h1, color: C.textOnDark },
  heroSub: { ...T.body, color: C.textMutedOnDark },
  heroKicker: { ...T.overline, color: C.tealOnDark },
  sub: { ...T.body, color: C.textMutedOnDark },
  title: { ...T.h2, color: C.textPrimary },
  headingSm: { ...T.h3, color: C.textPrimary },
  text: { ...T.body, color: C.textPrimary, fontVariant: ['tabular-nums'] },
  textStrong: { ...T.bodyMedium, color: C.textPrimary, fontVariant: ['tabular-nums'] },
  muted: { ...T.caption, color: C.textSecondary, fontVariant: ['tabular-nums'] },
  subtle: { ...T.caption, color: C.textMuted, fontVariant: ['tabular-nums'] },
  over: { ...T.overline, color: C.primary },
  warn: { ...T.body, color: C.danger, fontWeight: '700' },
  warnAmber: { ...T.caption, color: C.warningText, fontWeight: '700' },
  divider: { height: 1, backgroundColor: C.borderLight },
  input: {
    ...T.body,
    color: C.textPrimary,
    borderRadius: RADIUS.sm + 2,
    minHeight: 46,
    borderWidth: 1,
    borderColor: C.controlBorder,
    paddingHorizontal: 13,
    paddingVertical: 10,
    backgroundColor: C.background,
  },
  inputDisabled: {
    backgroundColor: C.surfaceMuted,
    color: C.textDisabled,
    borderColor: C.border,
  },
  inputError: {
    borderColor: C.borderDanger,
    backgroundColor: C.pinkLight,
  },
  btn: {
    backgroundColor: C.primaryFill,
    minHeight: 46,
    minWidth: 44,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    flexDirection: 'row',
  },
  btnLight: {
    backgroundColor: C.primarySoft,
    borderWidth: 1,
    borderColor: C.mintBorder,
  },
  btnNavy: {
    backgroundColor: C.navyPrimary,
  },
  btnNeutral: {
    backgroundColor: C.neutralBg,
    borderWidth: 1,
    borderColor: C.border,
  },
  btnRed: { backgroundColor: C.dangerFill },
  btnCompact: { minHeight: 44, paddingHorizontal: 11, paddingVertical: 8 },
  btnSelected: { backgroundColor: C.primaryFill, borderColor: C.primaryFill },
  btnStretch: { flex: 1, minWidth: 120 },
  btnDim: { opacity: 0.52 },
  label: {
    ...T.bodyMedium,
    color: C.textInverse,
    textAlign: 'center',
    flexShrink: 1,
  },
  labelLight: { color: C.primary },
  labelNeutral: { color: C.textPrimary },
  photo: {
    height: 240,
    width: '100%',
    borderRadius: RADIUS.md,
    backgroundColor: C.surfaceSubtle,
  },
  camera: { height: 285, borderRadius: RADIUS.md, overflow: 'hidden' },
  center: { alignItems: 'center', gap: 12, padding: 10 },
  qrFrame: {
    padding: 12,
    borderRadius: RADIUS.md,
    backgroundColor: C.qrPaper,
    borderWidth: 1,
    borderColor: C.borderLight,
    alignItems: 'center',
  },
  tile: { flexGrow: 1, flexBasis: 200, minWidth: 150 },
  sheet: {
    margin: 16,
    padding: 18,
    gap: 12,
    borderRadius: RADIUS.xl,
    backgroundColor: C.surface,
    maxWidth: 540,
    width: '92%',
    maxHeight: '88%',
    alignSelf: 'center',
    borderWidth: 1,
    borderColor: C.border,
    ...S.elevated,
  },
  sheetScroll: { gap: 12 },
  shade: {
    flex: 1,
    backgroundColor: C.overlayNavyStrong,
    justifyContent: 'center',
    alignItems: 'center',
  },
  number: {
    ...T.h1,
    fontSize: 26,
    lineHeight: 32,
    color: C.primary,
    fontVariant: ['tabular-nums'],
  },
  trainingBar: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: RADIUS.md,
    backgroundColor: C.warningBg,
    borderWidth: 1,
    borderColor: C.warningBorder,
  },
  trainingText: { ...T.caption, color: C.warningText, fontWeight: '700' },
  // Badge variants
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    alignSelf: 'flex-start',
    maxWidth: '100%',
    borderWidth: 1,
  },
  badgePrimary: { backgroundColor: C.primaryLight, borderColor: C.mintBorder },
  badgeDanger: { backgroundColor: C.dangerBg, borderColor: C.pinkBorder },
  badgeWarning: { backgroundColor: C.warningBg, borderColor: C.warningBorder },
  badgeSuccess: { backgroundColor: C.successBg, borderColor: C.mintBorder },
  badgeNeutral: { backgroundColor: C.neutralBg, borderColor: C.border },
  badgeDark: { backgroundColor: C.navyPrimary, borderColor: C.navyMuted },
  badgeText: { ...T.caption, fontWeight: '700', flexShrink: 1, fontVariant: ['tabular-nums'] },
  badgeTextPrimary: { color: C.secondaryDark },
  badgeTextDanger: { color: C.dangerText },
  badgeTextWarning: { color: C.warningText },
  badgeTextSuccess: { color: C.successText },
  badgeTextNeutral: { color: C.neutralText },
  badgeTextDark: { color: C.textOnDark },
  // StepBar
  stepWrap: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  stepWrapVertical: { flexDirection: 'column', alignItems: 'stretch', gap: 8 },
  stepItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: C.borderLight,
    backgroundColor: C.surfaceSubtle,
    minWidth: 0,
  },
  stepItemDone: { backgroundColor: C.successBg, borderColor: C.mintBorder },
  stepItemActive: { backgroundColor: C.primarySoft, borderColor: C.primary },
  stepDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.neutralBg,
  },
  stepDotDone: { backgroundColor: C.primaryFill },
  stepDotActive: { backgroundColor: C.navyPrimary },
  stepNum: { ...T.caption, fontWeight: '800', color: C.textPrimary, fontVariant: ['tabular-nums'] },
  stepNumOnFill: { color: C.textInverse },
  stepLabel: { ...T.caption, fontWeight: '700', color: C.textSecondary, flex: 1 },
  stepLabelActive: { color: C.textPrimary },
  // KpiStrip
  kpiWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiTile: {
    flexGrow: 1,
    flexBasis: 110,
    minWidth: 96,
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: C.borderLight,
    backgroundColor: C.surfaceSubtle,
    gap: 2,
  },
  kpiTilePrimary: { backgroundColor: C.primarySoft, borderColor: C.mintBorder },
  kpiTileDanger: { backgroundColor: C.dangerBg, borderColor: C.pinkBorder },
  kpiTileWarning: { backgroundColor: C.warningBg, borderColor: C.warningBorder },
  kpiTileSuccess: { backgroundColor: C.successBg, borderColor: C.mintBorder },
  kpiTileHalf: {
    flexGrow: 1,
    flexBasis: '45%',
    minWidth: 120,
  },
  kpiValue: { ...T.metricValue, fontSize: 22, lineHeight: 28, color: C.textPrimary },
  kpiValueDanger: { color: C.dangerText },
  kpiValueWarning: { color: C.warningText },
  kpiValuePrimary: { color: C.primary },
  kpiLabel: { ...T.caption, color: C.textSecondary, fontWeight: '600' },
  // ActionCard
  actionCard: {
    padding: 16,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.surface,
    gap: 10,
    justifyContent: 'space-between',
    ...S.subtle,
  },
  actionCardPressed: { opacity: 0.9, borderColor: C.primary },
  actionIconWrap: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    backgroundColor: C.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionIconDanger: { backgroundColor: C.dangerBg },
  actionIconNavy: { backgroundColor: C.navySoft },
  actionCtaBar: {
    minHeight: 46,
    borderRadius: RADIUS.md,
    backgroundColor: C.primaryFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  actionCtaDanger: { backgroundColor: C.dangerFill },
  actionCtaNavy: { backgroundColor: C.navyPrimary },
  actionCtaText: { ...T.bodyMedium, color: C.textInverse, textAlign: 'center' },
  choiceGridItem: { flexGrow: 1, flexBasis: '21%', minWidth: 68 },
  // Close icon button
  iconCloseBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.surfaceMuted,
  },
  // Stock Portal Table Header & Row
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: C.surfaceMuted,
    borderRadius: RADIUS.sm,
  },
  tableRowWide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  tableColMed: { flex: 2.2, minWidth: 0, gap: 3 },
  tableColQty: { flex: 1.4, minWidth: 0, gap: 6, alignItems: 'flex-start' },
  tableColStatus: { flex: 1.2, minWidth: 0, gap: 4 },
  tableColFresh: { flex: 1.0, minWidth: 0, gap: 2 },
  tableColAct: { flex: 1.0, minWidth: 0, alignItems: 'flex-end' },
  textRight: { textAlign: 'right' },
  // Fleet Cards
  fleetCard: {
    padding: 14,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: C.border,
    backgroundColor: C.surface,
    gap: 4,
    minHeight: 62,
    justifyContent: 'center',
  },
  fleetCardSelected: {
    borderColor: C.primary,
    backgroundColor: C.primarySoft,
  },
  // Grid 2x2 helper
  grid2x2: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  gridHalf: {
    flexGrow: 1,
    flexBasis: '46%',
    minWidth: 210,
  },
  gridFull: {
    width: '100%',
  },
  // Wide hero ring container
  heroBodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
  },
  heroArtWrap: {
    width: 148,
    height: 112,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Filter chip active/inactive
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
}));

export function TwoCol({ left, right, ratio = 1, modal = false }) {
  const s = useStyles();
  const { isWide, isLargeText } = useLayout();
  const [measuredWidth, setMeasuredWidth] = useState(null);
  const wide = modal
    ? (measuredWidth !== null ? measuredWidth >= 900 : false) && !isLargeText
    : isWide && !isLargeText;
  const leftWideStyle =
    ratio >= 1.35
      ? s.colCellWide135
      : ratio >= 1.25
        ? s.colCellWide125
        : ratio >= 1.1
          ? s.colCellWide115
          : s.colCellWide;

  return (
    <View
      onLayout={
        modal ? (e) => setMeasuredWidth(e.nativeEvent.layout.width) : undefined
      }
      style={wide ? s.twoColWide : s.twoColStack}
    >
      <View style={wide ? leftWideStyle : s.colCellStack}>{left}</View>
      <View style={wide ? s.colCellWide : s.colCellStack}>{right}</View>
    </View>
  );
}

export function Badge({ label, tone = 'neutral', icon: Icon }) {
  const s = useStyles();
  const { COLORS: C } = useAppTheme();
  const boxMap = {
    primary: s.badgePrimary,
    danger: s.badgeDanger,
    warning: s.badgeWarning,
    success: s.badgeSuccess,
    neutral: s.badgeNeutral,
    dark: s.badgeDark,
  };
  const textMap = {
    primary: s.badgeTextPrimary,
    danger: s.badgeTextDanger,
    warning: s.badgeTextWarning,
    success: s.badgeTextSuccess,
    neutral: s.badgeTextNeutral,
    dark: s.badgeTextDark,
  };
  const iconColorMap = {
    primary: C.secondaryDark,
    danger: C.dangerText,
    warning: C.warningText,
    success: C.successText,
    neutral: C.neutralText,
    dark: C.textOnDark,
  };
  return (
    <View style={[s.badge, boxMap[tone] || s.badgeNeutral]}>
      {Icon ? <Icon size={13} color={iconColorMap[tone] || C.neutralText} /> : null}
      <Text style={[s.badgeText, textMap[tone] || s.badgeTextNeutral]}>{label}</Text>
    </View>
  );
}

export function StepBar({ steps = [] }) {
  const s = useStyles();
  const { COLORS: C } = useAppTheme();
  const { isNarrow, isLargeText } = useLayout();
  const vertical = isNarrow || isLargeText;
  return (
    <View
      accessibilityRole="list"
      style={vertical ? s.stepWrapVertical : s.stepWrap}
    >
      {steps.map((step, idx) => {
        const done = step.status === 'done';
        const active = step.status === 'active';
        return (
          <View
            key={step.label}
            style={[s.stepItem, done && s.stepItemDone, active && s.stepItemActive]}
          >
            <View style={[s.stepDot, done && s.stepDotDone, active && s.stepDotActive]}>
              {done ? (
                <Check size={14} color={C.textInverse} />
              ) : (
                <Text style={[s.stepNum, active && s.stepNumOnFill]}>{idx + 1}</Text>
              )}
            </View>
            <Text style={[s.stepLabel, (done || active) && s.stepLabelActive]}>
              {step.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

export function KpiStrip({ items = [] }) {
  const s = useStyles();
  const { width } = useLayout();
  const useTwoByTwo = width < 640 && items.length === 4;
  const toneBox = {
    primary: s.kpiTilePrimary,
    danger: s.kpiTileDanger,
    warning: s.kpiTileWarning,
    success: s.kpiTileSuccess,
    neutral: null,
  };
  const toneVal = {
    primary: s.kpiValuePrimary,
    danger: s.kpiValueDanger,
    warning: s.kpiValueWarning,
    success: s.kpiValuePrimary,
    neutral: null,
  };
  return (
    <View style={s.kpiWrap}>
      {items.map((item) => {
        const display =
          item.value === null || item.value === undefined ? '—' : String(item.value);
        return (
          <View
            key={item.label}
            style={[s.kpiTile, useTwoByTwo && s.kpiTileHalf, toneBox[item.tone]]}
          >
            <Text style={[s.kpiValue, toneVal[item.tone]]}>{display}</Text>
            <Text style={s.kpiLabel}>{item.label}</Text>
            {item.hint ? <Text style={s.subtle}>{item.hint}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}

export function ActionCard({
  icon: Icon,
  tone = 'primary',
  title,
  body,
  cta,
  onPress,
  badge,
}) {
  const s = useStyles();
  const { COLORS: C } = useAppTheme();
  const iconWrap =
    tone === 'danger'
      ? s.actionIconDanger
      : tone === 'navy'
        ? s.actionIconNavy
        : null;
  const iconColor =
    tone === 'danger' ? C.danger : tone === 'navy' ? C.navySecondary : C.primary;
  const ctaTone =
    tone === 'danger' ? s.actionCtaDanger : tone === 'navy' ? s.actionCtaNavy : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${cta}`}
      onPress={onPress}
      style={({ pressed }) => [s.actionCard, pressed && s.actionCardPressed]}
    >
      <View style={s.stackSm}>
        <View style={s.rowBetween}>
          <View style={[s.actionIconWrap, iconWrap]}>
            {Icon ? <Icon size={20} color={iconColor} /> : null}
          </View>
          {badge ? <Badge label={badge} tone={tone === 'danger' ? 'danger' : 'primary'} /> : null}
        </View>
        <Text style={s.headingSm}>{title}</Text>
        <Text style={s.muted}>{body}</Text>
      </View>
      <View style={[s.actionCtaBar, ctaTone]}>
        <Text style={s.actionCtaText}>{cta}</Text>
      </View>
    </Pressable>
  );
}

export function Btn({
  title,
  onPress,
  light,
  red,
  navy,
  neutral,
  compact,
  stretch,
  selected,
  disabled,
  icon: Icon,
  accessibilityLabel,
}) {
  const s = useStyles();
  const { COLORS: C } = useAppTheme();
  const iconColor = light
    ? C.primary
    : neutral
      ? C.textPrimary
      : C.textInverse;
  const stateObj = {};
  if (disabled) stateObj.disabled = true;
  if (selected !== undefined) stateObj.selected = Boolean(selected);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityState={stateObj}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.btn,
        light && s.btnLight,
        red && s.btnRed,
        navy && s.btnNavy,
        neutral && s.btnNeutral,
        compact && s.btnCompact,
        stretch && s.btnStretch,
        selected && s.btnSelected,
        (pressed || disabled) && s.btnDim,
      ]}
    >
      {Icon ? <Icon size={18} color={selected ? C.textInverse : iconColor} /> : null}
      <Text
        style={[
          s.label,
          light && s.labelLight,
          neutral && s.labelNeutral,
          selected && s.label,
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}

export function Field({
  label,
  value,
  set,
  numeric,
  placeholder,
  editable = true,
  hint,
  error,
  returnKeyType,
  onSubmitEditing,
}) {
  const s = useStyles();
  const { COLORS } = useAppTheme();
  return (
    <View style={s.stackSm}>
      <Text style={s.muted}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        accessibilityState={{ disabled: !editable }}
        autoCapitalize="none"
        editable={editable}
        placeholderTextColor={COLORS.textMuted}
        placeholder={placeholder}
        keyboardType={numeric ? 'number-pad' : 'default'}
        returnKeyType={returnKeyType}
        onSubmitEditing={onSubmitEditing}
        style={[s.input, !editable && s.inputDisabled, !!error && s.inputError]}
        value={String(value ?? '')}
        onChangeText={set}
      />
      {error ? <Text style={s.warn}>{error}</Text> : null}
      {!error && hint ? <Text style={s.subtle}>{hint}</Text> : null}
    </View>
  );
}

export function Choice({ values, value, set, grid = false }) {
  const s = useStyles();
  const entries = Array.isArray(values)
    ? values.map((v) => [v, v])
    : Object.entries(values || {});
  return (
    <View style={s.chipRow}>
      {entries.map(([k, label]) => {
        const active = k === value;
        const btn = (
          <Btn
            key={grid ? undefined : k}
            title={label}
            light={!active}
            selected={active}
            compact
            onPress={() => set(k)}
          />
        );
        return grid ? (
          <View key={k} style={s.choiceGridItem}>
            {btn}
          </View>
        ) : (
          btn
        );
      })}
    </View>
  );
}

export function Page({ title, overline = 'LIFELINE', navigation, job, children }) {
  const s = useStyles();
  const { COLORS: C } = useAppTheme();
  const { isWide } = useLayout();
  return (
    <SafeAreaView style={s.safeRoot} edges={['top']}>
      <View style={s.top}>
        <View style={s.topInner}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() =>
              navigation.canGoBack() ? navigation.goBack() : navigation.navigate('MainTabs')
            }
            style={({ pressed }) => [s.backBtn, pressed && s.btnDim]}
          >
            <ChevronLeft size={18} color={C.primary} />
            <Text style={[s.label, s.labelLight]}>Back</Text>
          </Pressable>
          <View style={s.grow}>
            <Text style={s.over}>{overline}</Text>
            <Text style={s.title} accessibilityRole="header">
              {title}
            </Text>
          </View>
          {job?.busy ? <ActivityIndicator color={C.primary} /> : null}
          {remote() ? (
            <Btn
              title="112"
              accessibilityLabel="Dial 112 emergency services"
              icon={Phone}
              red
              compact
              onPress={() =>
                Linking.openURL('tel:112').catch(() =>
                  Alert.alert('Emergency Dial', 'Dial 112 from a phone.'),
                )
              }
            />
          ) : null}
        </View>
      </View>
      <ScrollView
        style={s.pageScroll}
        contentContainerStyle={[s.page, isWide && s.pageWide]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {!remote() ? (
          <View style={s.trainingBar}>
            <Text style={s.trainingText}>
              Training mode (LOCAL) · No real calls, alerts, or reservations. Use sample data.
            </Text>
          </View>
        ) : null}
        {job?.error ? (
          <View style={s.panelDanger}>
            <Text accessibilityRole="alert" style={s.warn}>
              {job.error}
            </Text>
            <Btn title="Retry refresh" light onPress={job.refresh} />
          </View>
        ) : null}
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function useJob(path) {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);
  const lock = useRef(false);
  const seq = useRef(0);

  const refresh = useCallback(async () => {
    if (!path) return;
    const n = ++seq.current;
    try {
      const v = await life(path);
      if (seq.current === n) {
        setData(v);
        setError('');
        setLastUpdated(new Date().toISOString());
      }
    } catch (e) {
      if (seq.current === n) {
        setData(null);
        setError(e.message || 'Unable to load latest status.');
      }
    }
  }, [path]);

  useFocusEffect(
    useCallback(() => {
      refresh();
      const timer = path && setInterval(refresh, 8000);
      return () => {
        if (timer) clearInterval(timer);
        seq.current++;
      };
    }, [refresh, path]),
  );

  const run = async (fn) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError(e.message || 'Action could not be confirmed.');
      Alert.alert('Action not confirmed', e.message || 'Please try again.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  return {
    data,
    busy,
    error,
    loading: Boolean(path) && data === null && !error,
    lastUpdated,
    run,
    refresh,
  };
}

export function Photo({ image, set }) {
  const s = useStyles();
  async function pick(camera) {
    try {
      if (camera && !(await Picker.requestCameraPermissionsAsync()).granted) {
        throw Error('Allow camera access or select a photo from your library.');
      }
      const r = await (camera ? Picker.launchCameraAsync : Picker.launchImageLibraryAsync)({
        mediaTypes: ['images'],
        quality: 0.5,
        base64: true,
      });
      if (!r.canceled) {
        const b = r.assets[0].base64;
        if (!b || b.length > 2796200) throw Error('Choose a JPEG or PNG photo under 2 MB.');
        set(b);
      }
    } catch (e) {
      Alert.alert('Photo unavailable', e.message || 'Could not open image.');
    }
  }
  return (
    <View style={s.stack}>
      <View style={s.row}>
        <Btn light icon={Camera} title="Camera" stretch onPress={() => pick(true)} />
        <Btn light title="Select photo" stretch onPress={() => pick(false)} />
      </View>
      {image ? (
        <Image
          accessibilityLabel="Attached requisition preview"
          style={s.photo}
          resizeMode="contain"
          source={{
            uri: `data:image/${image.startsWith('iVB') ? 'png' : 'jpeg'};base64,${image}`,
          }}
        />
      ) : null}
    </View>
  );
}

export function Scanner({ onCode, label = 'Scan QR' }) {
  const [permission, ask] = useCameraPermissions();
  const [open, show] = useState(false);
  const [code, set] = useState('');
  const scanned = useRef(false);
  const s = useStyles();
  const { COLORS: C } = useAppTheme();

  function submit(v) {
    const trimmed = String(v || '').trim();
    if (!trimmed || scanned.current) return;
    scanned.current = true;
    show(false);
    set('');
    onCode(trimmed);
  }

  return (
    <>
      <Btn
        title={label}
        icon={Camera}
        light
        onPress={() => {
          scanned.current = false;
          show(true);
        }}
      />
      <Modal visible={open} animationType="fade" onRequestClose={() => show(false)}>
        <SafeAreaView style={s.safeRoot} edges={['top']}>
          <View style={s.top}>
            <View style={s.topInner}>
              <Text style={[s.title, s.grow]}>Scan or enter code</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close scanner"
                onPress={() => show(false)}
                style={({ pressed }) => [s.iconCloseBtn, pressed && s.btnDim]}
              >
                <X size={20} color={C.textPrimary} />
              </Pressable>
            </View>
          </View>
          <ScrollView style={s.pageScroll} contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
            {open && permission?.granted ? (
              <CameraView
                style={s.camera}
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={(r) => submit(r.data)}
              />
            ) : (
              <View style={s.panel}>
                <Text style={s.muted}>
                  Allow camera access to scan a QR code, or paste/enter the manual code below.
                </Text>
                <Btn title="Allow camera" onPress={ask} />
              </View>
            )}
            <View style={s.panel}>
              <Field
                label="Manual code"
                value={code}
                set={set}
                returnKeyType="done"
                onSubmitEditing={() => submit(code)}
                placeholder="Paste single-use token"
              />
              <Btn title="Validate code" disabled={!code.trim()} onPress={() => submit(code)} />
              <Btn light title="Cancel" onPress={() => show(false)} />
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}

export async function gps() {
  const r = await locationService.getCurrentGpsLocation({ askPermission: true });
  if (!r.ok) throw Error(r.error || 'Location unavailable');
  return { lat: r.location.latitude, lon: r.location.longitude };
}

export const dateText = (v) => (v ? new Date(v).toLocaleString() : '—');
