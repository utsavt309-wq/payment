import { encrypt, decrypt, hashValue, generateToken } from './encryption';

describe('Encryption Utilities', () => {
  beforeAll(() => {
    // AES-256 requires a 32-byte key = 64 hex characters
    process.env.ENCRYPTION_KEY =
      'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6';
  });

  describe('encrypt and decrypt', () => {
    it('should encrypt and decrypt a card number', () => {
      const cardNumber = '4532015112830366';
      const encrypted = encrypt(cardNumber);
      expect(encrypted).not.toBe(cardNumber);
      expect(encrypted.length).toBeGreaterThan(0);

      const decrypted = decrypt(encrypted);
      expect(decrypted).toBe(cardNumber);
    });

    it('should produce different ciphertext each time (random IV)', () => {
      const plaintext = '4532015112830366';
      const a = encrypt(plaintext);
      const b = encrypt(plaintext);
      expect(a).not.toBe(b);
    });

    it('should fail with tampered ciphertext', () => {
      const encrypted = encrypt('test-value');
      const tampered = encrypted.slice(0, -2) + 'xx';
      expect(() => decrypt(tampered)).toThrow();
    });
  });

  describe('hashValue', () => {
    it('should produce consistent hash for same input', () => {
      const hash1 = hashValue('4532015112830366');
      const hash2 = hashValue('4532015112830366');
      expect(hash1).toBe(hash2);
    });

    it('should produce different hash for different input', () => {
      const hash1 = hashValue('4532015112830366');
      const hash2 = hashValue('5425233430109903');
      expect(hash1).not.toBe(hash2);
    });

    it('should return a 64-char hex string (SHA-256)', () => {
      const hash = hashValue('test');
      expect(hash).toMatch(/^[a-f0-9]{64}$/);
    });
  });

  describe('generateToken', () => {
    it('should generate a 64-char hex token', () => {
      const token = generateToken();
      expect(token).toMatch(/^[a-f0-9]{64}$/);
    });

    it('should generate unique tokens', () => {
      const tokens = new Set(Array.from({ length: 100 }, () => generateToken()));
      expect(tokens.size).toBe(100);
    });
  });
});
