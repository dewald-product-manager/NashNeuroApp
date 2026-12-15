const has = (bytes: Uint8Array, text: string) => {
  const want = Array.from(text, (c) => c.charCodeAt(0));
  for (let at = bytes.indexOf(want[0]!); at !== -1; at = bytes.indexOf(want[0]!, at + 1)) {
    if (want.every((b, i) => bytes[at + i] === b)) return true;
  }
  return false;
};

/**
 * Whether a file is a PDF with a digital signature in it. Catches the unsigned copy picked by
 * mistake; whether the certificate is genuine is for the reader's PDF program to say.
 */
export const isSignedPdf = (bytes: Uint8Array) => has(bytes.subarray(0, 1024), '%PDF-') && has(bytes, '/ByteRange') && has(bytes, '/Contents');
