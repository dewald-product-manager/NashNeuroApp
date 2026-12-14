import type { RuleKind } from './field-rules';

// The shape of form_templates.schema. The website's forms were rebuilt in this
// shape (supabase/migrations/20261215000300_forms.sql); staff can publish new
// versions without an app update.

/** An option is a value that is also its label, or [value, label]. */
export type Option = string | [string, string];

export type ShowIf = { field: string; equals: string | boolean };

type Base = { id: string; label?: string; help?: string; required?: boolean; showIf?: ShowIf };

export type TextLikeField = Base & {
  type: 'text' | 'email' | 'tel' | 'textarea' | 'date';
  label: string;
  placeholder?: string;
  rule?: RuleKind;
  /** Which detail from the patient file fills this in. */
  prefill?: string;
  keyboard?: 'numeric' | 'phone';
  autoComplete?: string;
  maxLength?: number;
};

export type Field =
  | TextLikeField
  | (Base & { type: 'radio' | 'select'; label: string; options: Option[] })
  | (Base & { type: 'checkbox'; label: string; checkLabel: string })
  | (Base & { type: 'scale'; label: string; min: number; max: number; minLabel?: string; maxLabel?: string })
  | (Base & { type: 'upload'; label: string })
  | (Base & { type: 'terms'; items: string[] })
  | (Base & { type: 'consent'; label: string; text: string })
  | (Base & { type: 'note'; label?: string; text: string })
  | (Base & { type: 'signature'; label: string; statement: string });

export type Section = { id: string; title: string; description?: string; fields: Field[] };

export type FormSchema = { intro?: string; sections: Section[] };

export type FormTemplate = {
  id: string;
  slug: string;
  version: number;
  kind: 'intake' | 'consent' | 'outcome' | 'general';
  title: string;
  description: string | null;
  schema: FormSchema;
  available_to_patients: boolean;
};

export type AnswerValue = string | boolean | number | string[];
export type Answers = Record<string, AnswerValue>;

export const optionValue = (o: Option) => (Array.isArray(o) ? o[0] : o);
export const optionLabel = (o: Option) => (Array.isArray(o) ? o[1] : o);
