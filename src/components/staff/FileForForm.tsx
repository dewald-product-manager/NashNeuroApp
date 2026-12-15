import { useState } from 'react';

import { Button } from '@/components/Button';
import { ConfirmButton } from '@/components/ConfirmButton';
import { TextField } from '@/components/inputs';
import { Body, Card, Heading, Loaded, Notice } from '@/components/ui';
import { backend } from '@/lib/backend';
import { errorText, must, useLoad } from '@/lib/data';
import { formatDateOnly } from '@/lib/format';
import { fullName, namePattern, type PatientFile } from '@/lib/patient';

/** What was typed on the iPad's first page. */
type Form = { id: string; firstNames: string; surname: string; birthDate: string };
/** The patient as the form describes them, by the column of the patient file. */
type Patient = { first_names: string; surname: string; date_of_birth: string; id_number?: string } & Record<string, string | undefined>;

/** As many files as one search shows. */
const MOST = 20;

/** Files that could be this patient's: the same ID number, then the same birth date, then the same surname. */
async function likely(patient: Patient, search: string): Promise<{ files: PatientFile[]; more: boolean }> {
  const files = () => backend.from('patients').select('*');
  const ask = async (query: ReturnType<typeof files>) => (await must(query.limit(MOST + 1))) as PatientFile[];
  // Every word must be in the name, in any order: "Zola Nkosi" is in two columns of the file.
  const words = namePattern(search).split(/\s+/).filter(Boolean);
  const named = () => words.reduce((query, word) => query.search(['surname', 'first_names'], `%${word}%`), files());
  const found = await Promise.all([
    // Also while searching by name: a file with this ID number means that no new one may be made.
    patient.id_number ? ask(files().eq('id_number', patient.id_number)) : [],
    ...(search
      ? [words.length ? ask(named().order('surname').order('first_names')) : []]
      : [
          ask(files().eq('date_of_birth', patient.date_of_birth).order('surname')),
          ask(files().ilike('surname', namePattern(patient.surname)).order('first_names')),
        ]),
  ]);
  const seen = new Set<string>();
  return {
    files: found.flatMap((list) => list.slice(0, MOST)).filter((p) => !seen.has(p.id) && seen.add(p.id)),
    more: found.some((list) => list.length > MOST),
  };
}

const same = (a: string | null | undefined, b: string | null | undefined) =>
  Boolean(a && b) && a!.trim().toLowerCase() === b!.trim().toLowerCase();

/**
 * A form from the practice's iPad holds only what the person typed about themselves. Staff decide whose file it
 * belongs in: the app must not, because anyone can type anyone's name and birth date.
 */
export function FileForForm({ form, details, file, problem, onProblem, onMoved }: {
  form: Form;
  /** What the form itself says about the patient, by the column of the patient file. */
  details: Record<string, string>;
  /** The file it is in now. */
  file: PatientFile | null;
  problem: string | null;
  onProblem: (problem: string | null) => void;
  onMoved: () => void;
}) {
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  // One set of values for searching, comparing, asking and saving. The form comes after the first page, so it wins.
  const patient: Patient = { first_names: form.firstNames, surname: form.surname, date_of_birth: form.birthDate, ...details };
  const born = formatDateOnly(patient.date_of_birth);
  const { data, loading, error, reload } = useLoad(
    () => (file ? Promise.resolve({ files: [], more: false }) : likely(patient, search)),
    `${file?.id ?? ''}:${search}`,
  );

  /** After anything that went wrong, what is on the screen may be old. */
  function failed(message: string) {
    onProblem(message);
    reload();
    onMoved();
  }

  async function move(to: string | null) {
    onProblem(null);
    // Taken out, it is new again: it must come back in the list of forms that wait for someone.
    const out = { patient_id: null, status: 'submitted', reviewed_by: null, reviewed_at: null, filed_at: null };
    const change = backend.from('form_submissions').update(to ? { patient_id: to } : out).eq('id', form.id);
    const { data: rows, error: e } = await (file ? change.eq('patient_id', file.id) : change.isNull('patient_id')).select('id');
    if (e) return failed(errorText(e));
    if (!rows.length) return failed('This has changed. A colleague may have handled it already.');
    onMoved();
  }

  async function makeFile() {
    onProblem(null);
    const { error: e } = await backend.rpc('make_file_for_form', { p_form: form.id, p_details: patient });
    if (e) return failed(errorText(e));
    onMoved();
  }

  if (file) {
    return (
      <Card>
        <Body>{`In the file of ${fullName(file)}${file.date_of_birth ? `, born ${formatDateOnly(file.date_of_birth)}` : ''}.`}</Body>
        <ConfirmButton
          label="This is the wrong file"
          question={`Take this form out of the file of ${fullName(file)}? Details already copied into the file stay there: check them.`}
          confirmLabel="Take it out"
          onConfirm={() => move(null)}
        />
        {problem ? <Notice tone="error">{problem}</Notice> : null}
      </Card>
    );
  }

  const sameBirth = (p: PatientFile) => p.date_of_birth === patient.date_of_birth;
  const sameId = (p: PatientFile) => Boolean(patient.id_number) && p.id_number === patient.id_number;
  const differs = !same(patient.first_names, form.firstNames) || !same(patient.surname, form.surname) || patient.date_of_birth !== form.birthDate;
  return (
    <Card tone="highlight">
      <Heading>Whose file does this belong in?</Heading>
      <Body muted>The name and birth date were typed by the person who had the iPad. Compare them before you choose.</Body>
      {differs ? (
        <Notice tone="warning">
          {`The first page says ${form.firstNames} ${form.surname}, born ${formatDateOnly(form.birthDate)}. The form itself says ${patient.first_names} ${patient.surname}, born ${born}. Ask which is right. The details on the form are used here.`}
        </Notice>
      ) : null}
      <Loaded loading={loading} error={error}>
        {data?.files.length === 0 ? <Body>{search ? `No file found for "${search}".` : 'No file looks like this patient.'}</Body> : null}
        {data?.files.map((p) => (
          <ConfirmButton
            key={p.id}
            label={`${fullName(p)}${p.date_of_birth ? `, born ${formatDateOnly(p.date_of_birth)}` : ''}`}
            variant={sameId(p) || (sameBirth(p) && same(p.surname, patient.surname)) ? 'primary' : 'secondary'}
            question={`Put this form in the file of ${fullName(p)}? If they use the app, they can see it there.`}
            confirmLabel="Yes, put it there"
            onConfirm={() => move(p.id)}
          >
            <Body>{`Birth date: ${sameBirth(p) ? 'the same' : `${born} on the form, ${p.date_of_birth ? formatDateOnly(p.date_of_birth) : 'none'} in the file`}`}</Body>
            <Body>{`ID number: ${!patient.id_number ? 'not on the form' : sameId(p) ? 'the same' : `${patient.id_number} on the form, ${p.id_number ?? 'none'} in the file`}`}</Body>
          </ConfirmButton>
        ))}
        {data?.more ? (
          <Notice tone="warning">There are more files than fit here. Search by first name and surname before you make a new one.</Notice>
        ) : null}
      </Loaded>
      <TextField id="ff-search" label="Find another file by name" value={typed} onChangeText={setTyped} />
      <Button label="Find" variant="secondary" onPress={() => setSearch(typed.trim())} />
      {!data || data.files.some(sameId) ? null : (
        <ConfirmButton
          label="Make a new patient file"
          question={`Make a new file for ${patient.first_names} ${patient.surname}, born ${born}, with the details on this form? Only do this when they have no file yet.`}
          confirmLabel="Make the file"
          onConfirm={makeFile}
        />
      )}
      {problem ? <Notice tone="error">{problem}</Notice> : null}
    </Card>
  );
}
