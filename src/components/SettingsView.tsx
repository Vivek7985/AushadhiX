import React, { useState, useEffect } from 'react';
import {
  Settings,
  Store,
  ShieldCheck,
  UserCheck,
  Bell,
  RefreshCw,
  Save,
  AlertTriangle,
  CheckCircle2,
  Cloud,
  ExternalLink,
  ClipboardList,
  CloudUpload,
} from 'lucide-react';
import { SupplierOrderListView } from './SupplierOrderListView';
import { PendingCloudSyncModal } from './PendingCloudSyncModal';
import { usePharmacy } from '../context/PharmacyContext';
import { PharmacySettings, UserRole } from '../types';
import {
  seedFirestoreIfEmpty,
  CloudSyncMode,
  getCloudSyncMode,
  setCloudSyncMode,
  getLastCloudPullAt,
  CLOUD_SYNC_MODE_EVENT,
} from '../lib/firestoreSync';
import {
  isFirestoreQuotaExhausted,
  tryReenableFirestoreNetwork,
} from '../lib/firebase';
import {
  getPendingCloudSales,
  PENDING_CLOUD_SALES_EVENT,
  pushPendingSalesToFirebase,
} from '../lib/syncQueue';

export const SettingsView: React.FC = () => {
  const {
    settings,
    updateSettings,
    currentRole,
    setCurrentRole,
    products,
    batches,
    suppliers,
    customers,
    purchaseOrders,
    sales,
    stockLedger,
    pullLatestFromCloud,
  } = usePharmacy();

  const [cloudSyncStatus, setCloudSyncStatus] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isPullingCloud, setIsPullingCloud] = useState(false);
  const [quotaExhausted, setQuotaExhausted] = useState(isFirestoreQuotaExhausted());
  const [pendingCloudSales, setPendingCloudSales] = useState(() => getPendingCloudSales());
  const [showPendingQueueModal, setShowPendingQueueModal] = useState(false);
  const [syncMode, setSyncModeState] = useState<CloudSyncMode>(() => getCloudSyncMode());
  const [lastPullAt, setLastPullAt] = useState<string | null>(() => getLastCloudPullAt());

  useEffect(() => {
    const handler = () => {
      setQuotaExhausted(isFirestoreQuotaExhausted());
      setPendingCloudSales(getPendingCloudSales());
      setSyncModeState(getCloudSyncMode());
      setLastPullAt(getLastCloudPullAt());
    };
    window.addEventListener('firestore-quota-status', handler);
    window.addEventListener(PENDING_CLOUD_SALES_EVENT, handler);
    window.addEventListener(CLOUD_SYNC_MODE_EVENT, handler);
    return () => {
      window.removeEventListener('firestore-quota-status', handler);
      window.removeEventListener(PENDING_CLOUD_SALES_EVENT, handler);
      window.removeEventListener(CLOUD_SYNC_MODE_EVENT, handler);
    };
  }, []);

  const handleSwitchSyncMode = (nextMode: CloudSyncMode) => {
    setCloudSyncMode(nextMode);
    setSyncModeState(nextMode);
    setCloudSyncStatus(
      nextMode === 'quota_saver'
        ? 'Quota-Saver Mode enabled (~85–95% fewer daily Firebase reads).'
        : 'Live Real-Time Mode enabled (continuous Firestore listeners active).'
    );
    setTimeout(() => setCloudSyncStatus(null), 5000);
  };

  const handlePullLatestCloud = async () => {
    setIsPullingCloud(true);
    try {
      const ready = await tryReenableFirestoreNetwork();
      setQuotaExhausted(isFirestoreQuotaExhausted());
      if (!ready) {
        setCloudSyncStatus(
          isFirestoreQuotaExhausted()
            ? 'Daily Firestore quota is still active. Local database remains fully operational.'
            : 'Warning: Unable to reach Firebase right now.'
        );
      } else {
        const res = await pullLatestFromCloud(true);
        setLastPullAt(getLastCloudPullAt());
        setCloudSyncStatus(
          res.pulled
            ? `Pulled latest cloud updates cleanly (~${res.readsEstimate} reads used).`
            : 'Cloud pull skipped — daily quota reached or offline.'
        );
      }
    } catch (err: any) {
      setCloudSyncStatus(`Pull notice: ${err?.message || 'Error pulling cloud data'}`);
    } finally {
      setIsPullingCloud(false);
      setTimeout(() => setCloudSyncStatus(null), 6000);
    }
  };

  const handleManualCloudSync = async () => {
    setIsSyncing(true);
    try {
      const isConnected = await tryReenableFirestoreNetwork();
      setQuotaExhausted(isFirestoreQuotaExhausted());
      if (!isConnected) {
        if (isFirestoreQuotaExhausted()) {
          setCloudSyncStatus(
            'Daily Firestore write quota reached on free tier. System is operating safely with PostgreSQL local database.'
          );
        } else {
          setCloudSyncStatus('Warning: Offline or Firestore network unreachable');
        }
      } else {
        const pushRes = await pushPendingSalesToFirebase();
        setPendingCloudSales(getPendingCloudSales());
        await seedFirestoreIfEmpty({
          products,
          batches,
          suppliers,
          customers,
          purchaseOrders,
          sales,
          stockLedger,
        });
        setCloudSyncStatus(
          pushRes.pushed > 0
            ? `Pushed ${pushRes.pushed} queued ${pushRes.pushed === 1 ? 'bill' : 'bills'} and synchronized with Cloud Firestore!`
            : 'Synchronized successfully with Cloud Firestore!'
        );
      }
    } catch (err: any) {
      setCloudSyncStatus(`Sync notice: ${err.message || 'Error syncing'}`);
    } finally {
      setIsSyncing(false);
      setTimeout(() => setCloudSyncStatus(null), 6000);
    }
  };

  const [formStoreName, setFormStoreName] = useState(settings.storeName);
  const [formTagline, setFormTagline] = useState(settings.tagline);
  const [formDl, setFormDl] = useState(settings.dlNumber);
  const [formGstin, setFormGstin] = useState(settings.gstin);
  const [formAddress, setFormAddress] = useState(settings.address);
  const [formPhone, setFormPhone] = useState(settings.phone);
  const [formExpiryDays, setFormExpiryDays] = useState(settings.expiryWarningDays);
  const [formLowStock, setFormLowStock] = useState(settings.defaultLowStockThreshold);
  const [formAllowExpired, setFormAllowExpired] = useState(settings.allowExpiredSale);

  useEffect(() => {
    if (settings.storeName) setFormStoreName(settings.storeName);
    if (settings.tagline !== undefined) setFormTagline(settings.tagline);
    if (settings.dlNumber) setFormDl(settings.dlNumber);
    if (settings.gstin) setFormGstin(settings.gstin);
    if (settings.address) setFormAddress(settings.address);
    if (settings.phone) setFormPhone(settings.phone);
    if (settings.expiryWarningDays !== undefined) setFormExpiryDays(settings.expiryWarningDays);
    if (settings.defaultLowStockThreshold !== undefined) setFormLowStock(settings.defaultLowStockThreshold);
    if (settings.allowExpiredSale !== undefined) setFormAllowExpired(settings.allowExpiredSale);
  }, [settings]);

  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      storeName: formStoreName,
      tagline: formTagline,
      dlNumber: formDl,
      gstin: formGstin,
      address: formAddress,
      phone: formPhone,
      expiryWarningDays: formExpiryDays,
      defaultLowStockThreshold: formLowStock,
      allowExpiredSale: formAllowExpired,
    });
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  const roles: UserRole[] = ['Admin', 'Pharmacist', 'Cashier', 'InventoryUser'];
  const [activeSection, setActiveSection] = useState<'supplier-orders' | 'profile' | 'safeguards' | 'cloud' | 'all'>('supplier-orders');

  return (
    <div className="w-full space-y-6 pb-12">
      {/* Header */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 tracking-tight">System Settings & Pharmacy Configuration</h2>
          <p className="text-xs text-slate-500">
            Manage monthly supplier orders, pharmacy licensing, regulatory thresholds, RBAC permissions, and cloud sync.
          </p>
        </div>

        {savedSuccess && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-bold animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Settings Saved!</span>
          </div>
        )}
      </div>

      {/* Settings Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none border-b border-slate-200">
        <button
          onClick={() => setActiveSection('supplier-orders')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition shrink-0 cursor-pointer ${
            activeSection === 'supplier-orders'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <ClipboardList className="w-4 h-4" />
          <span>Supplier Order List (WhatsApp)</span>
          <span
            className={`text-[10px] px-1.5 py-0.2 rounded font-extrabold ${
              activeSection === 'supplier-orders'
                ? 'bg-emerald-700 text-white'
                : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            Chemist Indent
          </span>
        </button>

        <button
          onClick={() => setActiveSection('profile')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition shrink-0 cursor-pointer ${
            activeSection === 'profile'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Store className="w-4 h-4" />
          <span>Store Profile & DL / GSTIN</span>
        </button>

        <button
          onClick={() => setActiveSection('safeguards')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition shrink-0 cursor-pointer ${
            activeSection === 'safeguards'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>RBAC & Safeguards</span>
        </button>

        <button
          onClick={() => setActiveSection('cloud')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition shrink-0 cursor-pointer ${
            activeSection === 'cloud'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Cloud className="w-4 h-4" />
          <span>Cloud Sync & Verification</span>
        </button>

        <button
          onClick={() => setActiveSection('all')}
          className={`flex items-center gap-2 px-3 py-2.5 rounded-2xl text-xs font-bold transition shrink-0 cursor-pointer ${
            activeSection === 'all'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200'
          }`}
        >
          <span>All Settings</span>
        </button>
      </div>

      {/* SECTION 1: Supplier Order List (Monthly Indent & WhatsApp Sharing) */}
      {(activeSection === 'supplier-orders' || activeSection === 'all') && (
        <div className="space-y-4">
          <SupplierOrderListView />
        </div>
      )}

      {/* Reminder Banner when viewing other sections */}
      {activeSection !== 'supplier-orders' && activeSection !== 'all' && (
        <div
          onClick={() => setActiveSection('supplier-orders')}
          className="p-3.5 rounded-2xl bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200/80 flex items-center justify-between cursor-pointer transition group"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <ClipboardList className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-emerald-950">
                Need to create or update your Monthly Medicine Order List for suppliers?
              </p>
              <p className="text-[11px] text-emerald-700">
                Build your shortage list with quantities throughout the month and share on WhatsApp in normal text.
              </p>
            </div>
          </div>
          <span className="text-xs font-bold text-emerald-700 group-hover:translate-x-1 transition flex items-center gap-1 shrink-0">
            <span>Open Order List</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </span>
        </div>
      )}

      {/* SECTION 2: RBAC Role Switcher */}
      {(activeSection === 'safeguards' || activeSection === 'all') && (
        <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-emerald-600" />
            <h3 className="font-bold text-sm text-slate-900">Current Role-Based Access Control (RBAC)</h3>
          </div>
          <p className="text-xs text-slate-500">
            Switch roles to simulate permissions across POS billing, master product modifications, and batch intakes.
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
            {roles.map((r) => (
              <button
                key={r}
                onClick={() => setCurrentRole(r)}
                className={`p-3 rounded-2xl border text-xs font-bold transition text-left flex flex-col justify-between ${
                  currentRole === r
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <div className="font-extrabold">{r}</div>
                <div className={`text-[10px] mt-1 ${currentRole === r ? 'text-emerald-100' : 'text-slate-400'}`}>
                  {r === 'Admin' && 'Full system access'}
                  {r === 'Pharmacist' && 'Prescription & POS'}
                  {r === 'Cashier' && 'Billing & Receipt print'}
                  {r === 'InventoryUser' && 'Stock & Batches only'}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 3: Settings Form (Profile & Safeguards) */}
      {(activeSection === 'profile' || activeSection === 'safeguards' || activeSection === 'all') && (
        <form onSubmit={handleSaveSettings} className="space-y-5">
          {/* Pharmacy Profile & License */}
          {(activeSection === 'profile' || activeSection === 'all') && (
            <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center gap-2">
                <Store className="w-5 h-5 text-slate-700" />
                <h3 className="font-bold text-sm text-slate-900">Store Profile & Licensing (DL / GSTIN)</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Pharmacy Name</label>
                  <input
                    type="text"
                    required
                    value={formStoreName}
                    onChange={(e) => setFormStoreName(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Store Tagline / Slogan</label>
                  <input
                    type="text"
                    value={formTagline}
                    onChange={(e) => setFormTagline(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold text-slate-600">Drug License Number (DL)</label>
                    <span className="text-[10px] text-slate-400 font-normal">Optional</span>
                  </div>
                  <input
                    type="text"
                    value={formDl}
                    onChange={(e) => setFormDl(e.target.value)}
                    placeholder="e.g. 20B/MH/2024/09812"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-mono focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold text-slate-600">GSTIN Number</label>
                    <span className="text-[10px] text-slate-400 font-normal">Optional</span>
                  </div>
                  <input
                    type="text"
                    value={formGstin}
                    onChange={(e) => setFormGstin(e.target.value)}
                    placeholder="e.g. 27AABCU9603R1ZM"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-mono focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Physical Address</label>
                  <input
                    type="text"
                    value={formAddress}
                    onChange={(e) => setFormAddress(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {activeSection === 'profile' && (
                <div className="pt-3 border-t border-slate-100 flex justify-end">
                  <button
                    type="submit"
                    className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md transition active:scale-95 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>Save Profile Configuration</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Regulatory Thresholds */}
          {(activeSection === 'safeguards' || activeSection === 'all') && (
            <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                <h3 className="font-bold text-sm text-slate-900">Inventory & Expiry Safeguards</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Expiry Alert Lead Time (Days)
                  </label>
                  <input
                    type="number"
                    min="15"
                    max="180"
                    value={formExpiryDays}
                    onChange={(e) => setFormExpiryDays(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold"
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    Batches expiring within this window show in early warning lists.
                  </span>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Default Low Stock Alert Threshold
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={formLowStock}
                    onChange={(e) => setFormLowStock(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold"
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    Threshold measured in smallest sellable Base Units (Tablets).
                  </span>
                </div>

                <div className="sm:col-span-2 pt-2 border-t border-slate-100 flex items-start gap-3">
                  <input
                    type="checkbox"
                    id="allow-expired"
                    checked={formAllowExpired}
                    onChange={(e) => setFormAllowExpired(e.target.checked)}
                    className="mt-0.5 rounded text-rose-600 focus:ring-rose-500 w-4 h-4"
                  />
                  <div>
                    <label htmlFor="allow-expired" className="text-xs font-bold text-slate-900 cursor-pointer">
                      Allow Billing Expired Batches (Emergency Override)
                    </label>
                    <p className="text-[11px] text-rose-600 font-medium">
                      Default is FALSE. Strict safeguards mandate that expired stock cannot be selected or billed during POS sales.
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end">
                <button
                  type="submit"
                  className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md transition active:scale-95 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Save Configuration</span>
                </button>
              </div>
            </div>
          )}
        </form>
      )}

      {/* SECTION 4: Cloud Firestore & Mobile App Real-Time Sync Panel */}
      {(activeSection === 'cloud' || activeSection === 'all') && (
        <>
          <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900">Cloud Firestore & Mobile App Sync</h3>
              <p className="text-xs text-slate-500">
                Live bidirectional synchronization between Web and Mobile applications
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {quotaExhausted ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200" title="Firestore daily free tier quota limit reached. Local PostgreSQL database is actively persisting all pharmacy data.">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                Local Database Active (Daily Cloud Quota Reached)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                Live Sync Active
              </span>
            )}
            <button
              onClick={handleManualCloudSync}
              disabled={isSyncing}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs transition active:scale-95 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Testing...' : quotaExhausted ? 'Recheck Cloud' : 'Push to Cloud'}</span>
            </button>
          </div>
        </div>

        {quotaExhausted && (
          <div className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-amber-950">Cloud Firestore Free Daily Quota Reached</p>
              <p className="text-amber-800/90 mt-0.5 leading-relaxed">
                Your free tier Firestore database has reached its daily limit. You can keep billing without interruption—every bill is saved immediately to your local database and queued below so you can push all of them to Firebase in one click once quota resets tomorrow.
              </p>
            </div>
          </div>
        )}

        {/* Pending Offline Bills Queue Card */}
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              pendingCloudSales.length > 0 ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
            }`}>
              <CloudUpload className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-slate-900">
                Pending Bills Waiting for Firebase Sync: {pendingCloudSales.length}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {pendingCloudSales.length > 0
                  ? `₹${pendingCloudSales.reduce((sum, e) => sum + (Number(e.sale.grandTotal ?? (e.sale as any).totalAmount ?? 0) || 0), 0).toFixed(2)} in locally saved bills ready to push when Firebase quota resets.`
                  : 'All bills created while Firebase is at quota will automatically queue here.'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowPendingQueueModal(true)}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition active:scale-95 cursor-pointer"
            >
              {pendingCloudSales.length > 0 ? `Review & Push (${pendingCloudSales.length})` : 'Open Sync Queue'}
            </button>
          </div>
        </div>

        <PendingCloudSyncModal
          isOpen={showPendingQueueModal}
          onClose={() => setShowPendingQueueModal(false)}
        />

        {/* Firebase Quota-Saver Sync Mode Card */}
        <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200/80 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-900">Firebase Quota-Saver Mode</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                  {syncMode === 'quota_saver' ? 'Active (~85–95% Fewer Reads)' : 'Live Real-Time'}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                {syncMode === 'quota_saver'
                  ? 'Loads history from local PostgreSQL (0 Firebase reads) and syncs only the latest 40 bills every 30 min & catalog every 4 hrs. New bills still push automatically.'
                  : 'Keeps live Firestore listeners open across all collections (recommended only if upgraded to Blaze plan).'}
              </p>
              {lastPullAt && (
                <p className="text-[10px] text-slate-500 mt-1">
                  Last cloud pull: {new Date(lastPullAt).toLocaleString()}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <div className="inline-flex p-0.5 rounded-xl bg-white border border-slate-200 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => handleSwitchSyncMode('quota_saver')}
                  className={`px-2.5 py-1.5 rounded-lg transition cursor-pointer ${
                    syncMode === 'quota_saver'
                      ? 'bg-emerald-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Quota-Saver
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchSyncMode('realtime')}
                  className={`px-2.5 py-1.5 rounded-lg transition cursor-pointer ${
                    syncMode === 'realtime'
                      ? 'bg-slate-900 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Live Real-Time
                </button>
              </div>

              <button
                type="button"
                onClick={handlePullLatestCloud}
                disabled={isPullingCloud}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 border border-slate-300 rounded-xl text-xs font-bold transition active:scale-95 cursor-pointer"
                title="Manually pull latest changes from Firebase across devices"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-emerald-600 ${isPullingCloud ? 'animate-spin' : ''}`} />
                <span>{isPullingCloud ? 'Pulling...' : 'Pull Latest'}</span>
              </button>
            </div>
          </div>
        </div>

        {cloudSyncStatus && (
          <div className={`p-3 rounded-xl border text-xs font-medium flex items-center gap-2 ${
            cloudSyncStatus.includes('Warning') || cloudSyncStatus.includes('quota')
              ? 'bg-amber-50 border-amber-200 text-amber-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}>
            <CheckCircle2 className={`w-4 h-4 flex-shrink-0 ${
              cloudSyncStatus.includes('Warning') || cloudSyncStatus.includes('quota')
                ? 'text-amber-600'
                : 'text-emerald-600'
            }`} />
            <span>{cloudSyncStatus}</span>
          </div>
        )}

      </div>
      </>
      )}
    </div>
  );
};
