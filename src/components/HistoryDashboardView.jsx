import React, { useMemo, useState } from 'react';
import {
  Search,
  Printer,
  Pencil,
  Trash2,
  Download,
  AlertTriangle,
  TrendingUp,
  ReceiptText,
  Package,
  Calendar,
  Plus,
} from 'lucide-react';
import { formatDateTime, formatINRCompact, getTodayKey } from '../utils/constants.js';
import { exportInventoryCsv, exportSalesCsv } from '../services/dataStore.js';

export default function HistoryDashboardView({
  bills,
  products,
  onReprintBill,
  onEditBill,
  onDeleteBill,
  onQuickRestock,
  notify,
}) {
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState(''); // YYYY-MM-DD or ''
  const [saleType, setSaleType] = useState('All'); // All | Cash | Party

  const todayKey = getTodayKey();

  const stats = useMemo(() => {
    let todaySales = 0;
    let todayBills = 0;
    let totalSales = 0;

    for (const b of bills) {
      totalSales += Number(b.grandTotal) || 0;
      const bKey = b.createdAt ? new Date(b.createdAt).toLocaleDateString('en-CA') : '';
      if (bKey === todayKey) {
        todaySales += Number(b.grandTotal) || 0;
        todayBills += 1;
      }
    }

    const lowStockProducts = products.filter(
      (p) => Number(p.stockQty) <= Number(p.lowStockThreshold ?? 12)
    );
    const invValue = products.reduce(
      (sum, p) => sum + (Number(p.stockQty) || 0) * (Number(p.purchasePrice) || 0),
      0
    );

    return { todaySales, todayBills, totalSales, lowStockProducts, invValue };
  }, [bills, products, todayKey]);

  const filteredBills = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bills.filter((b) => {
      if (saleType === 'Cash' && !b.isCashSale) return false;
      if (saleType === 'Party' && b.isCashSale) return false;
      if (dateFilter) {
        const bKey = b.createdAt ? new Date(b.createdAt).toLocaleDateString('en-CA') : '';
        if (bKey !== dateFilter) return false;
      }
      if (!q) return true;
      return (
        (b.billNo || '').toLowerCase().includes(q) ||
        (b.retailerName || '').toLowerCase().includes(q) ||
        (b.retailerPhone || '').toLowerCase().includes(q)
      );
    });
  }, [bills, search, dateFilter, saleType]);

  const filteredTotal = useMemo(
    () => filteredBills.reduce((sum, b) => sum + (Number(b.grandTotal) || 0), 0),
    [filteredBills]
  );

  return (
    <div className="space-y-4 pb-24 lg:pb-8">
      {/* KPI Dashboard Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Today&apos;s Sales</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-extrabold text-teal-800 tabular-nums mt-1">
            ₹{formatINRCompact(stats.todaySales)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">{stats.todayBills} bills today</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Bills</span>
            <ReceiptText className="w-4 h-4 text-slate-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 tabular-nums mt-1">{bills.length}</div>
          <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
            ₹{formatINRCompact(stats.totalSales)} total
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Inventory Value</span>
            <Package className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 tabular-nums mt-1">
            ₹{formatINRCompact(stats.invValue)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">{products.length} SKUs</div>
        </div>

        <div
          className={`rounded-2xl border p-4 ${
            stats.lowStockProducts.length > 0
              ? 'bg-amber-50 border-amber-300'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-medium text-amber-900">
            <span>Low Stock Alerts</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-extrabold text-amber-800 tabular-nums mt-1">
            {stats.lowStockProducts.length}
          </div>
          <div className="text-[11px] text-amber-700 mt-0.5">
            {stats.lowStockProducts.length > 0 ? 'Reorder soon' : 'All stocked up'}
          </div>
        </div>
      </div>

      {/* Main Split on Laptop: Bills (left 2 cols) + Low Stock Alert Panel (right 1 col) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        {/* Bill History Panel */}
        <div className="lg:col-span-2 space-y-3">
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-extrabold text-sm text-slate-900">Bill History</h2>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    exportSalesCsv(filteredBills, dateFilter ? `Sales_${dateFilter}` : 'Sales');
                    notify?.('ok', 'Exported Sales CSV for Excel');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-bold text-slate-700"
                >
                  <Download className="w-3.5 h-3.5" />
                  Sales CSV
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportInventoryCsv(products);
                    notify?.('ok', 'Exported Inventory CSV for Excel');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-bold text-slate-700"
                >
                  <Download className="w-3.5 h-3.5" />
                  Stock CSV
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="relative sm:col-span-2">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search retailer, phone or Bill No..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <div className="relative">
                <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  className="w-full pl-9 pr-2 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1.5">
                {['All', 'Cash', 'Party'].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setSaleType(t)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold border ${
                      saleType === t
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    {t}
                  </button>
                ))}
                {dateFilter && (
                  <button
                    type="button"
                    onClick={() => setDateFilter('')}
                    className="px-2.5 py-1 rounded-lg text-xs font-semibold text-teal-700 bg-teal-50 border border-teal-200"
                  >
                    Clear Date
                  </button>
                )}
              </div>
              <span className="text-xs font-semibold text-slate-500 tabular-nums">
                {filteredBills.length} bills • Total ₹{formatINRCompact(filteredTotal)}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            {filteredBills.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                No bills match your filter.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredBills.map((bill) => (
                  <div
                    key={bill.id}
                    className="p-3.5 sm:p-4 hover:bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                          {bill.billNo}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            bill.isCashSale
                              ? 'bg-emerald-50 text-emerald-800'
                              : 'bg-sky-50 text-sky-800'
                          }`}
                        >
                          {bill.isCashSale ? 'Cash' : 'Party'}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {formatDateTime(bill.createdAt)}
                        </span>
                      </div>
                      <div className="font-bold text-sm text-slate-900 mt-1">
                        {bill.retailerName || 'Cash Sale'}
                        {bill.retailerPhone && (
                          <span className="text-xs font-normal text-slate-500 ml-2">
                            {bill.retailerPhone}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {bill.totalItems} items ({bill.totalBaseUnits} base pcs)
                        {Number(bill.discount) > 0 && ` • Disc ₹${bill.discount}`}
                        {Number(bill.previousBalance) > 0 && ` • Prev Bal ₹${bill.previousBalance}`}
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      <div className="text-right tabular-nums">
                        <div className="text-lg font-extrabold text-teal-800">
                          ₹{formatINRCompact(bill.grandTotal)}
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onReprintBill(bill)}
                          className="p-2 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200"
                          title="Re-print / Share receipt"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditBill(bill)}
                          className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700"
                          title="Edit bill"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const restore = window.confirm(
                              `Delete bill ${bill.billNo}?\nClick OK to delete AND restore its ${bill.totalBaseUnits} pcs back to Inventory.`
                            );
                            if (restore) onDeleteBill(bill.id, true);
                          }}
                          className="p-2 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-500 hover:text-rose-700"
                          title="Delete bill & restore stock"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Low Stock Alert Panel (prominent on Laptop sidebar) */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              Low-Stock Alerts
            </h3>
            <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
              {stats.lowStockProducts.length}
            </span>
          </div>

          {stats.lowStockProducts.length === 0 ? (
            <div className="py-6 text-center text-xs text-emerald-700 font-medium bg-emerald-50 rounded-xl">
              All products are above their low-stock alert threshold!
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {stats.lowStockProducts.map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-xs text-slate-900 truncate">{p.name}</div>
                    <div className="text-[11px] text-amber-800 font-bold tabular-nums">
                      Left: {p.stockQty} pcs <span className="text-slate-400 font-normal">(min {p.lowStockThreshold})</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onQuickRestock(p.id, 12)}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 text-xs font-bold flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-3 h-3" />
                    12 pcs
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
