import { useState, type ReactNode } from 'react';

import { TextField } from '@/components/inputs';
import { errorText, useLoad } from '@/lib/data';
import { deviceProblem } from '@/lib/deviceAuth';
import { signerCheck } from '@/lib/signing';
import { supabase } from '@/lib/supabase';

/**
 * Makes sure the doctor is here, now, before something is signed: a code from their own
 * authenticator app, or (just after one, or while the second step is switched off) the
 * tablet's fingerprint, face or PIN. The database checks the code's time again by itself.
 */
export function useSigner(): { field: ReactNode; confirm: (reason: string) => Promise<string | null> } {
  const { data } = useLoad(signerCheck);
  const [expired, setExpired] = useState(false);
  const [code, setCode] = useState('');
  const asking = expired || (data ? data.factorId !== null && !data.fresh : false);

  /** null when confirmed, otherwise what to put right. */
  async function confirm(reason: string): Promise<string | null> {
    try {
      const now = await signerCheck();
      if (!now.factorId || now.fresh) return await deviceProblem(reason);
      setExpired(true);
      if (!/^\d{6}$/.test(code.trim())) return 'Type the 6-digit code from your authenticator app to sign.';
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: now.factorId, code: code.trim() });
      setCode('');
      if (error) return 'That code did not work. Codes change every 30 seconds: use the newest one.';
      setExpired(false);
      return null;
    } catch (e) {
      return errorText(e);
    }
  }

  return {
    confirm,
    field: asking ? (
      <TextField
        id="signer-code"
        label="Code from your authenticator app"
        help="Your signature needs a new code, so nobody else can sign with this device."
        value={code}
        onChangeText={setCode}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        maxLength={6}
      />
    ) : null,
  };
}
