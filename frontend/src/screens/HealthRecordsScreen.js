import { useGuideHighlight } from '../hooks/useGuidedSections';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import {
  ArrowUpDown,
  Building2,
  Camera,
  FilePlus2,
  FileText,
  Info,
  Plus,
  Share2,
  Stethoscope,
  X,
} from 'lucide-react-native';
import { isVisualDepthEnabled } from '../constants/featureFlags';
import { DEMO_RECORD_PRESET } from '../constants/demoData';
import { DOCUMENT_CATEGORIES, ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { documentService } from '../services/documentService';
import { formatTimestamp } from '../utils/dateUtils';
import { useRegisterOverlayBlocker } from '../utils/launcherVisibility';
import AppHeader from '../components/common/AppHeader';
import SearchBar from '../components/common/SearchBar';
import DocumentCard from '../components/records/DocumentCard';
import EmptyState from '../components/common/EmptyState';
import CustomInput from '../components/common/CustomInput';
import ChipSelector from '../components/common/ChipSelector';
import PrimaryButton from '../components/common/PrimaryButton';
import SecondaryButton from '../components/common/SecondaryButton';
import ConfirmationDialog from '../components/common/ConfirmationDialog';
import StatusBadge from '../components/common/StatusBadge';

const CATEGORY_FILTERS = ['All', ...DOCUMENT_CATEGORIES];

export default function HealthRecordsScreen({ route, navigation }) {
  const { COLORS, LAYER_STYLES, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const highlight = useGuideHighlight('HealthRecords');
  const { documents, refreshAll } = useAppData();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [sortOrder, setSortOrder] = useState('newest'); // 'newest' | 'oldest'

  // Upload modal state
  const [uploadVisible, setUploadVisible] = useState(false);
  const [docTitle, setDocTitle] = useState(DEMO_RECORD_PRESET.title);
  const [docCategory, setDocCategory] = useState(DEMO_RECORD_PRESET.category);
  const [doctorName, setDoctorName] = useState(DEMO_RECORD_PRESET.doctorName);
  const [hospitalName, setHospitalName] = useState(DEMO_RECORD_PRESET.hospitalName);
  const [docNotes, setDocNotes] = useState(DEMO_RECORD_PRESET.notes);
  const [pickedFile, setPickedFile] = useState(null);
  const [uploadErrors, setUploadErrors] = useState({});
  const [uploading, setUploading] = useState(false);

  // Preview & delete state
  const [previewDoc, setPreviewDoc] = useState(null);
  const requestedId = route?.params?.previewId;
  useEffect(()=>{
    if (!requestedId) return;
    const frame = requestAnimationFrame(()=>{
      const row = documents.find(item=>item.id===requestedId);
      if (row) setPreviewDoc(row);
      navigation.setParams({previewId:undefined});
    });
    return ()=>cancelAnimationFrame(frame);
  },[navigation,requestedId,documents]);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const depthEnabled = isVisualDepthEnabled();

  useRegisterOverlayBlocker(uploadVisible || Boolean(previewDoc), 'records_modal');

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
    const list = documents.filter((doc) => {
      if (categoryFilter !== 'All' && doc.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        (doc.fileName || '').toLowerCase().includes(q) ||
        (doc.doctorName || '').toLowerCase().includes(q) ||
        (doc.hospitalName || '').toLowerCase().includes(q) ||
        (doc.notes || '').toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      const da = new Date(a.uploadedAt).getTime();
      const db = new Date(b.uploadedAt).getTime();
      return sortOrder === 'newest' ? db - da : da - db;
    });
  }, [documents, search, categoryFilter, sortOrder]);

  const resetUploadForm = () => {
    setDocTitle(DEMO_RECORD_PRESET.title);
    setDocCategory(DEMO_RECORD_PRESET.category);
    setDoctorName(DEMO_RECORD_PRESET.doctorName);
    setHospitalName(DEMO_RECORD_PRESET.hospitalName);
    setDocNotes(DEMO_RECORD_PRESET.notes);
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
        doctorName,
        hospitalName,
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
        'Demonstration Record',
        'This sample item contains demonstration metadata only. Upload a real PDF or image from your device to open or share it.'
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
      <AppHeader
        surface="records"
        title="Health Records"
        subtitle={`${documents.length} medical document${documents.length === 1 ? '' : 's'}`}
        rightAction={
          <TouchableOpacity
            onPress={() => setUploadVisible(true)}
            style={[styles.uploadHeaderBtn, depthEnabled && LAYER_STYLES.btnSoftMint, { backgroundColor: COLORS.primaryLight, minHeight: 44 }, highlight(0, true)]}
            accessibilityRole="button"
          >
            <Plus size={ICON_SIZES.sm + 1} color={COLORS.primary} />
            <Text style={[styles.uploadHeaderText, { color: COLORS.primary }]}>Upload</Text>
          </TouchableOpacity>
        }
      />

      <View style={styles.container}>
        <View style={styles.controlsWrap}>
          <View style={styles.storageNotice}>
            <Info size={15} color={COLORS.primary} />
            <Text style={styles.storageNoticeText}>
              Stored on this device. Samples are marked Demo.
            </Text>
            <TouchableOpacity
              onPress={() => navigation.navigate('RecoveryAtHome')}
              accessibilityRole="button"
              accessibilityLabel="Open Recovery at Home checklist"
              style={{
                backgroundColor: COLORS.primaryLight,
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: RADIUS.full,
              }}
            >
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: COLORS.primary }}>
                Recovery Plan
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.searchSortRow}>
            <SearchBar
              value={search}
              onChangeText={setSearch}
              placeholder="Search title, doctor, hospital..."
              style={{ flex: 1 }}
            />
            <TouchableOpacity
              onPress={() =>
                setSortOrder((prev) => (prev === 'newest' ? 'oldest' : 'newest'))
              }
              style={[styles.sortBtn, depthEnabled && LAYER_STYLES.cardSubtle]}
              accessibilityRole="button"
              accessibilityLabel={`Sort by date: ${sortOrder}`}
            >
              <ArrowUpDown size={15} color={COLORS.primary} />
              <Text style={styles.sortText}>
                {sortOrder === 'newest' ? 'Newest' : 'Oldest'}
              </Text>
            </TouchableOpacity>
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
                  style={[
                    styles.filterChip,
                    depthEnabled && LAYER_STYLES.cardSubtle,
                    active && styles.filterChipActive,
                    active && depthEnabled && LAYER_STYLES.btnPrimary,
                  ]}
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
              icon={<FileText size={ICON_SIZES.lg} color={COLORS.primary} />}
              title={search ? 'No matching documents' : 'No medical documents yet'}
              message="Upload prescriptions, blood tests, scan reports, or medical certificates."
              actionTitle={!search ? 'Upload Document' : undefined}
              onAction={!search ? () => setUploadVisible(true) : undefined}
            />
          }
        />
      </View>

      {/* Upload Document Bottom Sheet */}
      <Modal
        visible={uploadVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setUploadVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.modalHeader}>
              <Text style={TYPOGRAPHY.h2}>Upload Medical Record</Text>
              <TouchableOpacity
                onPress={() => {
                  setUploadVisible(false);
                  resetUploadForm();
                }}
                style={styles.closeBtn}
              >
                <X size={ICON_SIZES.md} color={COLORS.textPrimary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <CustomInput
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
                Choose File or Photo <Text style={{ color: COLORS.danger }}>*</Text>
              </Text>
              <View style={styles.pickerRow}>
                <SecondaryButton
                  title="PDF / Document"
                  size="sm"
                  icon={<FilePlus2 size={16} color={COLORS.primary} />}
                  onPress={handlePickDocument}
                  style={styles.pickerBtn}
                />
                <SecondaryButton
                  title="Camera Scan"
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

              <CustomInput
                label="Doctor Name (Optional)"
                value={doctorName}
                onChangeText={setDoctorName}
                placeholder="e.g. Dr. Helena Carter"
              />

              <CustomInput
                label="Hospital / Lab (Optional)"
                value={hospitalName}
                onChangeText={setHospitalName}
                placeholder="e.g. St. Jude Medical Center"
              />

              <CustomInput
                label="Notes (Optional)"
                value={docNotes}
                onChangeText={setDocNotes}
                placeholder="Summary or reference notes"
                multiline
              />

              <PrimaryButton
                title="Save Medical Record"
                onPress={handleSaveDocument}
                loading={uploading}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Document Preview & Details Modal */}
      <Modal
        visible={Boolean(previewDoc)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewDoc(null)}
      >
        <View style={styles.previewBackdrop}>
          <View style={styles.previewDialog}>
            <View style={styles.modalHeader}>
              <StatusBadge label={previewDoc?.category || 'Document'} tone="sage" />
              <TouchableOpacity
                onPress={() => setPreviewDoc(null)}
                style={styles.closeBtn}
              >
                <X size={ICON_SIZES.md} color={COLORS.textPrimary} />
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
                <FileText size={38} color={COLORS.primary} />
                <Text style={styles.placeholderText}>
                  {previewDoc?.localUri
                    ? 'Document ready to preview in your device viewer'
                    : 'Demonstration record metadata preview'}
                </Text>
              </View>
            )}

            {previewDoc?.doctorName || previewDoc?.hospitalName ? (
              <View style={styles.previewClinicalBox}>
                {previewDoc?.doctorName ? (
                  <View style={styles.previewClinicalRow}>
                    <Stethoscope size={14} color={COLORS.primary} />
                    <Text style={styles.previewClinicalText}>
                      {previewDoc.doctorName}
                    </Text>
                  </View>
                ) : null}
                {previewDoc?.hospitalName ? (
                  <View style={styles.previewClinicalRow}>
                    <Building2 size={14} color={COLORS.textMuted} />
                    <Text style={styles.previewClinicalText}>
                      {previewDoc.hospitalName}
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : null}

            {previewDoc?.notes ? (
              <Text style={styles.previewNotes}>{previewDoc.notes}</Text>
            ) : null}

            <PrimaryButton
              title={previewDoc?.localUri ? 'Open / Share File' : 'Demo Info'}
              icon={<Share2 size={16} color={COLORS.textInverse} />}
              onPress={() => handleShareOrOpenDoc(previewDoc)}
            />
          </View>
        </View>
      </Modal>

      <ConfirmationDialog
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

const useStyles = createThemedStyles(({ COLORS, SHADOWS, TYPOGRAPHY }) => StyleSheet.create({
  safeArea: {
    flex: 1,
    width: '100%',
    alignSelf: 'center',
    maxWidth: 820,
    backgroundColor: COLORS.background,
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  uploadHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primaryFill,
    paddingHorizontal: 14,
    height: 40,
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
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.md,
    marginBottom: SPACING.md,
  },
  storageNoticeText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.secondaryDark,
    fontWeight: '500',
  },
  searchSortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sortBtn: {
    height: 48,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  sortText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  filterScroll: {
    paddingVertical: SPACING.md,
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
    backgroundColor: COLORS.primaryFill,
    borderColor: COLORS.primary,
  },
  filterText: {
    fontSize: 12,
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
    backgroundColor: COLORS.overlayNavy,
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.xl,
    paddingTop: SPACING.md,
    maxHeight: '92%',
    ...SHADOWS.elevated,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    alignSelf: 'center',
    marginBottom: SPACING.md,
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
    backgroundColor: COLORS.primaryLight,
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
    backgroundColor: COLORS.overlayNavyStrong,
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
    height: 240,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.background,
    marginBottom: SPACING.md,
  },
  filePlaceholder: {
    height: 140,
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
  previewClinicalBox: {
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: 6,
    marginBottom: SPACING.md,
  },
  previewClinicalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  previewClinicalText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  previewNotes: {
    ...TYPOGRAPHY.body,
    marginBottom: SPACING.lg,
  },
}));
