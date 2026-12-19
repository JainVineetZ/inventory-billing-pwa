import React, { useRef, useState } from 'react';
import {
  X,
  Printer,
  Bluetooth,
  ImageDown,
  FileDown,
  Share2,
  MessageCircle,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  formatDateTime,
  formatINR,
  getPackShortLabel,
} from '../utils/constants.js';
import {
  downloadReceiptPdf,
  downloadReceiptPng,
  shareBillOnWhatsApp,
  shareReceiptImageNative,
} from '../utils/receiptExport.js';
import { isWebBluetoothAvailable, printViaBluetooth } from '../utils/escpos.js';

export default function ReceiptModal({ open, bill, settings, onClose }) {
  const receiptRef = useRef(null);
  const [paperWidth, setPaperWidth] = useState(settings?.thermalWidth === 80 ? 80 : 58);
  const [busyAction, setBusyAction] = useState('');
  const [feedback, setFeedback] = useState(null); // { type: 'ok' | 'err', msg }

  if (!open || !bill) return null;

  const savedAmount = Math.max(
    0,
    (Number(bill.totalMrp) || 0) - (Number(bill.subtotal) || 0) + (Number(bill.discount) || 0)
  );

  const showNotice = (type, msg) => {
    setFeedback({ type, msg });
    setTimeout(() => setFeedback(null), 4500);
  };

  const handleSystemPrint = () => {
    window.print();
  };

  const handleBluetoothPrint = async () => {
    setBusyAction('bt');
    setFeedback(null);
    try {
      await printViaBluetooth(bill, settings, paperWidth);
      showNotice('ok', 'Sent to Bluetooth thermal printer!');
    } catch (err) {
      showNotice('err', err?.message || 'Bluetooth printing failed.');
    } finally {
      setBusyAction('');
    }
  };

  const handleSavePng = async () => {
    setBusyAction('png');
    try {
      await downloadReceiptPng(receiptRef.current, bill.billNo);
      showNotice('ok', `Saved ${bill.billNo}.png`);
    } catch (err) {
      showNotice('err', err?.message || 'Could not save image.');
    } finally {
      setBusyAction('');
    }
  };

  const handleSavePdf = async () => {
    setBusyAction('pdf');
    try {
      await downloadReceiptPdf(receiptRef.current, bill.billNo, paperWidth);
      showNotice('ok', `Saved ${bill.billNo}.pdf (${paperWidth}mm)`);
    } catch (err) {
      showNotice('err', err?.message || 'Could not save PDF.');
    } finally {
      setBusyAction('');
    }
  };

  const handleWhatsAppShare = async () => {
    setBusyAction('wa');
    try {
      // On Android Chrome (OnePlus 13), try native image+text share first if desired;
      // otherwise open direct wa.me chat with the formatted receipt text.
      shareBillOnWhatsApp(bill, settings);
      showNotice('ok', 'Opening WhatsApp share...');
    } finally {
      setBusyAction('');
    }
  };

  const handleNativeImageShare = async () => {
    setBusyAction('share');
    try {
      const ok = await shareReceiptImageNative(receiptRef.current, bill, settings);
      if (!ok) {
        shareBillOnWhatsApp(bill, settings);
      }
    } finally {
      setBusyAction('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-xl bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[95vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-slate-50">
          <div>
            <h3 className="font-bold text-slate-900">Thermal Receipt Preview</h3>
            <p className="text-xs text-slate-500 font-mono">{bill.billNo}</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-xs font-semibold">
              {[58, 80].map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setPaperWidth(w)}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    paperWidth === w ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {w}mm
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-slate-200 text-slate-600"
              aria-label="Close receipt"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Receipt paper preview area */}
        <div className="flex-1 overflow-y-auto bg-slate-200/80 p-4 sm:p-6 flex justify-center">
          <div
            id="thermal-print-area"
            ref={receiptRef}
            className={`${
              paperWidth === 80 ? 'thermal-receipt-80 text-[11px]' : 'thermal-receipt-58 text-[10px]'
            } shadow-lg border border-slate-300 px-3 py-4 leading-snug text-black bg-white`}
          >
            {/* Store Header */}
            <div className="text-center border-b border-dashed border-black pb-2 mb-2">
              <p className={`font-extrabold tracking-tight ${paperWidth === 80 ? 'text-[15px]' : 'text-[13px]'}`}>
                {[settings?.storeName || 'Company Name', settings?.storeLocation].filter(Boolean).join(', ')}
              </p>
              {settings?.storeTagline && (
                <p className="text-[9px] text-slate-800 mt-0.5">{settings.storeTagline}</p>
              )}
              {settings?.storePhone && (
                <p className="text-[9.5px] font-semibold mt-0.5">Ph: {settings.storePhone}</p>
              )}
            </div>

            {/* Bill Meta */}
            <div className="border-b border-dashed border-black pb-1.5 mb-1.5 space-y-0.5 text-[9.5px]">
              <div className="flex justify-between gap-2">
                <span className="font-bold">Bill: {bill.billNo}</span>
              </div>
              <div>Date: {formatDateTime(bill.createdAt)}</div>
              <div className="flex justify-between gap-1">
                <span>
                  Party: <strong className="font-bold">{bill.retailerName || 'Cash Sale'}</strong>
                </span>
              </div>
              {bill.retailerPhone && <div>Mob: {bill.retailerPhone}</div>}
            </div>

            {/* Itemized Table */}
            <table className="w-full border-collapse tabular-nums">
              <thead>
                <tr className="border-b border-dashed border-black text-left">
                  <th className="py-1 font-bold pr-1">Item</th>
                  <th className="py-1 font-bold text-center px-0.5">Qty</th>
                  {paperWidth === 80 && <th className="py-1 font-bold text-right px-0.5">MRP</th>}
                  <th className="py-1 font-bold text-right px-0.5">Rate</th>
                  <th className="py-1 font-bold text-right pl-0.5">Amt</th>
                </tr>
              </thead>
              <tbody>
                {(bill.items || []).map((item, idx) => {
                  const qtyStr = `${item.qty}×${getPackShortLabel(item.packKey, item.multiplier)}`;
                  return (
                    <tr key={`${item.productId}-${idx}`} className="border-b border-dotted border-slate-400 align-top">
                      <td className="py-1 pr-1 break-words">
                        <div className="font-semibold leading-tight">{item.productName}</div>
                        {paperWidth === 58 && (
                          <div className="text-[8.5px] text-slate-700">MRP ₹{item.mrp}</div>
                        )}
                      </td>
                      <td className="py-1 text-center whitespace-nowrap px-0.5">{qtyStr}</td>
                      {paperWidth === 80 && (
                        <td className="py-1 text-right whitespace-nowrap px-0.5">{item.mrp}</td>
                      )}
                      <td className="py-1 text-right whitespace-nowrap px-0.5">
                        {Number(item.rate).toFixed(Number(item.rate) % 1 === 0 ? 0 : 1)}
                      </td>
                      <td className="py-1 text-right font-bold whitespace-nowrap pl-0.5">
                        {Number(item.lineTotal).toFixed(Number(item.lineTotal) % 1 === 0 ? 0 : 2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Totals */}
            <div className="border-t border-dashed border-black mt-1.5 pt-1.5 space-y-0.5 tabular-nums">
              <div className="flex justify-between">
                <span>
                  Items: {bill.totalItems} ({bill.totalBaseUnits} pcs)
                </span>
                <span>Sub: ₹{formatINR(bill.subtotal)}</span>
              </div>
              {Number(bill.discount) > 0 && (
                <div className="flex justify-between">
                  <span>Discount</span>
                  <span>-₹{formatINR(bill.discount)}</span>
                </div>
              )}
              {Number(bill.previousBalance) > 0 && (
                <div className="flex justify-between">
                  <span>Prev. Balance</span>
                  <span>+₹{formatINR(bill.previousBalance)}</span>
                </div>
              )}
              <div className="flex justify-between items-center border-y border-black py-1 my-1 font-extrabold text-[13px]">
                <span>GRAND TOTAL</span>
                <span>₹{formatINR(bill.grandTotal)}</span>
              </div>
              {savedAmount > 0.5 && (
                <div className="flex justify-between text-[9px] font-semibold">
                  <span>Total Margin / Saved vs MRP</span>
                  <span>₹{formatINR(savedAmount)}</span>
                </div>
              )}
            </div>

            {bill.notes && (
              <div className="mt-1.5 pt-1 border-t border-dotted border-slate-400 text-[9px]">
                Note: {bill.notes}
              </div>
            )}

            {/* Footer */}
            <div className="text-center mt-2.5 pt-2 border-t border-dashed border-black space-y-0.5">
              <p className="font-bold text-[11px]">Thank you!</p>
              {settings?.storeLocation && (
                <p className="text-[8.5px]">Visit Again • {settings.storeLocation}</p>
              )}
            </div>
          </div>
        </div>

        {/* Status Toast */}
        {feedback && (
          <div
            className={`mx-4 mt-2.5 px-3 py-2 rounded-xl text-xs font-medium flex items-center gap-2 ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-amber-50 text-amber-900 border border-amber-200'
            }`}
          >
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.msg}</span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="p-4 bg-white border-t border-slate-200 space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleSystemPrint}
              className="flex items-center justify-center gap-2 py-3 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm transition-colors"
            >
              <Printer className="w-4 h-4" />
              System Print
            </button>
            <button
              type="button"
              onClick={handleBluetoothPrint}
              disabled={busyAction === 'bt'}
              className="flex items-center justify-center gap-2 py-3 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm transition-colors disabled:opacity-60"
              title={isWebBluetoothAvailable() ? 'Print via ESC/POS Bluetooth' : 'Web Bluetooth not available here'}
            >
              <Bluetooth className="w-4 h-4" />
              {busyAction === 'bt' ? 'Connecting...' : 'Bluetooth Print'}
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              type="button"
              onClick={handleSavePng}
              disabled={busyAction === 'png'}
              className="flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-800 font-semibold text-xs transition-colors"
            >
              <ImageDown className="w-4 h-4 text-slate-600" />
              {busyAction === 'png' ? 'Saving...' : 'Save Image'}
            </button>
            <button
              type="button"
              onClick={handleSavePdf}
              disabled={busyAction === 'pdf'}
              className="flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-800 font-semibold text-xs transition-colors"
            >
              <FileDown className="w-4 h-4 text-rose-600" />
              {busyAction === 'pdf' ? 'Saving...' : 'Save PDF'}
            </button>
            <button
              type="button"
              onClick={handleNativeImageShare}
              disabled={busyAction === 'share'}
              className="flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-800 font-semibold text-xs transition-colors"
            >
              <Share2 className="w-4 h-4 text-sky-600" />
              Share Img
            </button>
            <button
              type="button"
              onClick={handleWhatsAppShare}
              className="flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              WhatsApp
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
