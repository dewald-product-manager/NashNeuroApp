// The server has the same values (server/src/emails.ts and auth.ts); tests/email checks they agree.

/** Digits in the code sent by email. */
export const CODE_LENGTH = 8;
/** How long a code works, for telling people. */
export const CODE_MINUTES = 15;
/** The server sends one email a minute to an address. */
export const RESEND_WAIT_SECONDS = 60;
export const MIN_PASSWORD_LENGTH = 10;

export const PASSWORD_HELP = `At least ${MIN_PASSWORD_LENGTH} characters. Three or four unrelated words are strong and easy to remember.`;

export const passwordProblem = (password: string) =>
  password.length < MIN_PASSWORD_LENGTH ? `Use at least ${MIN_PASSWORD_LENGTH} characters.` : '';

export const codeProblem = (code: string) =>
  new RegExp(`^\\d{${CODE_LENGTH}}$`).test(code) ? '' : `Enter the ${CODE_LENGTH} digits from the email.`;

/** Plain words for the sign-in service's error codes; null when the error is not about the account. */
export function accountErrorText(code: string | undefined): string | null {
  switch (code) {
    case 'otp_expired':
      return `That code is wrong or has expired. Codes work for ${CODE_MINUTES} minutes, and only the newest one works.`;
    case 'over_email_send_rate_limit':
      return 'Too many codes were asked for. Wait a few minutes, then try again.';
    case 'over_request_rate_limit':
      return 'Too many tries. Wait a quarter of an hour, then try again.';
    case 'weak_password':
      return `That password is too easy to guess. ${PASSWORD_HELP}`;
    case 'same_password':
      return 'That is already your password. Choose a different one.';
    case 'email_address_invalid':
      return 'That email address does not work. Check the spelling.';
    case 'recovery_needed':
      return 'This took too long. Choose “Cancel and sign out”, then “Forgot your password?” for a new code.';
    case 'insufficient_aal':
      return 'This account has an authenticator app, and its code is needed first. Sign out, sign in again, or ask the practice for help.';
    case 'invalid_credentials':
      return 'That email and password do not match. Check them and try again.';
    // The mail service refused or is not connected (docs/EMAIL.md).
    case 'unexpected_failure':
      return 'The email could not be sent. Please try again later, or phone the practice.';
    default:
      return null;
  }
}
