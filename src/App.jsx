import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ReceiptText,
  Package,
  Sparkles,
  History,
  Settings,
  Cloud,
  CloudOff,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  LogOut,
  Store,
} from 'lucide-react';
import {
  DEFAULT_SETTINGS,
  createId,
  formatINRCompact,
  generateBillNo,
  getTodayKey,
} from './utils/constants.js';
import {
  fromDbBill,
  fromDbProduct,
  fromDbPurchaseBill,
  fromDbSettings,
  getCloudConfig,
  getSupabaseClient,
  isLocalSessionUnlocked,
  loadLocalState,
  pullAllFromSupabase,
  pushAllToSupabase,
  saveLocalState,
  setLocalSessionUnlocked,
  syncDeleteBill,
  syncDeleteProduct,
  syncUpsertBill,
  syncUpsertProduct,
  syncUpsertProducts,
  syncUpsertPurchaseBill,
  syncUpsertSettings,
} from './services/dataStore.js';
import BillingView from './components/BillingView.jsx';
import InventoryView from './components/InventoryView.jsx';
import PurchaseBillView from './components/PurchaseBillView.jsx';
import HistoryDashboardView from './components/HistoryDashboardView.jsx';
import SettingsView from './components/SettingsView.jsx';
import ProductModal from './components/ProductModal.jsx';
import ReceiptModal from './components/ReceiptModal.jsx';
import AuthGate from './components/AuthGate.jsx';

const NAV_ITEMS = [
  { id: 'billing', label: 'Billing', shortLabel: 'Bill', icon: ReceiptText },
  { id: 'inventory', label: 'Products', shortLabel: 'Stock', icon: Package },
  { id: 'purchase', label: 'AI Bill', shortLabel: 'AI Bill', icon: Sparkles },
  { id: 'history', label: 'History', shortLabel: 'History', icon: History },
  { id: 'settings', label: 'Settings', shortLabel: 'More', icon: Settings },
];

function CompanySetup({ companyName, onSave, onSignOut }) {
  const [form, setForm] = useState({
    storeName: companyName || '',
    storeLocation: '',
    storePhone: '',
  });

  const handleSubmit = (event) => {
    event.preventDefault();
    onSave(form);
  };

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-white rounded-3xl border border-slate-200 shadow-xl p-6 space-y-4"
      >
        <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center">
          <Store className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Set up your company</h1>
          <p className="text-sm text-slate-500 mt-1">
            Your company profile and records are private to your account.
          </p>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Company Name *</label>
          <input
            type="text"
            autoComplete="organization"
            value={form.storeName}
            onChange={(event) => setForm((current) => ({ ...current, storeName: event.target.value }))}
            placeholder="Your company name"
            className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
            required
            autoFocus
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Location</label>
            <input
              type="text"
              value={form.storeLocation}
              onChange={(event) =>
                setForm((current) => ({ ...current, storeLocation: event.target.value }))
              }
              className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
            <input
              type="tel"
              autoComplete="tel"
              value={form.storePhone}
              onChange={(event) =>
                setForm((current) => ({ ...current, storePhone: event.target.value }))
              }
              className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl"
            />
          </div>
        </div>
        <button
          type="submit"
          className="w-full py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-extrabold text-sm"
        >
          Save Company &amp; Continue
        </button>
        <button
          type="button"
          onClick={onSignOut}
          className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-800"
        >
          Sign out
        </button>
      </form>
    </div>
  );
}

export default function App() {
  const [state, setState] = useState(null);
  const [stateScope, setStateScope] = useState('');
  const [accountDataReady, setAccountDataReady] = useState(false);
  const [activeTab, setActiveTab] = useState('billing');
  const [syncStatus, setSyncStatus] = useState('local'); // local | connected | error
  const [cloudRevision, setCloudRevision] = useState(0);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState(null); // { id, email, companyName, mode }
  const authScope = authUser
    ? authUser.mode === 'cloud'
      ? authUser.id
      : 'local:device'
    : '';

  // Modals & transient state
  const [receiptBill, setReceiptBill] = useState(null);
  const [editingBill, setEditingBill] = useState(null);
  const [productModal, setProductModal] = useState({
    open: false,
    product: null,
    initialName: '',
    onCreated: null,
  });
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const cloudConfig = useMemo(() => getCloudConfig(), [cloudRevision]);

  const notify = useCallback((type, msg) => {
    setToast({ type, msg });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3400);
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!authScope) {
      setState(null);
      setStateScope('');
      setAccountDataReady(false);
      return;
    }

    setState(loadLocalState(authScope));
    setStateScope(authScope);
    setAccountDataReady(authUser?.mode !== 'cloud');
  }, [authReady, authScope, authUser?.mode]);

  // Persist each company in its own local cache.
  useEffect(() => {
    if (!state || !stateScope || stateScope !== authScope) return;
    saveLocalState(state, stateScope);
  }, [state, stateScope, authScope]);

  // Reset scroll position when switching tabs so headers never appear clipped
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeTab]);

  // Track online/offline status
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Resolve authentication state (Supabase Auth when configured, else Local Admin Lock)
  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) {
      if (isLocalSessionUnlocked()) {
        setAuthUser({ email: 'Local Admin', mode: 'local' });
      } else {
        setAuthUser(null);
      }
      setAuthReady(true);
      return;
    }

    let active = true;
    setAuthReady(false);
    client.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (data?.session?.user) {
        setAuthUser({
          id: data.session.user.id,
          email: data.session.user.email,
          companyName: data.session.user.user_metadata?.company_name || '',
          mode: 'cloud',
        });
      } else {
        setAuthUser(null);
      }
      setAuthReady(true);
    });

    const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      if (session?.user) {
        setAuthUser({
          id: session.user.id,
          email: session.user.email,
          companyName: session.user.user_metadata?.company_name || '',
          mode: 'cloud',
        });
      } else {
        setAuthUser(null);
      }
    });

    return () => {
      active = false;
      listener?.subscription?.unsubscribe();
    };
  }, [cloudRevision]);

  const handleSignOut = async () => {
    const client = getSupabaseClient();
    if (client) {
      await client.auth.signOut().catch(() => {});
    }
    setLocalSessionUnlocked(false);
    setAuthUser(null);
  };

  // Connect to Supabase & subscribe to real-time changes when configured AND authenticated
  useEffect(() => {
    const client = getSupabaseClient();
    if (!client || authUser?.mode !== 'cloud' || !authScope || stateScope !== authScope) {
      if (!client) setSyncStatus('local');
      return;
    }

    let cancelled = false;
    setAccountDataReady(false);

    const initSync = async () => {
      try {
        const remote = await pullAllFromSupabase();
        if (cancelled || !remote) return;
        setSyncStatus('connected');
        setState((prev) => ({
          ...prev,
          products: remote.products,
          bills: remote.bills,
          purchaseBills: remote.purchaseBills,
          settings: remote.settings || prev.settings,
          lastSyncedAt: new Date().toISOString(),
        }));
        setAccountDataReady(true);
      } catch (err) {
        if (!cancelled) {
          console.warn('Supabase sync failed:', err);
          setSyncStatus('error');
          setAccountDataReady(true);
        }
      }
    };

    initSync();

    const channel = client
      .channel(`company-sync-${authUser.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'products', filter: `owner_id=eq.${authUser.id}` },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            setState((prev) => ({
              ...prev,
              products: prev.products.filter((p) => p.id !== payload.old.id),
            }));
          } else {
            const incoming = fromDbProduct(payload.new);
            setState((prev) => {
              const idx = prev.products.findIndex((p) => p.id === incoming.id);
              const next = [...prev.products];
              if (idx >= 0) next[idx] = incoming;
              else next.push(incoming);
              next.sort((a, b) => a.name.localeCompare(b.name));
              return { ...prev, products: next, lastSyncedAt: new Date().toISOString() };
            });
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bills', filter: `owner_id=eq.${authUser.id}` },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            setState((prev) => ({
              ...prev,
              bills: prev.bills.filter((b) => b.id !== payload.old.id),
            }));
          } else {
            const incoming = fromDbBill(payload.new);
            setState((prev) => {
              const idx = prev.bills.findIndex((b) => b.id === incoming.id);
              const next = [...prev.bills];
              if (idx >= 0) next[idx] = incoming;
              else next.unshift(incoming);
              next.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
              return { ...prev, bills: next, lastSyncedAt: new Date().toISOString() };
            });
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'purchase_bills', filter: `owner_id=eq.${authUser.id}` },
        (payload) => {
          if (payload.eventType !== 'DELETE') {
            const incoming = fromDbPurchaseBill(payload.new);
            setState((prev) => {
              const exists = prev.purchaseBills.some((pb) => pb.id === incoming.id);
              const next = exists
                ? prev.purchaseBills.map((pb) => (pb.id === incoming.id ? incoming : pb))
                : [incoming, ...prev.purchaseBills];
              return { ...prev, purchaseBills: next, lastSyncedAt: new Date().toISOString() };
            });
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'store_settings', filter: `owner_id=eq.${authUser.id}` },
        (payload) => {
          if (payload.new) {
            setState((prev) => ({
              ...prev,
              settings: fromDbSettings(payload.new),
              lastSyncedAt: new Date().toISOString(),
            }));
          }
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') setSyncStatus('connected');
      });

    return () => {
      cancelled = true;
      client.removeChannel(channel);
    };
  }, [cloudRevision, authUser?.id, authUser?.mode, authScope, stateScope]);

  const lowStockCount = useMemo(
    () =>
      (state?.products || []).filter(
        (p) => Number(p.stockQty) <= Number(p.lowStockThreshold ?? 12)
      ).length,
    [state?.products]
  );

  const todaySales = useMemo(() => {
    const todayKey = getTodayKey();
    return (state?.bills || []).reduce((sum, b) => {
      const k = b.createdAt ? new Date(b.createdAt).toLocaleDateString('en-CA') : '';
      return k === todayKey ? sum + (Number(b.grandTotal) || 0) : sum;
    }, 0);
  }, [state?.bills]);

  // CRUD Handlers
  const handleSaveProduct = (savedProduct) => {
    setState((prev) => {
      const exists = prev.products.some((p) => p.id === savedProduct.id);
      const nextProducts = exists
        ? prev.products.map((p) => (p.id === savedProduct.id ? savedProduct : p))
        : [...prev.products, savedProduct];
      return { ...prev, products: nextProducts };
    });
    syncUpsertProduct(savedProduct).catch((err) =>
      notify('err', err?.message || 'Could not sync this product.')
    );
    notify('ok', `Saved "${savedProduct.name}"`);
    if (productModal.onCreated) {
      productModal.onCreated(savedProduct);
    }
  };

  const handleDeleteProduct = (productId) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== productId),
    }));
    syncDeleteProduct(productId).catch((err) =>
      notify('err', err?.message || 'Could not sync the product deletion.')
    );
    notify('ok', 'Product removed.');
  };

  const handleAdjustStock = (productId, delta) => {
    let updatedProd = null;
    setState((prev) => {
      const nextProducts = prev.products.map((p) => {
        if (p.id !== productId) return p;
        updatedProd = { ...p, stockQty: Number(p.stockQty || 0) + Number(delta) };
        return updatedProd;
      });
      return { ...prev, products: nextProducts };
    });
    if (updatedProd) {
      syncUpsertProduct(updatedProd).catch((err) =>
        notify('err', err?.message || 'Could not sync the stock change.')
      );
      notify('ok', `${delta > 0 ? '+' : ''}${delta} pcs • ${updatedProd.name}`);
    }
  };

  const handleSaveBill = (payload) => {
    const isEdit = Boolean(payload.id);
    const oldBill = isEdit ? state.bills.find((b) => b.id === payload.id) : null;
    const nowIso = new Date().toISOString();

    const finalBill = {
      ...payload,
      id: isEdit ? payload.id : createId('bill'),
      billNo: isEdit
        ? payload.billNo
        : generateBillNo(state.bills, state.settings.invoicePrefix || 'INV'),
      createdAt: oldBill?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    // Compute exact stock delta in base units: restore oldBill items, deduct finalBill items
    const deltaMap = new Map();
    if (oldBill) {
      for (const it of oldBill.items || []) {
        const units = (Number(it.qty) || 0) * (Number(it.multiplier) || 1);
        deltaMap.set(it.productId, (deltaMap.get(it.productId) || 0) + units);
      }
    }
    for (const it of finalBill.items || []) {
      const units = (Number(it.qty) || 0) * (Number(it.multiplier) || 1);
      deltaMap.set(it.productId, (deltaMap.get(it.productId) || 0) - units);
    }

    const touchedProducts = [];
    setState((prev) => {
      const nextProducts = prev.products.map((p) => {
        if (!deltaMap.has(p.id)) return p;
        const updated = { ...p, stockQty: Number(p.stockQty || 0) + deltaMap.get(p.id) };
        touchedProducts.push(updated);
        return updated;
      });
      const nextBills = isEdit
        ? prev.bills.map((b) => (b.id === finalBill.id ? finalBill : b))
        : [finalBill, ...prev.bills];
      return { ...prev, products: nextProducts, bills: nextBills };
    });

    syncUpsertBill(finalBill).catch((err) =>
      notify('err', err?.message || 'Could not sync this bill.')
    );
    if (touchedProducts.length > 0) {
      syncUpsertProducts(touchedProducts).catch((err) =>
        notify('err', err?.message || 'Could not sync the stock changes.')
      );
    }

    setEditingBill(null);
    setReceiptBill(finalBill);
    notify('ok', isEdit ? `Updated ${finalBill.billNo}` : `Saved ${finalBill.billNo} — stock updated!`);
  };

  const handleDeleteBill = (billId, restoreStock = true) => {
    const target = state.bills.find((b) => b.id === billId);
    if (!target) return;
    const touchedProducts = [];

    setState((prev) => {
      let nextProducts = prev.products;
      if (restoreStock) {
        const restoreMap = new Map();
        for (const it of target.items || []) {
          const units = (Number(it.qty) || 0) * (Number(it.multiplier) || 1);
          restoreMap.set(it.productId, (restoreMap.get(it.productId) || 0) + units);
        }
        nextProducts = prev.products.map((p) => {
          if (!restoreMap.has(p.id)) return p;
          const updated = { ...p, stockQty: Number(p.stockQty || 0) + restoreMap.get(p.id) };
          touchedProducts.push(updated);
          return updated;
        });
      }
      return {
        ...prev,
        products: nextProducts,
        bills: prev.bills.filter((b) => b.id !== billId),
      };
    });

    syncDeleteBill(billId).catch((err) =>
      notify('err', err?.message || 'Could not sync the bill deletion.')
    );
    if (touchedProducts.length > 0) {
      syncUpsertProducts(touchedProducts).catch((err) =>
        notify('err', err?.message || 'Could not sync the stock changes.')
      );
    }
    notify('ok', `Deleted ${target.billNo}${restoreStock ? ' & restored stock' : ''}`);
  };

  const handleApplyPurchaseStock = ({
    supplierName,
    invoiceNo,
    invoiceDate,
    updatePrices,
    items,
    totalAmount,
  }) => {
    const touched = [];
    setState((prev) => {
      const nextProducts = [...prev.products];
      for (const row of items) {
        const addUnits = (Number(row.qty) || 0) * (Number(row.multiplier) || 1);
        if (row.matchedProductId && row.matchedProductId !== '__NEW__') {
          const idx = nextProducts.findIndex((p) => p.id === row.matchedProductId);
          if (idx >= 0) {
            const p = nextProducts[idx];
            const updated = {
              ...p,
              stockQty: Number(p.stockQty || 0) + addUnits,
              mrp: updatePrices && Number(row.mrp) > 0 ? Number(row.mrp) : p.mrp,
              purchasePrice:
                updatePrices && Number(row.purchaseRate) > 0
                  ? Number(row.purchaseRate)
                  : p.purchasePrice,
            };
            nextProducts[idx] = updated;
            touched.push(updated);
          }
        } else if ((row.rawName || '').trim()) {
          const newProd = {
            id: createId('prod'),
            name: row.rawName.trim(),
            brand: row.brandGuess || 'Other',
            barcode: '',
            defaultPackType: row.packSize === 'Joint of 12' ? 'Strip/Joint of 12' : row.packSize || 'Single Pc',
            defaultMultiplier: Math.max(1, Number(row.multiplier) || 1),
            mrp: Number(row.mrp) || 0,
            ptr: Number(row.mrp) > 0 ? Number((Number(row.mrp) * 0.88).toFixed(2)) : Number(row.purchaseRate) || 0,
            purchasePrice: Number(row.purchaseRate) || 0,
            stockQty: addUnits,
            lowStockThreshold: 12,
          };
          nextProducts.push(newProd);
          touched.push(newProd);
        }
      }

      const purchaseRecord = {
        id: createId('pur'),
        supplierName,
        invoiceNo,
        invoiceDate,
        totalAmount,
        items,
        createdAt: new Date().toISOString(),
      };
      syncUpsertPurchaseBill(purchaseRecord).catch((err) =>
        notify('err', err?.message || 'Could not sync the purchase bill.')
      );

      return {
        ...prev,
        products: nextProducts,
        purchaseBills: [purchaseRecord, ...prev.purchaseBills],
      };
    });

    if (touched.length > 0) {
      syncUpsertProducts(touched).catch((err) =>
        notify('err', err?.message || 'Could not sync the imported stock.')
      );
    }
    notify('ok', `Added ${items.length} incoming items to Inventory!`);
    setActiveTab('inventory');
  };

  const handleSaveSettings = (nextSettings) => {
    setState((prev) => ({ ...prev, settings: nextSettings }));
    syncUpsertSettings(nextSettings).catch((err) =>
      notify('err', err?.message || 'Could not sync company settings.')
    );
  };

  const handleImportProducts = (rows) => {
    const nextProducts = [...state.products];
    const upserts = new Map();
    let added = 0;
    let updated = 0;

    for (const row of rows) {
      const barcode = row.barcode.trim().toLowerCase();
      const name = row.name.trim().toLowerCase();
      const brand = row.brand.trim().toLowerCase();
      const existing = nextProducts.find((product) =>
        barcode
          ? (product.barcode || '').trim().toLowerCase() === barcode
          : product.name.trim().toLowerCase() === name &&
            (product.brand || '').trim().toLowerCase() === brand
      );
      const product = { ...row, id: existing?.id || createId('prod') };

      if (existing) {
        const index = nextProducts.findIndex((item) => item.id === existing.id);
        nextProducts[index] = product;
        updated += 1;
      } else {
        nextProducts.push(product);
        added += 1;
      }
      upserts.set(product.id, product);
    }

    setState((prev) => ({ ...prev, products: nextProducts }));
    syncUpsertProducts([...upserts.values()]).catch((err) =>
      notify('err', err?.message || 'Products imported locally but cloud sync failed.')
    );
    notify('ok', `Imported ${rows.length} products (${added} added, ${updated} updated).`);
  };

  const handleSyncPull = async () => {
    try {
      const remote = await pullAllFromSupabase();
      if (!remote) {
        notify('err', 'Configure Supabase URL & Anon Key first.');
        return;
      }
      setState((prev) => ({
        ...prev,
        products: remote.products,
        bills: remote.bills,
        purchaseBills: remote.purchaseBills,
        settings: remote.settings || prev.settings,
        lastSyncedAt: new Date().toISOString(),
      }));
      setSyncStatus('connected');
      notify('ok', `Pulled ${remote.products.length} products & ${remote.bills.length} bills from cloud!`);
    } catch (err) {
      setSyncStatus('error');
      notify('err', err?.message || 'Cloud pull failed.');
    }
  };

  const handleSyncPush = async () => {
    try {
      await pushAllToSupabase(state);
      setState((prev) => ({ ...prev, lastSyncedAt: new Date().toISOString() }));
      setSyncStatus('connected');
      notify('ok', 'Pushed all local products & bills to Supabase!');
    } catch (err) {
      setSyncStatus('error');
      notify('err', err?.message || 'Cloud push failed.');
    }
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Inventory_Backup_${getTodayKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('ok', 'Backup JSON downloaded.');
  };

  const handleImportBackup = (parsed) => {
    if (!parsed || !Array.isArray(parsed.products)) {
      notify('err', 'Invalid backup format.');
      return;
    }
    setState({
      products: parsed.products,
      bills: Array.isArray(parsed.bills) ? parsed.bills : [],
      purchaseBills: Array.isArray(parsed.purchaseBills) ? parsed.purchaseBills : [],
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
      lastSyncedAt: null,
    });
    notify('ok', `Restored ${parsed.products.length} products & ${parsed.bills?.length || 0} bills!`);
  };

  const openNewProductModal = (initialName = '', barcode = '', onCreated = null) => {
    setProductModal({
      open: true,
      product: barcode
        ? {
            name: initialName,
            brand: '',
            barcode,
            defaultPackType: 'Single Pc',
            defaultMultiplier: 1,
            mrp: '',
            ptr: '',
            purchasePrice: '',
            stockQty: '',
            lowStockThreshold: 12,
          }
        : null,
      initialName,
      onCreated,
    });
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center">
        <div className="w-8 h-8 border-3 border-teal-700 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!authUser) {
    return (
      <AuthGate
        onAuthenticated={({ mode, user }) => setAuthUser({
          id: user?.id || null,
          email: user?.email || 'User',
          companyName: user?.user_metadata?.company_name || '',
          mode,
        })}
        onCloudConfigured={() => setCloudRevision((r) => r + 1)}
      />
    );
  }

  if (!state || !stateScope || stateScope !== authScope || !accountDataReady) {
    return (
      <div className="min-h-screen bg-slate-100 flex flex-col items-center justify-center gap-3 text-sm text-slate-600">
        <div className="w-8 h-8 border-3 border-teal-700 border-t-transparent rounded-full animate-spin" />
        Loading your company data...
      </div>
    );
  }

  if (!state.settings.storeName?.trim()) {
    return (
      <CompanySetup
        companyName={authUser.companyName}
        onSave={(companySettings) =>
          handleSaveSettings({ ...state.settings, ...companySettings })
        }
        onSignOut={handleSignOut}
      />
    );
  }

  return (
    <div className="min-h-screen flex bg-slate-100 text-slate-900">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-white border-r border-slate-200 sticky top-0 h-screen shrink-0">
        <div className="p-4 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <img src="/icon.svg" alt="Inventory & Billing" className="w-10 h-10 rounded-xl shrink-0 shadow-xs" />
            <div className="min-w-0">
              <h1 className="font-extrabold text-sm text-slate-900 leading-tight truncate">
                {state.settings.storeName}
              </h1>
              <p className="text-xs text-teal-700 font-semibold">
                {state.settings.storeLocation ? `${state.settings.storeLocation} • ` : ''}Inventory
              </p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-bold transition-colors ${
                  active
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-5 h-5" />
                  {item.label}
                </span>
                {item.id === 'inventory' && lowStockCount > 0 && (
                  <span
                    className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full ${
                      active ? 'bg-amber-400 text-slate-950' : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {lowStockCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 space-y-2.5">
          <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500">Today&apos;s Sales</div>
            <div className="text-xl font-extrabold text-teal-800 tabular-nums">
              ₹{formatINRCompact(todaySales)}
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 px-2 text-xs font-medium text-slate-500">
            <span className="flex items-center gap-1.5 min-w-0">
              {isOnline && syncStatus === 'connected' ? (
                <>
                  <Cloud className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="text-emerald-700 font-semibold truncate">Cloud Live</span>
                </>
              ) : !isOnline ? (
                <>
                  <CloudOff className="w-4 h-4 text-amber-600 shrink-0" />
                  <span className="text-amber-700 font-semibold truncate">Offline</span>
                </>
              ) : (
                <>
                  <Cloud className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="truncate">Local Cache</span>
                </>
              )}
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-700 transition-colors shrink-0"
              title={`Sign out (${authUser.email})`}
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar (Mobile full brand header, Desktop compact page header) */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-3.5 sm:px-5 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img src="/icon.svg" alt="Inventory & Billing" className="w-8 h-8 rounded-lg lg:hidden shrink-0" />
            <div className="min-w-0">
              <div className="font-extrabold text-sm sm:text-base text-slate-900 truncate leading-tight">
                {activeTab === 'billing'
                  ? 'Fast Retailer Billing'
                  : activeTab === 'inventory'
                  ? 'Product Master & Stock'
                  : activeTab === 'purchase'
                  ? 'AI Purchase Bill (OCR)'
                  : activeTab === 'history'
                  ? 'Bill History & Dashboard'
                  : 'Company & Account Settings'}
              </div>
              <div className="text-[11px] text-teal-700 font-semibold lg:hidden truncate">
                {[state.settings.storeName, state.settings.storeLocation].filter(Boolean).join(' — ')}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {lowStockCount > 0 && activeTab !== 'history' && (
              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold"
              >
                <AlertTriangle className="w-3 h-3" />
                {lowStockCount} Low
              </button>
            )}
            <span
              className={`lg:hidden inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-bold ${
                !isOnline
                  ? 'bg-amber-100 text-amber-900'
                  : syncStatus === 'connected'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  !isOnline
                    ? 'bg-amber-500'
                    : syncStatus === 'connected'
                    ? 'bg-emerald-600'
                    : 'bg-slate-400'
                }`}
              />
              {!isOnline ? 'Offline' : syncStatus === 'connected' ? 'Synced' : 'Local'}
            </span>
          </div>
        </header>

        {/* Active View */}
        <main className="flex-1 p-3 sm:p-5 max-w-6xl w-full mx-auto">
          {activeTab === 'billing' && (
            <BillingView
              products={state.products}
              editingBill={editingBill}
              onCancelEdit={() => setEditingBill(null)}
              onSaveBill={handleSaveBill}
              onOpenNewProduct={openNewProductModal}
              onEditProduct={(prod) =>
                setProductModal({ open: true, product: prod, initialName: '', onCreated: null })
              }
              notify={notify}
            />
          )}

          {activeTab === 'inventory' && (
            <InventoryView
              products={state.products}
              onAddProduct={(name, barcode) => openNewProductModal(name, barcode, null)}
              onEditProduct={(prod) =>
                setProductModal({ open: true, product: prod, initialName: '', onCreated: null })
              }
              onDeleteProduct={handleDeleteProduct}
              onAdjustStock={handleAdjustStock}
              onImportProducts={handleImportProducts}
              notify={notify}
            />
          )}

          {activeTab === 'purchase' && (
            <PurchaseBillView
              products={state.products}
              purchaseBills={state.purchaseBills}
              geminiApiKey={cloudConfig.geminiApiKey}
              geminiModel={cloudConfig.geminiModel}
              onApplyPurchaseStock={handleApplyPurchaseStock}
              onOpenSettings={() => setActiveTab('settings')}
              notify={notify}
            />
          )}

          {activeTab === 'history' && (
            <HistoryDashboardView
              bills={state.bills}
              products={state.products}
              onReprintBill={(bill) => setReceiptBill(bill)}
              onEditBill={(bill) => {
                setEditingBill(bill);
                setActiveTab('billing');
              }}
              onDeleteBill={handleDeleteBill}
              onQuickRestock={handleAdjustStock}
              notify={notify}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={state.settings}
              onSaveSettings={handleSaveSettings}
              syncStatus={syncStatus}
              lastSyncedAt={state.lastSyncedAt}
              onSyncPull={handleSyncPull}
              onSyncPush={handleSyncPush}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              onConfigUpdated={() => setCloudRevision((r) => r + 1)}
              authUser={authUser}
              onSignOut={handleSignOut}
              notify={notify}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (Thumb-friendly for OnePlus 13) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-slate-200 pb-safe shadow-[0_-4px_16px_rgba(15,23,42,0.06)]">
        <div className="grid grid-cols-5 h-[60px]">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? 'text-teal-700' : 'text-slate-500'
                }`}
              >
                {active && (
                  <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-1 rounded-b-full bg-teal-700" />
                )}
                <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.9} />
                <span className={`text-[10px] ${active ? 'font-extrabold' : 'font-medium'}`}>
                  {item.shortLabel}
                </span>
                {item.id === 'inventory' && lowStockCount > 0 && (
                  <span className="absolute top-1.5 right-3.5 w-2 h-2 rounded-full bg-amber-500" />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Global Toast Notification */}
      {toast && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 px-3 pointer-events-none max-w-sm w-full">
          <div
            className={`px-3.5 py-2.5 rounded-xl shadow-lg border text-xs font-bold flex items-center gap-2 ${
              toast.type === 'ok'
                ? 'bg-slate-900 text-white border-slate-800'
                : 'bg-rose-700 text-white border-rose-800'
            }`}
          >
            {toast.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-200 shrink-0" />
            )}
            <span className="truncate">{toast.msg}</span>
          </div>
        </div>
      )}

      {/* Modals */}
      <ProductModal
        open={productModal.open}
        initialProduct={productModal.product}
        initialName={productModal.initialName}
        onClose={() => setProductModal({ open: false, product: null, initialName: '', onCreated: null })}
        onSave={handleSaveProduct}
      />

      <ReceiptModal
        open={Boolean(receiptBill)}
        bill={receiptBill}
        settings={state.settings}
        onClose={() => setReceiptBill(null)}
      />
    </div>
  );
}
