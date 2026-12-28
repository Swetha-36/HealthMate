import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  Building2,
  Eye,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Stethoscope,
  Trash2,
} from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { formatTimestamp } from '../../utils/dateUtils';
import StatusBadge from '../common/StatusBadge';

function formatFileSize(bytes) {
  if (!bytes) return 'Size N/A';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const useGetFileVisual = createThemedStyles(({ COLORS }) => function getFileVisual(doc) {
  const isImage = doc.mimeType && doc.mimeType.startsWith('image/');
  const isPdf = doc.mimeType === 'application/pdf' || (doc.fileName || '').toLowerCase().endsWith('.pdf');

  if (isImage) {
    return {
      kindLabel: 'IMAGE',
      bg: COLORS.secondaryLight,
      border: COLORS.mintBorder,
      accent: COLORS.secondaryDark,
      Icon: ImageIcon,
    };
  }
  if (isPdf) {
    return {
      kindLabel: 'PDF',
      bg: COLORS.dangerBg,
      border: COLORS.pinkBorder,
      accent: COLORS.danger,
      Icon: FileText,
    };
  }
  return {
    kindLabel: 'REPORT',
    bg: COLORS.primaryLight,
    border: COLORS.mintBorder,
    accent: COLORS.primary,
    Icon: FileSpreadsheet,
  };
});

export default function DocumentCard({ document, onView, onDelete }) {
  const { COLORS, LAYER_STYLES, TYPOGRAPHY } = useAppTheme();
  const getFileVisual = useGetFileVisual();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();
  const visual = getFileVisual(document);
  const IconComp = visual.Icon;

  return (
    <View style={[styles.card, depthEnabled && LAYER_STYLES.card]}>
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={onView}
        accessibilityRole="button"
        accessibilityLabel={`Preview ${document.title}`}
      >
        <View style={styles.topRow}>
        <View
          style={[
            styles.fileTypeTile,
            { backgroundColor: visual.bg, borderColor: visual.border },
            depthEnabled &&
              (visual.kindLabel === 'PDF' ? LAYER_STYLES.tileDanger : LAYER_STYLES.tileMint),
          ]}
        >
          <IconComp size={ICON_SIZES.md} color={visual.accent} />
          <Text style={[styles.fileKindText, { color: visual.accent }]}>
            {visual.kindLabel}
          </Text>
        </View>

        <View style={styles.titleWrap}>
          <View style={styles.badgesRow}>
            <StatusBadge label={document.category} tone="sage" />
            {document.isSample ? (
              <View style={styles.demoTag}>
                <Text style={styles.demoTagText}>Demo</Text>
              </View>
            ) : null}
          </View>
          <Text style={[TYPOGRAPHY.h3, styles.docTitle]} numberOfLines={2}>
            {document.title}
          </Text>
          <Text style={styles.fileMeta} numberOfLines={1}>
            {document.fileName}  •  {formatFileSize(document.fileSize)}
          </Text>
        </View>
      </View>

      {document.doctorName || document.hospitalName ? (
        <View style={styles.clinicalRow}>
          {document.doctorName ? (
            <View style={styles.clinicalItem}>
              <Stethoscope size={13} color={COLORS.primary} />
              <Text style={styles.clinicalText} numberOfLines={1}>
                {document.doctorName}
              </Text>
            </View>
          ) : null}
          {document.hospitalName ? (
            <View style={styles.clinicalItem}>
              <Building2 size={13} color={COLORS.textMuted} />
              <Text style={styles.clinicalText} numberOfLines={1}>
                {document.hospitalName}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
      </TouchableOpacity>

      <View style={styles.footerRow}>
        <Text style={styles.dateText}>
          Uploaded {formatTimestamp(document.uploadedAt)}
        </Text>
        <View style={styles.actions}>
          <TouchableOpacity
            onPress={onView}
            style={[styles.viewBtn, depthEnabled && LAYER_STYLES.btnSoftMint]}
            accessibilityRole="button"
            accessibilityLabel={`Preview ${document.title}`}
          >
            <Eye size={14} color={COLORS.primary} />
            <Text style={styles.viewText}>Preview</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={onDelete}
            style={[styles.deleteBtn, depthEnabled && LAYER_STYLES.tileDanger]}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${document.title}`}
          >
            <Trash2 size={15} color={COLORS.danger} />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS }) => StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
    ...SHADOWS.card,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  fileTypeTile: {
    width: 54,
    height: 60,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.md,
    gap: 4,
  },
  fileKindText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  titleWrap: {
    flex: 1,
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  demoTag: {
    backgroundColor: COLORS.warningBg,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  demoTagText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.warningText,
  },
  docTitle: {
    marginBottom: 2,
  },
  fileMeta: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  clinicalRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  clinicalItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: '48%',
  },
  clinicalText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  dateText: {
    fontSize: 12,
    color: COLORS.textMuted,
    flex: 1,
    marginRight: SPACING.sm,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  viewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
  },
  viewText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  deleteBtn: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.dangerBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
