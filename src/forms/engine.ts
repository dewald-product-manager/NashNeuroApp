import { checkField, crossCheck, tidyField } from './field-rules';
import type { Answers, Field, FormSchema, FormTemplate } from './types';
import { isoToTyped } from '@/lib/format';

/** Whether a field is shown, given the answers so far. An unticked box counts as false. */
export function isVisible(field: Field, answers: Answers): boolean {
  if (!field.showIf) return true;
  const current = answers[field.showIf.field];
  if (typeof field.showIf.equals === 'boolean') return (current === true) === field.showIf.equals;
  return current === field.showIf.equals;
}

export const visibleFields = (schema: FormSchema, answers: Answers) =>
  schema.sections.flatMap((s) => s.fields.filter((f) => isVisible(f, answers)));

const isEmpty = (v: unknown) =>
  v === undefined || v === null || v === '' || v === false || (Array.isArray(v) && v.length === 0);

/** What is wrong with one answer, in the website's words, or "". */
export function problemWith(field: Field, answers: Answers): string {
  if (!isVisible(field, answers)) return '';
  const value = answers[field.id];
  if (field.required && isEmpty(value)) {
    if (field.type === 'consent') return 'Tick this box to continue.';
    if (field.type === 'radio' || field.type === 'select' || field.type === 'scale') return 'Choose an answer.';
    return 'Fill this in to continue.';
  }
  if ('rule' in field && field.rule && typeof value === 'string') {
    const problem = checkField(field.rule, value);
    if (problem) return problem;
  }
  if ('maxLength' in field && field.maxLength && typeof value === 'string' && value.length > field.maxLength) {
    return `Keep this to ${field.maxLength} characters or fewer.`;
  }
  return '';
}

/** Every problem in the form: { field id: what to put right }. */
export function validate(schema: FormSchema, answers: Answers): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const field of visibleFields(schema, answers)) {
    const problem = problemWith(field, answers);
    if (problem) errors[field.id] = problem;
  }
  // The website's checks across answers: the date of birth against the ID number, the age against both.
  const ids = new Set(visibleFields(schema, answers).map((f) => f.id));
  if (ids.has('idNumber') && ids.has('dob')) {
    for (const [key, message] of Object.entries(crossCheck(answers))) {
      if (ids.has(key)) errors[key] ??= message;
    }
  }
  return errors;
}

/** The answers as they are kept: hidden answers dropped, each tidied by its rule. */
export function finalAnswers(schema: FormSchema, answers: Answers): Answers {
  const out: Answers = {};
  for (const field of visibleFields(schema, answers)) {
    if (field.type === 'terms' || field.type === 'note' || field.type === 'signature') continue;
    const value = answers[field.id];
    if (value === undefined || value === '') continue;
    out[field.id] = 'rule' in field && field.rule && typeof value === 'string' ? tidyField(field.rule, value) : value;
  }
  return out;
}

export const needsSignature = (schema: FormSchema) =>
  schema.sections.some((s) => s.fields.some((f) => f.type === 'signature'));

/** Answers filled in from what the practice already has, so nobody types them twice. */
export function prefillAnswers(schema: FormSchema, known: Record<string, unknown>): Answers {
  const answers: Answers = {};
  for (const section of schema.sections) {
    for (const field of section.fields) {
      if (!('prefill' in field) || !field.prefill) continue;
      const value = known[field.prefill];
      if (value === null || value === undefined || value === '') continue;
      answers[field.id] = field.type === 'date' ? isoToTyped(String(value)) : String(value);
    }
  }
  return answers;
}

/** The newest version of each form, from a list that may hold several versions. */
export function latestTemplates<T extends Pick<FormTemplate, 'slug' | 'version'>>(rows: T[]): T[] {
  const bySlug = new Map<string, T>();
  for (const t of rows) {
    const seen = bySlug.get(t.slug);
    if (!seen || t.version > seen.version) bySlug.set(t.slug, t);
  }
  return [...bySlug.values()];
}
