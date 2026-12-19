import { createClient } from '@supabase/supabase-js';
import { DEFAULT_SETTINGS, formatDateOnly, resolveGeminiModel } from '../utils/constants.js';

const STORAGE_KEY = 'inventory_billing_state_v2';
const CLOUD_CONFIG_KEY = 'inventory_billing_cloud_config_v1';
const LOCAL_ADMIN_KEY = 'inventory_billing_local_admin_v1';
const LOCAL_SESSION_KEY = 'inventory_billing_local_unlocked_v1';
const LEGACY_KEY_PATTERNS = {
  state: /^[a-z0-9]{2,6}_[a-z0-9]+_state_v1$/i,
  cloudConfig: /^[a-z0-9]{2,6}_[a-z0-9]+_cloud_config_v1$/i,
  localAdmin: /^[a-z0-9]{2,6}_[a-z0-9]+_local_admin_v1$/i,
  localSession: /^[a-z0-9]{2,6}_[a-z0-9]+_local_unlocked_v1$/i,
};

function findLegacyKey(storage, kind) {
  const pattern = LEGACY_KEY_PATTERNS[kind];
  if (!pattern) return null;
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key && pattern.test(key)) return key;
  }
  return null;
}

function getStoredValue(storage, key, legacyKind) {
  const value = storage.getItem(key);
  if (value !== null) return value;
  const legacyKey = findLegacyKey(storage, legacyKind);
  return legacyKey ? storage.getItem(legacyKey) : null;
}

// SHA-256 password hashing (Web Crypto API) for local offline lock mode
export async function hashPassword(password, salt = '') {
  const input = `${salt}:${password}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback simple hash if Web Crypto unavailable (e.g. insecure LAN HTTP)
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

export function getLocalAdminAuth() {
  try {
    const raw = getStoredValue(localStorage, LOCAL_ADMIN_KEY, 'localAdmin');
    const legacyKey = findLegacyKey(localStorage, 'localAdmin');
    if (raw && !localStorage.getItem(LOCAL_ADMIN_KEY)) {
      localStorage.setItem(LOCAL_ADMIN_KEY, raw);
      if (legacyKey) localStorage.removeItem(legacyKey);
    }
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveLocalAdminAuth(auth) {
  if (!auth) {
    localStorage.removeItem(LOCAL_ADMIN_KEY);
    const legacyKey = findLegacyKey(localStorage, 'localAdmin');
    if (legacyKey) localStorage.removeItem(legacyKey);
  } else {
    localStorage.setItem(LOCAL_ADMIN_KEY, JSON.stringify(auth));
  }
}

export function isLocalSessionUnlocked() {
  try {
    return getStoredValue(sessionStorage, LOCAL_SESSION_KEY, 'localSession') === 'true';
  } catch {
    return false;
  }
}

export function setLocalSessionUnlocked(val) {
  try {
    if (val) sessionStorage.setItem(LOCAL_SESSION_KEY, 'true');
    else sessionStorage.removeItem(LOCAL_SESSION_KEY);
    const legacyKey = findLegacyKey(sessionStorage, 'localSession');
    if (legacyKey) sessionStorage.removeItem(legacyKey);
  } catch {
    // ignore
  }
}

// Load initial local config (env vars take default, localStorage overrides)
export function getCloudConfig() {
  let saved = {};
  try {
    saved = JSON.parse(getStoredValue(localStorage, CLOUD_CONFIG_KEY, 'cloudConfig') || '{}');
    if (Object.keys(saved).length && !localStorage.getItem(CLOUD_CONFIG_KEY)) {
      const legacyKey = findLegacyKey(localStorage, 'cloudConfig');
      localStorage.setItem(CLOUD_CONFIG_KEY, JSON.stringify(saved));
      if (legacyKey) localStorage.removeItem(legacyKey);
    }
  } catch {
    saved = {};
  }
  return {
    supabaseUrl: saved.supabaseUrl ?? import.meta.env.VITE_SUPABASE_URL ?? '',
    supabaseAnonKey: saved.supabaseAnonKey ?? import.meta.env.VITE_SUPABASE_ANON_KEY ?? '',
    geminiApiKey: saved.geminiApiKey ?? import.meta.env.VITE_GEMINI_API_KEY ?? '',
    geminiModel: resolveGeminiModel(saved.geminiModel),
  };
}

export function saveCloudConfig(config) {
  localStorage.setItem(CLOUD_CONFIG_KEY, JSON.stringify(config));
  resetSupabaseClient();
}

let cachedClient = null;
let cachedConfigSig = '';

export function resetSupabaseClient() {
  cachedClient = null;
  cachedConfigSig = '';
}

export function getSupabaseClient() {
  const cfg = getCloudConfig();
  const url = (cfg.supabaseUrl || '').trim();
  const key = (cfg.supabaseAnonKey || '').trim();
  if (!url || !key || url.includes('your-project-ref')) return null;

  const sig = `${url}|${key}`;
  if (cachedClient && cachedConfigSig === sig) return cachedClient;
  try {
    cachedClient = createClient(url, key, {
      realtime: { params: { eventsPerSecond: 10 } },
    });
    cachedConfigSig = sig;
    return cachedClient;
  } catch {
    return null;
  }
}

function emptyLocalState() {
  return {
    products: [],
    bills: [],
    purchaseBills: [],
    settings: DEFAULT_SETTINGS,
    lastSyncedAt: null,
    pendingSync: false,
  };
}

function scopedStorageKey(scope) {
  return `${STORAGE_KEY}:${encodeURIComponent(scope)}`;
}

export function loadLocalState(scope = 'local') {
  try {
    const raw =
      localStorage.getItem(scopedStorageKey(scope)) ||
      (scope.startsWith('local:')
        ? localStorage.getItem(STORAGE_KEY) ||
          (() => {
            const legacyKey = findLegacyKey(localStorage, 'state');
            return legacyKey ? localStorage.getItem(legacyKey) : null;
          })()
        : null);
    if (!raw) return emptyLocalState();
    const parsed = JSON.parse(raw);
    return {
      products: Array.isArray(parsed.products) ? parsed.products : [],
      bills: Array.isArray(parsed.bills) ? parsed.bills : [],
      purchaseBills: Array.isArray(parsed.purchaseBills) ? parsed.purchaseBills : [],
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
      lastSyncedAt: parsed.lastSyncedAt || null,
      pendingSync: Boolean(parsed.pendingSync),
    };
  } catch {
    return emptyLocalState();
  }
}

export function saveLocalState(state, scope = 'local') {
  try {
    localStorage.setItem(scopedStorageKey(scope), JSON.stringify(state));
  } catch (err) {
    console.warn('Could not save state to localStorage:', err);
  }
}

async function getOwnerId(client) {
  const { data, error } = await client.auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error('Sign in before syncing company data.');
  return data.user.id;
}

// Snake_case <-> camelCase mappers for Supabase
export const toDbProduct = (p, ownerId) => ({
  id: p.id,
  owner_id: ownerId,
  name: p.name,
  brand: p.brand || 'Other',
  barcode: p.barcode || '',
  default_pack_type: p.defaultPackType || 'Single Pc',
  default_multiplier: Number(p.defaultMultiplier) || 1,
  mrp: Number(p.mrp) || 0,
  ptr: Number(p.ptr) || 0,
  purchase_price: Number(p.purchasePrice) || 0,
  stock_qty: Number(p.stockQty) || 0,
  low_stock_threshold: Number(p.lowStockThreshold ?? 12),
  updated_at: new Date().toISOString(),
});

export const fromDbProduct = (r) => ({
  id: r.id,
  name: r.name,
  brand: r.brand || 'Other',
  barcode: r.barcode || '',
  defaultPackType: r.default_pack_type || 'Single Pc',
  defaultMultiplier: Number(r.default_multiplier) || 1,
  mrp: Number(r.mrp) || 0,
  ptr: Number(r.ptr) || 0,
  purchasePrice: Number(r.purchase_price) || 0,
  stockQty: Number(r.stock_qty) || 0,
  lowStockThreshold: Number(r.low_stock_threshold ?? 12),
});

export const toDbBill = (b, ownerId) => ({
  id: b.id,
  owner_id: ownerId,
  bill_no: b.billNo,
  retailer_name: b.retailerName || 'Cash Sale',
  retailer_phone: b.retailerPhone || '',
  is_cash_sale: Boolean(b.isCashSale),
  subtotal: Number(b.subtotal) || 0,
  discount: Number(b.discount) || 0,
  previous_balance: Number(b.previousBalance) || 0,
  grand_total: Number(b.grandTotal) || 0,
  total_items: Number(b.totalItems) || 0,
  total_base_units: Number(b.totalBaseUnits) || 0,
  total_mrp: Number(b.totalMrp) || 0,
  notes: b.notes || '',
  items: b.items || [],
  created_at: b.createdAt || new Date().toISOString(),
  updated_at: b.updatedAt || new Date().toISOString(),
});

export const fromDbBill = (r) => ({
  id: r.id,
  billNo: r.bill_no,
  retailerName: r.retailer_name || 'Cash Sale',
  retailerPhone: r.retailer_phone || '',
  isCashSale: Boolean(r.is_cash_sale),
  subtotal: Number(r.subtotal) || 0,
  discount: Number(r.discount) || 0,
  previousBalance: Number(r.previous_balance) || 0,
  grandTotal: Number(r.grand_total) || 0,
  totalItems: Number(r.total_items) || 0,
  totalBaseUnits: Number(r.total_base_units) || 0,
  totalMrp: Number(r.total_mrp) || 0,
  notes: r.notes || '',
  items: Array.isArray(r.items) ? r.items : [],
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export const toDbPurchaseBill = (pb, ownerId) => ({
  id: pb.id,
  owner_id: ownerId,
  supplier_name: pb.supplierName || '',
  invoice_no: pb.invoiceNo || '',
  invoice_date: pb.invoiceDate || '',
  total_amount: Number(pb.totalAmount) || 0,
  items: pb.items || [],
  created_at: pb.createdAt || new Date().toISOString(),
});

export const fromDbPurchaseBill = (r) => ({
  id: r.id,
  supplierName: r.supplier_name || '',
  invoiceNo: r.invoice_no || '',
  invoiceDate: r.invoice_date || '',
  totalAmount: Number(r.total_amount) || 0,
  items: Array.isArray(r.items) ? r.items : [],
  createdAt: r.created_at,
});

export const toDbSettings = (s, ownerId) => ({
  id: 'default',
  owner_id: ownerId,
  store_name: s.storeName || '',
  store_location: s.storeLocation || '',
  store_phone: s.storePhone || '',
  store_tagline: s.storeTagline || '',
  invoice_prefix: s.invoicePrefix || 'INV',
  thermal_width: Number(s.thermalWidth) === 80 ? 80 : 58,
  updated_at: new Date().toISOString(),
});

export const fromDbSettings = (r) => ({
  ...DEFAULT_SETTINGS,
  storeName: r.store_name || DEFAULT_SETTINGS.storeName,
  storeLocation: r.store_location || DEFAULT_SETTINGS.storeLocation,
  storePhone: r.store_phone || '',
  storeTagline: r.store_tagline || DEFAULT_SETTINGS.storeTagline,
  invoicePrefix: r.invoice_prefix || 'INV',
  thermalWidth: Number(r.thermal_width) === 80 ? 80 : 58,
});

export async function pullAllFromSupabase() {
  const client = getSupabaseClient();
  if (!client) return null;
  const ownerId = await getOwnerId(client);

  const [prodRes, billRes, purRes, setRes] = await Promise.all([
    client.from('products').select('*').eq('owner_id', ownerId).order('name'),
    client.from('bills').select('*').eq('owner_id', ownerId).order('created_at', { ascending: false }).limit(500),
    client.from('purchase_bills').select('*').eq('owner_id', ownerId).order('created_at', { ascending: false }).limit(200),
    client.from('store_settings').select('*').eq('owner_id', ownerId).eq('id', 'default').maybeSingle(),
  ]);

  if (prodRes.error) throw prodRes.error;
  if (billRes.error) throw billRes.error;
  if (purRes.error) throw purRes.error;
  if (setRes.error) throw setRes.error;

  return {
    products: (prodRes.data || []).map(fromDbProduct),
    bills: (billRes.data || []).map(fromDbBill),
    purchaseBills: (purRes.data || []).map(fromDbPurchaseBill),
    settings: setRes.data ? fromDbSettings(setRes.data) : null,
  };
}

export async function pushAllToSupabase(state) {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured yet.');
  const ownerId = await getOwnerId(client);

  if (state.products.length > 0) {
    const { error } = await client
      .from('products')
      .upsert(state.products.map((product) => toDbProduct(product, ownerId)), {
        onConflict: 'owner_id,id',
      });
    if (error) throw error;
  }
  if (state.bills.length > 0) {
    const { error } = await client
      .from('bills')
      .upsert(state.bills.map((bill) => toDbBill(bill, ownerId)), {
        onConflict: 'owner_id,id',
      });
    if (error) throw error;
  }
  if (state.purchaseBills.length > 0) {
    const { error } = await client
      .from('purchase_bills')
      .upsert(state.purchaseBills.map((bill) => toDbPurchaseBill(bill, ownerId)), {
        onConflict: 'owner_id,id',
      });
    if (error) throw error;
  }
  const { error: setErr } = await client
    .from('store_settings')
    .upsert(toDbSettings(state.settings, ownerId), { onConflict: 'owner_id,id' });
  if (setErr) throw setErr;
}

export async function syncUpsertProduct(product) {
  const client = getSupabaseClient();
  if (!client) return;
  const ownerId = await getOwnerId(client);
  const { error } = await client.from('products').upsert(toDbProduct(product, ownerId), {
    onConflict: 'owner_id,id',
  });
  if (error) throw error;
}

export async function syncUpsertProducts(products) {
  const client = getSupabaseClient();
  if (!client || !products.length) return;
  const ownerId = await getOwnerId(client);
  const { error } = await client
    .from('products')
    .upsert(products.map((product) => toDbProduct(product, ownerId)), {
      onConflict: 'owner_id,id',
    });
  if (error) throw error;
}

export async function syncDeleteProduct(productId) {
  const client = getSupabaseClient();
  if (!client) return;
  const ownerId = await getOwnerId(client);
  const { error } = await client.from('products').delete().eq('owner_id', ownerId).eq('id', productId);
  if (error) throw error;
}

export async function syncUpsertBill(bill) {
  const client = getSupabaseClient();
  if (!client) return;
  const ownerId = await getOwnerId(client);
  const { error } = await client.from('bills').upsert(toDbBill(bill, ownerId), {
    onConflict: 'owner_id,id',
  });
  if (error) throw error;
}

export async function syncDeleteBill(billId) {
  const client = getSupabaseClient();
  if (!client) return;
  const ownerId = await getOwnerId(client);
  const { error } = await client.from('bills').delete().eq('owner_id', ownerId).eq('id', billId);
  if (error) throw error;
}

export async function syncUpsertPurchaseBill(pb) {
  const client = getSupabaseClient();
  if (!client) return;
  const ownerId = await getOwnerId(client);
  const { error } = await client.from('purchase_bills').upsert(toDbPurchaseBill(pb, ownerId), {
    onConflict: 'owner_id,id',
  });
  if (error) throw error;
}

export async function syncUpsertSettings(settings) {
  const client = getSupabaseClient();
  if (!client) return;
  const ownerId = await getOwnerId(client);
  const { error } = await client.from('store_settings').upsert(toDbSettings(settings, ownerId), {
    onConflict: 'owner_id,id',
  });
  if (error) throw error;
}

// CSV / Excel Export utilities (UTF-8 BOM ensures Excel renders ₹ cleanly)
function downloadCsv(filename, headers, rows) {
  const escapeCell = (val) => {
    const s = String(val ?? '');
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const lines = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))];
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportInventoryCsv(products) {
  const today = new Date().toISOString().slice(0, 10);
  downloadCsv(
    `Inventory_${today}.csv`,
    [
      'Product Name',
      'Brand',
      'Barcode/QR',
      'Default Pack Type',
      'Multiplier',
      'MRP (₹)',
      'Retailer PTR (₹)',
      'Purchase Price (₹)',
      'Stock Qty (Base Units)',
      'Low Stock Alert At',
      'Stock Value @ Purchase (₹)',
    ],
    products.map((p) => [
      p.name,
      p.brand,
      p.barcode,
      p.defaultPackType,
      p.defaultMultiplier,
      p.mrp,
      p.ptr,
      p.purchasePrice,
      p.stockQty,
      p.lowStockThreshold,
      ((Number(p.stockQty) || 0) * (Number(p.purchasePrice) || 0)).toFixed(2),
    ])
  );
}

export function exportSalesCsv(bills, label = 'Sales') {
  const today = new Date().toISOString().slice(0, 10);
  downloadCsv(
    `Billing_${label}_${today}.csv`,
    [
      'Bill No',
      'Date',
      'Retailer Name',
      'Phone',
      'Sale Type',
      'Total Items',
      'Base Units',
      'Subtotal (₹)',
      'Discount (₹)',
      'Prev Balance (₹)',
      'Grand Total (₹)',
      'Notes',
    ],
    bills.map((b) => [
      b.billNo,
      formatDateOnly(b.createdAt),
      b.retailerName,
      b.retailerPhone,
      b.isCashSale ? 'Cash' : 'Party',
      b.totalItems,
      b.totalBaseUnits,
      b.subtotal.toFixed(2),
      b.discount.toFixed(2),
      b.previousBalance.toFixed(2),
      b.grandTotal.toFixed(2),
      b.notes || '',
    ])
  );
}
