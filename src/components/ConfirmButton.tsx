import { useState, type ReactNode } from 'react';

import { Button } from '@/components/Button';
import { Body, Card } from '@/components/ui';

type Props = {
  label: string;
  /** What will happen, naming the person or thing. */
  question: string;
  confirmLabel: string;
  onConfirm: () => void | Promise<void>;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  /** Anything the person must check or fill in before confirming. */
  children?: ReactNode;
  confirmDisabled?: boolean;
};

/** A button for something that is hard to undo: the first tap asks, the second does it. */
export function ConfirmButton({ label, question, confirmLabel, onConfirm, variant = 'secondary', disabled, children, confirmDisabled }: Props) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!asking) return <Button label={label} variant={variant} disabled={disabled} onPress={() => setAsking(true)} />;

  async function confirm() {
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
      setAsking(false);
    }
  }

  return (
    <Card tone="highlight">
      <Body>{question}</Body>
      {children}
      <Button label={confirmLabel} variant={variant === 'danger' ? 'danger' : 'primary'} onPress={confirm} busy={busy} disabled={confirmDisabled} />
      <Button label="Not now" variant="secondary" onPress={() => setAsking(false)} disabled={busy} />
    </Card>
  );
}
