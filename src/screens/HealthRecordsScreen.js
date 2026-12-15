import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import {
  Camera,
  FilePlus2,
  FileText,
  Info,
  Plus,
  Search,
  Share2,
  X,
} from 'lucide-react-native';
import {
  COLORS,
  DOCUMENT_CATEGORIES,
  RADIUS,
  SHADOWS,
  SPACING,
  TYPOGRAPHY,
} from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { documentService } from '../services/documentService';
import { formatTimestamp } from '../utils/dateUtils';
import ScreenHeader from '../components/common/ScreenHeader';
import DocumentCard from '../components/records/DocumentCard';
import EmptyState from '../components/common/EmptyState';
import InputField from '../components/common/InputField';
import ChipSelector from '../components/common/ChipSelector';
import Button from '../components/common/Button';
import ConfirmModal from '../components/common/ConfirmModal';
import Badge from '../components/common/Badge';

const CATEGORY_FILTERS = ['All', ...DOCUMENT_CATEGORIES];

export default function HealthRecordsScreen({ route, navigation }) {
  const { documents, refreshAll } = useAppData();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');

  // Upload modal state
  const [uploadVisible, setUploadVisible] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState('Prescription');
  const [docNotes, setDocNotes] = useState('');
  const [pickedFile, setPickedFile] = useState(null);
  const [uploadErrors, setUploadErrors] = useState({});
  const [uploading, setUploading] = useState(false);

  // Preview & delete state
  const [previewDoc, setPreviewDoc] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => {
    if (route?.params?.openUpload) {
      const frame = requestAnimationFrame(() => {
        setUploadVisible(true);
        navigation.setParams({ openUpload: false });
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [route?.params?.openUpload, navigation]);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((doc) => {
      if (categoryFilter !== 'All' && doc.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        (doc.fileName || '').toLowerCase().includes(q) ||
        (doc.notes || '').toLowerCase().includes(q)
      );
    });
  }, [documents, search, categoryFilter]);

  const resetUploadForm = () => {
    setDocTitle('');
    setDocCategory('Prescription');
    setDocNotes('');
    setPickedFile(null);
    setUploadErrors({});
  };

  const handlePickDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/*'],
        copyToCacheDirectory: true,
      });
      if (!result.canceled && result.assets?.[0]) {
        const asset = result.assets[0];
        setPickedFile(asset);
        if (!docTitle.trim()) {
          const base = asset.name ? asset.name.replace(/\.[^/.]+$/, '') : '';
          setDocTitle(base);
        }
        setUploadErrors((prev) => ({ ...prev, file: null }));
      }
    } catch (err) {
      Alert.alert('File Picker Error', err.message || 'Unable to select document.');
    }
  };

  const handlePickPhoto = async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Camera Permission Needed',
          'Allow camera access to scan a prescription or report.'
        );
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        quality: 0.8,
      });
      if (!result.canceled && result.assets?.[0]) {
        const asset = result.assets[0];
        setPickedFile({
          uri: asset.uri,
          name: asset.fileName || `Scan_${Date.now()}.jpg`,
          mimeType: asset.mimeType || 'image/jpeg',
          size: asset.fileSize || null,
        });
        setUploadErrors((prev) => ({ ...prev, file: null }));
      }
    } catch (err) {
      Alert.alert('Camera Error', err.message || 'Unable to capture photo.');
    }
  };

  const handleSaveDocument = async () => {
    setUploading(true);
    try {
      await documentService.addDocument({
        title: docTitle,
        category: docCategory,
        notes: docNotes,
        fileAsset: pickedFile,
      });
      await refreshAll();
      setUploadVisible(false);
      resetUploadForm();
    } catch (err) {
      if (err.validationErrors) {
        setUploadErrors(err.validationErrors);
      } else {
        Alert.alert('Upload Failed', err.message || 'Could not save medical record.');
      }
    } finally {
      setUploading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    await documentService.deleteDocument(deleteTarget.id);
    setDeleteTarget(null);
    if (previewDoc?.id === deleteTarget.id) setPreviewDoc(null);
    await refreshAll();
  };

  const handleShareOrOpenDoc = async (doc) => {
    if (!doc.localUri) {
      Alert.alert(
        'Sample Record Metadata',
        'This sample entry contains report metadata only. Upload a PDF or image from your device to open or share an actual file.'
      );
      return;
    }
    try {
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(doc.localUri, {
          mimeType: doc.mimeType,
          dialogTitle: doc.title,
        });
      } else {
        Alert.alert('Stored Locally', `Saved on device at: ${doc.localUri}`);
      }
    } catch (err) {
      Alert.alert('Open Failed', err.message || 'Unable to open document.');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScreenHeader
        title="Health Records"
        subtitle="Prescriptions, labs & scans"
        rightAction={
          <TouchableOpacity
            onPress={() => setUploadVisible(true)}
            style={styles.uploadHeaderBtn}
            accessibilityRole="button"
          >
            <Plus size={18} color={COLORS.textInverse} />
            <Text style={styles.uploadHeaderText}>Upload</Text>
          </TouchableOpacity>
        }
      />

      <View style={styles.container}>
        <View style={styles.controlsWrap}>
          <View style={styles.storageNotice}>
            <Info size={15} color={COLORS.primary} />
            <Text style={styles.storageNoticeText}>
              Files are stored locally on your device and ready for future cloud sync.
            </Text>
          </View>

          <View style={styles.searchBar}>
            <Search size={18} color={COLORS.textMuted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search records, file names, notes..."
              placeholderTextColor={COLORS.textMuted}
              style={styles.searchInput}
            />
            {search.length > 0 ? (
              <TouchableOpacity onPress={() => setSearch('')}>
                <X size={18} color={COLORS.textMuted} />
              </TouchableOpacity>
            ) : null}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterScroll}
          >
            {CATEGORY_FILTERS.map((cat) => {
              const active = cat === categoryFilter;
              return (
                <TouchableOpacity
                  key={cat}
                  onPress={() => setCategoryFilter(cat)}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                >
                  <Text
                    style={[
                      styles.filterText,
                      active && styles.filterTextActive,
                    ]}
                  >
                    {cat}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        <FlatList
          data={filteredDocs}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <DocumentCard
              document={item}
              onView={() => setPreviewDoc(item)}
              onDelete={() => setDeleteTarget(item)}
            />
          )}
          ListEmptyComponent={
            <EmptyState
              icon={<FileText size={24} color={COLORS.primary} />}
              title={search ? 'No matching records' : 'No medical records yet'}
              message="Upload prescriptions, blood tests, medical certificates, or scan reports."
              actionTitle={!search ? 'Upload Document' : undefined}
              onAction={!search ? () => setUploadVisible(true) : undefined}
            />
          }
        />
      </View>

      {/* Upload Document Modal */}
      <Modal
        visible={uploadVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setUploadVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={TYPOGRAPHY.h2}>Upload Medical Record</Text>
              <TouchableOpacity
                onPress={() => {
                  setUploadVisible(false);
                  resetUploadForm();
                }}
                style={styles.closeBtn}
              >
                <X size={20} color={COLORS.textPrimary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <InputField
                label="Document Title"
                required
                value={docTitle}
                onChangeText={(v) => {
                  setDocTitle(v);
                  if (uploadErrors.title) {
                    setUploadErrors((p) => ({ ...p, title: null }));
                  }
                }}
                placeholder="e.g. HbA1c Blood Test Report"
                error={uploadErrors.title}
              />

              <ChipSelector
                label="Category"
                required
                options={DOCUMENT_CATEGORIES}
                selectedValue={docCategory}
                onSelect={setDocCategory}
              />

              <Text style={styles.fileLabel}>
                Select Document or Scan <Text style={{ color: COLORS.danger }}>*</Text>
              </Text>
              <View style={styles.pickerRow}>
                <Button
                  title="Choose PDF / File"
                  variant="outline"
                  size="sm"
                  icon={<FilePlus2 size={16} color={COLORS.primary} />}
                  onPress={handlePickDocument}
                  style={styles.pickerBtn}
                />
                <Button
                  title="Take Photo"
                  variant="outline"
                  size="sm"
                  icon={<Camera size={16} color={COLORS.primary} />}
                  onPress={handlePickPhoto}
                  style={styles.pickerBtn}
                />
              </View>

              {pickedFile ? (
                <View style={styles.pickedBox}>
                  <FileText size={16} color={COLORS.primary} />
                  <Text style={styles.pickedName} numberOfLines={1}>
                    {pickedFile.name || 'Selected file'}
                  </Text>
                  <TouchableOpacity onPress={() => setPickedFile(null)}>
                    <X size={16} color={COLORS.textMuted} />
                  </TouchableOpacity>
                </View>
              ) : null}

              {uploadErrors.file ? (
                <Text style={styles.errorText}>{uploadErrors.file}</Text>
              ) : null}

              <InputField
                label="Notes (Optional)"
                value={docNotes}
                onChangeText={setDocNotes}
                placeholder="Doctor name, lab notes, or key findings"
                multiline
              />

              <Button
                title="Save Medical Record"
                onPress={handleSaveDocument}
                loading={uploading}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Document Preview Modal */}
      <Modal
        visible={Boolean(previewDoc)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewDoc(null)}
      >
        <View style={styles.previewBackdrop}>
          <View style={styles.previewDialog}>
            <View style={styles.modalHeader}>
              <Badge label={previewDoc?.category || 'Document'} tone="teal" />
              <TouchableOpacity
                onPress={() => setPreviewDoc(null)}
                style={styles.closeBtn}
              >
                <X size={20} color={COLORS.textPrimary} />
              </TouchableOpacity>
            </View>

            <Text style={TYPOGRAPHY.h2}>{previewDoc?.title}</Text>
            <Text style={styles.previewSub}>
              {previewDoc?.fileName} • {formatTimestamp(previewDoc?.uploadedAt)}
            </Text>

            {previewDoc?.localUri &&
            previewDoc?.mimeType?.startsWith('image/') ? (
              <Image
                source={{ uri: previewDoc.localUri }}
                style={styles.previewImage}
                resizeMode="contain"
              />
            ) : (
              <View style={styles.filePlaceholder}>
                <FileText size={40} color={COLORS.primary} />
                <Text style={styles.placeholderText}>
                  {previewDoc?.localUri
                    ? 'Document ready to view in system viewer'
                    : 'Sample document metadata entry'}
                </Text>
              </View>
            )}

            {previewDoc?.notes ? (
              <Text style={styles.previewNotes}>{previewDoc.notes}</Text>
            ) : null}

            <View style={styles.previewActions}>
              <Button
                title={previewDoc?.localUri ? 'Open / Share File' : 'Info'}
                icon={<Share2 size={16} color={COLORS.textInverse} />}
                onPress={() => handleShareOrOpenDoc(previewDoc)}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>

      <ConfirmModal
        visible={Boolean(deleteTarget)}
        title="Delete Medical Record?"
        message={`Remove "${deleteTarget?.title}" from your local health records? This cannot be undone.`}
        confirmLabel="Delete"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  uploadHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    height: 38,
    borderRadius: RADIUS.full,
    gap: 4,
  },
  uploadHeaderText: {
    color: COLORS.textInverse,
    fontSize: 13,
    fontWeight: '600',
  },
  controlsWrap: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },
  storageNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.md,
    marginBottom: SPACING.md,
  },
  storageNoticeText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.primaryDark,
    fontWeight: '500',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    minHeight: 46,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  filterScroll: {
    paddingVertical: SPACING.md,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
  },
  filterChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  filterText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  filterTextActive: {
    color: COLORS.textInverse,
  },
  listContent: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.xxxl,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(22, 42, 53, 0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.xl,
    maxHeight: '90%',
    ...SHADOWS.elevated,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.lg,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileLabel: {
    ...TYPOGRAPHY.label,
    marginBottom: 8,
  },
  pickerRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: SPACING.md,
  },
  pickerBtn: {
    flex: 1,
  },
  pickedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primarySoft,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: 8,
    marginBottom: SPACING.md,
  },
  pickedName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.primary,
  },
  errorText: {
    fontSize: 12,
    color: COLORS.danger,
    fontWeight: '500',
    marginBottom: SPACING.md,
  },
  previewBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(22, 42, 53, 0.55)',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  previewDialog: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    maxHeight: '85%',
    ...SHADOWS.elevated,
  },
  previewSub: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 4,
    marginBottom: SPACING.md,
  },
  previewImage: {
    width: '100%',
    height: 260,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.background,
    marginBottom: SPACING.md,
  },
  filePlaceholder: {
    height: 150,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.lg,
    marginBottom: SPACING.md,
    gap: 8,
  },
  placeholderText: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  previewNotes: {
    ...TYPOGRAPHY.body,
    marginBottom: SPACING.lg,
  },
  previewActions: {
    flexDirection: 'row',
    gap: 10,
  },
});
