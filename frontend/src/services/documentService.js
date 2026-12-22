import { Directory, File, Paths } from 'expo-file-system';
import { API_ENDPOINTS, apiRequest, getAuthToken, isRemoteEnabled } from './apiClient';
import { createEntityId, STORAGE_KEYS, storageService } from './storageService';
import { notificationService } from './notificationService';

const RECORDS_DIR_NAME = 'mediconnect_records';

function ensureRecordsDirectory() {
  try {
    const dir = new Directory(Paths.document, RECORDS_DIR_NAME);
    if (!dir.exists) {
      dir.create({ intermediates: true });
    }
    return dir;
  } catch (error) {
    console.warn('Could not initialize local records directory:', error);
    return null;
  }
}

function sanitizeFileName(name) {
  return String(name || 'document')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 80);
}

export const documentService = {
  async getDocuments() {
    if (isRemoteEnabled() && getAuthToken()) {
      const res = await apiRequest(API_ENDPOINTS.DOCUMENTS);
      return Array.isArray(res) ? res : res?.documents || [];
    }
    const list = await storageService.getItem(STORAGE_KEYS.DOCUMENTS, []);
    return Array.isArray(list)
      ? [...list].sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt))
      : [];
  },

  async addDocument({ title, category, notes = '', doctorName = '', hospitalName = '', fileAsset }) {
    if (!title || title.trim().length < 2) {
      const err = new Error('Document title is required.');
      err.validationErrors = { title: 'Enter a document title (at least 2 characters).' };
      throw err;
    }

    if (!fileAsset || !fileAsset.uri) {
      const err = new Error('Please choose a file or photo to upload.');
      err.validationErrors = { file: 'Please select a file or photo.' };
      throw err;
    }

    let storedUri = fileAsset.uri;
    const originalName = fileAsset.name || `record_${Date.now()}`;

    try {
      const dir = ensureRecordsDirectory();
      if (dir) {
        const destName = `${Date.now()}_${sanitizeFileName(originalName)}`;
        const sourceFile = new File(fileAsset.uri);
        const destFile = new File(dir, destName);
        sourceFile.copy(destFile);
        storedUri = destFile.uri;
      }
    } catch (copyError) {
      // Fallback to picked URI if platform URI cannot be copied directly
      console.warn('Using picked URI directly because local copy failed:', copyError);
    }

    if (isRemoteEnabled() && getAuthToken()) {
      const res = await apiRequest(API_ENDPOINTS.DOCUMENTS, {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          category: category || 'Other Documents',
          notes: notes.trim(),
          hospitalOrDoctor: [doctorName.trim(), hospitalName.trim()].filter(Boolean).join(' • '),
          fileName: originalName,
          mimeType: fileAsset.mimeType || 'application/octet-stream',
          sizeBytes: Number(fileAsset.size || 0),
          fileUri: storedUri,
        }),
      });
      return res?.document || res;
    }

    const doc = {
      id: createEntityId('doc'),
      title: title.trim(),
      category: category || 'Other',
      notes: notes.trim(),
      doctorName: doctorName.trim(),
      hospitalName: hospitalName.trim(),
      fileName: originalName,
      mimeType: fileAsset.mimeType || 'application/octet-stream',
      fileSize: fileAsset.size || null,
      localUri: storedUri,
      isSample: false,
      syncStatus: 'LOCAL_ONLY', // Ready for Spring Boot upload sync later
      uploadedAt: new Date().toISOString(),
    };

    const existing = await this.getDocuments();
    const updated = [doc, ...existing];
    await storageService.setItem(STORAGE_KEYS.DOCUMENTS, updated);

    await notificationService.addNotification({
      type: 'HEALTH_RECORD',
      title: `Record Added: ${doc.title}`,
      body: `${doc.category} saved locally on your device.`,
      relatedId: doc.id,
    });

    return doc;
  },

  async deleteDocument(id) {
    if (isRemoteEnabled() && getAuthToken()) {
      await apiRequest(API_ENDPOINTS.DOCUMENT_DETAIL(id), { method: 'DELETE' });
      return this.getDocuments();
    }
    const existing = await this.getDocuments();
    const target = existing.find((d) => d.id === id);
    if (!target) return existing;

    if (target.localUri && !target.isSample) {
      try {
        const f = new File(target.localUri);
        if (f.exists) {
          f.delete();
        }
      } catch (err) {
        console.warn('Failed to remove local document file:', err);
      }
    }

    const updated = existing.filter((d) => d.id !== id);
    await storageService.setItem(STORAGE_KEYS.DOCUMENTS, updated);
    return updated;
  },
};
