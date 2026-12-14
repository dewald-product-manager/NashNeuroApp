// Field rules: what a well-formed answer looks like, field by field.
//
// One file, used by the browser (assets/js/field-rules.js, copied at build
// time) and by the Pages Functions, so the patient is told about a problem in
// the words the server would use, and nothing the server would refuse can be
// sent by a page that skipped the check.
//
// Each kind has:
//   allow  the characters that may be typed at all (anything else is dropped as it is typed)
//   tidy   the answer as it is kept: spaces trimmed, letters upper-cased where the format is upper case
//   check  "" when the answer is well formed, otherwise one sentence saying what is wrong and how to put it right
//
// Rules only judge answers that were given. Whether a field may be left empty
// is the form's own business (intake-schema.js, enquiry-schema.js, callback-schema.js).

// one plain address: no brackets, quotes or commas, which a mail service reads as a name or a second address
export const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;

const squash = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
const digitsOf = (v) => String(v ?? "").replace(/\D/g, "");

/* ---------------------------------------------------------------- names */
// Letters in any alphabet, with the marks some of them carry, and the few
// signs names really use: a space, an apostrophe, a hyphen, a full stop
// ("Dr J. van der Merwe"), a comma and brackets ("Thandi (mother)").
const NAME_CHAR = /[\p{L}\p{M} '’.,()-]/u;
function nameProblem(v) {
  if (/\d/.test(v)) return "Use letters only. Names do not contain numbers.";
  if (![...v].every((c) => NAME_CHAR.test(c))) return "Use letters only, with spaces, hyphens or apostrophes where the name has them.";
  if (!/\p{L}/u.test(v)) return "Enter the name in letters.";
  return "";
}

/* ------------------------------------------------------- telephone numbers
   South African numbers have ten digits starting with 0 (082 123 4567), or
   +27 followed by the nine digits after the 0. A cell number starts 06, 07
   or 08. A number abroad is written with + (or 00) and its country code, and
   with that code it has 8 to 15 digits, the international maximum. */
const SA_LENGTH = "A South African number has 10 digits, for example 082 123 4567. For a number abroad, start with + and the country code.";
function phoneProblem(v, { mobile = false } = {}) {
  const s = squash(v);
  if (/[^\d+ ()-]/.test(s)) return "Use numbers only, with spaces if you like.";
  if (s.lastIndexOf("+") > 0) return "The + belongs only at the very start, before the country code.";
  let d = digitsOf(s);
  let abroad = s.startsWith("+");
  if (!abroad && d.startsWith("00")) { abroad = true; d = d.slice(2); }
  if (!abroad && d.length === 11 && d.startsWith("27")) abroad = true;   // 27 82 123 4567, the + left off
  let national;
  if (abroad) {
    if (d.startsWith("27")) {
      national = d.slice(2);
      if (national.startsWith("0")) national = national.slice(1);       // +27 (0)82 ...
      if (national.length !== 9) return "After +27, a South African number has 9 digits, for example +27 82 123 4567.";
    } else {
      if (d.length < 8 || d.length > 15) return "With the country code, an international number has 8 to 15 digits. Please check it.";
      return "";
    }
  } else {
    if (!d.startsWith("0")) return "Start with 0 for a South African number, or with + and the country code for a number abroad.";
    if (d.length !== 10) return SA_LENGTH;
    national = d.slice(1);
  }
  if (national.startsWith("0")) return "This does not look like a South African number. Please check the digits after the 0.";
  if (mobile && !/^[678]/.test(national)) return "A South African cell number starts with 06, 07 or 08.";
  return "";
}

/* ------------------------------------------------- South African ID number
   13 digits: the date of birth as YYMMDD, four digits for sex, one for
   citizenship (0 citizen, 1 permanent resident, 2 refugee), one more, and a
   check digit worked out from the other twelve (the Luhn method). */
function luhnOk(d) {
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = +d[d.length - 1 - i];
    if (i % 2 === 1) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
  }
  return sum % 10 === 0;
}

/** The date of birth in an ID number as [yy, mm, dd], or null when those six digits are not a date. */
export function idBirth(id) {
  const d = digitsOf(id);
  if (d.length !== 13) return null;
  const yy = +d.slice(0, 2), mm = +d.slice(2, 4), dd = +d.slice(4, 6);
  // a 29 February only exists in a leap year; 2000 is one, so "00" is allowed either way
  const probe = new Date(Date.UTC(yy === 0 ? 2000 : 1900 + yy, mm - 1, dd));
  if (mm < 1 || mm > 12 || probe.getUTCMonth() !== mm - 1 || probe.getUTCDate() !== dd) return null;
  return [yy, mm, dd];
}

function saIdProblem(d) {
  if (d.length !== 13) return `A South African ID number has 13 digits. This one has ${d.length}.`;
  if (!idBirth(d)) return "The first six digits of an ID number are the date of birth (YYMMDD). Please check them.";
  if (!/[012]/.test(d[10])) return "This ID number does not look right. Please check the 11th digit.";
  if (!luhnOk(d)) return "This ID number does not add up. Please check each digit against the ID document.";
  return "";
}

function idOrPassportProblem(v) {
  const s = v.replace(/\s+/g, "").toUpperCase();
  if (/^\d+$/.test(s)) return saIdProblem(s);
  if (/^[A-Z0-9]{6,20}$/.test(s)) return "";
  return "Enter a 13-digit South African ID number, or a passport number in letters and numbers only.";
}

/* ---------------------------------------------------------------- dates */
/** A typed date (DD / MM / YYYY, or with dashes or dots) as a Date at midnight UTC, or null. */
export function parseDate(v) {
  let p = String(v ?? "").match(/\d+/g) || [];
  if (p.length === 1 && p[0].length === 8) p = [p[0].slice(0, 2), p[0].slice(2, 4), p[0].slice(4)];
  if (p.length === 3 && p[0].length === 4) p = [p[2], p[1], p[0]];        // 1985-03-27
  if (p.length !== 3 || p[2].length !== 4) return null;
  const [dd, mm, yyyy] = p.map(Number);
  const t = new Date(Date.UTC(yyyy, mm - 1, dd));
  return t.getUTCFullYear() === yyyy && t.getUTCMonth() === mm - 1 && t.getUTCDate() === dd ? t : null;
}

function todayUtc(now = new Date()) {
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

function ageOn(birth, now = new Date()) {
  const t = todayUtc(now);
  let a = t.getUTCFullYear() - birth.getUTCFullYear();
  if (t.getUTCMonth() < birth.getUTCMonth() || (t.getUTCMonth() === birth.getUTCMonth() && t.getUTCDate() < birth.getUTCDate())) a--;
  return a;
}

function dobProblem(v) {
  const b = parseDate(v);
  if (!b) {
    const p = String(v).match(/\d+/g) || [];
    if (p.length === 3 && p[2].length === 4 && (+p[1] < 1 || +p[1] > 12)) return "The month must be between 01 and 12. Write the date as DD / MM / YYYY.";
    if (p.length === 3 && p[2].length === 4) return "This date does not exist. Please check the day and the month.";
    return "Write the date of birth as DD / MM / YYYY, for example 27 / 03 / 1985.";
  }
  // the server keeps UTC and the patient South African time: a day's grace, so today is never "the future" for either
  if (b - todayUtc() > 864e5) return "The date of birth cannot be in the future.";
  if (b.getUTCFullYear() < 1900) return "Please check the year of birth.";
  return "";
}

/* --------------------------------------------------------------- numbers */
const wholeNumber = (lo, hi, say) => (v) => {
  if (!/^\d+$/.test(v)) return say;
  const n = +v;
  return n < lo || n > hi ? say : "";
};

function measure(v) {
  const s = v.replace(",", ".").replace(/\s+/g, "");
  return /^\d+(\.\d+)?$/.test(s) ? +s : NaN;
}

function heightProblem(v) {
  const n = measure(v);
  if (Number.isNaN(n)) return "Enter the height in centimetres, numbers only, for example 172.";
  if (n > 0.3 && n < 2.6) return `Enter the height in centimetres rather than metres: ${v.replace(",", ".")} m is ${Math.round(n * 100)} cm.`;
  if (n < 30 || n > 250) return "Enter the height in centimetres, for example 172.";
  return "";
}

function weightProblem(v) {
  const n = measure(v);
  if (Number.isNaN(n)) return "Enter the weight in kilograms, numbers only, for example 72.";
  if (n < 2 || n > 400) return "Enter the weight in kilograms, for example 72.";
  return "";
}

/* -------------------------------------------- codes and reference numbers */
function postalProblem(v) {
  const s = squash(v);
  if (/^\d+$/.test(s)) return s.length >= 4 && s.length <= 6 ? "" : "A South African postal code has 4 digits, for example 2195.";
  return /^[A-Za-z0-9][A-Za-z0-9 -]{1,8}[A-Za-z0-9]$/.test(s) ? "" : "Enter the postal code: 4 digits in South Africa, for example 2195.";
}

function memberProblem(v) {
  const s = squash(v);
  if (/[^A-Za-z0-9 /-]/.test(s)) return "Use the letters and numbers on the membership card only.";
  const core = s.replace(/[^A-Za-z0-9]/g, "");
  if (core.length < 3 || core.length > 25) return "Please check the membership number against the card.";
  if (!/\d/.test(core)) return "A membership number contains numbers. Please check it against the card.";
  return "";
}

function practiceNumberProblem(v) {
  const s = v.replace(/[\s-]/g, "");
  if (!/^\d+$/.test(s)) return "A practice number is digits only, for example 0123456.";
  if (s.length < 6 || s.length > 8) return "Please check the practice number: it is usually 7 digits.";
  return "";
}

const tidyHpcsa = (v) => {
  const m = v.replace(/\s+/g, "").toUpperCase().match(/^([A-Z]{2,3})(\d{4,7})$/);
  return m ? `${m[1]} ${m[2]}` : squash(v).toUpperCase();
};
const hpcsaProblem = (v) => (/^[A-Z]{2,3} \d{4,7}$/.test(tidyHpcsa(v))
  ? "" : "An HPCSA registration number is two letters and then digits, for example MP 0123456.");

// One code is a letter, two digits and, after a full stop, up to two more:
// M54, M54.5, S72.00. Several are separated with commas.
const ICD = /^[A-Z]\d{2}(\.\d{1,2})?[*+†]?$/;
const icdParts = (v) => v.toUpperCase().split(/[\s,;/]+/).filter(Boolean)
  .map((c) => c.replace(/^([A-Z]\d{2})(\d{1,2})([*+†]?)$/, "$1.$2$3"));                  // M545 -> M54.5
// set out tidily only when every code is one; otherwise the answer is left as typed, for the doctor to correct
const tidyIcd = (v) => (icdParts(v).every((c) => ICD.test(c)) ? icdParts(v).join(", ") : squash(v));
function icdProblem(v) {
  const bad = icdParts(v).filter((c) => !ICD.test(c));
  if (!bad.length) return "";
  return `ICD-10 codes look like M54.5 or G93.2: one letter, two digits, then a full stop and one or two digits. Please check ${bad.slice(0, 3).join(", ")}.`;
}

/* ------------------------------------------------------------------ kinds */
const upperNoSpaces = (v) => v.replace(/\s+/g, "").toUpperCase();

export const KINDS = {
  name: { allow: NAME_CHAR, tidy: squash, check: nameProblem },
  phone: { allow: /[\d+ ()-]/, tidy: squash, check: (v) => phoneProblem(v) },
  mobile: { allow: /[\d+ ()-]/, tidy: squash, check: (v) => phoneProblem(v, { mobile: true }) },
  email: { allow: /\S/, tidy: (v) => v.replace(/\s+/g, ""),
    check: (v) => (EMAIL_RE.test(v) && !/\.\.|@\.|\.@|\.$/.test(v) ? "" : "Enter an email address in the format name@example.com.") },
  idOrPassport: { allow: /[A-Za-z0-9 ]/, tidy: upperNoSpaces, check: idOrPassportProblem },
  dob: { allow: /[\d /.-]/, tidy: squash, check: dobProblem },
  age: { allow: /\d/, tidy: squash, check: wholeNumber(0, 129, "Enter the age in whole years, for example 46.") },
  count: { allow: /\d/, tidy: squash, check: wholeNumber(0, 30, "Enter a number, for example 0, 1 or 2.") },
  height: { allow: /[\d.,]/, tidy: squash, check: heightProblem },
  weight: { allow: /[\d.,]/, tidy: squash, check: weightProblem },
  postal: { allow: /[A-Za-z0-9 -]/, tidy: (v) => squash(v).toUpperCase(), check: postalProblem },
  member: { allow: /[A-Za-z0-9 /-]/, tidy: (v) => squash(v).toUpperCase(), check: memberProblem },
  dependantCode: { allow: /\d/, tidy: squash, check: wholeNumber(0, 999, "The dependant code is the number on the card, for example 01.") },
  practiceNumber: { allow: /[\d -]/, tidy: (v) => v.replace(/[\s-]/g, ""), check: practiceNumberProblem },
  hpcsa: { allow: /[A-Za-z0-9 ]/, tidy: tidyHpcsa, check: hpcsaProblem },
  icd10: { allow: /[A-Za-z0-9., ;/*+†]/, tidy: tidyIcd, check: icdProblem },
};

/* ------------------------------------------------- which field is which */
export const INTAKE_KINDS = {
  email: "email", surname: "name", firstNames: "name", idNumber: "idOrPassport", dob: "dob", age: "age",
  dependants: "count", mobile: "mobile", height: "height", weight: "weight",
  accName: "name", accId: "idOrPassport", accCode: "postal", accTelHome: "phone", accPostalCode: "postal",
  accCell: "mobile", accTelWork: "phone",
  membershipNumber: "member", dependantCode: "dependantCode", mainMember: "name", gapMembership: "member",
  kinName: "name", kinPhone: "phone", referrer: "name", referrerPhone: "phone", signedName: "name",
};

export const REFERRAL_KINDS = {
  patientName: "name", patientId: "idOrPassport", patientPhone: "phone", membershipNumber: "member",
  referrerName: "name", referrerPractice: "practiceNumber", referrerHpcsa: "hpcsa", referrerPhone: "phone",
  referrerEmail: "email", icd10: "icd10", signedName: "name",
};

export const REVIEW_KINDS = { firstName: "name", surname: "name", email: "email" };

/** The answer as it is kept. */
export function tidyField(kind, value) {
  const rule = KINDS[kind];
  return rule ? rule.tidy(String(value ?? "")) : String(value ?? "").trim();
}

/** "" when a given answer is well formed (or no answer was given), otherwise what to put right. */
export function checkField(kind, value) {
  const rule = KINDS[kind];
  const v = tidyField(kind, value);
  return rule && v ? rule.check(v) : "";
}

/** Rules that look at two answers together: the date of birth against the ID number, the age against both. */
export function crossCheck(values) {
  const errors = {};
  const id = tidyField("idOrPassport", values.idNumber);
  const birth = values.dob && !checkField("dob", values.dob) ? parseDate(values.dob) : null;
  if (birth && /^\d{13}$/.test(id) && !saIdProblem(id)) {
    const [yy, mm, dd] = idBirth(id);
    if (birth.getUTCFullYear() % 100 !== yy || birth.getUTCMonth() + 1 !== mm || birth.getUTCDate() !== dd) {
      const two = (n) => String(n).padStart(2, "0");
      errors.dob = `This does not match the ID number, which gives a date of birth of ${two(dd)} / ${two(mm)} / ${two(yy)} (DD / MM / YY). Please check both.`;
    }
  }
  // within one year: on a birthday, the server's date and the patient's can differ by a day
  if (birth && values.age && !checkField("age", values.age) && Math.abs(+tidyField("age", values.age) - ageOn(birth)) > 1) {
    errors.age = `From the date of birth, the age is ${ageOn(birth)}. Please check both.`;
  }
  return errors;
}

/** Every rule for one form: { field: what to put right } for each answer given that is not well formed. */
export function checkFields(values, kinds) {
  const errors = {};
  for (const [name, kind] of Object.entries(kinds)) {
    const problem = checkField(kind, values[name]);
    if (problem) errors[name] = problem;
  }
  if (kinds.dob) for (const [k, m] of Object.entries(crossCheck(values))) errors[k] ||= m;
  return errors;
}
