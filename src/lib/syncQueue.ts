import { Sale } from '../types';
import { db, isFirestoreQuotaExhausted } from './firebase';
import { doc, setDoc } from 'firebase/firestore';
import { COLLECTIONS, sanitizeForFirestore, handleQuotaErrorIfPresent } from './firestoreSync';

const PENDING_SALES_KEY = 'aushadhix_pending_sales_queue';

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
  if (!current.some((s) => s.id === sale.id || s.invoiceNumber === sale.invoiceNumber)) {
    current.push(sale);
    savePendingSales(current);
    console.log('[SyncQueue] Enqueued sale for background persistence:', sale.invoiceNumber);
  }
}

export async function syncSaleWithFallback(sale: Sale): Promise<{ postgres: boolean; firestore: boolean }> {
  let pgSuccess = false;
  let fsSuccess = false;

  // 1. PostgreSQL Backend sync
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

  // 2. Cloud Firestore sync
  try {
    const clean = sanitizeForFirestore(sale);
    await setDoc(doc(db, COLLECTIONS.SALES, sale.id), clean, { merge: true });
    fsSuccess = true;
  } catch (err) {
    handleQuotaErrorIfPresent(err);
    console.warn('[SyncQueue] Firestore direct sync notice:', err);
  }

  // If either failed, enqueue for automatic retry
  if (!pgSuccess || !fsSuccess) {
    enqueuePendingSale(sale);
  } else {
    // If both succeeded, ensure it's removed from pending queue if it was there
    removeFromPendingSales(sale.id);
  }

  return { postgres: pgSuccess, firestore: fsSuccess };
}

export function removeFromPendingSales(saleId: string): void {
  const current = getPendingSales();
  const filtered = current.filter((s) => s.id !== saleId);
  if (filtered.length !== current.length) {
    savePendingSales(filtered);
  }
}

export async function drainPendingSalesQueue(): Promise<void> {
  const pending = getPendingSales();
  if (pending.length === 0) return;

  console.log(`[SyncQueue] Attempting to drain ${pending.length} pending offline sales...`);
  const stillPending: Sale[] = [];

  for (const sale of pending) {
    try {
      const res = await fetch('/api/v1/sales/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sale }),
      });

      let fsOk = false;
      try {
        const clean = sanitizeForFirestore(sale);
        await setDoc(doc(db, COLLECTIONS.SALES, sale.id), clean, { merge: true });
        fsOk = true;
      } catch (e) {
        handleQuotaErrorIfPresent(e);
      }

      if (!res.ok && !fsOk) {
        stillPending.push(sale);
      } else {
        console.log(`[SyncQueue] Successfully synced pending sale: ${sale.invoiceNumber}`);
      }
    } catch {
      stillPending.push(sale);
    }
  }

  savePendingSales(stillPending);
}

// Auto-drain when coming online or periodically every 25 seconds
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
