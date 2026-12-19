import React, { useMemo, useState } from 'react';
import {
  UploadCloud,
  Sparkles,
  CheckCircle2,
  Trash2,
  Plus,
  FileText,
  AlertCircle,
  Loader2,
  ArrowRight,
  PackageCheck,
} from 'lucide-react';
import { PACK_OPTIONS, DEFAULT_GEMINI_MODEL, formatINR, formatDateOnly } from '../utils/constants.js';
import { extractPurchaseBillWithGemini, findBestProductMatch } from '../utils/geminiOcr.js';
import { SAMPLE_EXTRACTED_PURCHASE } from '../data/seedProducts.js';

export default function PurchaseBillView({
  products,
  purchaseBills,
  geminiApiKey,
  geminiModel,
  onApplyPurchaseStock,
  onOpenSettings,
  notify,
}) {
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [error, setError] = useState('');

  const [supplierName, setSupplierName] = useState('');
  const [invoiceNo, setInvoiceNo] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [rows, setRows] = useState([]);
  const [updatePrices, setUpdatePrices] = useState(true);

  const hydrateRows = (extracted) => {
    setSupplierName(extracted.supplierName || '');
    setInvoiceNo(extracted.invoiceNo || '');
    setInvoiceDate(extracted.invoiceDate || new Date().toISOString().slice(0, 10));
    setRows(
      (extracted.items || []).map((item, idx) => {
        const matchedId = findBestProductMatch(item.rawName, products);
        return {
          rowId: `ocr_${Date.now()}_${idx}`,
          rawName: item.rawName,
          matchedProductId: matchedId || '__NEW__',
          brandGuess: products.find((product) => product.id === matchedId)?.brand || 'Other',
          qty: Number(item.qty) || 1,
          packSize: item.packSize || 'Single Nos',
          multiplier: Math.max(1, Number(item.multiplier) || 1),
          mrp: Number(item.mrp) || 0,
          purchaseRate: Number(item.purchaseRate) || 0,
        };
      })
    );
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setError('');
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (file.type.startsWith('image/')) {
      setPreviewUrl(URL.createObjectURL(file));
    } else {
      setPreviewUrl('');
    }
  };

  const handleExtract = async () => {
    if (!selectedFile) {
      setError('Upload a photo or PDF of the supplier bill first.');
      return;
    }
    setIsScanning(true);
    setError('');
    try {
      const extracted = await extractPurchaseBillWithGemini({
        file: selectedFile,
        apiKey: geminiApiKey,
        model: geminiModel || DEFAULT_GEMINI_MODEL,
      });
      hydrateRows(extracted);
      notify?.('ok', `Extracted ${extracted.items.length} items using Gemini Vision!`);
    } catch (err) {
      setError(err?.message || 'AI extraction failed.');
    } finally {
      setIsScanning(false);
    }
  };

  const handleLoadSample = () => {
    setError('');
    hydrateRows(SAMPLE_EXTRACTED_PURCHASE);
    notify?.('ok', 'Loaded example supplier bill for preview.');
  };

  const updateRow = (rowId, patch) => {
    setRows((prev) => prev.map((r) => (r.rowId === rowId ? { ...r, ...patch } : r)));
  };

  const handlePackChange = (rowId, packSize) => {
    const opt = PACK_OPTIONS.find((o) => o.key === packSize);
    setRows((prev) =>
      prev.map((r) =>
        r.rowId === rowId
          ? { ...r, packSize, multiplier: packSize === 'Custom' ? r.multiplier : opt?.multiplier || 1 }
          : r
      )
    );
  };

  const addEmptyRow = () => {
    setRows((prev) => [
      ...prev,
      {
        rowId: `ocr_${Date.now()}`,
        rawName: '',
        matchedProductId: '__NEW__',
        brandGuess: 'Other',
        qty: 1,
        packSize: 'Single Nos',
        multiplier: 1,
        mrp: 0,
        purchaseRate: 0,
      },
    ]);
  };

  const totals = useMemo(() => {
    let totalUnits = 0;
    let totalCost = 0;
    for (const r of rows) {
      const units = (Number(r.qty) || 0) * (Number(r.multiplier) || 1);
      totalUnits += units;
      totalCost += units * (Number(r.purchaseRate) || 0);
    }
    return { totalUnits, totalCost };
  }, [rows]);

  const handleCommitToInventory = () => {
    if (rows.length === 0) return;
    const validRows = rows.filter((r) => (r.rawName || '').trim() || r.matchedProductId !== '__NEW__');
    if (validRows.length === 0) {
      setError('Enter product names or match existing products before adding stock.');
      return;
    }

    onApplyPurchaseStock({
      supplierName: supplierName.trim() || 'Supplier Purchase',
      invoiceNo: invoiceNo.trim() || `PUR-${Date.now().toString().slice(-4)}`,
      invoiceDate,
      updatePrices,
      items: validRows,
      totalAmount: totals.totalCost,
    });

    setRows([]);
    setSelectedFile(null);
    setPreviewUrl('');
    setSupplierName('');
    setInvoiceNo('');
  };

  return (
    <div className="space-y-4 pb-24 lg:pb-8">
      {/* Upload Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-teal-600" />
              AI Purchase Bill Scanner (Incoming Stock)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Snap a photo or upload a PDF of any supplier invoice. Gemini Vision extracts items automatically.
            </p>
          </div>
          {!geminiApiKey && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold hover:bg-amber-100"
            >
              Add Gemini API Key in Settings
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* File dropzone */}
          <label className="relative flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-teal-500 bg-slate-50/70 hover:bg-teal-50/30 rounded-2xl p-6 text-center cursor-pointer transition-colors min-h-[180px]">
            <input
              type="file"
              accept="image/*,application/pdf"
              onChange={handleFileChange}
              className="hidden"
            />
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Uploaded supplier bill preview"
                className="max-h-48 rounded-xl object-contain shadow-sm"
              />
            ) : selectedFile ? (
              <div className="space-y-2">
                <FileText className="w-10 h-10 text-teal-600 mx-auto" />
                <p className="text-sm font-bold text-slate-800">{selectedFile.name}</p>
                <p className="text-xs text-slate-500">{(selectedFile.size / 1024).toFixed(0)} KB PDF selected</p>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="w-12 h-12 rounded-2xl bg-teal-100 text-teal-700 flex items-center justify-center mx-auto">
                  <UploadCloud className="w-6 h-6" />
                </div>
                <p className="text-sm font-bold text-slate-800">Tap to Upload Photo / PDF</p>
                <p className="text-xs text-slate-500">Opens camera or gallery on OnePlus 13</p>
              </div>
            )}
          </label>

          {/* Actions */}
          <div className="flex flex-col justify-between bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-3">
            <div className="space-y-1.5 text-xs text-slate-600">
              <p className="font-bold text-slate-800 text-sm">How it works:</p>
              <p className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-teal-700 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                  1
                </span>
                Upload distributor bill photo or PDF
              </p>
              <p className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-teal-700 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                  2
                </span>
                Gemini AI extracts Product, Qty, Pack, MRP & Rate
              </p>
              <p className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-teal-700 text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <span>
                  Match products, review &amp; click <strong>Add to Inventory</strong>
                </span>
              </p>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={handleExtract}
                disabled={isScanning || !selectedFile}
                className="w-full py-3 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                {isScanning ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Scanning Bill with Gemini AI...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Extract Items with Gemini AI
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleLoadSample}
                className="w-full py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-semibold text-xs transition-colors"
              >
                Load Example Bill (Demo)
              </button>
            </div>
          </div>
        </div>

        {error && (
          <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Editable Review Table */}
      {rows.length > 0 && (
        <div className="bg-white rounded-2xl border border-teal-300 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-teal-50/50 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-extrabold text-sm text-teal-950 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-teal-700" />
                Review Extracted Items ({rows.length})
              </h3>
              <button
                type="button"
                onClick={addEmptyRow}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-teal-300 text-teal-800 text-xs font-bold hover:bg-teal-50"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Row
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="Supplier / Depot Name"
                className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-xl bg-white"
              />
              <input
                type="text"
                value={invoiceNo}
                onChange={(e) => setInvoiceNo(e.target.value)}
                placeholder="Supplier Invoice No."
                className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-xl bg-white"
              />
              <input
                type="date"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
              />
            </div>
          </div>

          <div className="overflow-x-auto thin-scroll">
            <table className="w-full text-left border-collapse min-w-[820px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-3 w-[25%]">Extracted Name</th>
                  <th className="py-2.5 px-2 w-[23%]">Match to Product</th>
                  <th className="py-2.5 px-2 w-[8%] text-center">Qty</th>
                  <th className="py-2.5 px-2 w-[16%]">Pack Size</th>
                  <th className="py-2.5 px-2 w-[9%] text-right">MRP (₹)</th>
                  <th className="py-2.5 px-2 w-[10%] text-right">Rate (₹)</th>
                  <th className="py-2.5 px-3 w-[9%] text-right">+Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {rows.map((r) => {
                  const stockAdd = (Number(r.qty) || 0) * (Number(r.multiplier) || 1);
                  return (
                    <tr key={r.rowId} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3">
                        <input
                          type="text"
                          value={r.rawName}
                          onChange={(e) => updateRow(r.rowId, { rawName: e.target.value })}
                          placeholder="Product name"
                          className="w-full px-2 py-1.5 border border-slate-300 rounded-lg font-medium text-slate-900"
                        />
                      </td>
                      <td className="py-2.5 px-2">
                        <select
                          value={r.matchedProductId}
                          onChange={(e) => updateRow(r.rowId, { matchedProductId: e.target.value })}
                          className={`w-full px-2 py-1.5 border rounded-lg font-semibold ${
                            r.matchedProductId === '__NEW__'
                              ? 'border-amber-400 bg-amber-50 text-amber-900'
                              : 'border-emerald-400 bg-emerald-50 text-emerald-900'
                          }`}
                        >
                          <option value="__NEW__">+ Create New Product</option>
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.stockQty} pcs)
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-2">
                        <input
                          type="number"
                          min="1"
                          value={r.qty}
                          onChange={(e) => updateRow(r.rowId, { qty: e.target.value })}
                          className="w-16 mx-auto block px-2 py-1.5 text-center font-bold tabular-nums border border-slate-300 rounded-lg"
                        />
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="flex items-center gap-1">
                          <select
                            value={r.packSize}
                            onChange={(e) => handlePackChange(r.rowId, e.target.value)}
                            className="flex-1 min-w-0 px-1.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                          >
                            {PACK_OPTIONS.map((o) => (
                              <option key={o.key} value={o.key}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                          <input
                            type="number"
                            min="1"
                            value={r.multiplier}
                            onChange={(e) =>
                              updateRow(r.rowId, { multiplier: Math.max(1, Number(e.target.value) || 1) })
                            }
                            className="w-11 px-1 py-1.5 text-center font-bold tabular-nums border border-slate-300 rounded-lg"
                            title="Units per pack"
                          />
                        </div>
                      </td>
                      <td className="py-2.5 px-2">
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          value={r.mrp}
                          onChange={(e) => updateRow(r.rowId, { mrp: e.target.value })}
                          className="w-16 ml-auto block px-2 py-1.5 text-right tabular-nums border border-slate-300 rounded-lg"
                        />
                      </td>
                      <td className="py-2.5 px-2">
                        <input
                          type="number"
                          step="0.05"
                          min="0"
                          value={r.purchaseRate}
                          onChange={(e) => updateRow(r.rowId, { purchaseRate: e.target.value })}
                          className="w-18 ml-auto block px-2 py-1.5 text-right font-bold tabular-nums border border-slate-300 rounded-lg"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <span className="font-extrabold text-emerald-700 tabular-nums">+{stockAdd}</span>
                          <button
                            type="button"
                            onClick={() => setRows((prev) => prev.filter((x) => x.rowId !== r.rowId))}
                            className="p-1 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={updatePrices}
                onChange={(e) => setUpdatePrices(e.target.checked)}
                className="w-4 h-4 rounded accent-teal-700"
              />
              Also update product MRP &amp; Purchase Price from this bill
            </label>

            <div className="flex items-center gap-3">
              <div className="text-right tabular-nums">
                <div className="text-[11px] text-slate-500">
                  +{totals.totalUnits} base pcs total
                </div>
                <div className="text-base font-extrabold text-slate-900">
                  ₹{formatINR(totals.totalCost)}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCommitToInventory}
                className="px-5 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-sm flex items-center gap-2 shadow-sm shrink-0"
              >
                <PackageCheck className="w-4 h-4" />
                Add to Inventory
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Recent Purchase History */}
      {purchaseBills.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Recent Incoming Stock Bills
          </h3>
          <div className="divide-y divide-slate-100">
            {purchaseBills.slice(0, 8).map((pb) => (
              <div key={pb.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 truncate">{pb.supplierName}</div>
                  <div className="text-xs text-slate-500">
                    {pb.invoiceNo} • {formatDateOnly(pb.createdAt)} • {pb.items?.length || 0} items
                  </div>
                </div>
                <div className="font-extrabold tabular-nums text-emerald-800 shrink-0">
                  ₹{formatINR(pb.totalAmount)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
