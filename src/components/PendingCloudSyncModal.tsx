import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  CloudUpload,
  CloudOff,
  CheckCircle2,
  AlertTriangle,
  Download,
  RefreshCw,
  Trash2,
  CalendarPlus,
  ExternalLink,
  Receipt,
} from 'lucide-react';
import { usePharmacy } from '../context/PharmacyContext';
import {
  PendingCloudSale,
  PENDING_CLOUD_SALES_EVENT,
  getPendingCloudSales,
  pushPendingSalesToFirebase,
  removeFromPendingCloudSales,
  queueSalesForCloudSync,
  exportPendingCloudSalesCSV,
  PushPendingResult,
} from '../lib/syncQueue';
import { isFirestoreQuotaExhausted, activeDatabaseId } from '../lib/firebase';
import firebaseConfig from '../../firebase-applet-config.json';

interface PendingCloudSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PendingCloudSyncModal: React.FC<PendingCloudSyncModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { sales } = usePharmacy();
  const [entries, setEntries] = useState<PendingCloudSale[]>([]);
  const [quotaExhausted, setQuotaExhausted] = useState(isFirestoreQuotaExhausted());
  const [isPushing, setIsPushing] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; invoice: string } | null>(null);
  const [result, setResult] = useState<PushPendingResult | null>(null);
  const [queueNotice, setQueueNotice] = useState<string | null>(null);

  const refreshQueue = () => {
    setEntries(getPendingCloudSales());
    setQuotaExhausted(isFirestoreQuotaExhausted());
  };

  useEffect(() => {
    if (!isOpen) return;
    refreshQueue();
    setResult(null);
    setQueueNotice(null);

    const onQueueUpdate = () => refreshQueue();
    const onQuotaUpdate = () => setQuotaExhausted(isFirestoreQuotaExhausted());

    window.addEventListener(PENDING_CLOUD_SALES_EVENT, onQueueUpdate);
    window.addEventListener('firestore-quota-status', onQuotaUpdate);
    return () => {
      window.removeEventListener(PENDING_CLOUD_SALES_EVENT, onQueueUpdate);
      window.removeEventListener('firestore-quota-status', onQuotaUpdate);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const totalPendingRevenue = entries.reduce(
    (sum, e) => sum + (Number(e.sale.grandTotal ?? (e.sale as any).totalAmount ?? 0) || 0),
    0
  );
  const totalPendingProfit = entries.reduce((sum, e) => {
    const gt = Number(e.sale.grandTotal ?? (e.sale as any).totalAmount ?? 0) || 0;
    const cost = Number(e.sale.totalCost ?? 0) || 0;
    const p = Number(e.sale.totalProfit ?? (e.sale as any).netProfit ?? (gt - cost)) || 0;
    return sum + p;
  }, 0);

  const handlePushAll = async () => {
    setIsPushing(true);
    setResult(null);
    setQueueNotice(null);
    setProgress({ done: 0, total: entries.length, invoice: 'Checking Firebase...' });

    try {
      const res = await pushPendingSalesToFirebase((done, total, invoice) => {
        setProgress({ done, total, invoice });
      });
      setResult(res);
      refreshQueue();
    } catch (err: any) {
      setResult({
        pushed: 0,
        remaining: getPendingCloudSales().length,
        quotaStillExhausted: isFirestoreQuotaExhausted(),
        offline: false,
        message: err?.message || 'Unexpected error while pushing to Firebase.',
      });
    } finally {
      setIsPushing(false);
      setProgress(null);
    }
  };

  const handleQueueTodaysSales = () => {
    const now = new Date();
    const localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const utcToday = now.toISOString().slice(0, 10);
    const todays = (sales || []).filter((s) => {
      const dt = String(s.dateTime || s.createdAt || '');
      return dt.startsWith(localToday) || dt.startsWith(utcToday);
    });
    if (todays.length === 0) {
      setQueueNotice('No bills found for today to add.');
      return;
    }
    const added = queueSalesForCloudSync(todays, "Queued today's local bills for Firebase push");
    refreshQueue();
    setQueueNotice(
      added > 0
        ? `Added ${added} of today's ${added === 1 ? 'bill' : 'bills'} to the Firebase Push Queue.`
        : "All of today's bills are already in the queue."
    );
  };

  const upgradeUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${activeDatabaseId}/data?openUpgradeDialog=true`;

  const modalContent = (
    <div
      className="fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isPushing) onClose();
      }}
    >
      <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="p-4 sm:p-5 bg-slate-900 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                entries.length > 0 ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/20 text-emerald-300'
              }`}
            >
              {quotaExhausted ? <CloudOff className="w-5 h-5" /> : <CloudUpload className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-base tracking-tight">
                Pending Firebase Cloud Sync Queue
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                Bills saved locally while Firebase is at its daily limit — push anytime once quota resets
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-300 hover:text-white p-1.5 rounded-xl hover:bg-slate-800 transition cursor-pointer"
            aria-label="Close cloud sync queue"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-3 gap-2.5 p-4 bg-slate-50 border-b border-slate-200">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-3">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Waiting to Push
            </span>
            <span className="text-lg font-extrabold text-slate-900 mt-0.5 block">
              {entries.length} {entries.length === 1 ? 'Bill' : 'Bills'}
            </span>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200/80 p-3">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Queued Revenue
            </span>
            <span className="text-lg font-extrabold text-slate-900 mt-0.5 block">
              ₹{totalPendingRevenue.toFixed(2)}
            </span>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200/80 p-3">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Queued Profit
            </span>
            <span className="text-lg font-extrabold text-emerald-700 mt-0.5 block">
              ₹{totalPendingProfit.toFixed(2)}
            </span>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
          {/* Quota Info Banner */}
          {quotaExhausted && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold">
                  Firebase daily free limit reached — keep billing normally!
                </p>
                <p className="text-amber-900/90 leading-relaxed">
                  Every new bill is saved immediately to your local database and automatically added here. Once Firebase resets tomorrow, click{' '}
                  <strong>Push All Pending Bills to Firebase</strong> below.{' '}
                  <a
                    href={upgradeUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-0.5 font-semibold text-amber-900 underline hover:text-amber-700"
                  >
                    <span>Remove daily limit in Firebase</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </p>
              </div>
            </div>
          )}

          {/* Action Bar */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePushAll}
              disabled={isPushing || entries.length === 0}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs transition active:scale-95 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${isPushing ? 'animate-spin' : ''}`} />
              <span>
                {isPushing
                  ? 'Pushing to Firebase...'
                  : `Push All Pending Bills to Firebase (${entries.length})`}
              </span>
            </button>

            <button
              type="button"
              onClick={handleQueueTodaysSales}
              disabled={isPushing}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold transition cursor-pointer"
              title="Add any bills created earlier today into the cloud push queue"
            >
              <CalendarPlus className="w-3.5 h-3.5 text-slate-600" />
              <span>Queue Today's Bills</span>
            </button>

            {entries.length > 0 && (
              <button
                type="button"
                onClick={exportPendingCloudSalesCSV}
                disabled={isPushing}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold transition cursor-pointer"
                title="Download queued bills as CSV backup"
              >
                <Download className="w-3.5 h-3.5 text-emerald-600" />
                <span>Backup CSV</span>
              </button>
            )}
          </div>

          {/* Progress Bar */}
          {progress && (
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-emerald-900">
                <span>Pushing {progress.invoice}</span>
                <span>
                  {progress.done} / {progress.total}
                </span>
              </div>
              <div className="w-full h-2 bg-emerald-200/70 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-600 transition-all duration-200"
                  style={{
                    width: `${progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0}%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Push Result Feedback */}
          {result && (
            <div
              className={`p-3.5 rounded-2xl border text-xs font-medium flex items-start gap-2.5 ${
                result.remaining === 0 && !result.quotaStillExhausted
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              {result.remaining === 0 && !result.quotaStillExhausted ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              )}
              <span>{result.message}</span>
            </div>
          )}

          {queueNotice && (
            <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-700 font-medium">
              {queueNotice}
            </div>
          )}

          {/* Queued Bills List */}
          {entries.length === 0 ? (
            <div className="py-10 text-center space-y-2 border border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
              <CheckCircle2 className="w-9 h-9 text-emerald-500 mx-auto" />
              <p className="text-sm font-bold text-slate-800">No Bills Pending Cloud Push</p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Whenever Firebase reaches its daily limit, any new invoices you create in POS will automatically appear here ready to push in one click.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider px-1">
                <span>Queued Invoices ({entries.length})</span>
                <span>Saved Safely Locally</span>
              </div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-white">
                {entries.map((entry) => {
                  const s = entry.sale;
                  const gt = Number(s.grandTotal ?? (s as any).totalAmount ?? 0) || 0;
                  const cost = Number(s.totalCost ?? 0) || 0;
                  const profit = Number(s.totalProfit ?? (s as any).netProfit ?? (gt - cost)) || 0;
                  return (
                    <div
                      key={s.id || s.invoiceNumber}
                      className="p-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition text-xs"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
                          <Receipt className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-bold text-slate-900">
                              {s.invoiceNumber}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold">
                              {s.paymentMethod || 'Cash'}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {s.dateTime ? new Date(s.dateTime).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''}
                            </span>
                          </div>
                          <div className="text-slate-700 font-medium truncate">
                            {s.customerName || 'Walk-in Customer'} • {Array.isArray(s.items) ? s.items.length : 0} item(s)
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <div className="font-extrabold text-slate-900">₹{gt.toFixed(2)}</div>
                          <div className="text-[10px] font-semibold text-emerald-700">
                            Profit ₹{profit.toFixed(2)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFromPendingCloudSales(s.id || s.invoiceNumber)}
                          disabled={isPushing}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                          title="Remove from push queue (bill stays in local database)"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return modalContent;
  return createPortal(modalContent, document.body);
};
