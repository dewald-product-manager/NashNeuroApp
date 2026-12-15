import { useState } from 'react';

import { Checkbox, TextField } from '@/components/inputs';
import { PASSWORD_HELP } from '@/lib/accountRules';

/** A new password, which the person can show to check their typing instead of typing it twice. */
export function PasswordField({ label, value, onChangeText, error }: {
  label: string; value: string; onChangeText: (v: string) => void; error?: string;
}) {
  const [shown, setShown] = useState(false);
  return (
    <>
      <TextField
        id="new-password"
        label={label}
        help={PASSWORD_HELP}
        value={value}
        onChangeText={onChangeText}
        error={error}
        secureTextEntry={!shown}
        autoComplete="new-password"
        autoCapitalize="none"
      />
      <Checkbox label="Show the password" checked={shown} onChange={setShown} />
    </>
  );
}
