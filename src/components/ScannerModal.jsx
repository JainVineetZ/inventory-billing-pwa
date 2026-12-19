import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, Keyboard, X, AlertTriangle } from 'lucide-react';

function playBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 1200;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    setTimeout(() => {
      osc.stop();
      ctx.close();
    }, 110);
  } catch {
    // Audio feedback optional
  }
}

export default function ScannerModal({
  open,
  onClose,
  onScan,
  title = 'Scan QR / Barcode',
  subtitle = 'Point rear camera at the product barcode',
  sampleProducts = [],
}) {
  const scannerRef = useRef(null);
  const regionId = useRef(`vks-qr-reader-${Math.random().toString(36).slice(2, 7)}`).current;
  const [status, setStatus] = useState('starting'); // starting | active | error
  const [errorMsg, setErrorMsg] = useState('');
  const [manualCode, setManualCode] = useState('');

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    let instance = null;
    setStatus('starting');
    setErrorMsg('');

    const startCamera = async () => {
      try {
        instance = new Html5Qrcode(regionId, { verbose: false });
        scannerRef.current = instance;

        await instance.start(
          { facingMode: 'environment' },
          {
            fps: 12,
            qrbox: { width: 240, height: 150 },
            aspectRatio: 1.333,
          },
          (decodedText) => {
            if (cancelled) return;
            playBeep();
            if (navigator.vibrate) navigator.vibrate(60);
            const cleaned = decodedText.trim();
            instance
              .stop()
              .catch(() => {})
              .finally(() => {
                if (!cancelled) {
                  onScan(cleaned);
                  onClose();
                }
              });
          },
          () => {
            // Frame scan miss is expected
          }
        );
        if (!cancelled) setStatus('active');
      } catch (err) {
        if (cancelled) return;
        setStatus('error');
        const msg = err?.message || String(err || '');
        if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('denied')) {
          setErrorMsg('Camera permission denied. Allow camera access in Chrome settings or type the barcode below.');
        } else if (!window.isSecureContext) {
          setErrorMsg('Camera scanning requires HTTPS or localhost. Use manual barcode input below.');
        } else {
          setErrorMsg('Could not open rear camera on this device. You can enter or pick a barcode below.');
        }
      }
    };

    const timer = setTimeout(startCamera, 120);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (scannerRef.current) {
        const ref = scannerRef.current;
        scannerRef.current = null;
        if (ref.isScanning) {
          ref.stop().catch(() => {}).finally(() => ref.clear?.());
        } else {
          try {
            ref.clear?.();
          } catch {
            // ignore
          }
        }
      }
    };
  }, [open, onScan, onClose, regionId]);

  if (!open) return null;

  const handleManualSubmit = (e) => {
    e.preventDefault();
    const code = manualCode.trim();
    if (!code) return;
    setManualCode('');
    onScan(code);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 leading-tight">{title}</h3>
              <p className="text-xs text-slate-500">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-slate-200 text-slate-600 transition-colors"
            aria-label="Close scanner"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto">
          <div className="relative rounded-2xl overflow-hidden bg-slate-900 min-h-[240px] flex items-center justify-center">
            <div id={regionId} className="w-full" />
            {status === 'starting' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-white bg-slate-900/90 gap-2">
                <div className="w-8 h-8 border-3 border-teal-400 border-t-transparent rounded-full animate-spin" />
                <p className="text-sm font-medium text-slate-200">Opening rear camera...</p>
              </div>
            )}
            {status === 'error' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-5 bg-slate-900 text-white gap-2">
                <AlertTriangle className="w-9 h-9 text-amber-400" />
                <p className="text-sm font-semibold text-white">Camera Unavailable</p>
                <p className="text-xs text-slate-300 leading-relaxed max-w-xs">{errorMsg}</p>
              </div>
            )}
          </div>

          <form onSubmit={handleManualSubmit} className="space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
              <Keyboard className="w-3.5 h-3.5" />
              Enter Barcode / QR manually
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="e.g. 8901088001001"
                className="flex-1 px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500 font-mono"
              />
              <button
                type="submit"
                className="px-4 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-xl transition-colors"
              >
                Use
              </button>
            </div>
          </form>

          {sampleProducts.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Quick Test Scan (Demo Barcodes)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {sampleProducts.slice(0, 4).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onScan(p.barcode);
                      onClose();
                    }}
                    className="px-2.5 py-1.5 text-xs bg-slate-100 hover:bg-teal-50 hover:text-teal-800 hover:border-teal-300 border border-slate-200 rounded-lg transition-colors text-left"
                  >
                    <span className="font-medium block leading-tight">
                      {p.name.replace('Coconut Oil ', '').replace('Edible Oil ', '').replace('Toned Milk ', '')}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">{p.barcode}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
