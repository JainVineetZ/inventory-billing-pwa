import React, { useEffect, useState } from 'react';
import { X, ScanLine, PackagePlus } from 'lucide-react';
import { DEFAULT_PACK_TYPES, createId } from '../utils/constants.js';
import ScannerModal from './ScannerModal.jsx';

const EMPTY_FORM = {
  name: '',
  brand: '',
  barcode: '',
  defaultPackType: 'Single Pc',
  defaultMultiplier: 1,
  mrp: '',
  ptr: '',
  purchasePrice: '',
  stockQty: '',
  lowStockThreshold: 12,
};

export default function ProductModal({ open, initialProduct = null, initialName = '', onClose, onSave }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (initialProduct) {
      setForm({
        ...initialProduct,
        mrp: initialProduct.mrp ?? '',
        ptr: initialProduct.ptr ?? '',
        purchasePrice: initialProduct.purchasePrice ?? '',
        stockQty: initialProduct.stockQty ?? '',
        lowStockThreshold: initialProduct.lowStockThreshold ?? 12,
      });
    } else {
      setForm({
        ...EMPTY_FORM,
        name: initialName || '',
      });
    }
  }, [open, initialProduct, initialName]);

  if (!open) return null;

  const setField = (key, val) => setForm((prev) => ({ ...prev, [key]: val }));

  const handlePackChange = (packLabel) => {
    const found = DEFAULT_PACK_TYPES.find((p) => p.label === packLabel);
    setForm((prev) => ({
      ...prev,
      defaultPackType: packLabel,
      defaultMultiplier: found ? found.multiplier : prev.defaultMultiplier,
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setError('Product name is required.');
      return;
    }
    if (!form.brand.trim()) {
      setError('Brand is required.');
      return;
    }
    const mult = Math.max(1, Number(form.defaultMultiplier) || 1);
    const saved = {
      id: initialProduct?.id || createId('prod'),
      name: form.name.trim(),
      brand: form.brand.trim(),
      barcode: String(form.barcode || '').trim(),
      defaultPackType: form.defaultPackType || 'Single Pc',
      defaultMultiplier: mult,
      mrp: Math.max(0, Number(form.mrp) || 0),
      ptr: Math.max(0, Number(form.ptr) || 0),
      purchasePrice: Math.max(0, Number(form.purchasePrice) || 0),
      stockQty: Number(form.stockQty) || 0,
      lowStockThreshold: Math.max(0, Number(form.lowStockThreshold) || 0),
    };
    onSave(saved);
    onClose();
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4">
        <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200 bg-slate-50">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center">
                <PackagePlus className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900">
                  {initialProduct ? 'Edit Product' : 'Add New Product'}
                </h3>
                <p className="text-xs text-slate-500">All stock quantities are stored in base units (pcs)</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-slate-200 text-slate-600"
              aria-label="Close product modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-4 space-y-3.5 overflow-y-auto">
            {error && (
              <div className="px-3 py-2 text-xs font-medium bg-rose-50 text-rose-700 border border-rose-200 rounded-xl">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Product Name *
              </label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setField('name', e.target.value)}
                placeholder="e.g. Parachute Coconut Oil 200ml"
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Brand *
                </label>
                <input
                  type="text"
                  value={form.brand}
                  onChange={(e) => setField('brand', e.target.value)}
                  placeholder="Enter any brand"
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  QR / Barcode String
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={form.barcode}
                    onChange={(e) => setField('barcode', e.target.value)}
                    placeholder="Scan or type code"
                    className="flex-1 min-w-0 px-3 py-2 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                  <button
                    type="button"
                    onClick={() => setScannerOpen(true)}
                    className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl flex items-center gap-1 text-xs font-semibold shrink-0"
                    title="Scan barcode with camera"
                  >
                    <ScanLine className="w-4 h-4" />
                    Scan
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Default Pack Type
                </label>
                <select
                  value={form.defaultPackType}
                  onChange={(e) => handlePackChange(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  {DEFAULT_PACK_TYPES.map((p) => (
                    <option key={p.label} value={p.label}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Units per Pack (Multiplier)
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={form.defaultMultiplier}
                  onChange={(e) => setField('defaultMultiplier', e.target.value)}
                  className="w-full px-3 py-2.5 text-sm tabular-nums border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  MRP (₹/pc)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.mrp}
                  onChange={(e) => setField('mrp', e.target.value)}
                  placeholder="0"
                  className="w-full px-2.5 py-2.5 text-sm tabular-nums border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-teal-800 mb-1">
                  Retailer PTR (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.ptr}
                  onChange={(e) => setField('ptr', e.target.value)}
                  placeholder="0"
                  className="w-full px-2.5 py-2.5 text-sm tabular-nums font-semibold border border-teal-400 bg-teal-50/40 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Purchase (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.purchasePrice}
                  onChange={(e) => setField('purchasePrice', e.target.value)}
                  placeholder="0"
                  className="w-full px-2.5 py-2.5 text-sm tabular-nums border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Current Stock Qty (base pcs)
                </label>
                <input
                  type="number"
                  step="1"
                  value={form.stockQty}
                  onChange={(e) => setField('stockQty', e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2.5 text-sm tabular-nums font-semibold border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Low Stock Alert At (pcs)
                </label>
                <input
                  type="number"
                  step="1"
                  min="0"
                  value={form.lowStockThreshold}
                  onChange={(e) => setField('lowStockThreshold', e.target.value)}
                  className="w-full px-3 py-2.5 text-sm tabular-nums border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            </div>

            <div className="pt-2 flex gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-3 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-3 text-sm font-bold text-white bg-teal-700 hover:bg-teal-800 rounded-xl shadow-sm transition-colors"
              >
                {initialProduct ? 'Update Product' : 'Save Product'}
              </button>
            </div>
          </form>
        </div>
      </div>

      <ScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={(code) => setField('barcode', code)}
        title="Scan Product Barcode"
        subtitle="Capture barcode into product master"
      />
    </>
  );
}
