import {
  Account,
  Budget,
  CurrencyCode,
  ExchangeRates,
  FinancialGoal,
  Transaction,
} from '../types/finance';
import {
  isAccountArray,
  isBudgetArray,
  isGoalArray,
  isTransactionArray,
  isValidCurrency,
  isValidRates,
} from '../utils/security';

export interface FinGlobalBackupPayload {
  baseCurrency: CurrencyCode;
  rates: ExchangeRates;
  accounts: Account[];
  transactions: Transaction[];
  budgets: Budget[];
  goals: FinancialGoal[];
  exportedAt: string;
}

export interface EncryptedBackupEnvelope {
  app: 'FinGlobal';
  version: 1;
  algorithm: 'AES-GCM-256';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
  createdAt: string;
  label: string;
  summary: {
    accounts: number;
    transactions: number;
    budgets: number;
    goals: number;
    baseCurrency: CurrencyCode;
  };
}

export interface SavedBackupSnapshot {
  id: string;
  envelope: EncryptedBackupEnvelope;
}

const VAULT_STORAGE_KEY = 'finglobal_encrypted_vault';
const MAX_VAULT_SNAPSHOTS = 15;
const PBKDF2_ITERATIONS = 250_000;
const MIN_ITERATIONS = 100_000;
const MAX_ITERATIONS = 1_000_000;
export const MAX_BACKUP_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
  usage: 'encrypt' | 'decrypt'
): Promise<CryptoKey> {
  if (!window.crypto?.subtle) {
    throw new Error('Web Crypto API indisponível neste navegador (requer contexto seguro HTTPS/localhost).');
  }

  const encoder = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    [usage]
  );
}

export function isEncryptedBackupEnvelope(value: unknown): value is EncryptedBackupEnvelope {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Partial<EncryptedBackupEnvelope>;
  return (
    obj.app === 'FinGlobal' &&
    obj.version === 1 &&
    obj.algorithm === 'AES-GCM-256' &&
    obj.kdf === 'PBKDF2-SHA256' &&
    typeof obj.iterations === 'number' &&
    Number.isInteger(obj.iterations) &&
    obj.iterations >= MIN_ITERATIONS &&
    obj.iterations <= MAX_ITERATIONS &&
    typeof obj.salt === 'string' &&
    obj.salt.length >= 16 &&
    typeof obj.iv === 'string' &&
    obj.iv.length >= 12 &&
    typeof obj.ciphertext === 'string' &&
    obj.ciphertext.length > 0 &&
    typeof obj.createdAt === 'string' &&
    typeof obj.label === 'string' &&
    Boolean(obj.summary && typeof obj.summary === 'object')
  );
}

export function isValidBackupPayload(value: unknown): value is FinGlobalBackupPayload {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Partial<FinGlobalBackupPayload>;
  return (
    isValidCurrency(obj.baseCurrency) &&
    isValidRates(obj.rates) &&
    isAccountArray(obj.accounts) &&
    isTransactionArray(obj.transactions) &&
    isBudgetArray(obj.budgets) &&
    isGoalArray(obj.goals)
  );
}

export async function encryptBackupPayload(
  payload: FinGlobalBackupPayload,
  passphrase: string,
  label?: string
): Promise<EncryptedBackupEnvelope> {
  if (passphrase.length < 8) {
    throw new Error('Use uma senha de criptografia com pelo menos 8 caracteres.');
  }

  const salt = new Uint8Array(new ArrayBuffer(16));
  const iv = new Uint8Array(new ArrayBuffer(12));
  window.crypto.getRandomValues(salt);
  window.crypto.getRandomValues(iv);

  const key = await deriveAesKey(passphrase, salt, PBKDF2_ITERATIONS, 'encrypt');
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const encryptedBuffer = await window.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);

  const now = new Date().toISOString();
  const cleanLabel =
    label?.trim().slice(0, 80) ||
    `Backup ${new Date().toLocaleDateString('pt-BR')} ${new Date().toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    })}`;

  return {
    app: 'FinGlobal',
    version: 1,
    algorithm: 'AES-GCM-256',
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuffer)),
    createdAt: now,
    label: cleanLabel,
    summary: {
      accounts: payload.accounts.length,
      transactions: payload.transactions.length,
      budgets: payload.budgets.length,
      goals: payload.goals.length,
      baseCurrency: payload.baseCurrency,
    },
  };
}

export async function decryptBackupEnvelope(
  envelope: EncryptedBackupEnvelope,
  passphrase: string
): Promise<FinGlobalBackupPayload> {
  if (!isEncryptedBackupEnvelope(envelope)) {
    throw new Error('Formato de arquivo de backup inválido ou incompatível com o FinGlobal.');
  }
  if (!passphrase) {
    throw new Error('Informe a senha utilizada ao criar este backup.');
  }

  let salt: Uint8Array<ArrayBuffer>;
  let iv: Uint8Array<ArrayBuffer>;
  let ciphertext: Uint8Array<ArrayBuffer>;
  try {
    salt = base64ToBytes(envelope.salt);
    iv = base64ToBytes(envelope.iv);
    ciphertext = base64ToBytes(envelope.ciphertext);
  } catch {
    throw new Error('Os dados criptografados do backup estão corrompidos.');
  }

  const key = await deriveAesKey(passphrase, salt, envelope.iterations, 'decrypt');

  let decryptedBuffer: ArrayBuffer;
  try {
    decryptedBuffer = await window.crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
  } catch {
    throw new Error('Senha incorreta ou arquivo de backup adulterado/corrompido.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(decryptedBuffer));
  } catch {
    throw new Error('O conteúdo descriptografado não é um JSON válido.');
  }

  if (!isValidBackupPayload(parsed)) {
    throw new Error('O backup foi descriptografado, mas contém estrutura de dados inválida.');
  }

  return parsed;
}

export function downloadEncryptedBackupFile(envelope: EncryptedBackupEnvelope): void {
  const safeSlug = envelope.label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const datePart = envelope.createdAt.split('T')[0] || new Date().toISOString().split('T')[0];
  const fileName = `${safeSlug || 'backup'}_finglobal_${datePart}.finglobal.json`;

  const blob = new Blob([JSON.stringify(envelope, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', objectUrl);
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(objectUrl);
}

export function listSavedVaultSnapshots(): SavedBackupSnapshot[] {
  try {
    const raw = localStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedBackupSnapshot =>
        Boolean(
          item &&
            typeof item === 'object' &&
            typeof (item as SavedBackupSnapshot).id === 'string' &&
            isEncryptedBackupEnvelope((item as SavedBackupSnapshot).envelope)
        )
    );
  } catch {
    return [];
  }
}

export function saveVaultSnapshot(envelope: EncryptedBackupEnvelope): SavedBackupSnapshot[] {
  const existing = listSavedVaultSnapshots();
  const next: SavedBackupSnapshot[] = [
    { id: `snap-${Date.now()}`, envelope },
    ...existing,
  ].slice(0, MAX_VAULT_SNAPSHOTS);

  try {
    localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    throw new Error(
      'Espaço insuficiente no armazenamento local do navegador. Exclua backups antigos ou baixe o arquivo JSON.'
    );
  }
  return next;
}

export function deleteVaultSnapshot(id: string): SavedBackupSnapshot[] {
  const next = listSavedVaultSnapshots().filter((s) => s.id !== id);
  try {
    localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage write errors
  }
  return next;
}

export function validateStorageEndpointUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Informe uma URL válida (ex.: https://api.seudominio.com/backup).');
  }

  const isLocalDev =
    parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');

  if (parsed.protocol !== 'https:' && !isLocalDev) {
    throw new Error('Por segurança, a API de armazenamento deve usar HTTPS (ou localhost para testes locais).');
  }

  return parsed.toString();
}

export async function uploadEncryptedBackupToApi(
  endpointUrl: string,
  envelope: EncryptedBackupEnvelope,
  method: 'PUT' | 'POST',
  bearerToken?: string
): Promise<void> {
  const safeUrl = validateStorageEndpointUrl(endpointUrl);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (bearerToken?.trim()) {
    headers['Authorization'] = `Bearer ${bearerToken.trim()}`;
  }

  const response = await fetch(safeUrl, {
    method,
    headers,
    body: JSON.stringify(envelope),
  });

  if (!response.ok) {
    throw new Error(`Falha ao enviar backup para a API (HTTP ${response.status}).`);
  }
}

export async function fetchEncryptedBackupFromApi(
  endpointUrl: string,
  bearerToken?: string
): Promise<EncryptedBackupEnvelope> {
  const safeUrl = validateStorageEndpointUrl(endpointUrl);
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (bearerToken?.trim()) {
    headers['Authorization'] = `Bearer ${bearerToken.trim()}`;
  }

  const response = await fetch(safeUrl, {
    method: 'GET',
    headers,
  });

  if (!response.ok) {
    throw new Error(`Falha ao baixar backup da API (HTTP ${response.status}).`);
  }

  const data: unknown = await response.json();
  // Support direct envelope or common wrapper like { record: envelope } (e.g., JSONBin)
  const candidate =
    isEncryptedBackupEnvelope(data)
      ? data
      : data && typeof data === 'object' && 'record' in data
      ? (data as { record: unknown }).record
      : null;

  if (!isEncryptedBackupEnvelope(candidate)) {
    throw new Error('A resposta da API não contém um envelope de backup criptografado válido do FinGlobal.');
  }

  return candidate;
}
