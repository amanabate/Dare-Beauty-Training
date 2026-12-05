/**
 * Ethiopian mobile numbers: 09XXXXXXXX / 07XXXXXXXX (10 digits), or
 * +251 9XXXXXXXX / +251 7XXXXXXXX. Spaces and dashes are allowed for readability.
 */
const ET_PHONE = /^(?:\+251|0)[79]\d{8}$/;

export const PHONE_PLACEHOLDER = '09XX XXX XXX';
export const PHONE_ERROR = 'Enter an Ethiopian mobile number starting with 09, 07 or +251 (e.g. 0911 234 567).';
/** Longest a typed number can be, with spaces: "+251 911 234 567". */
export const PHONE_MAX_LENGTH = 17;

/** True when the text is a valid Ethiopian mobile number. */
export function isEthiopianPhone(value: string): boolean {
  return ET_PHONE.test(value.replace(/[\s\-()]/g, ''));
}

/**
 * Cleans text as it is typed: digits and spaces only, a "+" only at the start,
 * and no more digits than the format allows (12 after "+", otherwise 10).
 */
export function sanitizePhoneInput(value: string): string {
  const plus = value.trimStart().startsWith('+');
  const maxDigits = plus ? 12 : 10;
  let digits = 0;
  let out = '';
  for (const ch of value.replace(/[^\d ]/g, '')) {
    if (ch === ' ') {
      if (out && !out.endsWith(' ')) out += ' ';
      continue;
    }
    if (digits >= maxDigits) break;
    out += ch;
    digits++;
  }
  return (plus ? '+' : '') + out.trimStart();
}
