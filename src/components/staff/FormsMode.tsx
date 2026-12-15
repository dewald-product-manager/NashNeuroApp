import { useState } from 'react';

import { Button } from '@/components/Button';
import { ConfirmButton } from '@/components/ConfirmButton';
import { Checkbox, TextField } from '@/components/inputs';
import { Body, Card, Heading, Label, Loaded, Notice } from '@/components/ui';
import { latestTemplates } from '@/forms/engine';
import type { FormTemplate } from '@/forms/types';
import { backend } from '@/lib/backend';
import { errorText, must, useLoad } from '@/lib/data';
import { formatDateTime } from '@/lib/format';

type Device = { id: string; name: string; seen_at: string; created_at: string; profiles: { full_name: string | null } | null };

async function load() {
  const [templates, devices] = await Promise.all([
    must(backend.from('form_templates').select('id, slug, version, kind, title').eq('active', true)),
    must(backend.from('forms_devices').select('id, name, seen_at, created_at, profiles(full_name)').isNull('ended_at').order('created_at')),
  ]);
  return {
    forms: latestTemplates(templates as FormTemplate[]).sort((a, b) => a.title.localeCompare(b.title)),
    devices: devices as Device[],
  };
}

/** What a new patient fills in at reception. Enquiries and call-backs are for people who are somewhere else. */
const usual = (f: FormTemplate) => f.kind !== 'general';

/** Locks this iPad to forms for patients, and shows every iPad that is locked now. */
export function FormsMode() {
  const { data, loading, error, reload } = useLoad(load);
  const [name, setName] = useState('Reception iPad');
  const [changed, setChanged] = useState<Record<string, boolean>>({});
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [stopProblem, setStopProblem] = useState<string | null>(null);

  const chosen = (f: FormTemplate) => changed[f.slug] ?? usual(f);

  async function lock() {
    setProblem(null);
    const forms = (data?.forms ?? []).filter(chosen).map((f) => f.slug);
    if (!name.trim()) return setProblem('Give this iPad a name.');
    if (!forms.length) return setProblem('Choose at least one form.');
    if (!password) return setProblem('Type your password.');
    setBusy(true);
    // When it works this screen is gone at once: the app goes to the forms.
    const { error: failed } = await backend.formsMode.lock(password, name.trim(), forms);
    setBusy(false);
    setPassword('');
    if (failed) setProblem(failed.code === 'wrong_password' ? 'That password is not right. Nothing was locked.' : errorText(failed));
  }

  async function stop(device: Device) {
    setStopProblem(null);
    const { error: failed } = await backend.from('forms_devices').update({ ended_at: new Date().toISOString() }).eq('id', device.id).isNull('ended_at').select('id');
    if (failed) setStopProblem(errorText(failed));
    reload();
  }

  return (
    <Card>
      <Heading>Forms mode: an iPad for patients</Heading>
      <Body>
        Locks this iPad to the forms you choose, so a patient can hold it. It signs you out here: no patient file, message
        or booking can be opened until someone who works at the practice signs in again.
      </Body>
      <Loaded loading={loading} error={error}>
        <Label>Forms that patients can fill in</Label>
        {data?.forms.map((f) => (
          <Checkbox key={f.slug} label={f.title} checked={chosen(f)} onChange={(v) => setChanged((prev) => ({ ...prev, [f.slug]: v }))} />
        ))}
        <TextField id="fm-name" label="Name of this iPad" value={name} onChangeText={setName} maxLength={60} />
        <TextField
          id="fm-password" label="Your password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="off"
          help="To unlock the iPad, you or a colleague needs an email, a password and a code from the authenticator app."
        />
        {problem ? <Notice tone="error">{problem}</Notice> : null}
        <Button label="Lock this iPad to forms" onPress={lock} busy={busy} />
        {data?.devices.length ? <Label>Locked to forms now</Label> : null}
        {data?.devices.map((d) => (
          <Card key={d.id}>
            <Body>{d.name}</Body>
            <Body muted>{`Locked by ${d.profiles?.full_name ?? 'a colleague'} on ${formatDateTime(d.created_at)}. Last used ${formatDateTime(d.seen_at)}.`}</Body>
            <ConfirmButton
              label={`Stop forms on ${d.name}`}
              question={`Stop "${d.name}" from taking forms? Do this when it is lost. It stays locked until someone who works here signs in on it.`}
              confirmLabel="Stop it"
              variant="danger"
              onConfirm={() => stop(d)}
            />
          </Card>
        ))}
        {stopProblem ? <Notice tone="error">{stopProblem}</Notice> : null}
      </Loaded>
    </Card>
  );
}
