import { isValidLuhn, detectCardBrand } from './luhn';

describe('Luhn Algorithm', () => {
  describe('isValidLuhn', () => {
    it('should validate a correct Visa number', () => {
      expect(isValidLuhn('4532015112830366')).toBe(true);
    });

    it('should validate a correct Mastercard number', () => {
      expect(isValidLuhn('5425233430109903')).toBe(true);
    });

    it('should validate with spaces', () => {
      expect(isValidLuhn('4532 0151 1283 0366')).toBe(true);
    });

    it('should validate with dashes', () => {
      expect(isValidLuhn('4532-0151-1283-0366')).toBe(true);
    });

    it('should reject an invalid number', () => {
      expect(isValidLuhn('1234567890123456')).toBe(false);
    });

    it('should reject too short', () => {
      expect(isValidLuhn('123456')).toBe(false);
    });

    it('should reject non-numeric', () => {
      expect(isValidLuhn('abcd1234efgh5678')).toBe(false);
    });

    it('should reject empty string', () => {
      expect(isValidLuhn('')).toBe(false);
    });

    // Amex test number
    it('should validate Amex', () => {
      expect(isValidLuhn('371449635398431')).toBe(true);
    });
  });

  describe('detectCardBrand', () => {
    it('should detect Visa', () => {
      expect(detectCardBrand('4532015112830366')).toBe('visa');
    });

    it('should detect Mastercard', () => {
      expect(detectCardBrand('5425233430109903')).toBe('mastercard');
    });

    it('should detect Amex', () => {
      expect(detectCardBrand('371449635398431')).toBe('amex');
    });

    it('should detect Discover', () => {
      expect(detectCardBrand('6011111111111117')).toBe('discover');
    });

    it('should return unknown for unrecognized', () => {
      expect(detectCardBrand('9999999999999999')).toBe('unknown');
    });
  });
});
