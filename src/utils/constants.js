export const PACK_OPTIONS = [
  { key: 'Single Nos', label: 'Single Nos', shortLabel: 'Pc', multiplier: 1 },
  { key: 'Pack of 3', label: 'Pack of 3', shortLabel: 'Pk3', multiplier: 3 },
  { key: 'Joint of 12', label: 'Joint of 12', shortLabel: 'J12', multiplier: 12 },
  { key: 'Box/Carton', label: 'Box / Carton', shortLabel: 'Box', multiplier: 24 },
  { key: 'Custom', label: 'Custom Mult.', shortLabel: 'Cst', multiplier: 1 },
];

export const DEFAULT_PACK_TYPES = [
  { label: 'Single Pc', multiplier: 1 },
  { label: 'Pack of 3', multiplier: 3 },
  { label: 'Strip/Joint of 12', multiplier: 12 },
  { label: 'Box/Carton', multiplier: 24 },
];

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export const DEPRECATED_GEMINI_MODELS = new Set([
  'gemini-2.5-flash',
  'gemini-2.0-flash',
]);

export function resolveGeminiModel(model) {
  const clean = String(model || '').trim();
  if (!clean || DEPRECATED_GEMINI_MODELS.has(clean)) {
    return DEFAULT_GEMINI_MODEL;
  }
  return clean;
}

export const DEFAULT_SETTINGS = {
  id: 'default',
  storeName: '',
  storeLocation: '',
  storePhone: '',
  storeTagline: '',
  invoicePrefix: 'INV',
  thermalWidth: 58,
  geminiModel: DEFAULT_GEMINI_MODEL,
};

export function formatINR(value, decimals = 2) {
  const num = Number(value) || 0;
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);
}

export function formatINRCompact(value) {
  const num = Number(value) || 0;
  const isWhole = Math.abs(num - Math.round(num)) < 0.005;
  return formatINR(num, isWhole ? 0 : 2);
}

export function formatDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatDateOnly(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getTodayKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getPackShortLabel(packKey, multiplier) {
  const mult = Number(multiplier) || 1;
  if (packKey === 'Single Nos' || packKey === 'Single Pc') return 'Pc';
  if (packKey === 'Pack of 3') return 'Pk3';
  if (packKey === 'Joint of 12' || packKey === 'Strip/Joint of 12') return 'J12';
  if (packKey === 'Box/Carton') return `Box(${mult})`;
  return mult > 1 ? `x${mult}` : 'Pc';
}

export function normalizePackKey(defaultPackType) {
  if (!defaultPackType) return 'Single Nos';
  const lower = defaultPackType.toLowerCase();
  if (lower.includes('joint') || lower.includes('strip') || lower.includes('12')) return 'Joint of 12';
  if (lower.includes('pack of 3') || lower.includes('3')) return 'Pack of 3';
  if (lower.includes('box') || lower.includes('carton')) return 'Box/Carton';
  return 'Single Nos';
}

export function generateBillNo(existingBills = [], prefix = 'INV') {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const datePart = `${y}${m}${d}`;
  const fullPrefix = `${prefix}-${datePart}-`;
  let maxSeq = 0;
  for (const b of existingBills) {
    if (b.billNo && b.billNo.startsWith(fullPrefix)) {
      const seq = parseInt(b.billNo.slice(fullPrefix.length), 10);
      if (!Number.isNaN(seq) && seq > maxSeq) maxSeq = seq;
    }
  }
  return `${fullPrefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

export function createId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}
