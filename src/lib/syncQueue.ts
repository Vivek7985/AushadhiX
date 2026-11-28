import { Sale } from '../types';
import {
  db,
  isFirestoreQuotaExhausted,
  tryReenableFirestoreNetwork,
} from './firebase';
import { doc, setDoc } from 'firebase/firestore';
import {
  COLLECTIONS,
  sanitizeForFirestore,
  handleQuotaErrorIfPresent,
} from './firestoreSync';

const PENDING_SALES_KEY = 'aushadhix_pending_sales_queue';
export const PENDING_CLOUD_SALES_KEY = 'aushadhix_pending_firestore_sales';
export const PENDING_CLOUD_SALES_EVENT = 'pending-cloud-sales-updated';

export interface PendingCloudSale {
  sale: Sale;
  queuedAt: string;
  lastAttemptAt?: string;
  lastError?: string;
  retryCount: number;
}

export interface PushPendingResult {
  pushed: number;
  remaining: number;
  quotaStillExhausted: boolean;
  offline: boolean;
  message: string;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

// ============================================================================
// 1. Local PostgreSQL Backend Retry Queue (when local backend is offline)
// ============================================================================

function getPendingSales(): Sale[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(PENDING_SALES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function savePendingSales(sales: Sale[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PENDING_SALES_KEY, JSON.stringify(sales));
  } catch {}
}

export function enqueuePendingSale(sale: Sale): void {
  const current = getPendingSales();
  const idx = current.findIndex((s) => s.id === sale.id || s.invoiceNumber === sale.invoiceNumber);
  if (idx === -1) {
    current.push(sale);
  } else {
    current[idx] = sale;
  }
  savePendingSales(current);
}

export function removeFromPendingSales(saleId: string): void {
  const current = getPendingSales();
  const filtered = current.filter((s) => s.id !== saleId);
  if (filtered.length !== current.length) {
    savePendingSales(filtered);
  }
}

// ============================================================================
// 2. Cloud Firestore Pending Queue (when Firebase daily quota is exhausted)
// ============================================================================

function notifyPendingCloudSalesChanged(count: number) {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent(PENDING_CLOUD_SALES_EVENT, { detail: { count } })
    );
  } catch {}
}

export function getPendingCloudSales(): PendingCloudSale[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(PENDING_CLOUD_SALES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item && item.sale && (item.sale.id || item.sale.invoiceNumber));
  } catch {
    return [];
  }
}

export function getPendingCloudSalesCount(): number {
  return getPendingCloudSales().length;
}

function savePendingCloudSales(entries: PendingCloudSale[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PENDING_CLOUD_SALES_KEY, JSON.stringify(entries));
    notifyPendingCloudSalesChanged(entries.length);
  } catch {}
}

export function enqueuePendingCloudSale(sale: Sale, reason?: string): void {
  if (!sale || (!sale.id && !sale.invoiceNumber)) return;
  const current = getPendingCloudSales();
  const idx = current.findIndex(
    (entry) =>
      entry.sale.id === sale.id ||
      (sale.invoiceNumber && entry.sale.invoiceNumber === sale.invoiceNumber)
  );
  const nowIso = new Date().toISOString();
  if (idx === -1) {
    current.unshift({
      sale,
      queuedAt: nowIso,
      lastAttemptAt: nowIso,
      lastError: reason || 'Firebase daily quota reached — stored safely locally',
      retryCount: 0,
    });
  } else {
    current[idx] = {
      ...current[idx],
      sale,
      lastAttemptAt: nowIso,
      lastError: reason || current[idx].lastError,
    };
  }
  savePendingCloudSales(current);
}

export function removeFromPendingCloudSales(saleId: string): void {
  const current = getPendingCloudSales();
  const filtered = current.filter(
    (entry) => entry.sale.id !== saleId && entry.sale.invoiceNumber !== saleId
  );
  if (filtered.length !== current.length) {
    savePendingCloudSales(filtered);
  }
}

export function queueSalesForCloudSync(salesToQueue: Sale[], reason?: string): number {
  if (!Array.isArray(salesToQueue) || salesToQueue.length === 0) return 0;
  const current = getPendingCloudSales();
  const existingKeys = new Set<string>();
  current.forEach((e) => {
    if (e.sale.id) existingKeys.add(e.sale.id);
    if (e.sale.invoiceNumber) existingKeys.add(e.sale.invoiceNumber);
  });

  const nowIso = new Date().toISOString();
  let added = 0;
  for (const s of salesToQueue) {
    if (!s || (!s.id && !s.invoiceNumber)) continue;
    if ((s.id && existingKeys.has(s.id)) || (s.invoiceNumber && existingKeys.has(s.invoiceNumber))) {
      continue;
    }
    current.push({
      sale: s,
      queuedAt: nowIso,
      lastError: reason || 'Manually queued for Firebase cloud sync',
      retryCount: 0,
    });
    if (s.id) existingKeys.add(s.id);
    if (s.invoiceNumber) existingKeys.add(s.invoiceNumber);
    added++;
  }

  if (added > 0) {
    current.sort((a, b) =>
      String(b.sale.dateTime || b.queuedAt).localeCompare(String(a.sale.dateTime || a.queuedAt))
    );
    savePendingCloudSales(current);
  }
  return added;
}

export async function syncSaleWithFallback(
  sale: Sale
): Promise<{ postgres: boolean; firestore: boolean; queuedForCloud: boolean }> {
  let pgSuccess = false;
  let fsSuccess = false;
  let fsErrorReason = '';

  // 1. PostgreSQL Backend sync (primary local persistence)
  try {
    const res = await fetch('/api/v1/sales/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sale }),
    });
    if (res.ok) {
      pgSuccess = true;
    }
  } catch (err) {
    console.warn('[SyncQueue] PostgreSQL backend sync notice:', err);
  }

  // 2. Cloud Firestore sync (non-blocking with timeout; queue if quota reached or failed)
  if (!isFirestoreQuotaExhausted()) {
    try {
      const clean = sanitizeForFirestore(sale);
      await withTimeout(
        setDoc(doc(db, COLLECTIONS.SALES, sale.id), clean, { merge: true }),
        8000,
        'Firestore sale write'
      );
      fsSuccess = true;
    } catch (err: any) {
      const isQuota = handleQuotaErrorIfPresent(err);
      fsErrorReason = isQuota
        ? 'Firebase daily quota reached — stored safely locally'
        : (err?.message || 'Cloud sync delayed — stored safely locally');
      console.warn('[SyncQueue] Firestore direct sync notice:', err);
    }
  } else {
    fsErrorReason = 'Firebase daily quota reached — stored safely locally';
  }

  // Track local PostgreSQL queue
  if (!pgSuccess) {
    enqueuePendingSale(sale);
  } else {
    removeFromPendingSales(sale.id);
  }

  // Track Cloud Firestore queue independently so bills are NEVER lost when quota is exhausted
  let queuedForCloud = false;
  if (fsSuccess) {
    removeFromPendingCloudSales(sale.id);
  } else {
    enqueuePendingCloudSale(sale, fsErrorReason);
    queuedForCloud = true;
  }

  return { postgres: pgSuccess, firestore: fsSuccess, queuedForCloud };
}

/**
 * Push all queued pending bills to Cloud Firestore once daily quota has refreshed.
 * Safely stops mid-way if quota hits again without losing any remaining bills.
 */
export async function pushPendingSalesToFirebase(
  onProgress?: (done: number, total: number, currentInvoice: string) => void
): Promise<PushPendingResult> {
  const queue = getPendingCloudSales();
  if (queue.length === 0) {
    return {
      pushed: 0,
      remaining: 0,
      quotaStillExhausted: isFirestoreQuotaExhausted(),
      offline: typeof navigator !== 'undefined' && !navigator.onLine,
      message: 'All bills are already synced with Firebase.',
    };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      pushed: 0,
      remaining: queue.length,
      quotaStillExhausted: false,
      offline: true,
      message: 'No internet connection. Your bills remain safely stored locally.',
    };
  }

  // Re-enable network and test if Firebase quota has reset
  const ready = await tryReenableFirestoreNetwork();
  if (!ready) {
    const quotaHit = isFirestoreQuotaExhausted();
    return {
      pushed: 0,
      remaining: queue.length,
      quotaStillExhausted: quotaHit,
      offline: !quotaHit,
      message: quotaHit
        ? 'Firebase daily limit is still active. Your queued bills are safe locally — try again after the quota resets tomorrow.'
        : 'Unable to reach Firebase right now. Your queued bills remain safely stored locally.',
    };
  }

  let pushed = 0;
  let quotaHitMidway = false;
  const remainingEntries: PendingCloudSale[] = [];
  const total = queue.length;

  for (let i = 0; i < queue.length; i++) {
    const entry = queue[i];
    const sale = entry.sale;
    onProgress?.(i + 1, total, sale.invoiceNumber || sale.id);

    if (quotaHitMidway || isFirestoreQuotaExhausted()) {
      remainingEntries.push(entry);
      continue;
    }

    // Also ensure local PostgreSQL has it
    try {
      await fetch('/api/v1/sales/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sale }),
      }).catch(() => {});
    } catch {}

    try {
      const clean = sanitizeForFirestore(sale);
      await withTimeout(
        setDoc(doc(db, COLLECTIONS.SALES, sale.id), clean, { merge: true }),
        10000,
        `Firestore push ${sale.invoiceNumber}`
      );
      pushed++;
      removeFromPendingSales(sale.id);
    } catch (err: any) {
      const isQuota = handleQuotaErrorIfPresent(err);
      if (isQuota) {
        quotaHitMidway = true;
      }
      remainingEntries.push({
        ...entry,
        lastAttemptAt: new Date().toISOString(),
        lastError: isQuota
          ? 'Firebase daily quota reached during push'
          : (err?.message || 'Push failed'),
        retryCount: (entry.retryCount || 0) + 1,
      });
    }
  }

  savePendingCloudSales(remainingEntries);

  if (remainingEntries.length === 0) {
    return {
      pushed,
      remaining: 0,
      quotaStillExhausted: false,
      offline: false,
      message: `Successfully pushed all ${pushed} pending ${pushed === 1 ? 'bill' : 'bills'} to Firebase!`,
    };
  }

  if (quotaHitMidway) {
    return {
      pushed,
      remaining: remainingEntries.length,
      quotaStillExhausted: true,
      offline: false,
      message: `Pushed ${pushed} ${pushed === 1 ? 'bill' : 'bills'} before Firebase daily limit triggered again. ${remainingEntries.length} remaining safely in queue.`,
    };
  }

  return {
    pushed,
    remaining: remainingEntries.length,
    quotaStillExhausted: false,
    offline: false,
    message: `Pushed ${pushed} ${pushed === 1 ? 'bill' : 'bills'}; ${remainingEntries.length} still pending retry.`,
  };
}

export function exportPendingCloudSalesCSV(): void {
  const entries = getPendingCloudSales();
  if (entries.length === 0) return;

  const esc = (v: any) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const headers = [
    'Invoice No',
    'Sale ID',
    'DateTime',
    'Queued At',
    'Customer',
    'Phone',
    'Items Count',
    'Grand Total (INR)',
    'Total Cost (INR)',
    'Gross Profit (INR)',
    'Payment Method',
    'Sync Note',
  ];

  const rows = [
    headers.map(esc).join(','),
    ...entries.map(({ sale, queuedAt, lastError }) => {
      const gt = Number(sale.grandTotal ?? (sale as any).totalAmount ?? 0) || 0;
      const cost = Number(sale.totalCost ?? 0) || 0;
      const profit = Number(sale.totalProfit ?? (sale as any).netProfit ?? (gt - cost)) || 0;
      return [
        sale.invoiceNumber || '',
        sale.id || '',
        sale.dateTime || '',
        queuedAt || '',
        sale.customerName || 'Walk-in Customer',
        sale.customerPhone || '',
        Array.isArray(sale.items) ? sale.items.length : 0,
        gt.toFixed(2),
        cost.toFixed(2),
        profit.toFixed(2),
        sale.paymentMethod || 'Cash',
        lastError || 'Pending Cloud Sync',
      ]
        .map(esc)
        .join(',');
    }),
  ].join('\n');

  const blob = new Blob(['\uFEFF' + rows], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute(
    'download',
    `AushadhiX_Pending_Cloud_Bills_${new Date().toISOString().slice(0, 10)}.csv`
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function drainPendingSalesQueue(): Promise<void> {
  const pending = getPendingSales();
  if (pending.length === 0) return;

  console.log(`[SyncQueue] Attempting to drain ${pending.length} pending local backend sales...`);
  const stillPending: Sale[] = [];

  for (const sale of pending) {
    try {
      const res = await fetch('/api/v1/sales/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sale }),
      });

      let fsOk = false;
      if (!isFirestoreQuotaExhausted()) {
        try {
          const clean = sanitizeForFirestore(sale);
          await withTimeout(
            setDoc(doc(db, COLLECTIONS.SALES, sale.id), clean, { merge: true }),
            8000,
            'Firestore background drain'
          );
          fsOk = true;
          removeFromPendingCloudSales(sale.id);
        } catch (e) {
          handleQuotaErrorIfPresent(e);
          enqueuePendingCloudSale(sale, 'Waiting for Firebase quota refresh');
        }
      } else {
        enqueuePendingCloudSale(sale, 'Firebase daily quota reached — stored safely locally');
      }

      if (!res.ok) {
        stillPending.push(sale);
      } else {
        console.log(`[SyncQueue] Synced pending sale to local DB: ${sale.invoiceNumber} (cloud=${fsOk})`);
      }
    } catch {
      stillPending.push(sale);
    }
  }

  savePendingSales(stillPending);
}

// Auto-drain local PostgreSQL queue when coming online or periodically every 25 seconds
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    drainPendingSalesQueue().catch(() => {});
  });

  setInterval(() => {
    if (navigator.onLine) {
      drainPendingSalesQueue().catch(() => {});
    }
  }, 25000);
}
