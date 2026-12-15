import * as Crypto from 'expo-crypto';

import { bytesOf, uploadDocument, type PickedFile } from './files';
import { isSignedPdf } from './signedPdf';
import { supabase } from './supabase';

// The database refuses a signature when the last authenticator code is more than ten minutes old.
// The app asks a little earlier, so nobody is refused while typing.
const CODE_GOOD_FOR_MS = 8 * 60_000;

/** The signer's authenticator app, and whether a code typed earlier still counts. */
export async function signerCheck(): Promise<{ factorId: string | null; fresh: boolean }> {
  const [{ data: factors, error }, { data: level }] = await Promise.all([
    supabase.auth.mfa.listFactors(),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);
  if (error) throw error;
  const typedAt = Math.max(
    0,
    ...(level?.currentAuthenticationMethods ?? []).map((m) => (typeof m === 'object' && m.method === 'totp' ? m.timestamp * 1000 : 0)),
  );
  return {
    factorId: factors.totp.find((f) => f.status === 'verified')?.id ?? null,
    fresh: Date.now() - typedAt < CODE_GOOD_FOR_MS,
  };
}

/** Files the PDF the doctor signed with the practice's accredited provider, and ties it to the document. */
export async function attachSignedPdf(options: {
  kind: 'sick_note' | 'prescription'; id: string; patientId: string; userId: string; title: string; file: PickedFile;
}) {
  const bytes = new Uint8Array(await bytesOf(options.file.uri));
  if (!isSignedPdf(bytes)) {
    throw new Error('This PDF has no digital signature in it. Choose the signed copy you saved from your signature provider.');
  }
  const digest = new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes));
  const sha256 = Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
  // Kept on hold, so the patient never sees it unless the last step works.
  const documentId = await uploadDocument({
    file: options.file, by: 'practice', userId: options.userId, patientId: options.patientId,
    category: options.kind, title: options.title, clinicianHold: true,
  });
  const { error } = await supabase.rpc('attach_signed_pdf', {
    p_kind: options.kind, p_id: options.id, p_document: documentId, p_sha256: sha256,
  });
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
}
