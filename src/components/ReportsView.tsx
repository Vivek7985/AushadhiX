import React, { useState } from 'react';
import {
  TrendingUp,
  BarChart3,
  DollarSign,
  Calendar,
  Download,
  Printer,
  PieChart as PieIcon,
  Percent,
  Layers,
  ArrowUpRight,
  ShieldCheck,
  Eye,
  X,
  Pencil,
  Trash2,
  Plus,
  ShoppingCart,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
} from 'recharts';
import { usePharmacy } from '../context/PharmacyContext';
import { Sale } from '../types';
import { EditInvoiceModal } from './EditInvoiceModal';
import { ConfirmDeleteInvoiceModal } from './ConfirmDeleteInvoiceModal';

interface ReportsViewProps {
  onNavigateToPOS?: () => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({ onNavigateToPOS }) => {
  const { sales, batches, ledger, products, deleteSale } = usePharmacy();
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const earliestDateStr = sales.length > 0
    ? [...sales].sort((a, b) => (a.dateTime || '').localeCompare(b.dateTime || ''))[0]?.dateTime?.slice(0, 10) || '2026-08-01'
    : '2026-08-01';

  const [startDate, setStartDate] = useState<string>(earliestDateStr);
  const [endDate, setEndDate] = useState<string>(todayStr);
  const [inspectingSale, setInspectingSale] = useState<any | null>(null);
  const [editingSale, setEditingSale] = useState<Sale | null>(null);
  const [saleToDelete, setSaleToDelete] = useState<Sale | null>(null);

  const setPresetRange = (preset: 'today' | 'yesterday' | 'last2days' | 'last7days' | 'thisMonth' | 'lastMonth' | 'all') => {
    const dNow = new Date();
    const fmt = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const today = fmt(dNow);

    if (preset === 'today') {
      setStartDate(today);
      setEndDate(today);
    } else if (preset === 'yesterday') {
      const y = new Date(dNow);
      y.setDate(y.getDate() - 1);
      const yStr = fmt(y);
      setStartDate(yStr);
      setEndDate(yStr);
    } else if (preset === 'last2days') {
      const d2 = new Date(dNow);
      d2.setDate(d2.getDate() - 1);
      setStartDate(fmt(d2));
      setEndDate(today);
    } else if (preset === 'last7days') {
      const d7 = new Date(dNow);
      d7.setDate(d7.getDate() - 6);
      setStartDate(fmt(d7));
      setEndDate(today);
    } else if (preset === 'thisMonth') {
      const firstDay = `${dNow.getFullYear()}-${String(dNow.getMonth() + 1).padStart(2, '0')}-01`;
      setStartDate(firstDay);
      setEndDate(today);
    } else if (preset === 'lastMonth') {
      const firstLast = new Date(dNow.getFullYear(), dNow.getMonth() - 1, 1);
      const lastLast = new Date(dNow.getFullYear(), dNow.getMonth(), 0);
      setStartDate(fmt(firstLast));
      setEndDate(fmt(lastLast));
    } else if (preset === 'all') {
      setStartDate(earliestDateStr);
      setEndDate(today);
    }
  };

  // Accurate per-sale revenue/cost/profit helper (falls back to line items when header profit/cost is 0)
  const getSaleMetrics = (s: any) => {
    const grandTotal = Number(s.grandTotal ?? s.totalAmount ?? 0) || 0;
    let cost = Number(s.totalCost ?? 0) || 0;
    let profit = Number(s.totalProfit ?? s.netProfit ?? 0) || 0;
    const items = Array.isArray(s.items) ? s.items : [];
    if ((profit === 0 || cost === 0) && items.length > 0) {
      let itemProfit = 0;
      let itemCost = 0;
      for (const it of items) {
        itemProfit += Number(it.profitAmount ?? it.itemProfit ?? it.profit ?? 0) || 0;
        itemCost += Number(it.totalCost ?? 0) || 0;
      }
      if (profit === 0 && itemProfit !== 0) profit = itemProfit;
      if (cost === 0 && itemCost > 0) cost = itemCost;
    }
    if (profit === 0 && cost > 0 && grandTotal > 0) {
      profit = grandTotal - cost;
    }
    if (cost === 0 && profit !== 0 && grandTotal > 0) {
      cost = Math.max(0, grandTotal - profit);
    }
    return { grandTotal, cost, profit };
  };

  // Filter sales based on selected start & end date
  const filteredSales = sales.filter((s) => {
    const saleDate = (s.dateTime || '').slice(0, 10);
    return saleDate >= startDate && saleDate <= endDate;
  });

  // Current Month & Last Month summaries across all loaded sales
  const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastMonthKey = `${lastMonthDate.getFullYear()}-${String(lastMonthDate.getMonth() + 1).padStart(2, '0')}`;

  const summarizeSales = (list: Sale[]) => {
    let revenue = 0;
    let cost = 0;
    let profit = 0;
    for (const s of list) {
      const m = getSaleMetrics(s);
      revenue += m.grandTotal;
      cost += m.cost;
      profit += m.profit;
    }
    return {
      count: list.length,
      revenue,
      cost,
      profit,
      margin: revenue > 0 ? (profit / revenue) * 100 : 0,
    };
  };

  const currentMonthSummary = summarizeSales(sales.filter((s) => (s.dateTime || '').slice(0, 7) === currentMonthKey));
  const lastMonthSummary = summarizeSales(sales.filter((s) => (s.dateTime || '').slice(0, 7) === lastMonthKey));
  const allTimeSummary = summarizeSales(sales);

  // Aggregates for filtered range
  const filteredAgg = summarizeSales(filteredSales);
  const totalRevenue = filteredAgg.revenue;
  const totalCost = filteredAgg.cost;
  const totalProfit = filteredAgg.profit;
  const overallMargin = filteredAgg.margin;
  const averageTicket = filteredSales.length > 0 ? totalRevenue / filteredSales.length : 0;

  // Valuation
  const totalInventoryValuation = batches
    .filter((b) => b.availableBaseQuantity > 0 && b.expiryDate >= todayStr)
    .reduce((sum, b) => sum + b.availableBaseQuantity * b.purchasePricePerBaseUnit, 0);

  // Expiry / Damage losses
  const expiryLoss = ledger
    .filter((l) => l.transactionType === 'Expiry' || l.transactionType === 'Damage')
    .reduce((sum, l) => sum + Math.abs(l.totalValue), 0);

  // Sales by product in selected range
  const productSalesMap: Record<string, { name: string; revenue: number; profit: number; units: number }> = {};
  filteredSales.forEach((s) => {
    (s.items || []).forEach((it) => {
      if (!productSalesMap[it.productName]) {
        productSalesMap[it.productName] = { name: it.productName, revenue: 0, profit: 0, units: 0 };
      }
      productSalesMap[it.productName].revenue += Number(it.netAmount ?? it.totalAmount ?? 0);
      productSalesMap[it.productName].profit += Number(it.profitAmount ?? it.itemProfit ?? it.profit ?? 0);
      productSalesMap[it.productName].units += Number(it.totalBaseQuantity ?? it.baseQuantity ?? it.quantityInUnit ?? 0);
    });
  });

  const topProducts = Object.values(productSalesMap)
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 6);

  // Payment Breakdown in selected range
  const paymentMethodData = [
    { name: 'Cash', value: filteredSales.filter((s) => s.paymentMethod === 'Cash').reduce((sum, s) => sum + Number(s.grandTotal ?? s.totalAmount ?? 0), 0) },
    { name: 'UPI', value: filteredSales.filter((s) => s.paymentMethod === 'UPI').reduce((sum, s) => sum + Number(s.grandTotal ?? s.totalAmount ?? 0), 0) },
    { name: 'Card', value: filteredSales.filter((s) => s.paymentMethod === 'Card').reduce((sum, s) => sum + Number(s.grandTotal ?? s.totalAmount ?? 0), 0) },
  ].filter((p) => p.value > 0);

  const COLORS = ['#10b981', '#06b6d4', '#6366f1', '#f59e0b'];

  const csvEscape = (v: any) => {
    const str = String(v ?? '');
    return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };

  const downloadSalesCSV = (list: any[], filename: string) => {
    const header = [
      'Invoice No', 'Sale ID', 'DateTime', 'Month', 'Customer', 'Phone', 'Doctor',
      'Items Count', 'Items Detail', 'Subtotal', 'Discount', 'Tax',
      'Grand Total', 'Batch Cost', 'Gross Profit', 'Margin %', 'Payment'
    ];
    const rows = [
      header.map(csvEscape).join(','),
      ...list.map((s) => {
        const { grandTotal: sGrandTotal, cost: sTotalCost, profit: sTotalProfit } = getSaleMetrics(s);
        const sMargin = sGrandTotal > 0 ? (sTotalProfit / sGrandTotal) * 100 : 0;
        const dt = String(s.dateTime || s.createdAt || '');
        const items = Array.isArray(s.items) ? s.items : [];
        const itemsDetail = items
          .map((it: any) => `${it.productName || 'Item'} (${it.quantityInUnit ?? it.quantity ?? 1} ${it.unitName || it.packagingUnit || 'Unit'})`)
          .join(' | ');
        return [
          s.invoiceNumber || '',
          s.id || '',
          dt,
          dt.slice(0, 7),
          s.customerName || 'Walk-in Customer',
          s.customerPhone || '',
          s.doctorName || 'N/A',
          items.length,
          itemsDetail,
          Number(s.subtotal ?? sGrandTotal).toFixed(2),
          Number(s.discountAmount ?? 0).toFixed(2),
          Number(s.taxAmount ?? 0).toFixed(2),
          sGrandTotal.toFixed(2),
          sTotalCost.toFixed(2),
          sTotalProfit.toFixed(2),
          sMargin.toFixed(1),
          s.paymentMethod || 'Cash',
        ].map(csvEscape).join(',');
      }),
    ].join('\n');

    const blob = new Blob(['\uFEFF' + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportCSV = () => {
    downloadSalesCSV(filteredSales, `AushadhiX_Sales_Report_${startDate}_to_${endDate}.csv`);
  };

  const handleExportAllRawCSV = async () => {
    const merged = new Map<string, any>();
    const addList = (arr: any[]) => {
      for (const s of arr || []) {
        if (!s) continue;
        const key = s.id || s.invoiceNumber;
        if (!key) continue;
        const prev = merged.get(key);
        if (!prev) {
          merged.set(key, s);
        } else {
          const prevItems = Array.isArray(prev.items) ? prev.items : [];
          const nextItems = Array.isArray(s.items) ? s.items : [];
          const bestItems = nextItems.length >= prevItems.length ? nextItems : prevItems;
          const prevM = getSaleMetrics(prev);
          const nextM = getSaleMetrics(s);
          const bestProfit = nextM.profit !== 0 ? nextM.profit : prevM.profit;
          const bestCost = nextM.cost !== 0 ? nextM.cost : prevM.cost;
          merged.set(key, {
            ...prev,
            ...s,
            items: bestItems,
            totalProfit: bestProfit,
            netProfit: bestProfit,
            totalCost: bestCost,
          });
        }
      }
    };
    // 1. Live React state (includes Firestore cache & current session)
    addList(sales);
    // 2. Raw localStorage & pending queue (includes any records not shown by filters)
    try {
      const ls = JSON.parse(localStorage.getItem('aushadhix_sales') || '[]');
      if (Array.isArray(ls)) addList(ls);
      const pq = JSON.parse(localStorage.getItem('aushadhix_pending_sales_queue') || '[]');
      if (Array.isArray(pq)) addList(pq);
      const pcq = JSON.parse(localStorage.getItem('aushadhix_pending_firestore_sales') || '[]');
      if (Array.isArray(pcq)) addList(pcq.map((e: any) => e?.sale).filter(Boolean));
    } catch {}
    // 3. Backend PostgreSQL database
    try {
      const res = await fetch('/api/v1/bootstrap');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.sales)) addList(data.sales);
      }
    } catch {}

    const allSorted = Array.from(merged.values()).sort((a, b) =>
      String(b.dateTime || b.createdAt || '').localeCompare(String(a.dateTime || a.createdAt || ''))
    );
    downloadSalesCSV(allSorted, `AushadhiX_ALL_Sales_Complete_${todayStr}.csv`);
  };

  return (
    <div id="printable-report" className="w-full space-y-5 pb-12">
      {/* Header */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 tracking-tight">Sales & Profit Reports</h2>
          <p className="text-xs text-slate-500 mt-0.5">Filter financial breakdown and realized margins by date range</p>
        </div>

        <div className="no-print flex flex-col sm:flex-row items-start sm:items-center gap-2 flex-wrap">
          {/* Quick Date Presets */}
          <div className="inline-flex flex-wrap items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs gap-1">
            <button
              type="button"
              onClick={() => setPresetRange('today')}
              className="px-2.5 py-1 rounded-lg font-semibold bg-white text-slate-700 hover:text-emerald-700 shadow-2xs transition cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setPresetRange('yesterday')}
              className="px-2.5 py-1 rounded-lg font-semibold bg-white text-slate-700 hover:text-emerald-700 shadow-2xs transition cursor-pointer"
            >
              Yesterday
            </button>
            <button
              type="button"
              onClick={() => setPresetRange('last2days')}
              className="px-2.5 py-1 rounded-lg font-semibold bg-white text-slate-700 hover:text-emerald-700 shadow-2xs transition cursor-pointer"
            >
              Last 2 Days
            </button>
            <button
              type="button"
              onClick={() => setPresetRange('thisMonth')}
              className="px-2.5 py-1 rounded-lg font-bold bg-emerald-600 text-white shadow-xs transition cursor-pointer"
            >
              This Month
            </button>
            <button
              type="button"
              onClick={() => setPresetRange('lastMonth')}
              className="px-2.5 py-1 rounded-lg font-semibold bg-white text-slate-700 hover:text-emerald-700 shadow-2xs transition cursor-pointer"
            >
              Last Month
            </button>
            <button
              type="button"
              onClick={() => setPresetRange('all')}
              className="px-2.5 py-1 rounded-lg font-semibold bg-white text-slate-700 hover:text-emerald-700 shadow-2xs transition cursor-pointer"
            >
              All Time
            </button>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-50 p-1 rounded-xl border border-slate-200 text-xs">
            <div className="flex items-center gap-1 bg-white px-2 py-1 rounded-lg border border-slate-200">
              <span className="text-[10px] font-bold text-slate-400">From:</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="text-xs font-semibold text-slate-800 bg-transparent outline-none cursor-pointer"
              />
            </div>
            <span className="text-slate-400 font-bold">to</span>
            <div className="flex items-center gap-1 bg-white px-2 py-1 rounded-lg border border-slate-200">
              <span className="text-[10px] font-bold text-slate-400">To:</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="text-xs font-semibold text-slate-800 bg-transparent outline-none cursor-pointer"
              />
            </div>
          </div>

          {onNavigateToPOS && (
            <button
              id="reports-add-sale-entry-btn"
              onClick={onNavigateToPOS}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs active:scale-95 transition cursor-pointer"
              title="Record a new sales entry / bill in POS"
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              <span>+ Add Sells Entry</span>
            </button>
          )}

          <button
            onClick={handleExportCSV}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>Export Range CSV</span>
          </button>
          <button
            onClick={handleExportAllRawCSV}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold transition cursor-pointer"
            title="Download all invoices from UI, local cache, and PostgreSQL"
          >
            <Download className="w-3.5 h-3.5 text-emerald-700" />
            <span>Export ALL Data CSV</span>
          </button>
          <button
            onClick={() => window.print()}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / Save PDF</span>
          </button>
        </div>
      </div>

      {/* Monthly Sales & Profit Comparison (Current Month vs Last Month vs All Time) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="bg-white p-3.5 rounded-2xl border border-emerald-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Current Month ({currentMonthKey})</span>
            <span className="text-[11px] font-semibold text-slate-500">{currentMonthSummary.count} bills</span>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <div>
              <div className="text-[10px] text-slate-400">Total Sales</div>
              <div className="text-base font-bold text-slate-900 tabular-nums">₹{currentMonthSummary.revenue.toFixed(2)}</div>
            </div>
            <div className="text-right">
              <div className="text-[10px] text-emerald-600">Net Profit ({currentMonthSummary.margin.toFixed(1)}%)</div>
              <div className="text-base font-bold text-emerald-700 tabular-nums">₹{currentMonthSummary.profit.toFixed(2)}</div>
            </div>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">Last Month ({lastMonthKey})</span>
            <span className="text-[11px] font-semibold text-slate-500">{lastMonthSummary.count} bills</span>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <div>
              <div className="text-[10px] text-slate-400">Total Sales</div>
              <div className="text-base font-bold text-slate-900 tabular-nums">₹{lastMonthSummary.revenue.toFixed(2)}</div>
            </div>
            <div className="text-right">
              <div className="text-[10px] text-emerald-600">Net Profit ({lastMonthSummary.margin.toFixed(1)}%)</div>
              <div className="text-base font-bold text-emerald-700 tabular-nums">₹{lastMonthSummary.profit.toFixed(2)}</div>
            </div>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">All Loaded Records</span>
            <span className="text-[11px] font-semibold text-slate-500">{allTimeSummary.count} bills</span>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <div>
              <div className="text-[10px] text-slate-400">Total Sales</div>
              <div className="text-base font-bold text-slate-900 tabular-nums">₹{allTimeSummary.revenue.toFixed(2)}</div>
            </div>
            <div className="text-right">
              <div className="text-[10px] text-emerald-600">Net Profit ({allTimeSummary.margin.toFixed(1)}%)</div>
              <div className="text-base font-bold text-emerald-700 tabular-nums">₹{allTimeSummary.profit.toFixed(2)}</div>
            </div>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
        <div className="bg-white p-2.5 sm:p-3 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[10px] sm:text-[11px] font-bold text-slate-500 truncate">Gross Sales Revenue</div>
          <div className="mt-0.5 text-xs sm:text-base font-bold text-slate-900 truncate">₹{Number(totalRevenue || 0).toFixed(2)}</div>
          <div className="text-[9px] sm:text-[10px] text-slate-400 mt-0.5 truncate">Across {filteredSales.length} orders</div>
        </div>

        <div className="bg-white p-2.5 sm:p-3 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[10px] sm:text-[11px] font-bold text-emerald-700 truncate">Realized Batch Gross Profit</div>
          <div className="mt-0.5 text-xs sm:text-base font-bold text-emerald-600 truncate">₹{Number(totalProfit || 0).toFixed(2)}</div>
          <div className="text-[9px] sm:text-[10px] text-emerald-700 font-semibold mt-0.5 truncate">
            {Number(overallMargin || 0).toFixed(1)}% profit margin
          </div>
        </div>

        <div className="bg-white p-2.5 sm:p-3 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[10px] sm:text-[11px] font-bold text-purple-700 truncate">Current Stock Valuation</div>
          <div className="mt-0.5 text-xs sm:text-base font-bold text-purple-700 truncate">₹{Number(totalInventoryValuation || 0).toFixed(2)}</div>
          <div className="text-[9px] sm:text-[10px] text-slate-400 mt-0.5 truncate">Batch acquisition cost</div>
        </div>

        <div className="bg-white p-2.5 sm:p-3 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[10px] sm:text-[11px] font-bold text-rose-700 truncate">Quarantine & Expiry Loss</div>
          <div className="mt-0.5 text-xs sm:text-base font-bold text-rose-600 truncate">₹{Number(expiryLoss || 0).toFixed(2)}</div>
          <div className="text-[9px] sm:text-[10px] text-slate-400 mt-0.5 truncate">Audit records</div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Revenue vs Profit Chart */}
        <div className="lg:col-span-8 bg-white p-4 rounded-3xl border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-slate-900">Product Revenue & Gross Profit Breakdown</h3>
            <span className="text-[10px] text-slate-400">By top selling items</span>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topProducts} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748b' }} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: '#64748b' }} tickLine={false} />
                <Tooltip
                  formatter={(val: any) => [`₹${(Number(val) || 0).toFixed(2)}`, '']}
                  contentStyle={{ backgroundColor: '#fff', borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '11px' }}
                />
                <Bar dataKey="revenue" name="Revenue" fill="#10b981" radius={[6, 6, 0, 0]} />
                <Bar dataKey="profit" name="Batch Profit" fill="#0d9488" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Payment Methods Chart */}
        <div className="lg:col-span-4 bg-white p-4 rounded-3xl border border-slate-200 shadow-xs space-y-3 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-slate-900">Payment Collection</h3>
            <PieIcon className="w-4 h-4 text-slate-400" />
          </div>

          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={paymentMethodData}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={75}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {paymentMethodData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(val: any) => [`₹${(Number(val) || 0).toFixed(2)}`, '']}
                  contentStyle={{ backgroundColor: '#fff', borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '11px' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="flex justify-around text-xs pt-2 border-t border-slate-100">
            {paymentMethodData.map((item, idx) => (
              <div key={item.name} className="text-center">
                <div className="flex items-center gap-1 justify-center">
                  <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: COLORS[idx % COLORS.length] }}></div>
                  <span className="font-bold text-slate-700">{item.name}</span>
                </div>
                <div className="text-[11px] text-slate-500 font-semibold mt-0.5">{Number(item.value || 0).toFixed(0)}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Detailed Invoices & Realized Batch Margins - Tiles View (Mobile-First, No Sliders) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-900">Invoices & Realized Batch Margins Audit</h3>
          <span className="text-emerald-700 font-medium text-xs">{sales.length} Invoices</span>
        </div>

        {sales.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-slate-400 text-xs">
            No invoices recorded yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {sales.map((sale) => {
              const { grandTotal: sGrandTotal, cost: sTotalCost, profit: sTotalProfit } = getSaleMetrics(sale);
              const sMargin = sGrandTotal > 0 ? (sTotalProfit / sGrandTotal) * 100 : 0;
              const primaryItemNames = sale.items?.slice(0, 2).map((it) => it.productName) || [];
              const extraCount = (sale.items?.length || 0) - primaryItemNames.length;

              return (
                <div
                  key={sale.id}
                  className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-2xs hover:border-slate-300 transition flex flex-col justify-between gap-2.5"
                >
                  {/* Top Row: Invoice No, Customer, Payment symbol */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          onClick={() => setInspectingSale(sale)}
                          className="font-mono font-bold text-slate-900 text-xs hover:text-emerald-700 transition cursor-pointer"
                        >
                          {sale.invoiceNumber}
                        </span>
                        <span className="text-slate-400 text-[10px]">
                          {sale?.dateTime ? new Date(sale.dateTime).toLocaleDateString([], { month: 'short', day: 'numeric' }) : 'N/A'}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-slate-800 truncate mt-0.5">
                        {sale.customerName || 'Walk-in Customer'}
                      </div>
                    </div>

                    {/* Payment Symbol Badge */}
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-slate-100 text-slate-700 border border-slate-200 shrink-0"
                      title={`Paid via ${sale.paymentMethod || 'Cash'}`}
                    >
                      {sale.paymentMethod === 'Cash'
                        ? '💵 Cash'
                        : sale.paymentMethod === 'UPI'
                        ? '📱 UPI'
                        : sale.paymentMethod === 'Card'
                        ? '💳 Card'
                        : '💰 Other'}
                    </span>
                  </div>

                  {/* Primary Products preview on tile */}
                  {primaryItemNames.length > 0 && (
                    <div className="bg-slate-50/70 p-2 rounded-xl text-[11px] text-slate-600 space-y-0.5">
                      {primaryItemNames.map((name, i) => (
                        <div key={i} className="truncate font-medium">
                          • {name}
                        </div>
                      ))}
                      {extraCount > 0 && (
                        <div className="text-[10px] text-slate-400 italic">
                          +{extraCount} more items
                        </div>
                      )}
                    </div>
                  )}

                  {/* Sales & Profit Metrics */}
                  <div className="grid grid-cols-2 gap-2 bg-slate-50/80 p-2.5 rounded-xl text-xs">
                    <div>
                      <span className="text-slate-400 text-[10px] block">Selling Total</span>
                      <span className="font-extrabold text-slate-900 text-sm block">
                        ₹{Number(sGrandTotal || 0).toFixed(2)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[10px] block">Net Profit</span>
                      <span className="font-extrabold text-emerald-700 text-sm block">
                        ₹{Number(sTotalProfit || 0).toFixed(2)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[10px] block">Cost</span>
                      <span className="font-semibold text-slate-600 block">
                        ₹{Number(sTotalCost || 0).toFixed(2)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[10px] block">Margin</span>
                      <span className="font-bold text-emerald-800 block">
                        {Number(sMargin || 0).toFixed(1)}%
                      </span>
                    </div>
                  </div>

                  {/* Action / Details */}
                  <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[11px]">
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="text-slate-400 truncate">
                        {sale.doctorName ? `Dr. ${sale.doctorName}` : 'OTC'}
                      </span>
                      {sale.isEdited && (
                        <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 font-bold border border-amber-200 shrink-0">
                          Edited
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setSaleToDelete(sale)}
                        className="inline-flex items-center gap-1 font-semibold text-rose-700 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 px-2 py-1 rounded-lg transition cursor-pointer border border-rose-200"
                        title="Delete this invoice / sales entry and restore stock"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                        <span>Delete</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setEditingSale(sale)}
                        className="inline-flex items-center gap-1 font-semibold text-amber-800 hover:text-amber-900 bg-amber-50 hover:bg-amber-100 px-2 py-1 rounded-lg transition cursor-pointer border border-amber-200"
                        title="Edit this invoice"
                      >
                        <Pencil className="w-3.5 h-3.5 text-amber-700" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setInspectingSale(sale)}
                        className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100/70 px-2 py-1 rounded-lg transition cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Details</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* INSPECT SALE / INVOICE PROFIT DETAILS MODAL */}
      {inspectingSale && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="p-4 bg-slate-800 text-white flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm">Invoice Audit & Margin Breakdown</h3>
                <p className="text-[11px] text-slate-300 font-mono">{inspectingSale.invoiceNumber}</p>
              </div>
              <button
                onClick={() => setInspectingSale(null)}
                className="text-white/80 hover:text-white p-1 rounded-lg hover:bg-slate-700 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs text-slate-700 max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-2xl border border-slate-100">
                <div>
                  <span className="text-[10px] text-slate-400 block font-bold uppercase">Customer</span>
                  <span className="font-bold text-slate-900">{inspectingSale.customerName || 'Walk-in'}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block font-bold uppercase">Doctor (Rx)</span>
                  <span className="font-semibold text-slate-800">{inspectingSale.doctorName || 'OTC (No Doctor)'}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block font-bold uppercase">Date & Time</span>
                  <span className="text-slate-600">{inspectingSale?.dateTime ? new Date(inspectingSale.dateTime).toLocaleString() : 'N/A'}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block font-bold uppercase">Payment Method</span>
                  <span className="font-bold text-slate-800">{inspectingSale.paymentMethod}</span>
                </div>
              </div>

              {/* Items in Invoice */}
              <div>
                <h4 className="font-bold text-xs text-slate-900 mb-2">Prescribed Items & Batch Margins</h4>
                <div className="space-y-1.5">
                  {inspectingSale.items?.map((it: any, i: number) => {
                    const itTotal = Number(it.netAmount ?? it.totalAmount ?? 0) || 0;
                    const itCost = Number(
                      it.totalCost ??
                      it.costAmount ??
                      ((Number(it.costPerBaseUnit ?? it.purchaseCostPerBaseUnit ?? 0) || 0) * (Number(it.totalBaseQuantity ?? it.quantityInUnit ?? 1) || 1))
                    ) || 0;
                    const itProfit = Number(it.profitAmount ?? it.itemProfit ?? it.profit ?? (itTotal - itCost)) || 0;

                    return (
                      <div key={i} className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-slate-900">{it.productName}</div>
                          <div className="text-[10px] text-slate-400">
                            Batch: {it.batchNumber} • Qty: {it.quantityInUnit} {it.unitName}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-bold text-slate-900">₹{Number(itTotal || 0).toFixed(2)}</div>
                          <div className="text-[10px] text-emerald-700 font-semibold">
                            Profit: ₹{Number(itProfit || 0).toFixed(2)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Financial Totals */}
              {(() => {
                const m = getSaleMetrics(inspectingSale);
                return (
                  <div className="bg-slate-50/80 p-3 rounded-2xl border border-slate-100 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-slate-400 text-[10px] block font-bold uppercase">Subtotal</span>
                      <span className="font-semibold text-slate-800">
                        ₹{Number(inspectingSale.subtotal ?? m.grandTotal).toFixed(2)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[10px] block font-bold uppercase">Tax (GST)</span>
                      <span className="font-semibold text-slate-800">
                        ₹{Number(inspectingSale.taxAmount ?? 0).toFixed(2)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[10px] block font-bold uppercase">Batch Cost</span>
                      <span className="font-semibold text-slate-800">
                        ₹{m.cost.toFixed(2)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[10px] block font-bold uppercase">Net Profit</span>
                      <span className="font-extrabold text-emerald-700 text-sm">
                        ₹{m.profit.toFixed(2)}
                      </span>
                    </div>
                  </div>
                );
              })()}

              <div className="pt-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const toDelete = inspectingSale;
                      setInspectingSale(null);
                      setSaleToDelete(toDelete);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 rounded-xl text-xs font-bold transition shadow-2xs cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                    <span>Delete Invoice</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const saleToEdit = inspectingSale;
                      setInspectingSale(null);
                      setEditingSale(saleToEdit);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-xl text-xs font-bold transition shadow-2xs cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5 text-amber-700" />
                    <span>Edit Invoice & Rates</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setInspectingSale(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl transition cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Invoice Modal */}
      {editingSale && (
        <EditInvoiceModal
          sale={editingSale}
          onClose={() => setEditingSale(null)}
          onSaved={(updated) => {
            setEditingSale(null);
          }}
        />
      )}

      {/* Confirm Delete Invoice Modal */}
      <ConfirmDeleteInvoiceModal
        sale={saleToDelete}
        isOpen={Boolean(saleToDelete)}
        onClose={() => setSaleToDelete(null)}
        onConfirm={async (saleId) => {
          await deleteSale(saleId);
          setSaleToDelete(null);
        }}
      />
    </div>
  );
};
