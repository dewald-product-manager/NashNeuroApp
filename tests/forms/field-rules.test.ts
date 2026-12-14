// The app judges answers with the website's own rules file. These tests keep
// the copy honest and make sure every seeded form uses only what the app can show.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..', '..');
const appCopy = join(root, 'src', 'forms', 'field-rules.js');
const websiteCopy = join(root, '..', 'NashNeuroSurgery', 'shared', 'field-rules.js');

test('field-rules.js is the same as the website\'s', { skip: !existsSync(websiteCopy) && 'website repository not next to this one' }, () => {
  const normalise = (path: string) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
  assert.equal(normalise(appCopy), normalise(websiteCopy), 'Copy shared/field-rules.js from the website again');
});

test('the rules behave as the website promises', async () => {
  const rules = await import('../../src/forms/field-rules.js');
  assert.equal(rules.checkField('idOrPassport', '8001015009087'), '');
  assert.match(rules.checkField('idOrPassport', '8001015009088'), /does not add up/);
  assert.equal(rules.checkField('mobile', '082 123 4567'), '');
  assert.match(rules.checkField('mobile', '011 123 4567'), /cell number/);
  assert.equal(rules.checkField('dob', '01 / 01 / 1980'), '');
  assert.deepEqual(rules.crossCheck({ idNumber: '8001015009087', dob: '01 / 01 / 1980' }), {});
  assert.ok(rules.crossCheck({ idNumber: '8001015009087', dob: '02 / 01 / 1980' }).dob);
  assert.equal(rules.tidyField('hpcsa', 'mp0123456'), 'MP 0123456');
});

test('every seeded form uses only field types and rules the app can show', async () => {
  const rules = await import('../../src/forms/field-rules.js');
  const known = new Set(['text', 'email', 'tel', 'textarea', 'date', 'radio', 'select', 'checkbox', 'scale', 'upload', 'terms', 'consent', 'note', 'signature']);
  const sql = readdirSync(join(root, 'supabase', 'migrations'))
    .map((f) => readFileSync(join(root, 'supabase', 'migrations', f), 'utf8'))
    .join('\n');
  const schemas = [...sql.matchAll(/\$json\$([\s\S]*?)\$json\$/g)].map((m) => JSON.parse(m[1]!));
  assert.ok(schemas.length >= 4, 'expected the website forms to be seeded');
  for (const schema of schemas) {
    const ids = new Set<string>();
    for (const section of schema.sections) {
      for (const field of section.fields) {
        assert.ok(known.has(field.type), `unknown field type ${field.type}`);
        assert.ok(!ids.has(field.id), `duplicate field id ${field.id}`);
        ids.add(field.id);
        if (field.rule) assert.ok(field.rule in rules.KINDS, `unknown rule ${field.rule}`);
        if (field.showIf) assert.ok(ids.has(field.showIf.field), `${field.id} depends on a field that comes later or does not exist`);
      }
    }
  }
});
