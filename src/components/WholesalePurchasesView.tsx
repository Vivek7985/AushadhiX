import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Wallet,
  Plus,
  PackagePlus,
  TrendingUp,
  IndianRupee,
  Calendar,
  Search,
  Trash2,
  CheckCircle2,
  SlidersHorizontal,
  Download,
  Building2,
  Receipt,
  X,
  Pencil,
  Layers,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { usePharmacy } from '../context/PharmacyContext';
import { WholesalePurchaseEntry } from '../types';

const CATEGORIES = [
  'Medicines',
  'OTC & General',
  'Surgical & Consumables',
  'Cosmetics & Baby Care',
  'Mixed Wholesale',
];

const PAYMENT_METHODS: Array<WholesalePurchaseEntry['paymentMethod']> = [
  'Cash',
  'UPI',
  'Bank',
  'Credit',
  'Mixed',
];

const MARGIN_PRESETS = [15, 20, 25, 30, 35];

function formatINR(value: number): string {
  const num = Number(value) || 0;
  return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

function getDefaultExpiryDate(): string {
  const d = new Date();
  d.setMonth(d.getMonth() + 18);
  return d.toISOString().slice(0, 10);
}

interface StockInDraftItem {
  productId: string;
  unitId: string;
  quantityInUnit: number;
  batchNumber: string;
  expiryDate: string;
  purchasePricePerUnit: number;
  sellingPricePerUnit: number;
  mrpPerUnit: number;
}

export const WholesalePurchasesView: React.FC = () => {
  const {
    products,
    batches,
    suppliers,
    sales,
    wholesalePurchases,
    stockValueConfig,
    addWholesalePurchase,
    updateWholesalePurchase,
    deleteWholesalePurchase,
    updateStockValueConfig,
    recordWholesaleStockIn,
  } = usePharmacy();

  const todayStr = new Date().toISOString().slice(0, 10);
  const currentMonthPrefix = todayStr.slice(0, 7);
  const lastMonthDate = new Date();
  lastMonthDate.setMonth(lastMonthDate.getMonth() - 1);
  const lastMonthPrefix = lastMonthDate.toISOString().slice(0, 7);

  // Toast feedback
  const [toast, setToast] = useState<{ type: 'success' | 'info'; message: string } | null>(null);
  const showToast = (message: string, type: 'success' | 'info' = 'success') => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  // Derive real store average margin from actual sales & active batches
  const storeAverageMarginPercent = useMemo(() => {
    let totalRev = 0;
    let totalProfit = 0;
    (sales || []).forEach((s) => {
      if (s.status === 'Cancelled') return;
      const rev = Number(s.grandTotal ?? s.totalAmount ?? 0) || 0;
      const prof = Number(s.totalProfit ?? s.netProfit ?? 0) || 0;
      if (rev > 0 && prof > 0) {
        totalRev += rev;
        totalProfit += prof;
      }
    });
    if (totalRev > 0) {
      const pct = (totalProfit / totalRev) * 100;
      if (pct >= 3 && pct <= 75) return Number(pct.toFixed(1));
    }
    return stockValueConfig.defaultMarginPercent || 22;
  }, [sales, stockValueConfig.defaultMarginPercent]);

  // Quick Entry Form State
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [purchaseAmountInput, setPurchaseAmountInput] = useState('');
  const [expectedSellingInput, setExpectedSellingInput] = useState('');
  const [sellingMode, setSellingMode] = useState<'margin' | 'custom'>('margin');
  const [selectedMarginPct, setSelectedMarginPct] = useState<number>(
    stockValueConfig.defaultMarginPercent || 22
  );
  const [supplierSelectId, setSupplierSelectId] = useState<string>(suppliers[0]?.id || 'custom');
  const [customSupplierName, setCustomSupplierName] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(todayStr);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [category, setCategory] = useState('Medicines');
  const [paymentMethod, setPaymentMethod] = useState<WholesalePurchaseEntry['paymentMethod']>('Cash');
  const [paymentStatus, setPaymentStatus] = useState<WholesalePurchaseEntry['paymentStatus']>('Paid');
  const [amountPaidInput, setAmountPaidInput] = useState('');
  const [notes, setNotes] = useState('');

  // History Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [periodFilter, setPeriodFilter] = useState<'this_month' | 'last_month' | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Paid' | 'Pending'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Optional Stock-In Portal Modal State
  const [stockInModalOpen, setStockInModalOpen] = useState(false);
  const [stockInLinkedPurchase, setStockInLinkedPurchase] = useState<WholesalePurchaseEntry | null>(null);
  const [stockInProductSearch, setStockInProductSearch] = useState('');
  const [stockInItems, setStockInItems] = useState<StockInDraftItem[]>([]);

  // Opening Stock Config Portal Modal State
  const [openingModalOpen, setOpeningModalOpen] = useState(false);
  const [openingCostInput, setOpeningCostInput] = useState(String(stockValueConfig.openingStockCost || ''));
  const [openingSellingInput, setOpeningSellingInput] = useState(
    String(stockValueConfig.openingStockSelling || '')
  );
  const [openingDateInput, setOpeningDateInput] = useState(
    stockValueConfig.openingStockDate || todayStr
  );
  const [openingMarginInput, setOpeningMarginInput] = useState(
    String(stockValueConfig.defaultMarginPercent || 22)
  );
  const [openingUseCustom, setOpeningUseCustom] = useState<boolean>(
    Boolean(stockValueConfig.useCustomOpening)
  );

  // Live form numbers (Standard retail margin: Selling = Cost / (1 - Margin/100))
  const parsedCost = Math.max(0, parseFloat(purchaseAmountInput) || 0);
  const calculatedSellingFromMargin =
    parsedCost > 0 && selectedMarginPct < 90
      ? Number((parsedCost / (1 - selectedMarginPct / 100)).toFixed(2))
      : parsedCost;
  const effectiveExpectedSelling =
    sellingMode === 'custom' && expectedSellingInput !== ''
      ? Math.max(0, parseFloat(expectedSellingInput) || 0)
      : calculatedSellingFromMargin;
  const effectiveExpectedProfit = Number((effectiveExpectedSelling - parsedCost).toFixed(2));
  const effectiveMarginPct =
    effectiveExpectedSelling > 0
      ? Number(((effectiveExpectedProfit / effectiveExpectedSelling) * 100).toFixed(1))
      : 0;

  // Valuation Calculations
  const valuation = useMemo(() => {
    const activeBatches = (batches || []).filter(
      (b) => (Number(b.availableBaseQuantity) || 0) > 0 && (!b.expiryDate || b.expiryDate >= todayStr)
    );
    const trackedBatchCost = activeBatches.reduce(
      (sum, b) =>
        sum + (Number(b.availableBaseQuantity) || 0) * (Number(b.purchasePricePerBaseUnit) || 0),
      0
    );
    const trackedBatchSelling = activeBatches.reduce(
      (sum, b) =>
        sum + (Number(b.availableBaseQuantity) || 0) * (Number(b.sellingPricePerBaseUnit) || 0),
      0
    );
    const trackedBatchMrp = activeBatches.reduce(
      (sum, b) => sum + (Number(b.availableBaseQuantity) || 0) * (Number(b.mrpPerBaseUnit) || 0),
      0
    );
    const trackedBatchProfit = Math.max(0, trackedBatchSelling - trackedBatchCost);

    const allWholesaleCost = wholesalePurchases.reduce(
      (sum, w) => sum + (Number(w.purchaseAmount) || 0),
      0
    );
    const allWholesaleExpectedSelling = wholesalePurchases.reduce(
      (sum, w) => sum + (Number(w.expectedSellingAmount) || Number(w.purchaseAmount) || 0),
      0
    );
    const allWholesaleStockedInValue = wholesalePurchases.reduce(
      (sum, w) => sum + (Number(w.stockedInValue) || 0),
      0
    );

    const thisMonthWholesaleCost = wholesalePurchases
      .filter((w) => (w.purchaseDate || '').startsWith(currentMonthPrefix))
      .reduce((sum, w) => sum + (Number(w.purchaseAmount) || 0), 0);

    const pendingPayable = wholesalePurchases.reduce((sum, w) => {
      if (w.paymentStatus === 'Paid') return sum;
      const due = Math.max(0, (Number(w.purchaseAmount) || 0) - (Number(w.amountPaid) || 0));
      return sum + due;
    }, 0);

    const defaultMargin = Math.min(85, Math.max(0, Number(stockValueConfig.defaultMarginPercent) || 22));

    let currentGoodsCost = 0;
    let currentGoodsSelling = 0;
    let cogsDeducted = 0;
    let wholesaleAddedInPeriod = 0;

    if (stockValueConfig.useCustomOpening) {
      const baseDate = stockValueConfig.openingStockDate || todayStr;
      const openingCost = Math.max(0, Number(stockValueConfig.openingStockCost) || 0);
      const openingSelling =
        Number(stockValueConfig.openingStockSelling) > 0
          ? Number(stockValueConfig.openingStockSelling)
          : defaultMargin < 90
          ? openingCost / (1 - defaultMargin / 100)
          : openingCost;

      const buysSinceOpening = wholesalePurchases.filter(
        (w) => (w.purchaseDate || w.createdAt.slice(0, 10)) >= baseDate
      );
      wholesaleAddedInPeriod = buysSinceOpening.reduce(
        (sum, w) => sum + (Number(w.purchaseAmount) || 0),
        0
      );
      const buysSellingSinceOpening = buysSinceOpening.reduce(
        (sum, w) => sum + (Number(w.expectedSellingAmount) || Number(w.purchaseAmount) || 0),
        0
      );

      const salesSinceOpening = (sales || []).filter((s) => {
        if (s.status === 'Cancelled') return false;
        const d = (s.dateTime || s.createdAt || '').slice(0, 10);
        return d >= baseDate;
      });
      cogsDeducted = salesSinceOpening.reduce((sum, s) => {
        const rev = Number(s.grandTotal ?? s.totalAmount ?? 0) || 0;
        const cost = Number(s.totalCost) || Math.max(0, rev - (Number(s.totalProfit ?? s.netProfit ?? 0) || 0));
        return sum + cost;
      }, 0);

      currentGoodsCost = Math.max(0, openingCost + wholesaleAddedInPeriod - cogsDeducted);

      // Weighted margin ratio from opening stock + wholesale buys
      const totalPoolCost = openingCost + wholesaleAddedInPeriod;
      const totalPoolSelling = openingSelling + buysSellingSinceOpening;
      const sellToCostRatio =
        totalPoolCost > 0 && totalPoolSelling > totalPoolCost
          ? totalPoolSelling / totalPoolCost
          : defaultMargin < 90
          ? 1 / (1 - defaultMargin / 100)
          : 1;

      currentGoodsSelling = currentGoodsCost * sellToCostRatio;
    } else {
      // Automatic Mode: Tracked Active Batches + Unstocked Wholesale Purchases - Quick-Entry Sales COGS
      let unstockedCost = 0;
      let unstockedSelling = 0;
      let earliestWholesaleDate = '';

      wholesalePurchases.forEach((w) => {
        const cost = Math.max(0, Number(w.purchaseAmount) || 0);
        const stocked = Math.min(cost, Math.max(0, Number(w.stockedInValue) || 0));
        const remainingCost = Math.max(0, cost - stocked);
        const sellTotal = Math.max(cost, Number(w.expectedSellingAmount) || cost);
        const ratio = cost > 0 ? sellTotal / cost : 1;
        unstockedCost += remainingCost;
        unstockedSelling += remainingCost * ratio;
        if (w.purchaseDate && (!earliestWholesaleDate || w.purchaseDate < earliestWholesaleDate)) {
          earliestWholesaleDate = w.purchaseDate;
        }
      });

      wholesaleAddedInPeriod = unstockedCost;

      // Deduct Quick-Summary Sales COGS (which don't deduct from batches) since earliest wholesale buy
      if (earliestWholesaleDate) {
        const quickSalesSince = (sales || []).filter((s) => {
          if (s.status === 'Cancelled') return false;
          const isQuick =
            (s.notes || '').includes('[QUICK_ENTRY]') || !s.items || s.items.length === 0;
          const d = (s.dateTime || s.createdAt || '').slice(0, 10);
          return isQuick && d >= earliestWholesaleDate;
        });
        cogsDeducted = quickSalesSince.reduce((sum, s) => {
          const rev = Number(s.grandTotal ?? s.totalAmount ?? 0) || 0;
          const cost = Number(s.totalCost) || Math.max(0, rev - (Number(s.totalProfit ?? s.netProfit ?? 0) || 0));
          return sum + cost;
        }, 0);
      }

      const netUnstockedCost = Math.max(0, unstockedCost - cogsDeducted);
      const unstockedSellRatio =
        unstockedCost > 0
          ? unstockedSelling / unstockedCost
          : defaultMargin < 90
          ? 1 / (1 - defaultMargin / 100)
          : 1;
      const netUnstockedSelling = netUnstockedCost * unstockedSellRatio;

      currentGoodsCost = trackedBatchCost + netUnstockedCost;
      currentGoodsSelling = trackedBatchSelling + netUnstockedSelling;
    }

    const potentialProfit = Math.max(0, currentGoodsSelling - currentGoodsCost);
    const potentialMarginPct =
      currentGoodsSelling > 0 ? Number(((potentialProfit / currentGoodsSelling) * 100).toFixed(1)) : 0;

    return {
      trackedBatchCost,
      trackedBatchSelling,
      trackedBatchMrp,
      trackedBatchProfit,
      allWholesaleCost,
      allWholesaleExpectedSelling,
      allWholesaleStockedInValue,
      thisMonthWholesaleCost,
      pendingPayable,
      currentGoodsCost,
      currentGoodsSelling,
      potentialProfit,
      potentialMarginPct,
      cogsDeducted,
      wholesaleAddedInPeriod,
    };
  }, [batches, wholesalePurchases, sales, stockValueConfig, todayStr, currentMonthPrefix]);

  // Filtered Wholesale History
  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return wholesalePurchases.filter((entry) => {
      if (periodFilter === 'this_month' && !(entry.purchaseDate || '').startsWith(currentMonthPrefix)) {
        return false;
      }
      if (periodFilter === 'last_month' && !(entry.purchaseDate || '').startsWith(lastMonthPrefix)) {
        return false;
      }
      if (statusFilter === 'Paid' && entry.paymentStatus !== 'Paid') return false;
      if (statusFilter === 'Pending' && entry.paymentStatus === 'Paid') return false;
      if (q) {
        const hay = `${entry.supplierName} ${entry.invoiceNumber || ''} ${entry.entryNumber} ${entry.category || ''} ${entry.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [wholesalePurchases, searchQuery, periodFilter, statusFilter, currentMonthPrefix, lastMonthPrefix]);

  const resetForm = () => {
    setEditingEntryId(null);
    setPurchaseAmountInput('');
    setExpectedSellingInput('');
    setSellingMode('margin');
    setSelectedMarginPct(stockValueConfig.defaultMarginPercent || 22);
    setInvoiceNumber('');
    setNotes('');
    setPurchaseDate(todayStr);
    setPaymentMethod('Cash');
    setPaymentStatus('Paid');
    setAmountPaidInput('');
  };

  const resolveSupplier = (): { supplierId: string; supplierName: string } => {
    if (supplierSelectId === 'custom') {
      return {
        supplierId: '',
        supplierName: customSupplierName.trim() || 'Direct Wholesaler',
      };
    }
    const found = suppliers.find((s) => s.id === supplierSelectId);
    return {
      supplierId: found?.id || '',
      supplierName: found?.name || customSupplierName.trim() || 'Direct Wholesaler',
    };
  };

  const saveWholesaleForm = (openStockInAfter = false) => {
    if (parsedCost <= 0) {
      showToast('Please enter the Purchase Value (₹) greater than 0.', 'info');
      return;
    }

    const { supplierId, supplierName } = resolveSupplier();
    const resolvedPaid =
      paymentStatus === 'Paid'
        ? parsedCost
        : paymentStatus === 'Credit'
        ? 0
        : Math.min(parsedCost, Math.max(0, parseFloat(amountPaidInput) || 0));

    if (editingEntryId) {
      updateWholesalePurchase(editingEntryId, {
        supplierId,
        supplierName,
        invoiceNumber: invoiceNumber.trim(),
        purchaseDate,
        purchaseAmount: parsedCost,
        expectedSellingAmount: effectiveExpectedSelling,
        paymentMethod,
        paymentStatus,
        amountPaid: resolvedPaid,
        category,
        notes: notes.trim(),
      });
      showToast(`Updated wholesale purchase (${formatINR(parsedCost)}).`);
      resetForm();
      return;
    }

    const created = addWholesalePurchase({
      supplierId,
      supplierName,
      invoiceNumber: invoiceNumber.trim(),
      purchaseDate,
      purchaseAmount: parsedCost,
      expectedSellingAmount: effectiveExpectedSelling,
      paymentMethod,
      paymentStatus,
      amountPaid: resolvedPaid,
      category,
      notes: notes.trim(),
    });

    showToast(
      `Saved ${created.entryNumber}: ${formatINR(created.purchaseAmount)} purchase (Est. Profit +${formatINR(created.expectedProfit)})`
    );
    resetForm();

    if (openStockInAfter) {
      openStockInModal(created);
    }
  };

  const handleEditEntry = (entry: WholesalePurchaseEntry) => {
    setEditingEntryId(entry.id);
    setPurchaseAmountInput(String(entry.purchaseAmount));
    setExpectedSellingInput(String(entry.expectedSellingAmount));
    setSellingMode('custom');
    setSelectedMarginPct(entry.expectedMarginPercent || stockValueConfig.defaultMarginPercent || 22);
    if (entry.supplierId && suppliers.some((s) => s.id === entry.supplierId)) {
      setSupplierSelectId(entry.supplierId);
      setCustomSupplierName('');
    } else {
      setSupplierSelectId('custom');
      setCustomSupplierName(entry.supplierName);
    }
    setPurchaseDate(entry.purchaseDate || todayStr);
    setInvoiceNumber(entry.invoiceNumber || '');
    setCategory(entry.category || 'Medicines');
    setPaymentMethod(entry.paymentMethod || 'Cash');
    setPaymentStatus(entry.paymentStatus || 'Paid');
    setAmountPaidInput(String(entry.amountPaid || 0));
    setNotes(entry.notes || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Optional Stock-In Modal Helpers
  const createDefaultStockInLine = (productId?: string): StockInDraftItem => {
    const prod = products.find((p) => p.id === productId) || products[0];
    const unit = prod?.units?.[0];
    const purchasePrice = Number(unit?.defaultPurchasePrice || prod?.purchasePrice || 80);
    const sellingPrice = Number(unit?.defaultSellingPrice || prod?.sellingPrice || Math.round(purchasePrice * 1.25));
    const mrp = Number((sellingPrice * 1.05).toFixed(2));
    return {
      productId: prod?.id || '',
      unitId: unit?.id || '',
      quantityInUnit: 5,
      batchNumber: `B-${Date.now().toString().slice(-4)}`,
      expiryDate: getDefaultExpiryDate(),
      purchasePricePerUnit: purchasePrice,
      sellingPricePerUnit: sellingPrice,
      mrpPerUnit: Math.max(mrp, sellingPrice),
    };
  };

  const openStockInModal = (linkedEntry: WholesalePurchaseEntry | null = null) => {
    setStockInLinkedPurchase(linkedEntry);
    setStockInProductSearch('');
    setStockInItems([createDefaultStockInLine()]);
    setStockInModalOpen(true);
  };

  const handleSubmitStockIn = (e: React.FormEvent) => {
    e.preventDefault();
    const validItems = stockInItems.filter(
      (it) => it.productId && it.quantityInUnit > 0 && it.purchasePricePerUnit > 0
    );
    if (validItems.length === 0) return;

    recordWholesaleStockIn(stockInLinkedPurchase ? stockInLinkedPurchase.id : null, {
      supplierId: stockInLinkedPurchase?.supplierId,
      supplierName: stockInLinkedPurchase?.supplierName,
      invoiceNumber: stockInLinkedPurchase?.invoiceNumber || stockInLinkedPurchase?.entryNumber,
      notes: stockInLinkedPurchase
        ? `Stocked in from Wholesale Entry ${stockInLinkedPurchase.entryNumber}`
        : 'Quick optional stock-in from Wholesale Purchases',
      items: validItems.map((it) => ({
        ...it,
        mfgDate: todayStr.slice(0, 7),
      })),
    });

    const totalAddedCost = validItems.reduce(
      (s, it) => s + it.quantityInUnit * it.purchasePricePerUnit,
      0
    );
    showToast(
      `Stocked in ${validItems.length} ${validItems.length === 1 ? 'item' : 'items'} (${formatINR(totalAddedCost)}) into live inventory!`
    );
    setStockInModalOpen(false);
    setStockInLinkedPurchase(null);
  };

  // Opening Stock Baseline Modal Save
  const handleOpenBaselineModal = () => {
    setOpeningUseCustom(Boolean(stockValueConfig.useCustomOpening));
    setOpeningCostInput(
      String(
        stockValueConfig.openingStockCost || Math.round(valuation.trackedBatchCost || 0)
      )
    );
    setOpeningSellingInput(
      String(
        stockValueConfig.openingStockSelling || Math.round(valuation.trackedBatchSelling || 0)
      )
    );
    setOpeningDateInput(stockValueConfig.openingStockDate || todayStr);
    setOpeningMarginInput(String(stockValueConfig.defaultMarginPercent || 22));
    setOpeningModalOpen(true);
  };

  const handleSaveBaseline = (e: React.FormEvent) => {
    e.preventDefault();
    const cost = Math.max(0, parseFloat(openingCostInput) || 0);
    const margin = Math.min(85, Math.max(0, parseFloat(openingMarginInput) || 22));
    const selling =
      parseFloat(openingSellingInput) > 0
        ? parseFloat(openingSellingInput)
        : margin < 90
        ? Number((cost / (1 - margin / 100)).toFixed(2))
        : cost;

    updateStockValueConfig({
      useCustomOpening: openingUseCustom,
      openingStockCost: Number(cost.toFixed(2)),
      openingStockSelling: Number(selling.toFixed(2)),
      openingStockDate: openingDateInput || todayStr,
      defaultMarginPercent: margin,
    });
    setSelectedMarginPct(margin);
    setOpeningModalOpen(false);
    showToast(
      openingUseCustom
        ? `Opening stock baseline set to ${formatINR(cost)} as of ${openingDateInput}.`
        : 'Switched to Automatic Valuation (Tracked Batches + Unstocked Wholesale Buys).'
    );
  };

  // CSV Export
  const handleExportCSV = () => {
    const headers = [
      'Entry No',
      'Date',
      'Supplier / Wholesaler',
      'Bill / Invoice No',
      'Category',
      'Purchase Value (Rs)',
      'Expected Selling Value (Rs)',
      'Expected Profit (Rs)',
      'Expected Margin %',
      'Payment Method',
      'Payment Status',
      'Amount Paid (Rs)',
      'Stocked In Items',
      'Stocked In Value (Rs)',
      'Notes',
    ];
    const rows = filteredEntries.map((w) => [
      w.entryNumber,
      w.purchaseDate,
      `"${(w.supplierName || '').replace(/"/g, '""')}"`,
      `"${(w.invoiceNumber || '').replace(/"/g, '""')}"`,
      `"${(w.category || '').replace(/"/g, '""')}"`,
      w.purchaseAmount.toFixed(2),
      w.expectedSellingAmount.toFixed(2),
      w.expectedProfit.toFixed(2),
      w.expectedMarginPercent.toFixed(1),
      w.paymentMethod,
      w.paymentStatus,
      (w.amountPaid || 0).toFixed(2),
      w.stockedInItemsCount || 0,
      (w.stockedInValue || 0).toFixed(2),
      `"${(w.notes || '').replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `AushadhiX_Wholesale_Purchases_${todayStr}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredModalProducts = useMemo(() => {
    const q = stockInProductSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q)
    );
  }, [products, stockInProductSearch]);

  const stockInPreviewTotals = useMemo(() => {
    return stockInItems.reduce(
      (acc, it) => {
        const qty = Math.max(0, Number(it.quantityInUnit) || 0);
        const cost = qty * (Number(it.purchasePricePerUnit) || 0);
        const sell = qty * (Number(it.sellingPricePerUnit) || 0);
        return { cost: acc.cost + cost, sell: acc.sell + sell };
      },
      { cost: 0, sell: 0 }
    );
  }, [stockInItems]);

  return (
    <div className="w-full space-y-5 pb-12">
      {/* Top Header */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">
              Wholesale Purchases &amp; Stock Value
            </h2>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              Value Ledger
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Record total Rs. purchased from wholesalers without entering every medicine, track total goods on hand, and estimate your profit at selling price.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleOpenBaselineModal}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition active:scale-95 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-600" />
            <span>Set Opening Stock</span>
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            disabled={filteredEntries.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => openStockInModal(null)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition active:scale-95 cursor-pointer"
            title="Optional: Add specific medicines & batches directly into live inventory"
          >
            <Plus className="w-4 h-4" />
            <span>Stock In Goods (Optional)</span>
          </button>
        </div>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`p-3 rounded-2xl border text-xs font-semibold flex items-center gap-2 animate-in fade-in ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* 4 Live Stock Valuation & Profit KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {/* Card 1: Goods on Hand Right Now (Purchase Cost) */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Goods On Hand Now (Cost)
            </span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl font-black text-slate-900 tracking-tight">
              {formatINR(valuation.currentGoodsCost)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between gap-2">
              <span>
                {stockValueConfig.useCustomOpening
                  ? `From opening ${formatINR(stockValueConfig.openingStockCost)}`
                  : `Batches ${formatINR(valuation.trackedBatchCost)} + Wholesale`}
              </span>
              <button
                type="button"
                onClick={handleOpenBaselineModal}
                className="text-blue-600 hover:underline font-bold shrink-0 cursor-pointer"
              >
                Edit
              </button>
            </div>
          </div>
        </div>

        {/* Card 2: Expected Selling Value of Current Goods */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              At Selling Price (Value)
            </span>
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <IndianRupee className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl font-black text-indigo-700 tracking-tight">
              {formatINR(valuation.currentGoodsSelling)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Expected retail revenue if current goods are sold
            </div>
          </div>
        </div>

        {/* Card 3: Potential Profit You Can Make */}
        <div className="bg-gradient-to-br from-emerald-600 to-teal-700 p-4 rounded-2xl text-white shadow-sm flex flex-col justify-between space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-100">
              Potential Profit On Stock
            </span>
            <div className="w-8 h-8 rounded-xl bg-white/15 text-white flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl font-black tracking-tight">
              +{formatINR(valuation.potentialProfit)}
            </div>
            <div className="text-[11px] text-emerald-100 mt-1 flex items-center gap-1.5">
              <span className="px-1.5 py-0.5 rounded bg-white/20 font-bold text-white">
                {valuation.potentialMarginPct}% margin
              </span>
              <span>Selling − Purchase Cost</span>
            </div>
          </div>
        </div>

        {/* Card 4: Wholesale Purchases Spend */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Total Wholesale Buys
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl font-black text-slate-900 tracking-tight">
              {formatINR(valuation.allWholesaleCost)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between gap-2">
              <span>This month: <strong className="text-slate-700">{formatINR(valuation.thisMonthWholesaleCost)}</strong></span>
              {valuation.pendingPayable > 0 && (
                <span className="text-rose-600 font-bold">
                  Due: {formatINR(valuation.pendingPayable)}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Live Stock Breakdown & Margin Estimator Strip */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Live Stock &amp; Profit Estimator Breakdown
            </h3>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
              {stockValueConfig.useCustomOpening
                ? `Custom Opening Mode (since ${stockValueConfig.openingStockDate})`
                : 'Auto Mode (Batches + Wholesale)'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
            <span className="font-semibold text-slate-500 mr-1">Default Margin %:</span>
            {MARGIN_PRESETS.map((pct) => (
              <button
                key={pct}
                type="button"
                onClick={() => {
                  updateStockValueConfig({ defaultMarginPercent: pct });
                  setSelectedMarginPct(pct);
                }}
                className={`px-2 py-1 rounded-lg font-bold transition cursor-pointer ${
                  Math.round(stockValueConfig.defaultMarginPercent) === pct
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {pct}%
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                updateStockValueConfig({ defaultMarginPercent: storeAverageMarginPercent });
                setSelectedMarginPct(storeAverageMarginPercent);
              }}
              className="px-2 py-1 rounded-lg font-bold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 transition cursor-pointer"
              title="Use your actual average profit margin from recorded sales"
            >
              Store Avg ({storeAverageMarginPercent}%)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              App Batch Inventory (Tracked Items)
            </div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-slate-600">Cost Value:</span>
              <span className="font-extrabold text-slate-900">{formatINR(valuation.trackedBatchCost)}</span>
            </div>
            <div className="mt-0.5 flex items-baseline justify-between">
              <span className="text-slate-600">Selling Value:</span>
              <span className="font-bold text-indigo-700">{formatINR(valuation.trackedBatchSelling)}</span>
            </div>
            <div className="mt-0.5 flex items-baseline justify-between">
              <span className="text-slate-600">Potential Profit:</span>
              <span className="font-bold text-emerald-700">+{formatINR(valuation.trackedBatchProfit)}</span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Wholesale Value Ledger ({wholesalePurchases.length} Orders)
            </div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-slate-600">Total Purchased:</span>
              <span className="font-extrabold text-slate-900">{formatINR(valuation.allWholesaleCost)}</span>
            </div>
            <div className="mt-0.5 flex items-baseline justify-between">
              <span className="text-slate-600">Stocked Into Batches:</span>
              <span className="font-bold text-blue-700">{formatINR(valuation.allWholesaleStockedInValue)}</span>
            </div>
            <div className="mt-0.5 flex items-baseline justify-between">
              <span className="text-slate-600">Est. Selling Total:</span>
              <span className="font-bold text-emerald-700">{formatINR(valuation.allWholesaleExpectedSelling)}</span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/70">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
              Live Running Formula
            </div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-emerald-900/80">
                {stockValueConfig.useCustomOpening ? 'Opening + Buys:' : 'Batches + Unstocked:'}
              </span>
              <span className="font-bold text-emerald-950">
                {formatINR(
                  stockValueConfig.useCustomOpening
                    ? stockValueConfig.openingStockCost + valuation.wholesaleAddedInPeriod
                    : valuation.trackedBatchCost + valuation.wholesaleAddedInPeriod
                )}
              </span>
            </div>
            <div className="mt-0.5 flex items-baseline justify-between">
              <span className="text-emerald-900/80">Sales Cost Deducted (COGS):</span>
              <span className="font-bold text-rose-700">−{formatINR(valuation.cogsDeducted)}</span>
            </div>
            <div className="mt-1 pt-1 border-t border-emerald-200/80 flex items-baseline justify-between">
              <span className="font-bold text-emerald-950">Net Goods On Hand:</span>
              <span className="font-black text-emerald-800">{formatINR(valuation.currentGoodsCost)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Split: Fast Entry Form + Wholesale Order History */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Add Wholesale Purchase Value Form */}
        <div className="xl:col-span-5 bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <Receipt className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {editingEntryId ? 'Edit Wholesale Purchase' : 'Add Wholesale Purchase Value'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Just enter total Rs. bought — no product entry required
                </p>
              </div>
            </div>
            {editingEntryId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 px-2 py-1 rounded-lg bg-slate-100 cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveWholesaleForm(false);
            }}
            className="space-y-3.5 text-xs"
          >
            {/* Primary Amount Input */}
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Purchase Value (₹ Cost of Goods Bought) *
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-black text-base">
                    ₹
                  </span>
                  <input
                    type="number"
                    required
                    min="1"
                    step="any"
                    placeholder="e.g. 25000"
                    value={purchaseAmountInput}
                    onChange={(e) => setPurchaseAmountInput(e.target.value)}
                    className="w-full bg-white border border-slate-300 focus:border-emerald-500 rounded-xl pl-8 pr-3 py-2.5 text-lg font-black text-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              {/* Expected Selling Value / Margin */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-bold text-slate-700">
                    Expected Selling Value (₹)
                  </label>
                  <div className="inline-flex rounded-lg bg-slate-200/80 p-0.5 text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => setSellingMode('margin')}
                      className={`px-2 py-0.5 rounded-md cursor-pointer transition ${
                        sellingMode === 'margin' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      By Margin %
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSellingMode('custom');
                        if (!expectedSellingInput && calculatedSellingFromMargin > 0) {
                          setExpectedSellingInput(String(calculatedSellingFromMargin));
                        }
                      }}
                      className={`px-2 py-0.5 rounded-md cursor-pointer transition ${
                        sellingMode === 'custom' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      Enter Exact ₹
                    </button>
                  </div>
                </div>

                {sellingMode === 'margin' ? (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {MARGIN_PRESETS.map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setSelectedMarginPct(pct)}
                        className={`px-2.5 py-1.5 rounded-xl font-bold text-[11px] transition cursor-pointer ${
                          selectedMarginPct === pct
                            ? 'bg-emerald-600 text-white shadow-2xs'
                            : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                    <div className="flex items-center bg-white border border-slate-200 rounded-xl px-2 py-1">
                      <input
                        type="number"
                        min="0"
                        max="85"
                        step="0.5"
                        value={selectedMarginPct}
                        onChange={(e) => setSelectedMarginPct(Math.min(85, Math.max(0, Number(e.target.value) || 0)))}
                        className="w-10 text-right font-bold text-slate-900 focus:outline-none text-[11px]"
                      />
                      <span className="text-[10px] font-bold text-slate-400 ml-0.5">%</span>
                    </div>
                  </div>
                ) : (
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold">
                      ₹
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="Expected total selling price (e.g. 32000)"
                      value={expectedSellingInput}
                      onChange={(e) => setExpectedSellingInput(e.target.value)}
                      className="w-full bg-white border border-slate-300 focus:border-emerald-500 rounded-xl pl-7 pr-3 py-2 font-bold text-slate-900 focus:outline-none"
                    />
                  </div>
                )}

                {/* Live Profit Preview Pill */}
                {parsedCost > 0 && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between text-[11px]">
                    <div>
                      <span className="text-emerald-800 font-semibold">Est. Selling: </span>
                      <strong className="text-emerald-950">{formatINR(effectiveExpectedSelling)}</strong>
                    </div>
                    <div className="text-right">
                      <span className="text-emerald-800 font-semibold">Est. Profit: </span>
                      <strong className={effectiveExpectedProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'}>
                        {effectiveExpectedProfit >= 0 ? '+' : ''}
                        {formatINR(effectiveExpectedProfit)} ({effectiveMarginPct}%)
                      </strong>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Supplier & Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Wholesaler / Supplier *
                </label>
                <select
                  value={supplierSelectId}
                  onChange={(e) => setSupplierSelectId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold focus:bg-white focus:outline-none"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                  <option value="custom">+ Other / Custom Wholesaler</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Purchase Date *
                </label>
                <input
                  type="date"
                  required
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {supplierSelectId === 'custom' && (
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Custom Wholesaler Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Shree Sai Pharma Distributors"
                  value={customSupplierName}
                  onChange={(e) => setCustomSupplierName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold focus:bg-white focus:outline-none"
                />
              </div>
            )}

            {/* Bill No & Category */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Wholesale Bill / Invoice No.
                </label>
                <input
                  type="text"
                  placeholder="Optional e.g. WH-4412"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Goods Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold focus:bg-white focus:outline-none"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Payment Method & Status */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Payment Mode
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as WholesalePurchaseEntry['paymentMethod'])}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold focus:bg-white focus:outline-none"
                >
                  {PAYMENT_METHODS.map((pm) => (
                    <option key={pm} value={pm}>
                      {pm}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Payment Status
                </label>
                <div className="grid grid-cols-3 gap-1">
                  {(['Paid', 'Partial', 'Credit'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setPaymentStatus(st)}
                      className={`py-2 rounded-xl font-bold text-[11px] transition cursor-pointer ${
                        paymentStatus === st
                          ? st === 'Paid'
                            ? 'bg-emerald-600 text-white'
                            : st === 'Partial'
                            ? 'bg-amber-500 text-white'
                            : 'bg-rose-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {paymentStatus === 'Partial' && (
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Amount Paid Now (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  max={parsedCost || undefined}
                  step="any"
                  placeholder="Enter partial amount paid"
                  value={amountPaidInput}
                  onChange={(e) => setAmountPaidInput(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold focus:bg-white focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Notes (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Monthly stock refill — antibiotics, syrups & OTC"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:bg-white focus:outline-none"
              />
            </div>

            {/* Submit Buttons */}
            <div className="pt-1 flex flex-col sm:flex-row gap-2">
              <button
                type="submit"
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold shadow-sm transition active:scale-95 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{editingEntryId ? 'Update Purchase' : 'Save Wholesale Purchase'}</span>
              </button>

              {!editingEntryId && (
                <button
                  type="button"
                  onClick={() => saveWholesaleForm(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-sm transition active:scale-95 cursor-pointer"
                  title="Save wholesale value AND optionally stock in individual products"
                >
                  <Plus className="w-4 h-4 text-emerald-400" />
                  <span>Save &amp; Stock In</span>
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Right: Wholesale Purchase Ledger */}
        <div className="xl:col-span-7 bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Wholesale Purchase Orders Ledger
                </h3>
                <p className="text-[11px] text-slate-500">
                  Showing {filteredEntries.length} of {wholesalePurchases.length} recorded wholesale buys
                </p>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-bold uppercase text-slate-400">Filtered Total</div>
                <div className="text-sm font-black text-slate-900">
                  {formatINR(filteredEntries.reduce((s, w) => s + w.purchaseAmount, 0))}
                  <span className="text-[11px] font-bold text-emerald-600 ml-1.5">
                    (+{formatINR(filteredEntries.reduce((s, w) => s + w.expectedProfit, 0))} est. profit)
                  </span>
                </div>
              </div>
            </div>

            {/* Search & Filters */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search supplier, bill no, category or notes..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <select
                  value={periodFilter}
                  onChange={(e) => setPeriodFilter(e.target.value as any)}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-700 focus:outline-none"
                >
                  <option value="all">All Time</option>
                  <option value="this_month">This Month</option>
                  <option value="last_month">Last Month</option>
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as any)}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-700 focus:outline-none"
                >
                  <option value="all">All Status</option>
                  <option value="Paid">Paid</option>
                  <option value="Pending">Credit / Partial</option>
                </select>
              </div>
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
            {filteredEntries.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                  <Wallet className="w-6 h-6" />
                </div>
                <p className="text-xs font-bold text-slate-700">
                  No wholesale purchases recorded yet
                </p>
                <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
                  Enter your wholesale purchase bill amount on the left (e.g. ₹15,000) to start tracking total stock value and projected selling profit.
                </p>
              </div>
            ) : (
              filteredEntries.map((entry) => {
                const balanceDue = Math.max(0, entry.purchaseAmount - (entry.amountPaid || 0));
                return (
                  <div key={entry.id} className="p-4 hover:bg-slate-50/80 transition space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200/80 flex items-center justify-center shrink-0 mt-0.5">
                          <Building2 className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-xs sm:text-sm text-slate-900 truncate">
                              {entry.supplierName}
                            </span>
                            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                              {entry.entryNumber}
                            </span>
                            {entry.invoiceNumber && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700">
                                Bill: {entry.invoiceNumber}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-2 flex-wrap mt-0.5">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              {entry.purchaseDate}
                            </span>
                            <span>•</span>
                            <span>{entry.category || 'Medicines'}</span>
                            <span>•</span>
                            <span>{entry.paymentMethod}</span>
                          </div>
                          {entry.notes && (
                            <p className="text-[11px] text-slate-500 mt-1 italic">{entry.notes}</p>
                          )}
                        </div>
                      </div>

                      <div className="text-left sm:text-right shrink-0">
                        <div className="text-base font-black text-slate-900">
                          {formatINR(entry.purchaseAmount)}
                        </div>
                        <div className="text-[11px] text-indigo-700 font-semibold">
                          Sell: {formatINR(entry.expectedSellingAmount)}
                        </div>
                        <div className="text-[11px] text-emerald-700 font-bold">
                          Profit: +{formatINR(entry.expectedProfit)} ({entry.expectedMarginPercent}%)
                        </div>
                      </div>
                    </div>

                    {/* Action & Status Bar */}
                    <div className="flex items-center justify-between gap-2 flex-wrap pt-1.5 border-t border-slate-100">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            entry.paymentStatus === 'Paid'
                              ? 'bg-emerald-100 text-emerald-800'
                              : entry.paymentStatus === 'Partial'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {entry.paymentStatus === 'Paid'
                            ? 'Paid'
                            : `${entry.paymentStatus} (Due ${formatINR(balanceDue)})`}
                        </span>

                        {(entry.stockedInItemsCount || 0) > 0 ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
                            {entry.stockedInItemsCount} {entry.stockedInItemsCount === 1 ? 'item' : 'items'} stocked in ({formatINR(entry.stockedInValue || 0)})
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                            Value Only
                          </span>
                        )}

                        {entry.paymentStatus !== 'Paid' && (
                          <button
                            type="button"
                            onClick={() => {
                              updateWholesalePurchase(entry.id, {
                                paymentStatus: 'Paid',
                                amountPaid: entry.purchaseAmount,
                              });
                              showToast(`Marked ${entry.entryNumber} as Paid.`);
                            }}
                            className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 cursor-pointer"
                          >
                            Mark Paid
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openStockInModal(entry)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-bold transition cursor-pointer"
                          title="Optional: Stock specific medicines from this purchase into inventory"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Stock In</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleEditEntry(entry)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                          title="Edit entry"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>

                        {confirmDeleteId === entry.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                deleteWholesalePurchase(entry.id);
                                setConfirmDeleteId(null);
                                showToast('Wholesale purchase entry removed.', 'info');
                              }}
                              className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded-lg bg-slate-100 text-slate-600 text-[10px] font-bold cursor-pointer"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(entry.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                            title="Delete entry"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* OPTIONAL STOCK-IN GOODS PORTAL MODAL */}
      {stockInModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto">
            <div className="bg-white rounded-3xl max-w-4xl w-full shadow-2xl border border-slate-200 overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
              <div className="p-4 bg-emerald-700 text-white flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <PackagePlus className="w-5 h-5" />
                  <div>
                    <h3 className="font-bold text-sm">
                      Optional Stock-In to Inventory
                    </h3>
                    <p className="text-[11px] text-emerald-100">
                      {stockInLinkedPurchase
                        ? `Linked to ${stockInLinkedPurchase.entryNumber} (${stockInLinkedPurchase.supplierName} • ${formatINR(stockInLinkedPurchase.purchaseAmount)})`
                        : 'Add specific medicines & batches directly into live inventory'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setStockInModalOpen(false)}
                  className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitStockIn} className="p-4 sm:p-5 space-y-4 text-xs max-h-[80vh] overflow-y-auto">
                {/* Filter products helper */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50 p-3 rounded-2xl border border-slate-200">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Filter medicine dropdown by name or brand..."
                      value={stockInProductSearch}
                      onChange={(e) => setStockInProductSearch(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setStockInItems((prev) => [...prev, createDefaultStockInLine()])}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl font-bold cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Another Medicine</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {stockInItems.map((item, idx) => {
                    const prod = products.find((p) => p.id === item.productId) || products[0];
                    const lineCost = (Number(item.quantityInUnit) || 0) * (Number(item.purchasePricePerUnit) || 0);
                    const lineSell = (Number(item.quantityInUnit) || 0) * (Number(item.sellingPricePerUnit) || 0);
                    return (
                      <div key={idx} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-700">Medicine #{idx + 1}</span>
                          <div className="flex items-center gap-3">
                            <span className="text-[11px] font-semibold text-slate-600">
                              Cost: <strong>{formatINR(lineCost)}</strong> • Sell:{' '}
                              <strong className="text-emerald-700">{formatINR(lineSell)}</strong>
                            </span>
                            {stockInItems.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setStockInItems((prev) => prev.filter((_, i) => i !== idx))}
                                className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                          <div className="sm:col-span-2">
                            <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                              Medicine *
                            </label>
                            <select
                              value={item.productId}
                              onChange={(e) => {
                                const newProdId = e.target.value;
                                const np = products.find((p) => p.id === newProdId);
                                const nu = np?.units?.[0];
                                const pCost = Number(nu?.defaultPurchasePrice || np?.purchasePrice || item.purchasePricePerUnit);
                                const pSell = Number(nu?.defaultSellingPrice || np?.sellingPrice || item.sellingPricePerUnit);
                                setStockInItems((prev) =>
                                  prev.map((it, i) =>
                                    i === idx
                                      ? {
                                          ...it,
                                          productId: newProdId,
                                          unitId: nu?.id || '',
                                          purchasePricePerUnit: pCost,
                                          sellingPricePerUnit: pSell,
                                          mrpPerUnit: Math.max(pSell, Number((pSell * 1.05).toFixed(2))),
                                        }
                                      : it
                                  )
                                );
                              }}
                              className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 font-bold text-slate-900"
                            >
                              {filteredModalProducts.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name} ({p.brand})
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                              Unit *
                            </label>
                            <select
                              value={item.unitId}
                              onChange={(e) => {
                                const uid = e.target.value;
                                const uObj = prod?.units?.find((u) => u.id === uid);
                                setStockInItems((prev) =>
                                  prev.map((it, i) =>
                                    i === idx
                                      ? {
                                          ...it,
                                          unitId: uid,
                                          purchasePricePerUnit: Number(uObj?.defaultPurchasePrice || it.purchasePricePerUnit),
                                          sellingPricePerUnit: Number(uObj?.defaultSellingPrice || it.sellingPricePerUnit),
                                        }
                                      : it
                                  )
                                );
                              }}
                              className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 font-bold text-slate-900"
                            >
                              {(prod?.units || []).map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.name} (x{u.multiplierToBase})
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                              Quantity *
                            </label>
                            <input
                              type="number"
                              required
                              min="1"
                              value={item.quantityInUnit}
                              onChange={(e) => {
                                const val = Math.max(1, Number(e.target.value) || 1);
                                setStockInItems((prev) =>
                                  prev.map((it, i) => (i === idx ? { ...it, quantityInUnit: val } : it))
                                );
                              }}
                              className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 font-bold text-slate-900"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 bg-white p-2.5 rounded-xl border border-slate-200">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Batch No *</label>
                            <input
                              type="text"
                              required
                              value={item.batchNumber}
                              onChange={(e) =>
                                setStockInItems((prev) =>
                                  prev.map((it, i) => (i === idx ? { ...it, batchNumber: e.target.value } : it))
                                )
                              }
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 font-mono font-bold text-slate-900"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Expiry *</label>
                            <input
                              type="date"
                              required
                              value={item.expiryDate}
                              onChange={(e) =>
                                setStockInItems((prev) =>
                                  prev.map((it, i) => (i === idx ? { ...it, expiryDate: e.target.value } : it))
                                )
                              }
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 font-bold text-slate-900"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Cost / Unit *</label>
                            <input
                              type="number"
                              required
                              min="0.1"
                              step="any"
                              value={item.purchasePricePerUnit}
                              onChange={(e) =>
                                setStockInItems((prev) =>
                                  prev.map((it, i) =>
                                    i === idx ? { ...it, purchasePricePerUnit: Number(e.target.value) || 0 } : it
                                  )
                                )
                              }
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 font-bold text-slate-900"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Selling / Unit *</label>
                            <input
                              type="number"
                              required
                              min="0.1"
                              step="any"
                              value={item.sellingPricePerUnit}
                              onChange={(e) =>
                                setStockInItems((prev) =>
                                  prev.map((it, i) =>
                                    i === idx ? { ...it, sellingPricePerUnit: Number(e.target.value) || 0 } : it
                                  )
                                )
                              }
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 font-bold text-slate-900"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 mb-0.5">MRP / Unit *</label>
                            <input
                              type="number"
                              required
                              min="0.1"
                              step="any"
                              value={item.mrpPerUnit}
                              onChange={(e) =>
                                setStockInItems((prev) =>
                                  prev.map((it, i) =>
                                    i === idx ? { ...it, mrpPerUnit: Number(e.target.value) || 0 } : it
                                  )
                                )
                              }
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 font-bold text-slate-900"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Summary & Submit */}
                <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs space-x-3">
                    <span className="text-slate-500">
                      Stock-In Cost: <strong className="text-slate-900">{formatINR(stockInPreviewTotals.cost)}</strong>
                    </span>
                    <span className="text-slate-500">
                      Est. Sell: <strong className="text-indigo-700">{formatINR(stockInPreviewTotals.sell)}</strong>
                    </span>
                    <span className="text-emerald-700 font-bold">
                      Profit: +{formatINR(Math.max(0, stockInPreviewTotals.sell - stockInPreviewTotals.cost))}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 justify-end">
                    <button
                      type="button"
                      onClick={() => setStockInModalOpen(false)}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold shadow-sm cursor-pointer"
                    >
                      <PackagePlus className="w-4 h-4" />
                      <span>Add to Inventory</span>
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* SET OPENING STOCK BASELINE PORTAL MODAL */}
      {openingModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto">
            <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
              <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-emerald-400" />
                  <h3 className="font-bold text-sm">Configure Current Goods &amp; Profit Baseline</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setOpeningModalOpen(false)}
                  className="p-1 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveBaseline} className="p-5 space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setOpeningUseCustom(false)}
                    className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                      !openingUseCustom
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    <div className="font-extrabold">Automatic Mode</div>
                    <div className="text-[10px] mt-0.5 opacity-80">
                      Tracked Batches + Unstocked Wholesale Buys
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpeningUseCustom(true)}
                    className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                      openingUseCustom
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    <div className="font-extrabold">Custom Opening Value</div>
                    <div className="text-[10px] mt-0.5 opacity-80">
                      Enter exact Rs. of goods on shelves today
                    </div>
                  </button>
                </div>

                {openingUseCustom && (
                  <div className="space-y-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Opening Goods Value on Hand (Purchase Cost ₹) *
                      </label>
                      <input
                        type="number"
                        required
                        min="0"
                        step="any"
                        placeholder="e.g. 250000"
                        value={openingCostInput}
                        onChange={(e) => setOpeningCostInput(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-base font-black text-slate-900"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Expected Selling Value (Optional ₹)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          placeholder="Auto from margin %"
                          value={openingSellingInput}
                          onChange={(e) => setOpeningSellingInput(e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Baseline Date *
                        </label>
                        <input
                          type="date"
                          required
                          value={openingDateInput}
                          onChange={(e) => setOpeningDateInput(e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900"
                        />
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Every wholesale purchase on/after <strong>{openingDateInput}</strong> will automatically ADD to this stock value, and every sale&apos;s cost (COGS) on/after this date will automatically SUBTRACT from it.
                    </p>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Default Expected Retail Profit Margin (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="85"
                    step="0.5"
                    value={openingMarginInput}
                    onChange={(e) => setOpeningMarginInput(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-bold text-slate-900"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setOpeningModalOpen(false)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold shadow-sm cursor-pointer"
                  >
                    Save Stock Baseline
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
