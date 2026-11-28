import crypto from 'node:crypto';

export interface QrTokenPayload {
  v: 1;
  sid: string;
  slot: number;
  iat: number;
  exp: number;
  nonce: string;
}

export interface QrTokenResult {
  token: string;
  payload: QrTokenPayload;
  secondsRemaining: number;
  windowSeconds: number;
}

export interface QrVerificationResult {
  valid: boolean;
  reason?: 'MALFORMED_TOKEN' | 'INVALID_SIGNATURE' | 'TOKEN_EXPIRED' | 'ROTATED_OUT' | 'SESSION_MISMATCH';
  message: string;
  payload?: QrTokenPayload;
}

const DEFAULT_HMAC_SECRET = process.env.QR_HMAC_SECRET || 'unibl-qr-distributed-hmac-secret-2026-prod';

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padLen = (4 - (input.length % 4)) % 4;
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
  return Buffer.from(padded, 'base64').toString('utf8');
}

function signData(data: string, secret: string): string {
  return base64UrlEncode(
    crypto.createHmac('sha256', secret).update(data).digest()
  );
}

export function getWindowSlot(nowMs: number, refreshSeconds: number): {
  slot: number;
  slotStartMs: number;
  slotEndMs: number;
  secondsRemaining: number;
} {
  const safeWindowSec = Math.max(5, Math.min(300, refreshSeconds));
  const windowMs = safeWindowSec * 1000;
  const slot = Math.floor(nowMs / windowMs);
  const slotStartMs = slot * windowMs;
  const slotEndMs = slotStartMs + windowMs;
  const secondsRemaining = Math.max(1, Math.ceil((slotEndMs - nowMs) / 1000));
  return { slot, slotStartMs, slotEndMs, secondsRemaining };
}

export function generateRotatingQrToken(
  sessionId: string,
  refreshSeconds: number,
  nowMs = Date.now(),
  secret = DEFAULT_HMAC_SECRET
): QrTokenResult {
  const { slot, slotStartMs, slotEndMs, secondsRemaining } = getWindowSlot(nowMs, refreshSeconds);
  const nonce = crypto
    .createHmac('sha256', secret)
    .update(`${sessionId}:${slot}`)
    .digest('hex')
    .slice(0, 12);

  const payload: QrTokenPayload = {
    v: 1,
    sid: sessionId,
    slot,
    iat: slotStartMs,
    exp: slotEndMs,
    nonce,
  };

  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = signData(encodedPayload, secret);
  return {
    token: `QR1.${encodedPayload}.${signature}`,
    payload,
    secondsRemaining,
    windowSeconds: Math.max(5, Math.min(300, refreshSeconds)),
  };
}

export function verifyRotatingQrToken(
  token: string,
  expectedSessionId: string | null,
  refreshSeconds: number,
  nowMs = Date.now(),
  allowPreviousWindowGrace = false,
  secret = DEFAULT_HMAC_SECRET
): QrVerificationResult {
  const trimmed = token.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 3 || parts[0] !== 'QR1') {
    return {
      valid: false,
      reason: 'MALFORMED_TOKEN',
      message: 'Neispravan format QR tokena.',
    };
  }

  const [, encodedPayload, providedSig] = parts;
  const expectedSig = signData(encodedPayload, secret);

  const providedBuf = Buffer.from(providedSig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return {
      valid: false,
      reason: 'INVALID_SIGNATURE',
      message: 'Kriptografski potpis QR tokena nije validan (moguć pokušaj falsifikovanja).',
    };
  }

  let payload: QrTokenPayload;
  try {
    payload = JSON.parse(base64UrlDecode(encodedPayload)) as QrTokenPayload;
  } catch {
    return {
      valid: false,
      reason: 'MALFORMED_TOKEN',
      message: 'QR token nije čitljiv.',
    };
  }

  if (expectedSessionId && payload.sid !== expectedSessionId) {
    return {
      valid: false,
      reason: 'SESSION_MISMATCH',
      message: 'QR token ne pripada traženoj sesiji.',
      payload,
    };
  }

  const { slot: currentSlot } = getWindowSlot(nowMs, refreshSeconds);
  const graceSlots = allowPreviousWindowGrace ? 1 : 0;

  if (payload.slot < currentSlot - graceSlots) {
    return {
      valid: false,
      reason: 'ROTATED_OUT',
      message: 'QR kod je rotiran i više nije važeći. Skenirajte najnoviji kod sa platna.',
      payload,
    };
  }

  if (!allowPreviousWindowGrace && nowMs > payload.exp) {
    return {
      valid: false,
      reason: 'TOKEN_EXPIRED',
      message: 'Vremenski prozor QR tokena je istekao.',
      payload,
    };
  }

  return {
    valid: true,
    message: 'QR token je kriptografski validan.',
    payload,
  };
}
