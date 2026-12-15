import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Eye, FileText, Image as ImageIcon, Trash2 } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING, TYPOGRAPHY } from '../../constants/theme';
import { formatTimestamp } from '../../utils/dateUtils';
import Badge from '../common/Badge';
import Card from '../common/Card';

function formatFileSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function DocumentCard({ document, onView, onDelete }) {
  const isImage = document.mimeType && document.mimeType.startsWith('image/');

  return (
    <Card style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.iconBox}>
          {isImage ? (
            <ImageIcon size={20} color={COLORS.secondaryDark} />
          ) : (
            <FileText size={20} color={COLORS.primary} />
          )}
        </View>
        <View style={styles.contentWrap}>
          <Text style={TYPOGRAPHY.h3} numberOfLines={1}>
            {document.title}
          </Text>
          <Text style={styles.fileMeta} numberOfLines={1}>
            {document.fileName}
            {document.fileSize ? ` • ${formatFileSize(document.fileSize)}` : ''}
          </Text>
        </View>
        <Badge label={document.category} tone="teal" />
      </View>

      {document.notes ? (
        <Text style={styles.notes} numberOfLines={2}>
          {document.notes}
        </Text>
      ) : null}

      <View style={styles.footerRow}>
        <View style={styles.storageTag}>
          <Text style={styles.storageText}>
            {formatTimestamp(document.uploadedAt)} • Device storage
          </Text>
        </View>
        <View style={styles.actions}>
          <TouchableOpacity
            onPress={onView}
            style={styles.viewBtn}
            accessibilityRole="button"
            accessibilityLabel={`View ${document.title}`}
          >
            <Eye size={15} color={COLORS.primary} />
            <Text style={styles.viewText}>View</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={onDelete}
            style={styles.deleteBtn}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${document.title}`}
          >
            <Trash2 size={15} color={COLORS.danger} />
          </TouchableOpacity>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: SPACING.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.md,
  },
  contentWrap: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  fileMeta: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  notes: {
    ...TYPOGRAPHY.body,
    marginTop: SPACING.sm,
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
  storageTag: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  storageText: {
    fontSize: 12,
    color: COLORS.textMuted,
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
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
  },
  viewText: {
    fontSize: 13,
    fontWeight: '600',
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
});
