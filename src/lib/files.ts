import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import { Directory, File, Paths } from 'expo-file-system';

import { backend } from './backend';

export const MAX_BYTES = 20 * 1024 * 1024;
// The server enforces the same list (storage.buckets).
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
  return checked(result.assets.map((a) => ({ uri: a.uri, name: a.name, mimeType: a.mimeType ?? 'application/octet-stream', size: a.size ?? 0 })));
}

/** On iPhone and iPad the file picker shows the Files app only, so pictures in Photos need a button of their own. */
export const photosApart = Platform.OS === 'ios';

export async function pickPhotos(): Promise<{ files: PickedFile[]; problem?: string }> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 8 });
  if (result.canceled) return { files: [] };
  return checked(result.assets.map((a, i) => {
    const ending = a.uri.split('.').pop()?.toLowerCase() ?? '';
    return {
      uri: a.uri, name: a.fileName ?? `Photo ${i + 1}.${ending || 'jpg'}`,
      mimeType: a.mimeType ?? (ending === 'jpg' ? 'image/jpeg' : `image/${ending}`), size: a.fileSize ?? new File(a.uri).size,
    };
  }));
}

function checked(files: PickedFile[]): { files: PickedFile[]; problem?: string } {
  for (const { name, mimeType, size } of files) {
    if (!ALLOWED.includes(mimeType)) return { files: [], problem: `${name} is not a PDF or a photo. Send PDFs and photos only.` };
    if (size > MAX_BYTES) return { files: [], problem: `${name} is larger than 20 MB. Send a smaller copy, or a photo of each page.` };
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
  const { error: uploadError } = await backend.files.upload(path, await bytesOf(file.uri), file.mimeType);
  if (uploadError) {
    throw new Error(uploadError.code === 'bad_file' || uploadError.code === 'too_large'
      ? uploadError.message
      : uploadError.code === 'too_slow'
      ? 'This took too long. Try again on Wi-Fi, or send a smaller copy.'
      : 'The file could not be sent. Check your connection and try again.');
  }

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
  const { data, error } = await backend.from('documents').insert(row).select('id').single();
  if (error || !data) throw new Error('The file was sent but could not be filed. Please tell the practice.');
  return (data as { id: string }).id;
}

let shown = false;
/** Whether a document, the share sheet or the print panel was opened since the start: iOS does not say when it closes. */
export const documentMayBeOpen = () => shown;
export const documentOpens = () => {
  shown = true;
};

const viewFolder = () => new Directory(Paths.cache, 'nns-view');

/**
 * Opens a stored file. There is no link to it that anyone else could use: the server
 * sends it only to whoever may see it. On a phone the file is kept in the app's private
 * cache only while it is open, and the cache is cleared at the next start and at sign-out.
 * `first` is what must happen before the file is fetched, such as noting who looked.
 */
export async function openStoredFile(path: string, mimeType: string, title: string, first?: () => Promise<unknown>) {
  const unavailable = () => new Error('This file cannot be opened right now.');
  if (Platform.OS === 'web') {
    // The tab first: browsers refuse one that opens long after the click.
    const tab = window.open('', '_blank');
    if (!tab) throw new Error('The browser blocked the new tab. Allow pop-ups for this page, then try again.');
    // A new tab starts with a copy of this tab's storage. The sign-in in it must not outlive this tab.
    try {
      tab.sessionStorage.clear();
    } catch {
      // No storage, so nothing was copied.
    }
    tab.opener = null;
    try {
      await first?.();
    } catch (error) {
      tab.close();
      throw error;
    }
    const { url, headers } = backend.files.source(path);
    const file = await fetch(url, { headers }).then((answer) => (answer.ok ? answer.blob() : null)).catch(() => null);
    if (!file) {
      tab.close();
      throw unavailable();
    }
    const local = URL.createObjectURL(file);
    tab.location.href = local;
    setTimeout(() => URL.revokeObjectURL(local), 60_000);
    return;
  }
  await first?.();
  const { url, headers } = backend.files.source(path);
  const folder = viewFolder();
  if (!folder.exists) folder.create({ intermediates: true });
  const name = path.split('/').pop() ?? 'document';
  const target = await File.downloadFileAsync(url, new File(folder, name), { headers, idempotent: true }).catch(() => {
    throw unavailable();
  });
  documentOpens();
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
  documentOpens();
  try {
    await file.preview({ mimeType, title });
  } catch {
    await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: title });
  }
}

/** Removes every copy of a patient file from the phone: opened ones, and the pickers' copies of sent ones. */
export function clearViewedFiles() {
  if (Platform.OS === 'web') return;
  for (const name of ['nns-view', 'DocumentPicker', 'ImagePicker', 'Print']) {
    try {
      const folder = new Directory(Paths.cache, name);
      if (folder.exists) folder.delete();
    } catch {
      // Nothing to clear.
    }
  }
}
