import React, { useState } from 'react';
import {
  Store,
  Cloud,
  Sparkles,
  Download,
  Upload,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { getCloudConfig, saveCloudConfig } from '../services/dataStore.js';
import { DEFAULT_GEMINI_MODEL, resolveGeminiModel } from '../utils/constants.js';

export default function SettingsView({
  settings,
  onSaveSettings,
  syncStatus,
  lastSyncedAt,
  onSyncPull,
  onSyncPush,
  onExportBackup,
  onImportBackup,
  onConfigUpdated,
  authUser,
  onSignOut,
  notify,
}) {
  const [storeForm, setStoreForm] = useState(settings);
  const initialCloud = getCloudConfig();
  const [supabaseUrl, setSupabaseUrl] = useState(initialCloud.supabaseUrl);
  const [supabaseAnonKey, setSupabaseAnonKey] = useState(initialCloud.supabaseAnonKey);
  const [geminiApiKey, setGeminiApiKey] = useState(initialCloud.geminiApiKey);
  const [geminiModel, setGeminiModel] = useState(resolveGeminiModel(initialCloud.geminiModel));
  const [syncBusy, setSyncBusy] = useState(false);

  const handleSaveStore = (e) => {
    e.preventDefault();
    onSaveSettings({
      ...storeForm,
      thermalWidth: Number(storeForm.thermalWidth) === 80 ? 80 : 58,
    });
    notify?.('ok', 'Company profile & receipt defaults saved!');
  };

  const handleSaveCloud = (e) => {
    e.preventDefault();
    saveCloudConfig({
      supabaseUrl: supabaseUrl.trim(),
      supabaseAnonKey: supabaseAnonKey.trim(),
      geminiApiKey: geminiApiKey.trim(),
      geminiModel: resolveGeminiModel(geminiModel),
    });
    onConfigUpdated?.();
    notify?.('ok', 'Cloud & Gemini AI settings saved on this device!');
  };

  const handlePull = async () => {
    setSyncBusy(true);
    try {
      await onSyncPull();
    } finally {
      setSyncBusy(false);
    }
  };

  const handlePush = async () => {
    setSyncBusy(true);
    try {
      await onSyncPush();
    } finally {
      setSyncBusy(false);
    }
  };

  const handleImportFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        onImportBackup(parsed);
      } catch {
        notify?.('err', 'Invalid backup JSON file.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-4 pb-24 lg:pb-8 max-w-3xl">
      {/* Company Profile & Receipt Settings */}
      <form onSubmit={handleSaveStore} className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3.5">
        <h2 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
          <Store className="w-4 h-4 text-teal-700" />
          Company Profile &amp; Receipt Settings
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Company Name *</label>
            <input
              type="text"
              value={storeForm.storeName}
              onChange={(e) => setStoreForm((p) => ({ ...p, storeName: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              placeholder="Your company name"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Location (optional)</label>
            <input
              type="text"
              value={storeForm.storeLocation}
              onChange={(e) => setStoreForm((p) => ({ ...p, storeLocation: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Phone Number</label>
            <input
              type="text"
              value={storeForm.storePhone}
              onChange={(e) => setStoreForm((p) => ({ ...p, storePhone: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Invoice Prefix</label>
            <input
              type="text"
              value={storeForm.invoicePrefix}
              onChange={(e) => setStoreForm((p) => ({ ...p, invoicePrefix: e.target.value.toUpperCase() }))}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Receipt Tagline</label>
            <input
              type="text"
              value={storeForm.storeTagline}
              onChange={(e) => setStoreForm((p) => ({ ...p, storeTagline: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Default Thermal Paper Width</label>
            <div className="grid grid-cols-2 gap-2">
              {[58, 80].map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setStoreForm((p) => ({ ...p, thermalWidth: w }))}
                  className={`py-2 text-xs font-bold rounded-xl border ${
                    Number(storeForm.thermalWidth) === w
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-300'
                  }`}
                >
                  {w}mm Roll
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm"
          >
            Save Company Profile
          </button>
        </div>
      </form>

      {/* Supabase Cloud Sync + Gemini API Key */}
      <form onSubmit={handleSaveCloud} className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
            <Cloud className="w-4 h-4 text-sky-600" />
            Real-Time Cloud Sync (Supabase) &amp; Gemini AI
          </h2>
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full ${
              syncStatus === 'connected'
                ? 'bg-emerald-50 text-emerald-800'
                : syncStatus === 'error'
                ? 'bg-rose-50 text-rose-800'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {syncStatus === 'connected' ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : (
              <AlertCircle className="w-3.5 h-3.5" />
            )}
            {syncStatus === 'connected'
              ? 'Live Cloud Connected'
              : syncStatus === 'error'
              ? 'Sync Error'
              : 'Offline-First (Local)'}
          </span>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Supabase Project URL
            </label>
            <input
              type="url"
              value={supabaseUrl}
              onChange={(e) => setSupabaseUrl(e.target.value)}
              placeholder="https://xxxxx.supabase.co"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Supabase Anon Public Key
            </label>
            <input
              type="password"
              value={supabaseAnonKey}
              onChange={(e) => setSupabaseAnonKey(e.target.value)}
              placeholder="eyJhbGciOi..."
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-xl"
            />
          </div>

          <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 mb-1">
                <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                Gemini Developer API Key (for Bill OCR)
              </label>
              <input
                type="password"
                value={geminiApiKey}
                onChange={(e) => setGeminiApiKey(e.target.value)}
                placeholder="AIzaSy..."
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Gemini Model</label>
              <select
                value={geminiModel}
                onChange={(e) => setGeminiModel(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
              >
                <option value={DEFAULT_GEMINI_MODEL}>{DEFAULT_GEMINI_MODEL} (Recommended)</option>
              </select>
            </div>
          </div>
        </div>

        <p className="text-[11px] text-slate-500 leading-relaxed">
          Run <code className="px-1.5 py-0.5 rounded bg-slate-100 font-mono">supabase/schema.sql</code> in your Supabase SQL Editor to create the tables and enable company-scoped real-time sync.
          {lastSyncedAt && (
            <span className="block mt-1 font-medium text-teal-800">
              Last synced: {new Date(lastSyncedAt).toLocaleString('en-IN')}
            </span>
          )}
        </p>

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm"
          >
            Save API Keys
          </button>
          <button
            type="button"
            onClick={handlePush}
            disabled={syncBusy}
            className="px-4 py-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 font-bold text-xs flex items-center gap-1.5 disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" />
            Push Local → Cloud
          </button>
          <button
            type="button"
            onClick={handlePull}
            disabled={syncBusy}
            className="px-4 py-2.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-900 border border-teal-200 font-bold text-xs flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncBusy ? 'animate-spin' : ''}`} />
            Pull Cloud → Local
          </button>
        </div>
      </form>

      {/* Admin Account & Lock */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-extrabold text-sm text-slate-900">Account Session</h2>
            <p className="text-xs text-slate-500 truncate">
              Signed in as <strong className="text-slate-800">{authUser?.email || 'Admin'}</strong> (
              {authUser?.mode === 'cloud' ? 'Supabase Auth' : 'Local Lock'})
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-1.5 shrink-0"
        >
          <LogOut className="w-4 h-4" />
          Sign Out / Lock
        </button>
      </div>

      {/* Local Backup */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
        <h2 className="font-extrabold text-sm text-slate-900">Data Backup</h2>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onExportBackup}
            className="px-4 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            Download JSON Backup
          </button>
          <label className="px-4 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-4 h-4" />
            Restore JSON Backup
            <input type="file" accept="application/json" onChange={handleImportFile} className="hidden" />
          </label>
        </div>
      </div>
    </div>
  );
}
