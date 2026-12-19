import React, { useMemo, useRef, useState } from 'react';
import {
  Search,
  Plus,
  Pencil,
  Trash2,
  AlertTriangle,
  Download,
  Upload,
  Minus,
  Package,
  ScanLine,
} from 'lucide-react';
import { formatINRCompact } from '../utils/constants.js';
import { exportInventoryCsv } from '../services/dataStore.js';
import { parseProductCsv } from '../utils/productCsv.js';
import ScannerModal from './ScannerModal.jsx';

export default function InventoryView({
  products,
  onAddProduct,
  onEditProduct,
  onDeleteProduct,
  onAdjustStock,
  onImportProducts,
  notify,
}) {
  const [search, setSearch] = useState('');
  const [brandFilter, setBrandFilter] = useState('All');
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const importInputRef = useRef(null);

  const brands = useMemo(
    () => [...new Set(products.map((product) => product.brand?.trim()).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b)),
    [products]
  );

  const lowStockCount = useMemo(
    () => products.filter((p) => Number(p.stockQty) <= Number(p.lowStockThreshold ?? 12)).length,
    [products]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (brandFilter !== 'All' && p.brand !== brandFilter) return false;
      if (onlyLowStock && Number(p.stockQty) > Number(p.lowStockThreshold ?? 12)) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q)
      );
    });
  }, [products, search, brandFilter, onlyLowStock]);

  const totalStockValue = useMemo(
    () => products.reduce((sum, p) => sum + (Number(p.stockQty) || 0) * (Number(p.purchasePrice) || 0), 0),
    [products]
  );

  const handleBarcodeLookup = (code) => {
    const found = products.find((p) => (p.barcode || '').toLowerCase() === code.toLowerCase());
    if (found) {
      setSearch(found.barcode);
      notify?.('ok', `Found ${found.name}`);
    } else {
      onAddProduct?.('', code);
    }
  };

  const handleImportFile = (event) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      notify?.('err', 'CSV files must be 5 MB or smaller.');
      input.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const importedProducts = parseProductCsv(String(reader.result || ''));
        onImportProducts?.(importedProducts);
      } catch (error) {
        notify?.('err', error?.message || 'Could not import this CSV file.');
      } finally {
        input.value = '';
      }
    };
    reader.onerror = () => {
      notify?.('err', 'Could not read the selected CSV file.');
      input.value = '';
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-4 pb-24 lg:pb-8">
      {/* Summary Header */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
          <div className="text-xs font-medium text-slate-500">Total Products</div>
          <div className="text-2xl font-extrabold text-slate-900 tabular-nums mt-0.5">{products.length}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
          <div className="text-xs font-medium text-slate-500">Low Stock Items</div>
          <div className={`text-2xl font-extrabold tabular-nums mt-0.5 ${lowStockCount > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
            {lowStockCount}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 col-span-2 lg:col-span-2 flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-medium text-slate-500">Stock Value (at Purchase Cost)</div>
            <div className="text-2xl font-extrabold text-teal-800 tabular-nums mt-0.5">
              ₹{formatINRCompact(totalStockValue)}
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 justify-end">
            <input
              ref={importInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              Import CSV
            </button>
            <button
              type="button"
              onClick={() => {
                exportInventoryCsv(products);
                notify?.('ok', products.length ? 'Exported inventory CSV.' : 'Downloaded CSV template.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              {products.length ? 'Export CSV' : 'CSV Template'}
            </button>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, brand, or barcode..."
              className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="px-3.5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0"
            >
              <ScanLine className="w-4 h-4 text-teal-300" />
              Scan
            </button>
            <button
              type="button"
              onClick={() => onAddProduct?.('', '')}
              className="flex-1 sm:flex-none px-4 py-2.5 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 shrink-0"
            >
              <Plus className="w-4 h-4" />
              Add Product
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {['All', ...brands].map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => setBrandFilter(b)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                brandFilter === b
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {b}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setOnlyLowStock((v) => !v)}
            className={`ml-auto px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-colors ${
              onlyLowStock
                ? 'bg-amber-500 text-slate-950 border-amber-500'
                : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            Low Stock ({lowStockCount})
          </button>
        </div>
      </div>

      {/* Product List: Cards on mobile, Table on desktop */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 py-12 text-center space-y-2">
          <Package className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">No products match your filter</p>
        </div>
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:hidden gap-2.5">
            {filtered.map((p) => {
              const isLow = Number(p.stockQty) <= Number(p.lowStockThreshold ?? 12);
              return (
                <div
                  key={p.id}
                  className={`bg-white rounded-2xl border p-3.5 space-y-2.5 ${
                    isLow ? 'border-amber-300 bg-amber-50/20' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                          {p.brand}
                        </span>
                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-teal-50 text-teal-800">
                          {p.defaultPackType} (×{p.defaultMultiplier})
                        </span>
                        {isLow && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">
                            Low
                          </span>
                        )}
                      </div>
                      <h4 className="font-bold text-sm text-slate-900 mt-1 leading-snug">{p.name}</h4>
                      {p.barcode && <p className="text-[11px] font-mono text-slate-400">{p.barcode}</p>}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditProduct(p)}
                        className="p-2 rounded-lg hover:bg-slate-100 text-slate-600"
                        aria-label="Edit product"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Delete "${p.name}"?`)) onDeleteProduct(p.id);
                        }}
                        className="p-2 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600"
                        aria-label="Delete product"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs tabular-nums">
                    <div>
                      <span className="text-slate-400 block text-[10px]">MRP</span>
                      <span className="font-semibold text-slate-700">₹{p.mrp}</span>
                    </div>
                    <div>
                      <span className="text-teal-700 block text-[10px] font-semibold">PTR Rate</span>
                      <span className="font-bold text-teal-900">₹{p.ptr}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">Purchase</span>
                      <span className="font-semibold text-slate-700">₹{p.purchasePrice}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <span className={`text-sm font-extrabold tabular-nums ${isLow ? 'text-amber-800' : 'text-emerald-800'}`}>
                      Stock: {p.stockQty} pcs
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onAdjustStock(p.id, -1)}
                        className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700"
                        aria-label="Decrease stock"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onAdjustStock(p.id, 12)}
                        className="px-2.5 h-8 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-bold border border-teal-200"
                      >
                        +12
                      </button>
                      <button
                        type="button"
                        onClick={() => onAdjustStock(p.id, 1)}
                        className="w-8 h-8 rounded-lg bg-slate-900 hover:bg-slate-800 flex items-center justify-center text-white"
                        aria-label="Increase stock"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden lg:block bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Product / Barcode</th>
                  <th className="py-3 px-3">Brand</th>
                  <th className="py-3 px-3">Default Pack</th>
                  <th className="py-3 px-3 text-right">MRP (₹)</th>
                  <th className="py-3 px-3 text-right">PTR (₹)</th>
                  <th className="py-3 px-3 text-right">Purchase (₹)</th>
                  <th className="py-3 px-3 text-center">Stock (pcs)</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((p) => {
                  const isLow = Number(p.stockQty) <= Number(p.lowStockThreshold ?? 12);
                  return (
                    <tr key={p.id} className={isLow ? 'bg-amber-50/40 hover:bg-amber-50/70' : 'hover:bg-slate-50'}>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{p.name}</div>
                        <div className="text-xs font-mono text-slate-400">{p.barcode || 'No barcode'}</div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="text-xs font-bold px-2 py-1 rounded-lg bg-slate-100 text-slate-700">
                          {p.brand}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600">
                        {p.defaultPackType} <span className="font-mono text-slate-400">(×{p.defaultMultiplier})</span>
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums text-slate-600">₹{p.mrp}</td>
                      <td className="py-3 px-3 text-right tabular-nums font-bold text-teal-800">₹{p.ptr}</td>
                      <td className="py-3 px-3 text-right tabular-nums text-slate-600">₹{p.purchasePrice}</td>
                      <td className="py-3 px-3">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onAdjustStock(p.id, -1)}
                            className="w-6 h-6 rounded-md bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span
                            className={`min-w-[44px] text-center font-extrabold tabular-nums text-xs px-2 py-1 rounded-lg ${
                              isLow ? 'bg-amber-100 text-amber-900' : 'bg-emerald-50 text-emerald-800'
                            }`}
                          >
                            {p.stockQty}
                          </span>
                          <button
                            type="button"
                            onClick={() => onAdjustStock(p.id, 12)}
                            className="px-1.5 h-6 rounded-md bg-teal-50 hover:bg-teal-100 text-teal-800 text-[10px] font-bold border border-teal-200"
                          >
                            +12
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditProduct(p)}
                            className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600"
                            title="Edit product"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Delete "${p.name}"?`)) onDeleteProduct(p.id);
                            }}
                            className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600"
                            title="Delete product"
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
        </>
      )}

      <ScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={handleBarcodeLookup}
        title="Scan to Find / Add Product"
        sampleProducts={products}
      />
    </div>
  );
}
