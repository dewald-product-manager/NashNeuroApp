// Types for field-rules.js, which is copied unchanged from the NashNeuroSpine
// website (NashNeuroSurgery/shared/field-rules.js) so the app and the website
// judge every answer by the same rules. tests/forms/field-rules.test.ts checks
// the copy is still identical whenever the website repository is next to this one.

export type RuleKind =
  | 'name' | 'phone' | 'mobile' | 'email' | 'idOrPassport' | 'dob' | 'age' | 'count'
  | 'height' | 'weight' | 'postal' | 'member' | 'dependantCode' | 'practiceNumber' | 'hpcsa' | 'icd10';

export declare const EMAIL_RE: RegExp;
export declare const KINDS: Record<RuleKind, { allow: RegExp; tidy: (v: string) => string; check: (v: string) => string }>;
export declare const INTAKE_KINDS: Record<string, RuleKind>;
export declare const REFERRAL_KINDS: Record<string, RuleKind>;
export declare const REVIEW_KINDS: Record<string, RuleKind>;
export declare function idBirth(id: string): [number, number, number] | null;
export declare function parseDate(v: string): Date | null;
export declare function tidyField(kind: string, value: unknown): string;
export declare function checkField(kind: string, value: unknown): string;
export declare function crossCheck(values: Record<string, unknown>): Record<string, string>;
export declare function checkFields(values: Record<string, unknown>, kinds: Record<string, string>): Record<string, string>;
