/**
 * Validates a card number using the Luhn algorithm (ISO/IEC 7812-1).
 * Strips spaces/dashes before validation.
 */
export function isValidLuhn(cardNumber: string): boolean {
  const digits = cardNumber.replace(/[\s-]/g, '');

  if (!/^\d{13,19}$/.test(digits)) {
    return false;
  }

  let sum = 0;
  let shouldDouble = false;

  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = parseInt(digits[i], 10);

    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }

    sum += digit;
    shouldDouble = !shouldDouble;
  }

  return sum % 10 === 0;
}

/**
 * Detects card brand from the BIN (first 6 digits).
 */
export function detectCardBrand(cardNumber: string): string {
  const digits = cardNumber.replace(/[\s-]/g, '');

  if (/^4/.test(digits)) return 'visa';
  if (/^5[1-5]/.test(digits)) return 'mastercard';
  if (/^3[47]/.test(digits)) return 'amex';
  if (/^6(?:011|5)/.test(digits)) return 'discover';
  if (/^35(?:2[89]|[3-8])/.test(digits)) return 'jcb';
  if (/^3(?:0[0-5]|[68])/.test(digits)) return 'diners';

  return 'unknown';
}
