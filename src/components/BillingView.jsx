import React, { useMemo, useRef, useState } from 'react';
import {
  Search,
  Plus,
  ScanLine,
  Trash2,
  User,
  Phone,
  ReceiptText,
  Banknote,
  RotateCcw,
  AlertCircle,
  PencilLine,
} from 'lucide-react';
import {
  PACK_OPTIONS,
  formatINR,
  formatINRCompact,
  normalizePackKey,
} from '../utils/constants.js';
import ScannerModal from './ScannerModal.jsx';

export default function BillingView({
  products,
  editingBill,
  onCancelEdit,
  onSaveBill,
  onOpenNewProduct,
  onEditProduct,
  notify,
}) {
  const [retailerName, setRetailerName] = useState(editingBill?.retailerName || '');
  const [retailerPhone, setRetailerPhone] = useState(editingBill?.retailerPhone || '');
  const [isCashSale, setIsCashSale] = useState(editingBill ? Boolean(editingBill.isCashSale) : true);
  const [items, setItems] = useState(() =>
    editingBill?.items
      ? editingBill.items.map((it) => ({ ...it, rowId: `${it.productId}_${Math.random().toString(36).slice(2, 6)}` }))
      : []
  );
  const [discount, setDiscount] = useState(editingBill?.discount || '');
  const [previousBalance, setPreviousBalance] = useState(editingBill?.previousBalance || '');
  const [notes, setNotes] = useState(editingBill?.notes || '');

  const [searchQuery, setSearchQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const searchInputRef = useRef(null);

  // Sync when switching into edit mode
  const lastEditIdRef = useRef(editingBill?.id || null);
  if ((editingBill?.id || null) !== lastEditIdRef.current) {
    lastEditIdRef.current = editingBill?.id || null;
    if (editingBill) {
      setRetailerName(editingBill.isCashSale ? '' : editingBill.retailerName || '');
      setRetailerPhone(editingBill.retailerPhone || '');
      setIsCashSale(Boolean(editingBill.isCashSale));
      setItems(
        (editingBill.items || []).map((it) => ({
          ...it,
          rowId: `${it.productId}_${Math.random().toString(36).slice(2, 6)}`,
        }))
      );
      setDiscount(editingBill.discount || '');
      setPreviousBalance(editingBill.previousBalance || '');
      setNotes(editingBill.notes || '');
    }
  }

  const productMap = useMemo(() => {
    const map = new Map();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products.slice(0, 10);
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.brand || '').toLowerCase().includes(q) ||
          (p.barcode || '').toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [products, searchQuery]);

  const computeLineTotal = (qty, multiplier, rate) => {
    return (Number(qty) || 0) * (Number(multiplier) || 1) * (Number(rate) || 0);
  };

  const addProductToBill = (product, incrementIfExists = true) => {
    if (!product) return;
    const packKey = normalizePackKey(product.defaultPackType);
    const defaultMult = Number(product.defaultMultiplier) || 1;
    const mrp = Number(product.mrp) || 0;
    const rate = Number(product.ptr) || Number(product.mrp) || 0;

    setItems((prev) => {
      if (incrementIfExists) {
        const existingIdx = prev.findIndex(
          (row) => row.productId === product.id && row.packKey === packKey
        );
        if (existingIdx >= 0) {
          const copy = [...prev];
          const existing = copy[existingIdx];
          const nextQty = (Number(existing.qty) || 0) + 1;
          copy[existingIdx] = {
            ...existing,
            qty: nextQty,
            lineTotal: computeLineTotal(nextQty, existing.multiplier, existing.rate),
          };
          return copy;
        }
      }
      return [
        ...prev,
        {
          rowId: `${product.id}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          productId: product.id,
          productName: product.name,
          qty: 1,
          packKey,
          multiplier: defaultMult,
          mrp,
          rate,
          lineTotal: computeLineTotal(1, defaultMult, rate),
        },
      ];
    });

    setSearchQuery('');
    setDropdownOpen(false);
    notify?.('ok', `Added ${product.name}`);
  };

  const handleBarcodeScan = (code) => {
    const cleaned = String(code || '').trim().toLowerCase();
    const matched = products.find((p) => (p.barcode || '').trim().toLowerCase() === cleaned);
    if (matched) {
      addProductToBill(matched, true);
    } else {
      notify?.('err', `Barcode "${code}" not found in products. Add it now!`);
      onOpenNewProduct?.('', code, (newProd) => addProductToBill(newProd, false));
    }
  };

  const updateRow = (rowId, patch) => {
    setItems((prev) =>
      prev.map((row) => {
        if (row.rowId !== rowId) return row;
        const next = { ...row, ...patch };
        next.lineTotal = computeLineTotal(next.qty, next.multiplier, next.rate);
        return next;
      })
    );
  };

  const handlePackSelect = (rowId, packKey) => {
    const option = PACK_OPTIONS.find((o) => o.key === packKey);
    setItems((prev) =>
      prev.map((row) => {
        if (row.rowId !== rowId) return row;
        const nextMult =
          packKey === 'Custom'
            ? row.multiplier || 1
            : option
            ? option.multiplier
            : 1;
        return {
          ...row,
          packKey,
          multiplier: nextMult,
          lineTotal: computeLineTotal(row.qty, nextMult, row.rate),
        };
      })
    );
  };

  const removeRow = (rowId) => {
    setItems((prev) => prev.filter((r) => r.rowId !== rowId));
  };

  const resetBill = () => {
    setItems([]);
    setDiscount('');
    setPreviousBalance('');
    setNotes('');
    setRetailerName('');
    setRetailerPhone('');
    setIsCashSale(true);
    if (editingBill) onCancelEdit?.();
  };

  const totals = useMemo(() => {
    let subtotal = 0;
    let totalMrp = 0;
    let totalBaseUnits = 0;
    for (const row of items) {
      const units = (Number(row.qty) || 0) * (Number(row.multiplier) || 1);
      totalBaseUnits += units;
      subtotal += Number(row.lineTotal) || 0;
      totalMrp += units * (Number(row.mrp) || 0);
    }
    const disc = Math.max(0, Number(discount) || 0);
    const prevBal = Math.max(0, Number(previousBalance) || 0);
    const grandTotal = Math.max(0, subtotal - disc + prevBal);
    return {
      subtotal,
      totalMrp,
      totalBaseUnits,
      totalItems: items.length,
      discount: disc,
      previousBalance: prevBal,
      grandTotal,
      marginSaved: Math.max(0, totalMrp - subtotal + disc),
    };
  }, [items, discount, previousBalance]);

  const handleSave = () => {
    if (items.length === 0) {
      notify?.('err', 'Add at least one product before saving the bill.');
      return;
    }
    const cleanItems = items.map(({ rowId: _r, ...rest }) => ({
      ...rest,
      qty: Math.max(0.01, Number(rest.qty) || 1),
      multiplier: Math.max(1, Number(rest.multiplier) || 1),
      mrp: Math.max(0, Number(rest.mrp) || 0),
      rate: Math.max(0, Number(rest.rate) || 0),
      lineTotal: Number(rest.lineTotal) || 0,
    }));

    const payload = {
      id: editingBill?.id || null,
      billNo: editingBill?.billNo || null,
      retailerName: isCashSale || !retailerName.trim() ? 'Cash Sale' : retailerName.trim(),
      retailerPhone: retailerPhone.trim(),
      isCashSale: isCashSale || !retailerName.trim(),
      subtotal: totals.subtotal,
      discount: totals.discount,
      previousBalance: totals.previousBalance,
      grandTotal: totals.grandTotal,
      totalItems: totals.totalItems,
      totalBaseUnits: totals.totalBaseUnits,
      totalMrp: totals.totalMrp,
      notes: notes.trim(),
      items: cleanItems,
    };

    onSaveBill(payload);
    // Reset builder after saving a new or edited bill
    setItems([]);
    setDiscount('');
    setPreviousBalance('');
    setNotes('');
    setRetailerName('');
    setRetailerPhone('');
    setIsCashSale(true);
  };

  return (
    <div className="space-y-3 sm:space-y-4 pb-36 md:pb-24 lg:pb-8">
      {/* Edit Mode Banner */}
      {editingBill && (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <PencilLine className="w-4 h-4 shrink-0" />
            <span>
              Editing Bill <span className="font-mono">{editingBill.billNo}</span> — stock will auto-adjust on save
            </span>
          </div>
          <button
            type="button"
            onClick={resetBill}
            className="px-3 py-1 text-xs font-bold rounded-lg bg-amber-200/80 hover:bg-amber-300 text-amber-950 shrink-0"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Party / Retailer Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <User className="w-4 h-4 text-teal-700" />
            Retailer / Party Details
          </h2>
          <button
            type="button"
            onClick={() => {
              const next = !isCashSale;
              setIsCashSale(next);
              if (next) setRetailerName('');
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
              isCashSale
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <Banknote className="w-3.5 h-3.5" />
            {isCashSale ? 'Cash Sale ✓' : 'Switch to Cash Sale'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="relative">
            <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={isCashSale ? '' : retailerName}
              onChange={(e) => {
                setRetailerName(e.target.value);
                if (isCashSale && e.target.value.trim()) setIsCashSale(false);
              }}
              placeholder={isCashSale ? 'Cash Sale (type name for Party bill)' : 'Retailer / Customer Name'}
              className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500 bg-slate-50/50 focus:bg-white"
            />
          </div>
          <div className="relative">
            <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="tel"
              inputMode="numeric"
              value={retailerPhone}
              onChange={(e) => setRetailerPhone(e.target.value)}
              placeholder="WhatsApp / Mobile No. (optional)"
              className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500 bg-slate-50/50 focus:bg-white"
            />
          </div>
        </div>
      </div>

      {/* Add Item Bar (Search + Quick Add + Camera Scan) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-3.5 sm:p-4 space-y-2.5">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onFocus={() => setDropdownOpen(true)}
              onBlur={() => setTimeout(() => setDropdownOpen(false), 180)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setDropdownOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && filteredProducts.length > 0) {
                  e.preventDefault();
                  addProductToBill(filteredProducts[0], true);
                }
              }}
              placeholder="Search products by name, brand, or barcode..."
              className="w-full pl-10 pr-4 py-3 text-sm font-medium border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white"
            />

            {dropdownOpen && (
              <div className="absolute left-0 right-0 top-full mt-1.5 z-30 bg-white border border-slate-200 rounded-2xl shadow-xl max-h-72 overflow-y-auto divide-y divide-slate-100">
                {filteredProducts.length === 0 ? (
                  <div className="p-3 text-center space-y-2">
                    <p className="text-xs text-slate-500">No product matching &ldquo;{searchQuery}&rdquo;</p>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        const name = searchQuery.trim();
                        setDropdownOpen(false);
                        onOpenNewProduct?.(name, '', (p) => addProductToBill(p, false));
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-700 text-white text-xs font-bold rounded-lg"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add &ldquo;{searchQuery}&rdquo; as New Product
                    </button>
                  </div>
                ) : (
                  filteredProducts.map((p) => {
                    const isLow = Number(p.stockQty) <= Number(p.lowStockThreshold ?? 12);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          addProductToBill(p, true);
                        }}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-teal-50 flex items-center justify-between gap-2 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-sm text-slate-900 truncate">{p.name}</span>
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
                              {p.brand}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5 tabular-nums">
                            <span>MRP ₹{p.mrp}</span>
                            <span>•</span>
                            <span className={isLow ? 'text-amber-700 font-semibold' : 'text-emerald-700 font-medium'}>
                              Stock: {p.stockQty} pcs
                            </span>
                            {p.barcode && <span className="hidden sm:inline font-mono text-[10px]">#{p.barcode}</span>}
                          </div>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <div className="text-sm font-bold text-teal-800">₹{p.ptr}</div>
                          <div className="text-[10px] text-slate-500">PTR/pc</div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:flex gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="flex items-center justify-center gap-2 px-4 py-3 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-sm font-bold transition-colors active:scale-[0.98]"
            >
              <ScanLine className="w-4 h-4 text-teal-300" />
              Scan QR/Bar
            </button>
            <button
              type="button"
              onClick={() => onOpenNewProduct?.('', '', (p) => addProductToBill(p, false))}
              className="flex items-center justify-center gap-1.5 px-3.5 py-3 bg-teal-50 hover:bg-teal-100 text-teal-900 border border-teal-300 rounded-xl text-sm font-bold transition-colors active:scale-[0.98]"
            >
              <Plus className="w-4 h-4" />
              Quick Add
            </button>
          </div>
        </div>

        {/* Fast-tap popular product chips for one-handed phone billing */}
        <div className="flex items-center gap-1.5 overflow-x-auto thin-scroll pb-0.5">
          <span className="text-[11px] font-semibold text-slate-400 shrink-0 mr-1">Fast tap:</span>
          {products.slice(0, 6).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => addProductToBill(p, true)}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 hover:bg-teal-50 hover:text-teal-900 border border-slate-200 hover:border-teal-300 whitespace-nowrap shrink-0 transition-colors"
            >
              {p.name.replace('Coconut Oil ', '').replace('Edible Oil ', '').replace('Toned Milk ', '').replace('Hair Oil ', '')}
            </button>
          ))}
        </div>
      </div>

      {/* EXACT BILL TABLE (6 Columns: Product Name, Qty, Pack / Unit, MRP, Rate / Retailer Price, Line Total) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-200 bg-slate-50">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Bill Items ({items.length})
          </span>
          {items.length > 0 && (
            <button
              type="button"
              onClick={resetBill}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-rose-700 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Clear Bill
            </button>
          )}
        </div>

        {items.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <ReceiptText className="w-6 h-6" />
            </div>
            <p className="font-semibold text-slate-700 text-sm">No items in this bill yet</p>
            <p className="text-xs text-slate-500 max-w-xs mx-auto">
              Search a product above, tap a fast-tap chip, or scan a barcode with your camera to start billing.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto thin-scroll">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-3 w-[30%]">Product Name</th>
                  <th className="py-2.5 px-2 w-[10%] text-center">Qty</th>
                  <th className="py-2.5 px-2 w-[20%]">Pack / Unit</th>
                  <th className="py-2.5 px-2 w-[11%] text-right">MRP (₹)</th>
                  <th className="py-2.5 px-2 w-[13%] text-right">Rate (₹)</th>
                  <th className="py-2.5 px-3 w-[16%] text-right">Line Total (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((row) => {
                  const prod = productMap.get(row.productId);
                  const deductedUnits = (Number(row.qty) || 0) * (Number(row.multiplier) || 1);
                  const exceedsStock = prod && deductedUnits > Number(prod.stockQty);

                  return (
                    <tr key={row.rowId} className="hover:bg-slate-50/60 transition-colors">
                      {/* 1. Product Name */}
                      <td className="py-2.5 px-3 align-top">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => prod && onEditProduct?.(prod)}
                              className="font-semibold text-sm text-slate-900 hover:text-teal-700 text-left leading-snug block"
                              title="Tap to edit product details"
                            >
                              {row.productName}
                            </button>
                            <div className="flex items-center gap-1.5 mt-0.5 text-[11px] tabular-nums">
                              <span className="text-slate-500">Deducts {deductedUnits} pcs</span>
                              {exceedsStock && (
                                <span className="inline-flex items-center gap-0.5 text-amber-700 font-semibold">
                                  <AlertCircle className="w-3 h-3" />
                                  Stock: {prod.stockQty}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* 2. Qty */}
                      <td className="py-2.5 px-2 align-top">
                        <input
                          type="number"
                          min="0.5"
                          step="1"
                          inputMode="decimal"
                          value={row.qty}
                          onChange={(e) => updateRow(row.rowId, { qty: e.target.value })}
                          className="w-16 mx-auto block px-2 py-2 text-center text-sm font-bold tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white"
                        />
                      </td>

                      {/* 3. Pack / Unit */}
                      <td className="py-2.5 px-2 align-top">
                        <div className="space-y-1">
                          <select
                            value={row.packKey}
                            onChange={(e) => handlePackSelect(row.rowId, e.target.value)}
                            className="w-full px-2 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                          >
                            {PACK_OPTIONS.map((opt) => (
                              <option key={opt.key} value={opt.key}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          {(row.packKey === 'Custom' || row.packKey === 'Box/Carton') && (
                            <div className="flex items-center gap-1">
                              <span className="text-[10px] text-slate-500">×</span>
                              <input
                                type="number"
                                min="1"
                                step="1"
                                value={row.multiplier}
                                onChange={(e) =>
                                  updateRow(row.rowId, { multiplier: Math.max(1, Number(e.target.value) || 1) })
                                }
                                className="w-14 px-1.5 py-1 text-xs font-bold tabular-nums border border-teal-400 rounded-md bg-teal-50/40"
                              />
                              <span className="text-[10px] text-slate-500">pcs</span>
                            </div>
                          )}
                        </div>
                      </td>

                      {/* 4. MRP */}
                      <td className="py-2.5 px-2 align-top">
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          inputMode="decimal"
                          value={row.mrp}
                          onChange={(e) => updateRow(row.rowId, { mrp: e.target.value })}
                          className="w-20 ml-auto block px-2 py-2 text-right text-sm tabular-nums text-slate-600 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500 bg-slate-50/60 focus:bg-white"
                        />
                      </td>

                      {/* 5. Rate / Retailer Price */}
                      <td className="py-2.5 px-2 align-top">
                        <input
                          type="number"
                          step="0.05"
                          min="0"
                          inputMode="decimal"
                          value={row.rate}
                          onChange={(e) => updateRow(row.rowId, { rate: e.target.value })}
                          className="w-22 ml-auto block px-2 py-2 text-right text-sm font-bold tabular-nums text-teal-900 border border-teal-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500 bg-teal-50/40 focus:bg-white"
                        />
                      </td>

                      {/* 6. Line Total + Delete */}
                      <td className="py-2.5 px-3 align-top">
                        <div className="flex items-center justify-end gap-2">
                          <span className="font-extrabold text-sm tabular-nums text-slate-900 py-2">
                            ₹{formatINR(row.lineTotal)}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeRow(row.rowId)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                            aria-label="Remove line"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Bottom Summary & Save Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Adjustments */}
          <div className="grid grid-cols-2 gap-2.5 content-start">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Discount (₹)
              </label>
              <input
                type="number"
                min="0"
                step="1"
                inputMode="decimal"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-2.5 text-sm font-semibold tabular-nums border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Prev. Balance (₹)
              </label>
              <input
                type="number"
                min="0"
                step="1"
                inputMode="decimal"
                value={previousBalance}
                onChange={(e) => setPreviousBalance(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-2.5 text-sm font-semibold tabular-nums border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Bill Note (optional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Paid via UPI / Balance next week"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>

          {/* Totals & Primary Action */}
          <div className="flex flex-col justify-between bg-slate-50 rounded-2xl p-3.5 border border-slate-200">
            <div className="space-y-1.5 text-sm tabular-nums">
              <div className="flex justify-between text-slate-600">
                <span>
                  Items: <strong className="text-slate-900">{totals.totalItems}</strong> ({totals.totalBaseUnits} base pcs)
                </span>
                <span>₹{formatINR(totals.subtotal)}</span>
              </div>
              {totals.discount > 0 && (
                <div className="flex justify-between text-emerald-700 font-medium">
                  <span>Discount</span>
                  <span>-₹{formatINR(totals.discount)}</span>
                </div>
              )}
              {totals.previousBalance > 0 && (
                <div className="flex justify-between text-amber-800 font-medium">
                  <span>Previous Balance</span>
                  <span>+₹{formatINR(totals.previousBalance)}</span>
                </div>
              )}
              <div className="pt-2 mt-1 border-t border-slate-300 flex items-baseline justify-between">
                <span className="text-sm font-extrabold uppercase tracking-wide text-slate-800">
                  Grand Total
                </span>
                <span className="text-2xl font-extrabold text-teal-800">
                  ₹{formatINRCompact(totals.grandTotal)}
                </span>
              </div>
              {totals.marginSaved > 0.5 && (
                <p className="text-[11px] text-right text-emerald-700 font-semibold">
                  Retailer margin vs MRP: ₹{formatINRCompact(totals.marginSaved)}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={handleSave}
              disabled={items.length === 0}
              className="mt-3 w-full py-3.5 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white font-extrabold text-sm shadow-sm flex items-center justify-center gap-2 transition-colors active:scale-[0.99]"
            >
              <ReceiptText className="w-5 h-5" />
              {editingBill ? 'Update Bill & Open Receipt' : 'Save Bill & Print Receipt'}
            </button>
          </div>
        </div>
      </div>

      {/* Sticky Mobile Quick Checkout Bar (OnePlus 13 one-handed thumb bar) */}
      {items.length > 0 && (
        <div className="md:hidden fixed bottom-[68px] left-0 right-0 z-30 px-3 pointer-events-none">
          <div className="pointer-events-auto max-w-lg mx-auto bg-slate-900 text-white rounded-2xl shadow-xl px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="tabular-nums leading-tight">
              <div className="text-[11px] text-slate-300">
                {totals.totalItems} items • {totals.totalBaseUnits} pcs
              </div>
              <div className="text-lg font-extrabold text-white">₹{formatINRCompact(totals.grandTotal)}</div>
            </div>
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-extrabold text-sm flex items-center gap-1.5 shrink-0"
            >
              <ReceiptText className="w-4 h-4" />
              Save & Print
            </button>
          </div>
        </div>
      )}

      <ScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={handleBarcodeScan}
        title="Scan Item to Bill"
        subtitle="Use rear camera to scan barcode / QR"
        sampleProducts={products}
      />
    </div>
  );
}
