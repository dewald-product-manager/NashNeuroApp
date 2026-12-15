import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { Directory, File, Paths } from 'expo-file-system';

import { supabase } from './supabase';

export const BUCKET = 'patient-files';
export const MAX_BYTES = 20 * 1024 * 1024;
// The same list the storage bucket enforces on the server.
const ALLOWED = [
  'application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/heif',
  'image/webp', 'image/tiff', 'application/dicom',
];

export type PickedFile = { uri: string; name: string; mimeType: string; size: number };

export type DocumentCategory =
  | 'report' | 'letter' | 'result' | 'imaging' | 'referral' | 'id_document'
  | 'medical_aid_card' | 'invoice' | 'education' | 'sick_note' | 'prescription' | 'other';

export const CATEGORY_LABELS: Record<DocumentCategory, string> = {
  imaging: 'Scan or X-ray',
  report: 'Report',
  referral: 'Referral letter',
  result: 'Test result',
  letter: 'Letter',
  id_document: 'ID document',
  medical_aid_card: 'Medical aid card',
  invoice: 'Invoice or statement',
  education: 'Information leaflet',
  sick_note: 'Signed sick note',
  prescription: 'Signed prescription',
  other: 'Something else',
};

/** Opens the system file picker for PDFs and photos. Problems are returned as words, not thrown. */
export async function pickFiles(multiple = true): Promise<{ files: PickedFile[]; problem?: string }> {
  const result = await DocumentPicker.getDocumentAsync({ type: ALLOWED, multiple, copyToCacheDirectory: true });
  if (result.canceled) return { files: [] };
  const files: PickedFile[] = [];
  for (const asset of result.assets) {
    const mimeType = asset.mimeType ?? 'application/octet-stream';
    if (!ALLOWED.includes(mimeType)) {
      return { files: [], problem: `${asset.name} is not a PDF or a photo. Send PDFs and photos only.` };
    }
    if ((asset.size ?? 0) > MAX_BYTES) {
      return { files: [], problem: `${asset.name} is larger than 20 MB. Send a smaller copy, or a photo of each page.` };
    }
    files.push({ uri: asset.uri, name: asset.name, mimeType, size: asset.size ?? 0 });
  }
  return { files };
}

const extension = (file: PickedFile) => {
  const fromName = file.name.match(/\.([A-Za-z0-9]{1,5})$/)?.[1];
  return (fromName ?? file.mimeType.split('/')[1] ?? 'bin').toLowerCase();
};

// Not a secret: storage paths are protected by row-level security, this only keeps names unique.
const uniqueName = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export async function bytesOf(uri: string): Promise<ArrayBuffer> {
  if (Platform.OS === 'web') return (await fetch(uri)).arrayBuffer();
  return new File(uri).arrayBuffer();
}

/**
 * Uploads one file and records it in the patient's documents. A patient's
 * upload goes into their own folder and waits in quarantine until the
 * practice releases it; a practice upload goes into the patient's folder.
 */
export async function uploadDocument(options: {
  file: PickedFile;
  by: 'patient' | 'practice';
  userId: string;
  patientId: string | null;
  category: DocumentCategory;
  title?: string;
  clinicianHold?: boolean;
}): Promise<string> {
  const { file, by, userId, patientId, category } = options;
  const folder = by === 'patient' ? `uploads/${userId}` : `practice/${patientId}`;
  const path = `${folder}/${uniqueName()}.${extension(file)}`;
  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(path, await bytesOf(file.uri), { contentType: file.mimeType, upsert: false });
  if (uploadError) throw new Error('The file could not be sent. Check your connection and try again.');

  const row = {
    patient_id: patientId,
    direction: by === 'patient' ? 'from_patient' : 'to_patient',
    category,
    title: (options.title ?? file.name).slice(0, 200),
    storage_path: path,
    mime_type: file.mimeType,
    size_bytes: Math.max(file.size, 1),
    ...(by === 'practice' ? { status: 'available', clinician_hold: options.clinicianHold ?? false } : {}),
  };
  const { data, error } = await supabase.from('documents').insert(row).select('id').single();
  if (error || !data) throw new Error('The file was sent but could not be filed. Please tell the practice.');
  return (data as { id: string }).id;
}

const viewFolder = () => new Directory(Paths.cache, 'nns-view');

/**
 * Opens a stored file with a link that works for one minute. On a phone the
 * file is kept in the app's private cache only while it is open, and the cache
 * is cleared at the next start and at sign-out.
 */
export async function openStoredFile(path: string, mimeType: string, title: string) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60);
  if (error || !data) throw new Error('This file cannot be opened right now.');
  if (Platform.OS === 'web') {
    window.open(data.signedUrl, '_blank', 'noopener');
    return;
  }
  const folder = viewFolder();
  if (!folder.exists) folder.create({ intermediates: true });
  const name = path.split('/').pop() ?? 'document';
  const target = await File.downloadFileAsync(data.signedUrl, new File(folder, name), { idempotent: true });
  try {
    await target.preview({ mimeType, title });
  } catch {
    await Sharing.shareAsync(target.uri, { mimeType, dialogTitle: title });
  }
}

/** Opens a file the app made itself (a PDF of a sick note, say) in the system viewer. */
export async function openLocalFile(uri: string, mimeType: string, title: string) {
  if (Platform.OS === 'web') return;
  const file = new File(uri);
  try {
    await file.preview({ mimeType, title });
  } catch {
    await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: title });
  }
}

/** Removes every downloaded copy of a patient file from the phone. */
export function clearViewedFiles() {
  if (Platform.OS === 'web') return;
  try {
    const folder = viewFolder();
    if (folder.exists) folder.delete();
  } catch {
    // Nothing to clear.
  }
}
