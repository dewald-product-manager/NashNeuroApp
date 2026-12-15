import { Platform } from 'react-native';
import * as Print from 'expo-print';
import { Directory, File, Paths } from 'expo-file-system';

import { documentOpens, openLocalFile } from './files';

export * from './clinicalHtml';

// A4 with a margin on every page. iOS would take US Letter, and start a second page at the paper's edge; there the
// margin of the page itself goes, or it would count twice. Android and browsers use the one in the page.
const PAGE = { width: 595, height: 842, margins: { top: 36, right: 36, bottom: 36, left: 36 } };
const forPaper = (html: string) => (Platform.OS === 'ios' ? html.replace('</head>', '<style>body { margin: 0 }</style></head>') : html);

/** Opens the print dialog directly. It says nothing about whether the page was printed. */
export async function printDocument(html: string) {
  try {
    documentOpens();
    await Print.printAsync(Platform.OS === 'ios' ? { html: forPaper(html), ...PAGE } : { html });
  } catch (e) {
    // iOS reports closing the dialog as an error.
    if ((e as { code?: string }).code !== 'ERR_PRINT_INCOMPLETE') throw e;
  }
}

/** Makes a PDF on the phone (nothing leaves it) and opens it to view, save or share. */
export async function openAsPdf(html: string, title: string) {
  if (Platform.OS === 'web') {
    await Print.printAsync({ html });
    return;
  }
  const { uri } = await Print.printToFileAsync({ html: forPaper(html), ...PAGE });
  // Keep it with the other viewed files, which are cleared at the next start and at sign-out.
  const folder = new Directory(Paths.cache, 'nns-view');
  if (!folder.exists) folder.create({ intermediates: true });
  const file = new File(uri);
  file.moveSync(folder);
  await openLocalFile(file.uri, 'application/pdf', title);
}
