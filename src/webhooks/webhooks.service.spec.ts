import * as crypto from 'crypto';

describe('Webhook Signature Verification', () => {
  const WEBHOOK_SECRET = 'test-webhook-secret';

  beforeAll(() => {
    process.env.WEBHOOK_SECRET = WEBHOOK_SECRET;
  });

  function signPayload(payload: Record<string, unknown>): string {
    const body = JSON.stringify(payload);
    return crypto.createHmac('sha256', WEBHOOK_SECRET).update(body).digest('hex');
  }

  function verifySignature(
    payload: Record<string, unknown>,
    providedSignature: string,
  ): boolean {
    const expected = signPayload(payload);
    const sigBuffer = Buffer.from(providedSignature, 'hex');
    const expectedBuffer = Buffer.from(expected, 'hex');

    if (sigBuffer.length !== expectedBuffer.length) return false;
    return crypto.timingSafeEqual(sigBuffer, expectedBuffer);
  }

  it('should verify a valid signature', () => {
    const payload = { transactionId: '123', status: 'CAPTURED' };
    const sig = signPayload(payload);
    expect(verifySignature(payload, sig)).toBe(true);
  });

  it('should reject an invalid signature', () => {
    const payload = { transactionId: '123', status: 'CAPTURED' };
    const badSig = crypto.randomBytes(32).toString('hex');
    expect(verifySignature(payload, badSig)).toBe(false);
  });

  it('should reject a tampered payload', () => {
    const original = { transactionId: '123', status: 'CAPTURED' };
    const sig = signPayload(original);
    const tampered = { transactionId: '123', status: 'FAILED' };
    expect(verifySignature(tampered, sig)).toBe(false);
  });

  it('should produce consistent signatures for same payload', () => {
    const payload = { amount: 100, currency: 'USD' };
    expect(signPayload(payload)).toBe(signPayload(payload));
  });
});
