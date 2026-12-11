import { MindMapDocument } from '../types/mindmap';
import { validateAndNormalizeDocument, validateWorkspaceBackup } from './treeOps';

export interface EncryptedBackupEnvelope {
  format: 'otg-encrypted-v1';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
}

const PBKDF2_ITERATIONS = 120000;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function toArrayBuffer(view: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);
  return copy.buffer;
}

async function deriveAesKey(
  password: string,
  salt: Uint8Array,
  iterations: number
): Promise<CryptoKey> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API is unavailable in this environment.');
  }
  const enc = new TextEncoder();
  const baseKey = await subtle.importKey(
    'raw',
    toArrayBuffer(enc.encode(password)),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export function isEncryptedBackupContent(rawText: string): boolean {
  try {
    const parsed = JSON.parse(rawText);
    return Boolean(
      parsed &&
        typeof parsed === 'object' &&
        parsed.format === 'otg-encrypted-v1' &&
        typeof parsed.ciphertext === 'string'
    );
  } catch {
    return false;
  }
}

export async function encryptBackupPayload(
  maps: MindMapDocument[],
  password: string
): Promise<string> {
  const cleanPass = password;
  if (!cleanPass || cleanPass.length < 4) {
    throw new Error('Password must be at least 4 characters.');
  }
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto encryption is unavailable in this browser.');
  }
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(cleanPass, salt, PBKDF2_ITERATIONS);

  const payload = JSON.stringify({
    version: 1,
    exportedAt: Date.now(),
    maps,
  });
  const encoded = new TextEncoder().encode(payload);
  const cipherBuf = await subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(encoded)
  );

  const envelope: EncryptedBackupEnvelope = {
    format: 'otg-encrypted-v1',
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(cipherBuf)),
  };
  return JSON.stringify(envelope, null, 2);
}

export async function decryptBackupPayload(
  rawText: string,
  password: string
): Promise<MindMapDocument[]> {
  if (!password) {
    throw new Error('Password is required to decrypt this backup.');
  }
  let envelope: Partial<EncryptedBackupEnvelope>;
  try {
    envelope = JSON.parse(rawText) as Partial<EncryptedBackupEnvelope>;
  } catch {
    throw new Error('Invalid encrypted backup file.');
  }
  if (
    envelope.format !== 'otg-encrypted-v1' ||
    !envelope.salt ||
    !envelope.iv ||
    !envelope.ciphertext
  ) {
    throw new Error('Unsupported encrypted backup format.');
  }

  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto decryption is unavailable in this browser.');
  }

  try {
    const salt = base64ToBytes(envelope.salt);
    const iv = base64ToBytes(envelope.iv);
    const ciphertext = base64ToBytes(envelope.ciphertext);
    const iterations =
      typeof envelope.iterations === 'number' && envelope.iterations >= 10000
        ? envelope.iterations
        : PBKDF2_ITERATIONS;

    const key = await deriveAesKey(password, salt, iterations);
    const plainBuf = await subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv) },
      key,
      toArrayBuffer(ciphertext)
    );
    const plainStr = new TextDecoder().decode(plainBuf);
    const parsed = JSON.parse(plainStr);
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.maps)) {
      return validateWorkspaceBackup(parsed);
    }
    return [validateAndNormalizeDocument(parsed)];
  } catch {
    throw new Error('Incorrect password or corrupted encrypted backup.');
  }
}
