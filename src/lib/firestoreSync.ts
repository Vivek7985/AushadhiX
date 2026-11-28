import {
  collection,
  doc,
  setDoc,
  getDoc,
  deleteDoc,
  onSnapshot,
  getDocs,
  writeBatch,
  query,
  limit,
  orderBy,
} from 'firebase/firestore';
import { db, isFirestoreQuotaExhausted, markFirestoreQuotaExhausted } from './firebase';
import {
  Product,
  ProductBatch,
  Sale,
  Supplier,
  Customer,
  PurchaseOrder,
  StockLedgerEntry,
  StoreSettings,
  ProductCategory,
  SupplierOrderList,
  WholesalePurchaseEntry,
  StockValueConfig,
} from '../types';

export function handleQuotaErrorIfPresent(err: any): boolean {
  if (!err) return false;
  const msg = err.message || String(err);
  const code = err.code || '';
  if (
    code === 'resource-exhausted' ||
    msg.includes('Quota limit exceeded') ||
    msg.toLowerCase().includes('quota exceeded') ||
    msg.includes('resource-exhausted')
  ) {
    markFirestoreQuotaExhausted(msg);
    return true;
  }
  return false;
}

// Collection references
export const COLLECTIONS = {
  PRODUCTS: 'products',
  BATCHES: 'batches',
  SALES: 'sales',
  SUPPLIERS: 'suppliers',
  CUSTOMERS: 'customers',
  PURCHASE_ORDERS: 'purchase_orders',
  STOCK_LEDGER: 'stock_ledger',
  SETTINGS: 'settings',
  CATEGORIES: 'categories',
  SUPPLIER_ORDER_LISTS: 'supplier_order_lists',
  WHOLESALE_PURCHASES: 'wholesale_purchases',
} as const;

export type CloudSyncMode = 'quota_saver' | 'realtime';
export const CLOUD_SYNC_MODE_KEY = 'aushadhix_cloud_sync_mode';
export const CLOUD_SYNC_MODE_EVENT = 'cloud-sync-mode-changed';
const LAST_SALES_PULL_KEY = 'aushadhix_last_cloud_sales_pull_at';
const LAST_CATALOG_PULL_KEY = 'aushadhix_last_cloud_catalog_pull_at';
const SALES_PULL_COOLDOWN_MS = 30 * 60 * 1000; // 30 minutes between automatic recent-sales pulls
const CATALOG_PULL_COOLDOWN_MS = 4 * 60 * 60 * 1000; // 4 hours between automatic catalog pulls
const RECENT_SALES_LIMIT = 40;

export function getCloudSyncMode(): CloudSyncMode {
  if (typeof window === 'undefined') return 'quota_saver';
  try {
    const saved = localStorage.getItem(CLOUD_SYNC_MODE_KEY);
    return saved === 'realtime' ? 'realtime' : 'quota_saver';
  } catch {
    return 'quota_saver';
  }
}

export function setCloudSyncMode(mode: CloudSyncMode): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(CLOUD_SYNC_MODE_KEY, mode);
    window.dispatchEvent(new CustomEvent(CLOUD_SYNC_MODE_EVENT, { detail: { mode } }));
  } catch {}
}

export function getLastCloudPullAt(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(LAST_SALES_PULL_KEY);
    if (!raw) return null;
    const ts = parseInt(raw, 10);
    return isNaN(ts) ? null : new Date(ts).toISOString();
  } catch {
    return null;
  }
}

export interface PharmacyFirestoreCallbacks {
  onProducts?: (products: Product[]) => void;
  onBatches?: (batches: ProductBatch[]) => void;
  onSales?: (sales: Sale[]) => void;
  onSuppliers?: (suppliers: Supplier[]) => void;
  onCustomers?: (customers: Customer[]) => void;
  onPurchaseOrders?: (pos: PurchaseOrder[]) => void;
  onStockLedger?: (ledger: StockLedgerEntry[]) => void;
  onSettings?: (settings: StoreSettings) => void;
  onCategories?: (categories: ProductCategory[]) => void;
  onSupplierOrderLists?: (lists: SupplierOrderList[]) => void;
  onWholesalePurchases?: (entries: WholesalePurchaseEntry[]) => void;
  onStockValueConfig?: (config: StockValueConfig) => void;
}

/**
 * Quota-Saver Cloud Pull (Default):
 * Cuts daily Firestore read usage by ~85-95% by avoiding 10 full-collection onSnapshot listeners
 * on every page refresh. Pulls only the latest 40 sales + settings (max once per 30 min) and
 * catalog collections (max once per 4 hours), unless forceFull=true is triggered manually.
 */
export async function pullFromPharmacyFirestore(
  callbacks: PharmacyFirestoreCallbacks,
  options: { force?: boolean; forceFull?: boolean } = {}
): Promise<{ pulled: boolean; readsEstimate: number; skippedByCooldown?: boolean }> {
  if (isFirestoreQuotaExhausted()) {
    return { pulled: false, readsEstimate: 0 };
  }

  const now = Date.now();
  const force = Boolean(options.force || options.forceFull);
  const forceFull = Boolean(options.forceFull);

  let lastSalesPull = 0;
  let lastCatalogPull = 0;
  if (typeof window !== 'undefined') {
    lastSalesPull = parseInt(localStorage.getItem(LAST_SALES_PULL_KEY) || '0', 10) || 0;
    lastCatalogPull = parseInt(localStorage.getItem(LAST_CATALOG_PULL_KEY) || '0', 10) || 0;
  }

  const shouldPullSales = force || now - lastSalesPull >= SALES_PULL_COOLDOWN_MS;
  const shouldPullCatalog = forceFull || now - lastCatalogPull >= CATALOG_PULL_COOLDOWN_MS;

  if (!shouldPullSales && !shouldPullCatalog) {
    return { pulled: false, readsEstimate: 0, skippedByCooldown: true };
  }

  let readsEstimate = 0;

  try {
    // 1. Recent Sales (limit 40 instead of reading all 900+ historical invoices)
    if (shouldPullSales && callbacks.onSales && !isFirestoreQuotaExhausted()) {
      try {
        const recentSalesQuery = query(
          collection(db, COLLECTIONS.SALES),
          orderBy('dateTime', 'desc'),
          limit(RECENT_SALES_LIMIT)
        );
        const snap = await getDocs(recentSalesQuery);
        readsEstimate += snap.size || 1;
        if (!snap.empty) {
          const items: Sale[] = [];
          snap.forEach((d) => items.push(d.data() as Sale));
          callbacks.onSales(items);
        }
      } catch (err) {
        if (handleQuotaErrorIfPresent(err)) return { pulled: false, readsEstimate };
        console.warn('[FirestoreSync] Recent sales pull notice:', err);
      }
    }

    // 2. Store Settings (1 single document read)
    if (shouldPullSales && callbacks.onSettings && !isFirestoreQuotaExhausted()) {
      try {
        const snap = await getDoc(doc(db, COLLECTIONS.SETTINGS, 'store_settings'));
        readsEstimate += 1;
        if (snap.exists()) {
          callbacks.onSettings(snap.data() as StoreSettings);
        }
      } catch (err) {
        if (handleQuotaErrorIfPresent(err)) return { pulled: false, readsEstimate };
        console.warn('[FirestoreSync] Settings pull notice:', err);
      }
    }

    if (shouldPullSales && typeof window !== 'undefined' && !isFirestoreQuotaExhausted()) {
      localStorage.setItem(LAST_SALES_PULL_KEY, String(now));
    }

    // 3. Catalog collections (Products, Batches, Suppliers, Customers, POs, Categories, Order Lists)
    // Only pulled once every 4 hours or on manual "Pull Latest" click (skips stock_ledger audit bloat)
    if (shouldPullCatalog && !isFirestoreQuotaExhausted()) {
      const pullCollection = async <T,>(
        colName: string,
        handler?: (items: T[]) => void,
        mapper?: (raw: any) => T
      ) => {
        if (!handler || isFirestoreQuotaExhausted()) return;
        try {
          const snap = await getDocs(collection(db, colName));
          readsEstimate += snap.size || 1;
          if (!snap.empty) {
            const items: T[] = [];
            snap.forEach((d) => {
              const raw = d.data();
              items.push(mapper ? mapper(raw) : (raw as T));
            });
            handler(items);
          }
        } catch (err) {
          if (!handleQuotaErrorIfPresent(err)) {
            console.warn(`[FirestoreSync] ${colName} pull notice:`, err);
          }
        }
      };

      await pullCollection<Product>(COLLECTIONS.PRODUCTS, callbacks.onProducts);
      await pullCollection<ProductBatch>(COLLECTIONS.BATCHES, callbacks.onBatches);
      await pullCollection<Supplier>(COLLECTIONS.SUPPLIERS, callbacks.onSuppliers, (data) => ({
        ...data,
        totalPurchases: Number(data.totalPurchases || 0),
        pendingBalance: Number(data.pendingBalance || 0),
      }));
      await pullCollection<Customer>(COLLECTIONS.CUSTOMERS, callbacks.onCustomers, (data) => ({
        ...data,
        totalSpent: Number(data.totalSpent || 0),
        totalOrders: Number(data.totalOrders || 0),
        pendingBalance: Number(data.pendingBalance || 0),
      }));
      await pullCollection<PurchaseOrder>(COLLECTIONS.PURCHASE_ORDERS, callbacks.onPurchaseOrders);
      await pullCollection<ProductCategory>(COLLECTIONS.CATEGORIES, callbacks.onCategories);
      await pullCollection<SupplierOrderList>(
        COLLECTIONS.SUPPLIER_ORDER_LISTS,
        callbacks.onSupplierOrderLists
      );
      await pullCollection<WholesalePurchaseEntry>(
        COLLECTIONS.WHOLESALE_PURCHASES,
        callbacks.onWholesalePurchases,
        (data) => ({
          ...data,
          purchaseAmount: Number(data.purchaseAmount || 0),
          expectedSellingAmount: Number(data.expectedSellingAmount || 0),
          expectedProfit: Number(data.expectedProfit || 0),
          expectedMarginPercent: Number(data.expectedMarginPercent || 0),
          amountPaid: Number(data.amountPaid || 0),
          stockedInItemsCount: Number(data.stockedInItemsCount || 0),
          stockedInValue: Number(data.stockedInValue || 0),
        })
      );

      if (callbacks.onStockValueConfig && !isFirestoreQuotaExhausted()) {
        try {
          const cfgSnap = await getDoc(doc(db, COLLECTIONS.SETTINGS, 'stock_value_config'));
          readsEstimate += 1;
          if (cfgSnap.exists()) {
            callbacks.onStockValueConfig(cfgSnap.data() as StockValueConfig);
          }
        } catch (err) {
          if (!handleQuotaErrorIfPresent(err)) {
            console.warn('[FirestoreSync] stock_value_config pull notice:', err);
          }
        }
      }

      if (typeof window !== 'undefined' && !isFirestoreQuotaExhausted()) {
        localStorage.setItem(LAST_CATALOG_PULL_KEY, String(now));
      }
    }

    console.log(
      `[FirestoreSync] Quota-saver pull complete (~${readsEstimate} reads, catalog=${shouldPullCatalog}).`
    );
    return { pulled: true, readsEstimate };
  } catch (err) {
    handleQuotaErrorIfPresent(err);
    return { pulled: false, readsEstimate };
  }
}

/**
 * Real-time listener subscription hook for Web & Mobile synchronization
 * (Used only when user explicitly selects Live Real-Time Mode; Quota-Saver mode uses pullFromPharmacyFirestore)
 */
export function subscribeToPharmacyFirestore(callbacks: PharmacyFirestoreCallbacks) {
  const unsubscribers: (() => void)[] = [];

  // If daily quota is currently exhausted, listeners cannot subscribe without errors
  if (isFirestoreQuotaExhausted()) {
    return () => {};
  }

  try {
    if (callbacks.onProducts) {
      const unsub = onSnapshot(collection(db, COLLECTIONS.PRODUCTS), (snapshot) => {
        if (!snapshot.empty) {
          const items: Product[] = [];
          snapshot.forEach((d) => items.push(d.data() as Product));
          callbacks.onProducts!(items);
        }
      }, (err) => {
        if (!handleQuotaErrorIfPresent(err)) {
          console.warn('[FirestoreSync] Products sync listener notice:', err);
        }
      });
      unsubscribers.push(unsub);
    }

    if (callbacks.onBatches) {
      const unsub = onSnapshot(collection(db, COLLECTIONS.BATCHES), (snapshot) => {
        if (!snapshot.empty) {
          const items: ProductBatch[] = [];
          snapshot.forEach((d) => items.push(d.data() as ProductBatch));
          callbacks.onBatches!(items);
        }
      }, (err) => {
        if (!handleQuotaErrorIfPresent(err)) {
          console.warn('[FirestoreSync] Batches sync listener notice:', err);
        }
      });
      unsubscribers.push(unsub);
    }

    if (callbacks.onSales) {
      const unsub = onSnapshot(collection(db, COLLECTIONS.SALES), (snapshot) => {
        if (!snapshot.empty) {
          const items: Sale[] = [];
          snapshot.forEach((d) => items.push(d.data() as Sale));
          callbacks.onSales!(items);
        }
      }, (err) => {
        if (!handleQuotaErrorIfPresent(err)) {
          console.warn('[FirestoreSync] Sales sync listener notice:', err);
        }
      });
      unsubscribers.push(unsub);
    }

    if (callbacks.onSuppliers) {
      const unsub = onSnapshot(collection(db, COLLECTIONS.SUPPLIERS), (snapshot) => {
        if (!snapshot.empty) {
          const items: Supplier[] = [];
          snapshot.forEach((d) => {
            const data = d.data() as Supplier;
            items.push({
              ...data,
              totalPurchases: Number(data.totalPurchases || 0),
              pendingBalance: Number(data.pendingBalance || 0),
            });
          });
          callbacks.onSuppliers!(items);
        }
      }, (err) => {
        if (!handleQuotaErrorIfPresent(err)) {
          console.warn('[FirestoreSync] Suppliers sync listener notice:', err);
        }
      });
      unsubscribers.push(unsub);
    }

    if (callbacks.onCustomers) {
      const unsub = onSnapshot(collection(db, COLLECTIONS.CUSTOMERS), (snapshot) => {
        if (!snapshot.empty) {
          const items: Customer[] = [];
          snapshot.forEach((d) => {
            const data = d.data() as Customer;
            items.push({
              ...data,
              totalSpent: Number(data.totalSpent || 0),
              totalOrders: Number(data.totalOrders || 0),
              pendingBalance: Number(data.pendingBalance || 0),
            });
          });
          callbacks.onCustomers!(items);
        }
      }, (err) => {
        if (!handleQuotaErrorIfPresent(err)) {
          console.warn('[FirestoreSync] Customers sync listener notice:', err);
        }
      });
      unsubscribers.push(unsub);
    }

    if (callbacks.onPurchaseOrders) {
      const unsub = onSnapshot(collection(db, COLLECTIONS.PURCHASE_ORDERS), (snapshot) => {
        if (!snapshot.empty) {
          const items: PurchaseOrder[] = [];
          snapshot.forEach((d) => items.push(d.data() as PurchaseOrder));
          callbacks.onPurchaseOrders!(items);
        }
      }, (err) => {
        if (!handleQuotaErrorIfPresent(err)) {
          console.warn('[FirestoreSync] PO sync listener notice:', err);
        }
      });
      unsubscribers.push(unsub);
    }

    if (callbacks.onStockLedger) {
      const unsub = onSnapshot(collection(db, COLLECTIONS.STOCK_LEDGER), (snapshot) => {
        if (!snapshot.empty) {
          const items: StockLedgerEntry[] = [];
          snapshot.forEach((d) => items.push(d.data() as StockLedgerEntry));
          callbacks.onStockLedger!(items);
        }
      }, (err) => {
        if (!handleQuotaErrorIfPresent(err)) {
          console.warn('[FirestoreSync] Stock ledger sync listener notice:', err);
        }
      });
      unsubscribers.push(unsub);
    }

    if (callbacks.onSettings) {
      const unsub = onSnapshot(doc(db, COLLECTIONS.SETTINGS, 'store_settings'), (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data() as StoreSettings;
          callbacks.onSettings!(data);
        }
      }, (err) => {
        if (!handleQuotaErrorIfPresent(err)) {
          console.warn('[FirestoreSync] Settings sync listener notice:', err);
        }
      });
      unsubscribers.push(unsub);
    }

    if (callbacks.onCategories) {
      const unsub = onSnapshot(collection(db, COLLECTIONS.CATEGORIES), (snapshot) => {
        if (!snapshot.empty) {
          const items: ProductCategory[] = [];
          snapshot.forEach((d) => items.push(d.data() as ProductCategory));
          callbacks.onCategories!(items);
        }
      }, (err) => {
        if (!handleQuotaErrorIfPresent(err)) {
          console.warn('[FirestoreSync] Categories sync listener notice:', err);
        }
      });
      unsubscribers.push(unsub);
    }

    if (callbacks.onSupplierOrderLists) {
      const unsub = onSnapshot(collection(db, COLLECTIONS.SUPPLIER_ORDER_LISTS), (snapshot) => {
        if (!snapshot.empty) {
          const items: SupplierOrderList[] = [];
          snapshot.forEach((d) => items.push(d.data() as SupplierOrderList));
          callbacks.onSupplierOrderLists!(items);
        }
      }, (err) => {
        if (!handleQuotaErrorIfPresent(err)) {
          console.warn('[FirestoreSync] SupplierOrderLists sync listener notice:', err);
        }
      });
      unsubscribers.push(unsub);
    }

    if (callbacks.onWholesalePurchases) {
      const unsub = onSnapshot(collection(db, COLLECTIONS.WHOLESALE_PURCHASES), (snapshot) => {
        if (!snapshot.empty) {
          const items: WholesalePurchaseEntry[] = [];
          snapshot.forEach((d) => {
            const data = d.data() as WholesalePurchaseEntry;
            items.push({
              ...data,
              purchaseAmount: Number(data.purchaseAmount || 0),
              expectedSellingAmount: Number(data.expectedSellingAmount || 0),
              expectedProfit: Number(data.expectedProfit || 0),
              expectedMarginPercent: Number(data.expectedMarginPercent || 0),
              amountPaid: Number(data.amountPaid || 0),
              stockedInItemsCount: Number(data.stockedInItemsCount || 0),
              stockedInValue: Number(data.stockedInValue || 0),
            });
          });
          callbacks.onWholesalePurchases!(items);
        }
      }, (err) => {
        if (!handleQuotaErrorIfPresent(err)) {
          console.warn('[FirestoreSync] WholesalePurchases sync listener notice:', err);
        }
      });
      unsubscribers.push(unsub);
    }

    if (callbacks.onStockValueConfig) {
      const unsub = onSnapshot(doc(db, COLLECTIONS.SETTINGS, 'stock_value_config'), (snapshot) => {
        if (snapshot.exists()) {
          callbacks.onStockValueConfig!(snapshot.data() as StockValueConfig);
        }
      }, (err) => {
        if (!handleQuotaErrorIfPresent(err)) {
          console.warn('[FirestoreSync] StockValueConfig sync listener notice:', err);
        }
      });
      unsubscribers.push(unsub);
    }
  } catch (err) {
    if (!handleQuotaErrorIfPresent(err)) {
      console.warn('[FirestoreSync] Error setting up listeners:', err);
    }
  }

  return () => {
    unsubscribers.forEach((fn) => fn());
  };
}

/**
 * Sanitizer utility to remove undefined fields recursively so Firestore setDoc never fails.
 * Firestore strictly forbids `undefined` field values.
 */
export function sanitizeForFirestore<T>(data: T): any {
  if (data === undefined || data === null) return null;
  return JSON.parse(JSON.stringify(data, (key, value) => {
    return value === undefined ? null : value;
  }));
}

/**
 * Write operations to sync data to Firestore for multi-platform sync
 */
export async function syncProductToFirestore(product: Product): Promise<void> {
  if (isFirestoreQuotaExhausted()) return;
  try {
    const clean = sanitizeForFirestore(product);
    await setDoc(doc(db, COLLECTIONS.PRODUCTS, product.id), clean, { merge: true });
  } catch (e) {
    if (!handleQuotaErrorIfPresent(e)) {
      console.warn('[FirestoreSync] syncProduct failed:', e);
    }
  }
}

export async function syncBatchToFirestore(batch: ProductBatch): Promise<void> {
  if (isFirestoreQuotaExhausted()) return;
  try {
    const clean = sanitizeForFirestore(batch);
    await setDoc(doc(db, COLLECTIONS.BATCHES, batch.id), clean, { merge: true });
  } catch (e) {
    if (!handleQuotaErrorIfPresent(e)) {
      console.warn('[FirestoreSync] syncBatch failed:', e);
    }
  }
}

export async function syncSaleToFirestore(sale: Sale): Promise<void> {
  if (isFirestoreQuotaExhausted()) return;
  try {
    const cleanSale = sanitizeForFirestore(sale);
    await setDoc(doc(db, COLLECTIONS.SALES, sale.id), cleanSale, { merge: true });
    console.log('[FirestoreSync] Successfully persisted sale to Cloud Firestore:', sale.id);
  } catch (e) {
    handleQuotaErrorIfPresent(e);
  }
}

export async function syncSupplierToFirestore(supplier: Supplier): Promise<void> {
  if (isFirestoreQuotaExhausted()) return;
  try {
    const clean = sanitizeForFirestore(supplier);
    await setDoc(doc(db, COLLECTIONS.SUPPLIERS, supplier.id), clean, { merge: true });
  } catch (e) {
    if (!handleQuotaErrorIfPresent(e)) {
      console.warn('[FirestoreSync] syncSupplier failed:', e);
    }
  }
}

export async function syncCustomerToFirestore(customer: Customer): Promise<void> {
  if (isFirestoreQuotaExhausted()) return;
  try {
    const clean = sanitizeForFirestore(customer);
    await setDoc(doc(db, COLLECTIONS.CUSTOMERS, customer.id), clean, { merge: true });
  } catch (e) {
    if (!handleQuotaErrorIfPresent(e)) {
      console.warn('[FirestoreSync] syncCustomer failed:', e);
    }
  }
}

export async function syncPurchaseOrderToFirestore(po: PurchaseOrder): Promise<void> {
  if (isFirestoreQuotaExhausted()) return;
  try {
    const clean = sanitizeForFirestore(po);
    await setDoc(doc(db, COLLECTIONS.PURCHASE_ORDERS, po.id), clean, { merge: true });
  } catch (e) {
    if (!handleQuotaErrorIfPresent(e)) {
      console.warn('[FirestoreSync] syncPO failed:', e);
    }
  }
}

export async function syncStockLedgerToFirestore(entry: StockLedgerEntry): Promise<void> {
  // In Quota-Saver mode, stock ledger audit entries stay in PostgreSQL + localStorage (saves ~40% of Firestore daily writes)
  if (isFirestoreQuotaExhausted() || getCloudSyncMode() === 'quota_saver') return;
  try {
    const clean = sanitizeForFirestore(entry);
    await setDoc(doc(db, COLLECTIONS.STOCK_LEDGER, entry.id), clean, { merge: true });
  } catch (e) {
    if (!handleQuotaErrorIfPresent(e)) {
      console.warn('[FirestoreSync] syncStockLedger failed:', e);
    }
  }
}

/**
 * Persist Business / Store Settings to Cloud Firestore so Mobile and Web stay in 100% sync
 */
export async function syncSettingsToFirestore(settings: StoreSettings): Promise<void> {
  if (isFirestoreQuotaExhausted()) return;
  try {
    const clean = sanitizeForFirestore(settings);
    await setDoc(doc(db, COLLECTIONS.SETTINGS, 'store_settings'), clean, { merge: true });
    console.log('[FirestoreSync] Successfully synced business information to Cloud Firestore:', settings.storeName);
  } catch (e) {
    if (!handleQuotaErrorIfPresent(e)) {
      console.error('[FirestoreSync] syncSettings failed:', e);
    }
  }
}

/**
 * Fetch business settings from Firestore directly
 */
export async function getSettingsFromFirestore(): Promise<StoreSettings | null> {
  if (isFirestoreQuotaExhausted()) return null;
  try {
    const snap = await getDoc(doc(db, COLLECTIONS.SETTINGS, 'store_settings'));
    if (snap.exists()) {
      return snap.data() as StoreSettings;
    }
  } catch (e) {
    if (!handleQuotaErrorIfPresent(e)) {
      console.warn('[FirestoreSync] getSettingsFromFirestore error:', e);
    }
  }
  return null;
}

export async function syncCategoryToFirestore(category: ProductCategory): Promise<void> {
  if (isFirestoreQuotaExhausted()) return;
  try {
    const clean = sanitizeForFirestore(category);
    await setDoc(doc(db, COLLECTIONS.CATEGORIES, category.id), clean, { merge: true });
  } catch (e) {
    if (!handleQuotaErrorIfPresent(e)) {
      console.warn('[FirestoreSync] syncCategory failed:', e);
    }
  }
}

export async function syncSupplierOrderListToFirestore(list: SupplierOrderList): Promise<void> {
  if (isFirestoreQuotaExhausted()) return;
  try {
    const clean = sanitizeForFirestore(list);
    await setDoc(doc(db, COLLECTIONS.SUPPLIER_ORDER_LISTS, list.id), clean, { merge: true });
  } catch (e) {
    if (!handleQuotaErrorIfPresent(e)) {
      console.warn('[FirestoreSync] syncSupplierOrderList failed:', e);
    }
  }
}

export async function deleteSupplierOrderListFromFirestore(id: string): Promise<void> {
  if (isFirestoreQuotaExhausted()) return;
  try {
    await deleteDoc(doc(db, COLLECTIONS.SUPPLIER_ORDER_LISTS, id));
  } catch (e) {
    if (!handleQuotaErrorIfPresent(e)) {
      console.warn('[FirestoreSync] deleteSupplierOrderList failed:', e);
    }
  }
}

export async function syncWholesalePurchaseToFirestore(entry: WholesalePurchaseEntry): Promise<void> {
  if (isFirestoreQuotaExhausted()) return;
  try {
    const clean = sanitizeForFirestore(entry);
    await setDoc(doc(db, COLLECTIONS.WHOLESALE_PURCHASES, entry.id), clean, { merge: true });
  } catch (e) {
    if (!handleQuotaErrorIfPresent(e)) {
      console.warn('[FirestoreSync] syncWholesalePurchase failed:', e);
    }
  }
}

export async function deleteWholesalePurchaseFromFirestore(id: string): Promise<void> {
  if (isFirestoreQuotaExhausted()) return;
  try {
    await deleteDoc(doc(db, COLLECTIONS.WHOLESALE_PURCHASES, id));
  } catch (e) {
    if (!handleQuotaErrorIfPresent(e)) {
      console.warn('[FirestoreSync] deleteWholesalePurchase failed:', e);
    }
  }
}

export async function syncStockValueConfigToFirestore(config: StockValueConfig): Promise<void> {
  if (isFirestoreQuotaExhausted()) return;
  try {
    const clean = sanitizeForFirestore(config);
    await setDoc(doc(db, COLLECTIONS.SETTINGS, 'stock_value_config'), clean, { merge: true });
  } catch (e) {
    if (!handleQuotaErrorIfPresent(e)) {
      console.warn('[FirestoreSync] syncStockValueConfig failed:', e);
    }
  }
}

export async function deleteProductFromFirestore(id: string): Promise<void> {
  if (isFirestoreQuotaExhausted()) return;
  try {
    await deleteDoc(doc(db, COLLECTIONS.PRODUCTS, id));
    console.log('[FirestoreSync] Successfully deleted product from Firestore:', id);
  } catch (e) {
    if (!handleQuotaErrorIfPresent(e)) {
      console.warn('[FirestoreSync] deleteProduct failed:', e);
    }
  }
}

export async function deleteBatchFromFirestore(id: string): Promise<void> {
  if (isFirestoreQuotaExhausted()) return;
  try {
    await deleteDoc(doc(db, COLLECTIONS.BATCHES, id));
    console.log('[FirestoreSync] Successfully deleted batch from Firestore:', id);
  } catch (e) {
    if (!handleQuotaErrorIfPresent(e)) {
      console.warn('[FirestoreSync] deleteBatch failed:', e);
    }
  }
}

export async function deleteSaleFromFirestore(id: string, invoiceNumber?: string): Promise<void> {
  if (isFirestoreQuotaExhausted()) return;
  try {
    await deleteDoc(doc(db, COLLECTIONS.SALES, id));
    if (invoiceNumber && invoiceNumber !== id) {
      await deleteDoc(doc(db, COLLECTIONS.SALES, invoiceNumber)).catch(() => {});
    }
    console.log('[FirestoreSync] Successfully deleted sale from Firestore:', id, invoiceNumber);
  } catch (e) {
    if (!handleQuotaErrorIfPresent(e)) {
      console.warn('[FirestoreSync] deleteSale failed:', e);
    }
  }
}

/**
 * Initialize Firestore database with pharmacy catalog so Mobile and Web both start populated
 */
export async function seedFirestoreIfEmpty(data: {
  products: Product[];
  batches: ProductBatch[];
  suppliers: Supplier[];
  customers: Customer[];
  purchaseOrders: PurchaseOrder[];
  sales: Sale[];
  stockLedger: StockLedgerEntry[];
  settings?: StoreSettings;
  categories?: ProductCategory[];
}) {
  if (isFirestoreQuotaExhausted()) return;
  if (typeof window !== 'undefined' && localStorage.getItem('aushadhix_firestore_seeded') === 'true') {
    return;
  }
  try {
    const existing = await getDocs(query(collection(db, COLLECTIONS.PRODUCTS), limit(1)));
    if (existing.empty && data.products.length > 0) {
      console.log('[FirestoreSync] Seeding initial pharmacy catalog to Firestore for mobile & web...');
      const writeEntries: { ref: any; payload: any }[] = [];

      data.products.forEach((p) => {
        writeEntries.push({ ref: doc(db, COLLECTIONS.PRODUCTS, p.id), payload: sanitizeForFirestore(p) });
      });

      data.batches.forEach((b) => {
        writeEntries.push({ ref: doc(db, COLLECTIONS.BATCHES, b.id), payload: sanitizeForFirestore(b) });
      });

      data.suppliers.forEach((s) => {
        writeEntries.push({ ref: doc(db, COLLECTIONS.SUPPLIERS, s.id), payload: sanitizeForFirestore(s) });
      });

      data.customers.forEach((c) => {
        writeEntries.push({ ref: doc(db, COLLECTIONS.CUSTOMERS, c.id), payload: sanitizeForFirestore(c) });
      });

      if (data.purchaseOrders && data.purchaseOrders.length > 0) {
        data.purchaseOrders.forEach((po) => {
          writeEntries.push({ ref: doc(db, COLLECTIONS.PURCHASE_ORDERS, po.id), payload: sanitizeForFirestore(po) });
        });
      }

      if (data.sales && data.sales.length > 0) {
        data.sales.forEach((s) => {
          writeEntries.push({ ref: doc(db, COLLECTIONS.SALES, s.id), payload: sanitizeForFirestore(s) });
        });
      }

      if (data.categories && data.categories.length > 0) {
        data.categories.forEach((cat) => {
          writeEntries.push({ ref: doc(db, COLLECTIONS.CATEGORIES, cat.id), payload: sanitizeForFirestore(cat) });
        });
      }

      const CHUNK_SIZE = 400;
      for (let i = 0; i < writeEntries.length; i += CHUNK_SIZE) {
        const batch = writeBatch(db);
        const chunk = writeEntries.slice(i, i + CHUNK_SIZE);
        chunk.forEach((entry) => batch.set(entry.ref, entry.payload));
        await batch.commit();
      }
      console.log(`[FirestoreSync] Successfully seeded ${writeEntries.length} records to Firestore!`);
      if (typeof window !== 'undefined') {
        localStorage.setItem('aushadhix_firestore_seeded', 'true');
      }
    } else if (!existing.empty) {
      if (typeof window !== 'undefined') {
        localStorage.setItem('aushadhix_firestore_seeded', 'true');
      }
    }

    // Always ensure settings document is initialized in Firestore
    if (data.settings) {
      const snap = await getDoc(doc(db, COLLECTIONS.SETTINGS, 'store_settings'));
      if (!snap.exists()) {
        await setDoc(doc(db, COLLECTIONS.SETTINGS, 'store_settings'), sanitizeForFirestore(data.settings), { merge: true });
        console.log('[FirestoreSync] Seeded initial store_settings to Firestore');
      }
    }
  } catch (err) {
    if (!handleQuotaErrorIfPresent(err)) {
      console.warn('[FirestoreSync] Seed notice:', err);
    }
  }
}

