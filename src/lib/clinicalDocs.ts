import { Platform } from 'react-native';
import * as Print from 'expo-print';
import { Directory, File, Paths } from 'expo-file-system';

import { openLocalFile } from './files';

export * from './clinicalHtml';

/** Opens the print dialog directly. It says nothing about whether the page was printed. */
export async function printDocument(html: string) {
  try {
    await Print.printAsync({ html });
  } catch (e) {
    // iOS reports closing the dialog as an error.
    if (Platform.OS !== 'ios') throw e;
  }
}

/** Makes a PDF on the phone (nothing leaves it) and opens it to view, save or share. */
export async function openAsPdf(html: string, title: string) {
  if (Platform.OS === 'web') {
    await Print.printAsync({ html });
    return;
  }
  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });
  // Keep it with the other viewed files, which are cleared at the next start and at sign-out.
  const folder = new Directory(Paths.cache, 'nns-view');
  if (!folder.exists) folder.create({ intermediates: true });
  const file = new File(uri);
  file.moveSync(folder);
  await openLocalFile(file.uri, 'application/pdf', title);
}
