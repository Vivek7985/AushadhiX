import React, { useState, useMemo } from 'react';
import {
  TrendingUp,
  Package,
  PlusCircle,
  Truck,
  Users,
  Building2,
  ShoppingCart,
  Layers,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Receipt,
  Eye,
  CreditCard,
  Banknote,
  Smartphone,
  ExternalLink,
  ArrowRight,
  RotateCcw,
  Search,
  Download,
  Printer,
  Pencil,
  BarChart3,
  CalendarRange,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  FileSpreadsheet,
  Zap,
  Trash2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  Cell,
} from 'recharts';
import { usePharmacy } from '../context/PharmacyContext';
import { Sale } from '../types';
import { ReceiptModal } from './ReceiptModal';
import { EditInvoiceModal } from './EditInvoiceModal';
import { ConfirmDeleteInvoiceModal } from './ConfirmDeleteInvoiceModal';

interface InsightsViewProps {
  setActiveTab: (tab: string) => void;
  onOpenQuickSale: () => void;
  onOpenAddProduct: () => void;
  onOpenNewPO: () => void;
}

type DatePreset =
  | 'today'
  | 'yesterday'
  | '7days'
  | '30days'
  | 'this_month'
  | 'last_month'
  | 'all'
  | 'custom';

export const InsightsView: React.FC<InsightsViewProps> = ({
  setActiveTab,
  onOpenQuickSale,
  onOpenAddProduct,
  onOpenNewPO,
}) => {
  const {
    products,
    batches,
    sales,
    deleteSale,
    purchaseOrders,
    getProductTotalStock,
    settings,
  } = usePharmacy();

  const [saleToDelete, setSaleToDelete] = useState<Sale | null>(null);

  // Reference dates based on current system time
  const now = useMemo(() => new Date(), []);
  const todayStr = useMemo(
    () =>
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate()
      ).padStart(2, '0')}`,
    [now]
  );

  const yesterdayStr = useMemo(() => {
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    return `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(
      y.getDate()
    ).padStart(2, '0')}`;
  }, [now]);

  const sevenDaysAgoStr = useMemo(() => {
    const d = new Date(now);
    d.setDate(d.getDate() - 6);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  }, [now]);

  const thirtyDaysAgoStr = useMemo(() => {
    const d = new Date(now);
    d.setDate(d.getDate() - 29);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  }, [now]);

  const startOfMonthStr = useMemo(
    () => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`,
    [now]
  );

  const { startOfPrevMonthStr, endOfPrevMonthStr } = useMemo(() => {
    const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastDayPrevMonth = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
    return {
      startOfPrevMonthStr: `${prevMonthDate.getFullYear()}-${String(
        prevMonthDate.getMonth() + 1
      ).padStart(2, '0')}-01`,
      endOfPrevMonthStr: `${prevMonthDate.getFullYear()}-${String(
        prevMonthDate.getMonth() + 1
      ).padStart(2, '0')}-${String(lastDayPrevMonth).padStart(2, '0')}`,
    };
  }, [now]);

  const earliestSaleDateStr = useMemo(() => {
    if (!sales.length) return startOfMonthStr;
    const dates = sales.map((s) => s.dateTime.slice(0, 10)).filter(Boolean);
    dates.sort();
    return dates[0] || startOfMonthStr;
  }, [sales, startOfMonthStr]);

  // Primary Start & End Date State (Default: All Records so all older historical invoices are immediately visible)
  const [startDate, setStartDate] = useState<string>(() => earliestSaleDateStr);
  const [endDate, setEndDate] = useState<string>(todayStr);
  const [activePreset, setActivePreset] = useState<DatePreset>('all');

  // Interactive Calendar Navigation
  const [viewYear, setViewYear] = useState<number>(() => now.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(() => now.getMonth()); // 0-11
  const [calendarMode, setCalendarMode] = useState<'range' | 'single'>('range');
  const [rangeSelectionStep, setRangeSelectionStep] = useState<'pick_start' | 'pick_end'>(
    'pick_start'
  );

  // Modals & Auditing states
  const [viewingReceiptSale, setViewingReceiptSale] = useState<Sale | null>(null);
  const [editingSale, setEditingSale] = useState<Sale | null>(null);

  // Table filters for the selected date range
  const [invoicesSearch, setInvoicesSearch] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<'ALL' | 'UPI' | 'Cash' | 'Card'>('ALL');
  const [sortBy, setSortBy] = useState<
    'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc' | 'profit-desc'
  >('date-desc');

  // Handle Preset Selection
  const applyPreset = (preset: DatePreset) => {
    setActivePreset(preset);
    if (preset === 'today') {
      setStartDate(todayStr);
      setEndDate(todayStr);
      syncCalendarToDate(todayStr);
    } else if (preset === 'yesterday') {
      setStartDate(yesterdayStr);
      setEndDate(yesterdayStr);
      syncCalendarToDate(yesterdayStr);
    } else if (preset === '7days') {
      setStartDate(sevenDaysAgoStr);
      setEndDate(todayStr);
      syncCalendarToDate(todayStr);
    } else if (preset === '30days') {
      setStartDate(thirtyDaysAgoStr);
      setEndDate(todayStr);
      syncCalendarToDate(todayStr);
    } else if (preset === 'this_month') {
      setStartDate(startOfMonthStr);
      setEndDate(todayStr);
      syncCalendarToDate(todayStr);
    } else if (preset === 'last_month') {
      setStartDate(startOfPrevMonthStr);
      setEndDate(endOfPrevMonthStr);
      syncCalendarToDate(startOfPrevMonthStr);
    } else if (preset === 'all') {
      setStartDate(earliestSaleDateStr);
      setEndDate(todayStr);
      syncCalendarToDate(todayStr);
    }
  };

  const syncCalendarToDate = (dStr: string) => {
    try {
      const [y, m] = dStr.split('-').map(Number);
      if (y && m) {
        setViewYear(y);
        setViewMonth(m - 1);
      }
    } catch {}
  };

  // Handle Custom Input changes
  const handleStartDateChange = (val: string) => {
    if (!val) return;
    setStartDate(val);
    setActivePreset('custom');
    if (endDate && val > endDate) {
      setEndDate(val);
    }
    syncCalendarToDate(val);
  };

  const handleEndDateChange = (val: string) => {
    if (!val) return;
    setEndDate(val);
    setActivePreset('custom');
    if (startDate && val < startDate) {
      setStartDate(val);
    }
    syncCalendarToDate(val);
  };

  // Map of date string -> aggregate stats for quick calendar lookup
  const salesByDateMap = useMemo(() => {
    const map: Record<
      string,
      { totalRevenue: number; totalProfit: number; totalCost: number; count: number; sales: Sale[] }
    > = {};

    sales.forEach((s) => {
      const dStr = s.dateTime.slice(0, 10);
      if (!map[dStr]) {
        map[dStr] = { totalRevenue: 0, totalProfit: 0, totalCost: 0, count: 0, sales: [] };
      }
      const rev = Number(s.grandTotal ?? s.totalAmount ?? 0);
      const prof = Number(s.totalProfit ?? s.netProfit ?? 0);
      const cost = Number(s.totalCost ?? (rev - prof));
      map[dStr].totalRevenue += rev;
      map[dStr].totalProfit += prof;
      map[dStr].totalCost += cost;
      map[dStr].count += 1;
      map[dStr].sales.push(s);
    });

    return map;
  }, [sales]);

  // Strictly filter sales based on the selected Start & End date (inclusive)
  const filteredSales = useMemo(() => {
    return sales.filter((s) => {
      const saleDate = s.dateTime.slice(0, 10);
      return saleDate >= startDate && saleDate <= endDate;
    });
  }, [sales, startDate, endDate]);

  // Key KPI Aggregates for the Selected Date Range
  const totalSalesRevenue = useMemo(() => {
    return filteredSales.reduce(
      (acc, s) => acc + Number(s.grandTotal ?? s.totalAmount ?? 0),
      0
    );
  }, [filteredSales]);

  const totalSalesCost = useMemo(() => {
    return filteredSales.reduce((acc, s) => acc + Number(s.totalCost ?? 0), 0);
  }, [filteredSales]);

  const totalProfit = useMemo(() => {
    return filteredSales.reduce(
      (acc, s) => acc + Number(s.totalProfit ?? s.netProfit ?? 0),
      0
    );
  }, [filteredSales]);

  const profitMargin = totalSalesRevenue > 0 ? (totalProfit / totalSalesRevenue) * 100 : 0;
  const orderCount = filteredSales.length;
  const averageTicket = orderCount > 0 ? totalSalesRevenue / orderCount : 0;

  const totalItemsDispensed = useMemo(() => {
    return filteredSales.reduce((acc, s) => {
      return (
        acc +
        s.items.reduce(
          (sum, it) =>
            sum +
            Number(
              it.quantityInUnit ?? it.totalBaseQuantity ?? it.baseQuantity ?? 1
            ),
          0
        )
      );
    }, 0);
  }, [filteredSales]);

  // Period Purchases matching the exact start & end date
  const periodPurchases = useMemo(() => {
    return purchaseOrders
      .filter((po) => {
        const poDate = (po.orderDate || po.receivedDate || '').slice(0, 10);
        return poDate >= startDate && poDate <= endDate;
      })
      .reduce((sum, po) => sum + Number(po.grandTotal ?? po.totalAmount ?? 0), 0);
  }, [purchaseOrders, startDate, endDate]);

  // Total current inventory valuation (Batch available qty × cost)
  const inventoryValuation = useMemo(() => {
    return batches
      .filter((b) => b.availableBaseQuantity > 0 && b.expiryDate >= todayStr)
      .reduce(
        (sum, b) => sum + b.availableBaseQuantity * b.purchasePricePerBaseUnit,
        0
      );
  }, [batches, todayStr]);

  const lowStockProducts = useMemo(() => {
    return products.filter((p) => {
      const stock = getProductTotalStock(p.id);
      return stock > 0 && stock <= p.minStockBaseUnits;
    });
  }, [products, getProductTotalStock]);

  const outOfStockProducts = useMemo(() => {
    return products.filter((p) => getProductTotalStock(p.id) === 0);
  }, [products, getProductTotalStock]);

  // Daily Trend Chart data across the chosen Date Range
  const dailyTrendData = useMemo(() => {
    const map: Record<
      string,
      {
        date: string;
        displayDate: string;
        revenue: number;
        cost: number;
        profit: number;
        count: number;
      }
    > = {};

    filteredSales.forEach((s) => {
      const dStr = s.dateTime.slice(0, 10);
      if (!map[dStr]) {
        const [y, m, d] = dStr.split('-');
        const monthNames = [
          'Jan',
          'Feb',
          'Mar',
          'Apr',
          'May',
          'Jun',
          'Jul',
          'Aug',
          'Sep',
          'Oct',
          'Nov',
          'Dec',
        ];
        const displayDate = `${d} ${monthNames[parseInt(m, 10) - 1]}`;
        map[dStr] = {
          date: dStr,
          displayDate,
          revenue: 0,
          cost: 0,
          profit: 0,
          count: 0,
        };
      }
      const rev = Number(s.grandTotal ?? s.totalAmount ?? 0);
      const prof = Number(s.totalProfit ?? s.netProfit ?? 0);
      const cost = Number(s.totalCost ?? (rev - prof));
      map[dStr].revenue += rev;
      map[dStr].cost += cost;
      map[dStr].profit += prof;
      map[dStr].count += 1;
    });

    const list = Object.values(map).sort((a, b) => a.date.localeCompare(b.date));
    return list;
  }, [filteredSales]);

  // High & Low sales day in selected range
  const { peakDay, activeDaysCount } = useMemo(() => {
    if (!dailyTrendData.length) {
      return { peakDay: null, activeDaysCount: 0 };
    }
    const peak = [...dailyTrendData].sort((a, b) => b.revenue - a.revenue)[0];
    return { peakDay: peak, activeDaysCount: dailyTrendData.length };
  }, [dailyTrendData]);

  // Category sales breakdown for the selected range
  const categoryMap = useMemo(() => {
    const map: Record<string, number> = {};
    filteredSales.forEach((sale) => {
      sale.items.forEach((item) => {
        const prod = products.find((p) => p.id === item.productId);
        const cat = prod?.category || 'General Medicines';
        map[cat] = (map[cat] || 0) + Number(item.netAmount ?? item.totalAmount ?? 0);
      });
    });
    return Object.keys(map).map((key) => ({
      name: key,
      amount: map[key],
      percent: totalSalesRevenue > 0 ? (map[key] / totalSalesRevenue) * 100 : 0,
    }));
  }, [filteredSales, products, totalSalesRevenue]);

  // Top selling products in the selected range
  const topSellers = useMemo(() => {
    const map: Record<
      string,
      { name: string; qty: number; revenue: number; profit: number }
    > = {};
    filteredSales.forEach((sale) => {
      sale.items.forEach((item) => {
        if (!map[item.productId]) {
          map[item.productId] = {
            name: item.productName,
            qty: 0,
            revenue: 0,
            profit: 0,
          };
        }
        map[item.productId].qty += Number(
          item.totalBaseQuantity ?? item.quantityInUnit ?? 1
        );
        map[item.productId].revenue += Number(
          item.netAmount ?? item.grossAmount ?? 0
        );
        map[item.productId].profit += Number(item.profitAmount ?? 0);
      });
    });
    return Object.values(map)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);
  }, [filteredSales]);

  // Payment Breakdown in the selected range
  const paymentBreakdown = useMemo(() => {
    const breakdown: Record<string, number> = { UPI: 0, Cash: 0, Card: 0, Other: 0 };
    filteredSales.forEach((s) => {
      const pm = s.paymentMethod;
      if (pm === 'UPI' || pm === 'Cash' || pm === 'Card') {
        breakdown[pm] += Number(s.grandTotal ?? s.totalAmount ?? 0);
      } else {
        breakdown.Other += Number(s.grandTotal ?? s.totalAmount ?? 0);
      }
    });
    return breakdown;
  }, [filteredSales]);

  // Filtered & Sorted Invoices table for the selected range
  const auditedInvoicesList = useMemo(() => {
    let list = [...filteredSales];

    if (paymentFilter !== 'ALL') {
      list = list.filter((s) => s.paymentMethod === paymentFilter);
    }

    if (invoicesSearch.trim()) {
      const q = invoicesSearch.toLowerCase().trim();
      list = list.filter((s) => {
        const invMatch = (s.invoiceNumber || '').toLowerCase().includes(q);
        const custMatch = (s.customerName || '').toLowerCase().includes(q);
        const docMatch = (s.doctorName || '').toLowerCase().includes(q);
        const itemsMatch = (s.items || []).some(
          (it) =>
            it.productName.toLowerCase().includes(q) ||
            (it.brand || '').toLowerCase().includes(q)
        );
        return invMatch || custMatch || docMatch || itemsMatch;
      });
    }

    list.sort((a, b) => {
      if (sortBy === 'date-desc')
        return new Date(b.dateTime).getTime() - new Date(a.dateTime).getTime();
      if (sortBy === 'date-asc')
        return new Date(a.dateTime).getTime() - new Date(b.dateTime).getTime();
      if (sortBy === 'amount-desc')
        return (
          Number(b.grandTotal ?? b.totalAmount ?? 0) -
          Number(a.grandTotal ?? a.totalAmount ?? 0)
        );
      if (sortBy === 'amount-asc')
        return (
          Number(a.grandTotal ?? a.totalAmount ?? 0) -
          Number(b.grandTotal ?? b.totalAmount ?? 0)
        );
      if (sortBy === 'profit-desc')
        return (
          Number(b.totalProfit ?? b.netProfit ?? 0) -
          Number(a.totalProfit ?? a.netProfit ?? 0)
        );
      return 0;
    });

    return list;
  }, [filteredSales, paymentFilter, invoicesSearch, sortBy]);

  // Number of days in range
  const daysDiff = useMemo(() => {
    try {
      const d1 = new Date(startDate);
      const d2 = new Date(endDate);
      const diffTime = Math.abs(d2.getTime() - d1.getTime());
      return Math.round(diffTime / (1000 * 60 * 60 * 24)) + 1;
    } catch {
      return 1;
    }
  }, [startDate, endDate]);

  // Formatted date string for badges
  const formattedRangeSummary = useMemo(() => {
    try {
      const formatDate = (str: string) => {
        const [y, m, d] = str.split('-').map(Number);
        const dateObj = new Date(y, m - 1, d);
        return dateObj.toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        });
      };
      if (startDate === endDate) {
        return `${formatDate(startDate)} (1 Day)`;
      }
      return `${formatDate(startDate)} – ${formatDate(endDate)} (${daysDiff} Days)`;
    } catch {
      return `${startDate} to ${endDate}`;
    }
  }, [startDate, endDate, daysDiff]);

  // Calendar Calculations
  const monthName = new Date(viewYear, viewMonth, 1).toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
  });
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay(); // 0 = Sun
  const paddingDays = Array.from({ length: firstDayOfWeek });
  const monthDays = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((prev) => prev - 1);
    } else {
      setViewMonth((prev) => prev - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((prev) => prev + 1);
    } else {
      setViewMonth((prev) => prev + 1);
    }
  };

  const handleCalendarDayClick = (day: number) => {
    const clickedStr = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(
      day
    ).padStart(2, '0')}`;

    if (calendarMode === 'single') {
      setStartDate(clickedStr);
      setEndDate(clickedStr);
      setActivePreset(
        clickedStr === todayStr
          ? 'today'
          : clickedStr === yesterdayStr
          ? 'yesterday'
          : 'custom'
      );
      return;
    }

    // Range Selection mode
    if (rangeSelectionStep === 'pick_start') {
      setStartDate(clickedStr);
      setEndDate(clickedStr);
      setRangeSelectionStep('pick_end');
      setActivePreset('custom');
    } else {
      // Pick End
      if (clickedStr < startDate) {
        // Clicked an earlier day, swap or make it the new start
        setEndDate(startDate);
        setStartDate(clickedStr);
      } else {
        setEndDate(clickedStr);
      }
      setRangeSelectionStep('pick_start');
      setActivePreset('custom');
    }
  };

  // CSV Export of filtered bills
  const handleExportCSV = () => {
    const csvContent = [
      [
        'Invoice No',
        'Date Time',
        'Customer Name',
        'Doctor Name',
        'Payment Method',
        'Items Count',
        'Subtotal (INR)',
        'Tax (INR)',
        'Grand Total (INR)',
        'Batch Cost (INR)',
        'Gross Profit (INR)',
        'Profit Margin %',
      ],
      ...auditedInvoicesList.map((s) => {
        const grand = Number(s.grandTotal ?? s.totalAmount ?? 0);
        const cost = Number(s.totalCost ?? 0);
        const profit = Number(s.totalProfit ?? s.netProfit ?? grand - cost);
        const margin = grand > 0 ? (profit / grand) * 100 : 0;
        return [
          s.invoiceNumber,
          s.dateTime,
          `"${s.customerName || 'Walk-in'}"`,
          `"${s.doctorName || 'N/A'}"`,
          s.paymentMethod || 'Cash',
          s.items?.length || 0,
          Number(s.subtotal ?? grand).toFixed(2),
          Number(s.taxAmount ?? 0).toFixed(2),
          grand.toFixed(2),
          cost.toFixed(2),
          profit.toFixed(2),
          margin.toFixed(1) + '%',
        ];
      }),
    ]
      .map((row) => row.join(','))
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute(
      'download',
      `AushadhiX_Sales_Analytics_${startDate}_to_${endDate}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="w-full space-y-5 pb-16">
      {/* ========================================================================= */}
      {/* 1. TOP HEADER & INTERACTIVE START/END DATE RANGE CONTROLLER */}
      {/* ========================================================================= */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-4">
        {/* Title and Summary Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center">
                <TrendingUp className="w-4 h-4 text-emerald-700" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
                  <span>Business Insights &amp; Analytics</span>
                </h2>
                <p className="text-xs text-slate-500">
                  Select start &amp; end dates to audit sales, profitability, batch margins, and inventory performance
                </p>
              </div>
            </div>
          </div>

          {/* Active Range Badge */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold shadow-2xs">
              <CalendarRange className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>{formattedRangeSummary}</span>
            </span>

            <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold">
              <span>{orderCount} Bills</span>
              <span className="text-slate-400">•</span>
              <span className="text-emerald-700">₹{totalSalesRevenue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
            </span>
          </div>
        </div>

        {/* Start Date & End Date Inputs with Quick Presets */}
        <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3.5">
          {/* Quick Presets Buttons */}
          <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0 text-xs font-medium no-scrollbar">
            <button
              type="button"
              onClick={() => applyPreset('today')}
              className={`px-2.5 py-1.5 rounded-lg border transition whitespace-nowrap cursor-pointer ${
                activePreset === 'today'
                  ? 'bg-emerald-600 text-white border-emerald-600 font-bold shadow-xs'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => applyPreset('yesterday')}
              className={`px-2.5 py-1.5 rounded-lg border transition whitespace-nowrap cursor-pointer ${
                activePreset === 'yesterday'
                  ? 'bg-emerald-600 text-white border-emerald-600 font-bold shadow-xs'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              Yesterday
            </button>
            <button
              type="button"
              onClick={() => applyPreset('7days')}
              className={`px-2.5 py-1.5 rounded-lg border transition whitespace-nowrap cursor-pointer ${
                activePreset === '7days'
                  ? 'bg-emerald-600 text-white border-emerald-600 font-bold shadow-xs'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              Last 7 Days
            </button>
            <button
              type="button"
              onClick={() => applyPreset('30days')}
              className={`px-2.5 py-1.5 rounded-lg border transition whitespace-nowrap cursor-pointer ${
                activePreset === '30days'
                  ? 'bg-emerald-600 text-white border-emerald-600 font-bold shadow-xs'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              Last 30 Days
            </button>
            <button
              type="button"
              onClick={() => applyPreset('this_month')}
              className={`px-2.5 py-1.5 rounded-lg border transition whitespace-nowrap cursor-pointer ${
                activePreset === 'this_month'
                  ? 'bg-emerald-600 text-white border-emerald-600 font-bold shadow-xs'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              This Month
            </button>
            <button
              type="button"
              onClick={() => applyPreset('last_month')}
              className={`px-2.5 py-1.5 rounded-lg border transition whitespace-nowrap cursor-pointer ${
                activePreset === 'last_month'
                  ? 'bg-emerald-600 text-white border-emerald-600 font-bold shadow-xs'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              Last Month
            </button>
            <button
              type="button"
              onClick={() => applyPreset('all')}
              className={`px-2.5 py-1.5 rounded-lg border transition whitespace-nowrap cursor-pointer ${
                activePreset === 'all'
                  ? 'bg-emerald-600 text-white border-emerald-600 font-bold shadow-xs'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              All Time
            </button>
          </div>

          {/* Exact Start Date & End Date Inputs Box */}
          <div className="flex items-center gap-2 bg-slate-50 p-1.5 rounded-xl border border-slate-200 shadow-2xs flex-wrap sm:flex-nowrap">
            {/* Start Date */}
            <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-lg border border-slate-200 focus-within:border-emerald-500 focus-within:ring-1 focus-within:ring-emerald-500">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">From:</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => handleStartDateChange(e.target.value)}
                className="text-xs font-semibold text-slate-800 bg-transparent outline-none cursor-pointer"
                title="Select Start Date"
              />
            </div>

            <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0 hidden sm:block" />

            {/* End Date */}
            <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-lg border border-slate-200 focus-within:border-emerald-500 focus-within:ring-1 focus-within:ring-emerald-500">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">To:</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => handleEndDateChange(e.target.value)}
                className="text-xs font-semibold text-slate-800 bg-transparent outline-none cursor-pointer"
                title="Select End Date"
              />
            </div>

            {/* Reset Button */}
            <button
              type="button"
              onClick={() => applyPreset('this_month')}
              title="Reset date filter"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. OVERVIEW METRICS CARDS (BASED ON SELECTED DATE RANGE) */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3">
        {/* Total Revenue */}
        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-medium text-slate-500 truncate">Range Revenue</div>
          <div className="mt-1 text-sm sm:text-base font-bold text-slate-900 tracking-tight truncate">
            ₹{totalSalesRevenue.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-1 flex items-center gap-1 text-[10px] text-emerald-600 font-semibold">
            <span>{orderCount} customer bills</span>
          </div>
        </div>

        {/* Gross Profit */}
        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-medium text-slate-500 truncate">Gross Profit</div>
          <div className="mt-1 text-sm sm:text-base font-bold text-emerald-700 tracking-tight truncate">
            ₹{totalProfit.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-1 text-[10px] text-slate-500 font-medium">
            {profitMargin.toFixed(1)}% profit margin
          </div>
        </div>

        {/* Batch Cost */}
        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-medium text-slate-500 truncate">Total Batch Cost</div>
          <div className="mt-1 text-sm sm:text-base font-bold text-slate-800 tracking-tight truncate">
            ₹{totalSalesCost.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-1 text-[10px] text-slate-400 truncate">Actual FEFO purchase cost</div>
        </div>

        {/* Average Order Value & Units */}
        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-medium text-slate-500 truncate">Avg. Bill Value</div>
          <div className="mt-1 text-sm sm:text-base font-bold text-slate-900 tracking-tight truncate">
            ₹{averageTicket.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
          </div>
          <div className="mt-1 text-[10px] text-slate-500">{totalItemsDispensed} units sold</div>
        </div>

        {/* Period Purchases */}
        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-medium text-slate-500 truncate">Period Purchases</div>
          <div className="mt-1 text-sm sm:text-base font-bold text-slate-900 tracking-tight truncate">
            ₹{periodPurchases.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
          </div>
          <div className="mt-1 text-[10px] text-slate-400">Supplier intake in period</div>
        </div>

        {/* Active Inventory Valuation */}
        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-medium text-slate-500 truncate">Store Valuation</div>
          <div className="mt-1 text-sm sm:text-base font-bold text-slate-900 tracking-tight truncate">
            ₹{inventoryValuation.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
          </div>
          <div className="mt-1 text-[10px] text-slate-400">Unexpired stock cost</div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 3. RECHARTS: DAILY SALES & PROFIT TREND CHART FOR SELECTED DATES */}
      {/* ========================================================================= */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-1.5">
              <BarChart3 className="w-4 h-4 text-emerald-600" />
              <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                Daily Sales &amp; Profit Breakdown
              </h3>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Visual progression across the selected period ({formattedRangeSummary})
            </p>
          </div>

          <div className="flex items-center gap-4 text-xs font-semibold">
            <span className="flex items-center gap-1.5 text-slate-700">
              <span className="w-3 h-3 rounded-xs bg-emerald-600"></span>
              <span>Sales Revenue</span>
            </span>
            <span className="flex items-center gap-1.5 text-slate-700">
              <span className="w-3 h-3 rounded-xs bg-teal-500"></span>
              <span>Gross Profit</span>
            </span>
            <span className="flex items-center gap-1.5 text-slate-700">
              <span className="w-3 h-3 rounded-xs bg-slate-300"></span>
              <span>Batch Cost</span>
            </span>
          </div>
        </div>

        {dailyTrendData.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <CalendarIcon className="w-5 h-5" />
            </div>
            <p className="text-xs font-bold text-slate-700">No Sales in Selected Date Range</p>
            <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
              There were no customer bills recorded between {startDate} and {endDate}.
              Select a broader date range or click below to view all-time sales.
            </p>
            <button
              type="button"
              onClick={() => applyPreset('all')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition cursor-pointer"
            >
              <span>View All-Time Sales</span>
            </button>
          </div>
        ) : (
          <div>
            <div className="h-64 sm:h-72 w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyTrendData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis
                    dataKey="displayDate"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickLine={false}
                    axisLine={{ stroke: '#e2e8f0' }}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickLine={false}
                    axisLine={{ stroke: '#e2e8f0' }}
                    tickFormatter={(val) => `₹${val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val}`}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload;
                        return (
                          <div className="bg-slate-900 text-white p-2.5 rounded-xl text-xs shadow-lg space-y-1">
                            <div className="font-bold text-slate-200 pb-1 border-b border-slate-700">
                              {data.date} • {data.count} {data.count === 1 ? 'bill' : 'bills'}
                            </div>
                            <div className="text-emerald-400 flex justify-between gap-3">
                              <span>Revenue:</span>
                              <span className="font-bold">₹{data.revenue.toFixed(2)}</span>
                            </div>
                            <div className="text-teal-300 flex justify-between gap-3">
                              <span>Profit:</span>
                              <span className="font-bold">₹{data.profit.toFixed(2)}</span>
                            </div>
                            <div className="text-slate-400 flex justify-between gap-3">
                              <span>Batch Cost:</span>
                              <span className="font-bold">₹{data.cost.toFixed(2)}</span>
                            </div>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Bar dataKey="revenue" fill="#059669" radius={[4, 4, 0, 0]} name="Revenue" />
                  <Bar dataKey="profit" fill="#14b8a6" radius={[4, 4, 0, 0]} name="Gross Profit" />
                  <Bar dataKey="cost" fill="#cbd5e1" radius={[4, 4, 0, 0]} name="Batch Cost" />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Quick stats footer for chart */}
            <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 flex-wrap gap-2">
              <div className="flex items-center gap-3">
                {peakDay && (
                  <span>
                    Highest Day: <strong className="text-slate-800">{peakDay.displayDate}</strong> (₹{peakDay.revenue.toFixed(0)})
                  </span>
                )}
                <span>•</span>
                <span>Active Selling Days: <strong className="text-slate-800">{activeDaysCount} days</strong></span>
              </div>
              <div className="text-emerald-700 font-semibold">
                Daily Avg: ₹{(totalSalesRevenue / (activeDaysCount || 1)).toFixed(0)}/day
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* 4. INTERACTIVE CALENDAR & RANGE PICKER VIEW */}
      {/* ========================================================================= */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        {/* Calendar Header with Mode Switch */}
        <div className="p-3 sm:p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/60">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
              <CalendarIcon className="w-4 h-4 text-emerald-600" />
              <span>Interactive Calendar &amp; Daily Ledger</span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Click days to define custom start &amp; end dates, or inspect individual daily transactions
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Calendar Mode Selector */}
            <div className="flex items-center gap-0.5 bg-slate-200/80 p-0.5 rounded-lg text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setCalendarMode('range');
                  setRangeSelectionStep('pick_start');
                }}
                className={`px-2 py-1 rounded-md transition cursor-pointer ${
                  calendarMode === 'range'
                    ? 'bg-white text-emerald-800 shadow-2xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Date Range Mode
              </button>
              <button
                type="button"
                onClick={() => setCalendarMode('single')}
                className={`px-2 py-1 rounded-md transition cursor-pointer ${
                  calendarMode === 'single'
                    ? 'bg-white text-emerald-800 shadow-2xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Single Day View
              </button>
            </div>

            {/* Month Navigation */}
            <div className="flex items-center gap-0.5 bg-white p-0.5 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={handlePrevMonth}
                title="Previous Month"
                className="w-7 h-7 rounded flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs font-bold text-slate-800 px-2 min-w-[100px] text-center select-none">
                {monthName}
              </span>
              <button
                type="button"
                onClick={handleNextMonth}
                title="Next Month"
                className="w-7 h-7 rounded flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Calendar Grid & Range Status */}
        <div className="p-3 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Calendar Days Matrix (Col 7) */}
          <div className="lg:col-span-7 flex flex-col justify-between">
            <div>
              {/* Day names */}
              <div className="grid grid-cols-7 gap-1 text-center mb-1.5">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => (
                  <div
                    key={d}
                    className={`text-[11px] font-bold py-1 ${
                      i === 0 ? 'text-rose-500' : 'text-slate-500'
                    }`}
                  >
                    {d}
                  </div>
                ))}
              </div>

              {/* Day cells */}
              <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                {paddingDays.map((_, idx) => (
                  <div
                    key={`pad-${idx}`}
                    className="h-10 sm:h-12 rounded-lg bg-slate-50/40 border border-transparent opacity-30"
                  />
                ))}

                {monthDays.map((day) => {
                  const dayStr = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(
                    day
                  ).padStart(2, '0')}`;
                  const isStart = dayStr === startDate;
                  const isEnd = dayStr === endDate;
                  const isInRange = dayStr >= startDate && dayStr <= endDate;
                  const isToday = dayStr === todayStr;
                  const dayData = salesByDateMap[dayStr];
                  const hasSales = dayData && dayData.count > 0;

                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => handleCalendarDayClick(day)}
                      className={`h-10 sm:h-12 p-1 rounded-xl border text-center transition flex flex-col items-center justify-center cursor-pointer relative group ${
                        isStart && isEnd
                          ? 'border-emerald-600 bg-emerald-600 text-white font-bold shadow-xs'
                          : isStart
                          ? 'border-emerald-700 bg-emerald-700 text-white font-bold rounded-r-none shadow-xs'
                          : isEnd
                          ? 'border-emerald-700 bg-emerald-700 text-white font-bold rounded-l-none shadow-xs'
                          : isInRange
                          ? 'border-emerald-200 bg-emerald-50/90 text-emerald-900 font-bold rounded-none'
                          : isToday
                          ? 'border-emerald-400 bg-emerald-50/40 text-emerald-800 font-bold'
                          : 'border-slate-100 bg-slate-50/50 hover:bg-white hover:border-slate-300 text-slate-700 font-medium'
                      }`}
                      title={`${day} ${monthName} • ${
                        hasSales ? `${dayData.count} bills • ₹${dayData.totalRevenue}` : 'No sales'
                      }`}
                    >
                      <span className="text-xs sm:text-sm leading-none">{day}</span>
                      {hasSales && (
                        <span
                          className={`mt-1 text-[9px] font-bold px-1 rounded-sm leading-tight truncate max-w-full ${
                            isStart || isEnd
                              ? 'bg-emerald-800 text-emerald-100'
                              : isInRange
                              ? 'bg-emerald-200/80 text-emerald-900'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          ₹{(dayData.totalRevenue || 0).toFixed(0)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Calendar Legend */}
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 flex-wrap gap-2">
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-700"></span>
                  <span>Start / End Date</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-100 border border-emerald-300"></span>
                  <span>In Selected Range</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm border border-emerald-400 bg-emerald-50"></span>
                  <span>Today</span>
                </span>
              </div>
              <span className="text-[10px] text-slate-400">
                {calendarMode === 'range'
                  ? rangeSelectionStep === 'pick_start'
                    ? 'Click any day to set Start Date'
                    : 'Click any day to set End Date'
                  : 'Click any day to view that single day'}
              </span>
            </div>
          </div>

          {/* Right Column: Selected Range Performance Snapshot */}
          <div className="lg:col-span-5 bg-slate-50/70 rounded-xl border border-slate-200 p-3 sm:p-4 flex flex-col justify-between space-y-3">
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                <div>
                  <h4 className="text-xs font-bold text-slate-900">Period Audit Summary</h4>
                  <p className="text-[10px] text-slate-500">{formattedRangeSummary}</p>
                </div>
                <span className="text-[10px] font-bold text-slate-700 bg-white border border-slate-200 px-2 py-0.5 rounded-md">
                  {orderCount} Bills
                </span>
              </div>

              {/* Key numbers for this exact period */}
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-2xs">
                  <span className="text-[10px] text-slate-500 font-medium">Period Revenue</span>
                  <div className="text-xs sm:text-sm font-bold text-slate-900 mt-0.5">
                    ₹{totalSalesRevenue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                </div>

                <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-2xs">
                  <span className="text-[10px] text-slate-500 font-medium">Gross Profit</span>
                  <div className="text-xs sm:text-sm font-bold text-emerald-700 mt-0.5">
                    ₹{totalProfit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                </div>
              </div>

              {/* Recent Bills preview inside the selected date range */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-bold text-slate-800">
                    Bills in this Period ({filteredSales.length})
                  </span>
                </div>

                {filteredSales.length === 0 ? (
                  <div className="p-6 rounded-xl border border-dashed border-slate-300 bg-white text-center space-y-2">
                    <Receipt className="w-5 h-5 text-slate-300 mx-auto" />
                    <p className="text-xs font-semibold text-slate-700">No Sales in Selected Dates</p>
                    <p className="text-[11px] text-slate-400">Zero bills between {startDate} and {endDate}.</p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                    {filteredSales.slice(0, 6).map((sale) => {
                      const saleDate = sale.dateTime.slice(0, 10);
                      const saleTime = sale.dateTime.slice(11, 16);
                      return (
                        <div
                          key={sale.id}
                          className="p-2 bg-white rounded-lg border border-slate-200 shadow-2xs hover:border-emerald-300 transition space-y-1 text-xs"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-900">{sale.invoiceNumber}</span>
                            <span className="font-bold text-slate-900">
                              ₹{Number(sale.grandTotal ?? sale.totalAmount ?? 0).toFixed(2)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span>{sale.customerName || 'Walk-in Customer'}</span>
                            <span className="text-[10px] text-slate-400">{saleDate} {saleTime}</span>
                          </div>
                          <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[10px]">
                            <span className="text-emerald-700 font-semibold">
                              +₹{Number(sale.totalProfit ?? sale.netProfit ?? 0).toFixed(2)} Profit
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setViewingReceiptSale(sale)}
                                className="text-emerald-700 hover:underline font-semibold cursor-pointer"
                              >
                                View Receipt
                              </button>
                              <button
                                type="button"
                                onClick={() => setSaleToDelete(sale)}
                                className="text-rose-600 hover:underline font-semibold cursor-pointer"
                                title="Delete this invoice"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Quick Actions */}
            <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={handleExportCSV}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 hover:text-emerald-700 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-emerald-600" />
                <span>Export Period CSV</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('reports')}
                className="text-[11px] font-semibold text-emerald-700 hover:underline flex items-center gap-0.5 cursor-pointer"
              >
                <span>Sales Reports</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 5. ITEMIZED INVOICES TABLE FOR THE SELECTED DATE RANGE */}
      {/* ========================================================================= */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {/* Table Top Toolbar */}
        <div className="p-3.5 sm:p-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50/50">
          <div>
            <div className="flex items-center gap-2">
              <Receipt className="w-4 h-4 text-emerald-600" />
              <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                Itemized Sales &amp; Bills Audit ({auditedInvoicesList.length})
              </h3>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Every customer invoice recorded between {startDate} and {endDate}
            </p>
          </div>

          {/* Search, Payment Filter & Sort Controls */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Search Input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                placeholder="Search invoice, patient, drug..."
                value={invoicesSearch}
                onChange={(e) => setInvoicesSearch(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 w-48 sm:w-60"
              />
            </div>

            {/* Payment Filter */}
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value as any)}
              className="text-xs font-semibold bg-white border border-slate-200 text-slate-700 px-2.5 py-1.5 rounded-xl cursor-pointer outline-none focus:border-emerald-500"
            >
              <option value="ALL">All Payments</option>
              <option value="UPI">UPI</option>
              <option value="Cash">Cash</option>
              <option value="Card">Card</option>
            </select>

            {/* Sort */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="text-xs font-semibold bg-white border border-slate-200 text-slate-700 px-2.5 py-1.5 rounded-xl cursor-pointer outline-none focus:border-emerald-500"
            >
              <option value="date-desc">Newest First</option>
              <option value="date-asc">Oldest First</option>
              <option value="amount-desc">Highest Amount</option>
              <option value="amount-asc">Lowest Amount</option>
              <option value="profit-desc">Highest Profit</option>
            </select>

            {/* Export CSV button */}
            <button
              type="button"
              onClick={handleExportCSV}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition cursor-pointer"
              title="Download CSV report"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Invoices Table */}
        {auditedInvoicesList.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <Receipt className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-xs font-bold text-slate-700">No Invoices Match Current Filter</p>
            <p className="text-[11px] text-slate-400">
              Try clearing your search query or selecting a different date range.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase font-bold text-[10px] tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Invoice #</th>
                  <th className="py-2.5 px-3">Date &amp; Time</th>
                  <th className="py-2.5 px-3">Customer / Patient</th>
                  <th className="py-2.5 px-3">Dispensed Items</th>
                  <th className="py-2.5 px-3">Payment</th>
                  <th className="py-2.5 px-3 text-right">Grand Total</th>
                  <th className="py-2.5 px-3 text-right">Batch Cost</th>
                  <th className="py-2.5 px-3 text-right">Gross Profit</th>
                  <th className="py-2.5 px-3 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditedInvoicesList.map((sale) => {
                  const sGrand = Number(sale.grandTotal ?? sale.totalAmount ?? 0);
                  const sCost = Number(sale.totalCost ?? 0);
                  const sProfit = Number(sale.totalProfit ?? sale.netProfit ?? sGrand - sCost);
                  const sMargin = sGrand > 0 ? (sProfit / sGrand) * 100 : 0;
                  const saleDateStr = sale.dateTime.slice(0, 10);
                  const saleTimeStr = sale.dateTime.slice(11, 16) || '';

                  return (
                    <tr key={sale.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-2.5 px-3 font-bold text-slate-900">
                        {sale.invoiceNumber}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                        <span className="font-medium text-slate-800">{saleDateStr}</span>
                        {saleTimeStr && (
                          <span className="text-[10px] text-slate-400 block font-mono">
                            {saleTimeStr}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-800">
                          {sale.customerName || 'Walk-in Customer'}
                        </div>
                        {sale.doctorName && (
                          <div className="text-[10px] text-slate-400">Dr. {sale.doctorName}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 max-w-xs">
                        <div className="truncate text-slate-600" title={sale.items.map((it) => it.productName).join(', ')}>
                          {sale.items.map((it) => `${it.productName} (${it.quantityInUnit || 1})`).join(', ')}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {sale.items.length} {sale.items.length === 1 ? 'medicine' : 'medicines'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            sale.paymentMethod === 'UPI'
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : sale.paymentMethod === 'Card'
                              ? 'bg-purple-50 text-purple-700 border border-purple-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {sale.paymentMethod || 'Cash'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-slate-900 whitespace-nowrap">
                        ₹{sGrand.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-500 whitespace-nowrap">
                        ₹{sCost.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="font-bold text-emerald-700">+₹{sProfit.toFixed(2)}</div>
                        <div className="text-[10px] text-emerald-600 font-medium">{sMargin.toFixed(1)}%</div>
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setViewingReceiptSale(sale)}
                            className="p-1 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-emerald-700 transition cursor-pointer"
                            title="View Full Itemized Receipt"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingSale(sale)}
                            className="p-1 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-blue-700 transition cursor-pointer"
                            title="Edit Invoice"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setSaleToDelete(sale)}
                            className="p-1 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-700 transition cursor-pointer"
                            title="Delete this invoice & restore stock"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* 6. CATEGORY BREAKDOWN & TOP SELLING MEDICINES */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Sales by Category */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div>
              <h3 className="text-xs font-bold text-slate-900">Sales by Category</h3>
              <p className="text-[11px] text-slate-500">Department split for selected range</p>
            </div>
            <Layers className="w-4 h-4 text-slate-400" />
          </div>

          <div className="space-y-3">
            {categoryMap.length === 0 ? (
              <div className="py-6 text-center text-slate-400 text-xs">
                No category sales in selected date range.
              </div>
            ) : (
              categoryMap.map((cat, i) => {
                const colors = ['bg-emerald-500', 'bg-blue-500', 'bg-purple-500', 'bg-amber-500', 'bg-teal-500'];
                const color = colors[i % colors.length];

                return (
                  <div key={cat.name} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-800">{cat.name}</span>
                      <span className="font-bold text-slate-900">
                        ₹{(cat.amount || 0).toFixed(0)} ({(cat.percent || 0).toFixed(0)}%)
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${cat.percent}%` }}
                        className={`h-full ${color} rounded-full`}
                      ></div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Highest Selling Medicines */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div>
              <h3 className="text-xs font-bold text-slate-900">Top Selling Medicines</h3>
              <p className="text-[11px] text-slate-500">Ranked by revenue dispensed</p>
            </div>
            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
              Period Top
            </span>
          </div>

          <div className="divide-y divide-slate-100 text-xs">
            {topSellers.length === 0 ? (
              <div className="py-6 text-center text-slate-400">No products sold in this period.</div>
            ) : (
              topSellers.map((item, index) => (
                <div key={index} className="py-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center text-[10px]">
                      #{index + 1}
                    </div>
                    <div>
                      <div className="font-semibold text-slate-800 truncate max-w-[140px] sm:max-w-[180px]">
                        {item.name}
                      </div>
                      <div className="text-[10px] text-slate-400">{item.qty} units dispensed</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-slate-900">₹{item.revenue.toFixed(0)}</div>
                    <div className="text-[10px] text-emerald-700 font-semibold">+₹{item.profit.toFixed(0)} profit</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Payment Methods Breakdown */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div>
              <h3 className="text-xs font-bold text-slate-900">Payment Modes</h3>
              <p className="text-[11px] text-slate-500">Cash vs UPI vs Card in selected range</p>
            </div>
            <CreditCard className="w-4 h-4 text-slate-400" />
          </div>

          <div className="grid grid-cols-3 gap-2 text-center text-xs pt-1">
            <div className="p-2.5 rounded-xl bg-blue-50/50 border border-blue-100">
              <div className="text-[10px] text-blue-700 font-bold uppercase">UPI</div>
              <div className="font-bold text-slate-900 mt-1">₹{(paymentBreakdown.UPI || 0).toFixed(0)}</div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                {totalSalesRevenue > 0 ? ((paymentBreakdown.UPI / totalSalesRevenue) * 100).toFixed(0) : 0}%
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50/50 border border-amber-100">
              <div className="text-[10px] text-amber-700 font-bold uppercase">Cash</div>
              <div className="font-bold text-slate-900 mt-1">₹{(paymentBreakdown.Cash || 0).toFixed(0)}</div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                {totalSalesRevenue > 0 ? ((paymentBreakdown.Cash / totalSalesRevenue) * 100).toFixed(0) : 0}%
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-purple-50/50 border border-purple-100">
              <div className="text-[10px] text-purple-700 font-bold uppercase">Card</div>
              <div className="font-bold text-slate-900 mt-1">₹{(paymentBreakdown.Card || 0).toFixed(0)}</div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                {totalSalesRevenue > 0 ? ((paymentBreakdown.Card / totalSalesRevenue) * 100).toFixed(0) : 0}%
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
            <span>Total Bills in Range:</span>
            <span className="font-bold text-slate-800">{orderCount} Bills</span>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 7. QUICK ACTION BUTTONS */}
      {/* ========================================================================= */}
      <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-2xs">
        <div className="text-xs font-bold text-slate-800 mb-2.5">Pharmacy Shortcuts</div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 text-xs">
          <button
            onClick={() => setActiveTab('pos')}
            className="flex items-center gap-2 p-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition cursor-pointer shadow-xs"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>New POS Sale</span>
          </button>

          <button
            onClick={onOpenAddProduct}
            className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 font-semibold transition cursor-pointer"
          >
            <PlusCircle className="w-4 h-4 text-emerald-600" />
            <span>Add Medicine</span>
          </button>

          <button
            onClick={onOpenNewPO}
            className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 font-semibold transition cursor-pointer"
          >
            <Truck className="w-4 h-4 text-blue-600" />
            <span>Purchase Order</span>
          </button>

          <button
            onClick={() => setActiveTab('purchases')}
            className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 font-semibold transition cursor-pointer"
          >
            <Package className="w-4 h-4 text-purple-600" />
            <span>Receive Goods</span>
          </button>

          <button
            onClick={() => setActiveTab('suppliers')}
            className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 font-semibold transition cursor-pointer"
          >
            <Building2 className="w-4 h-4 text-slate-600" />
            <span>Suppliers</span>
          </button>

          <button
            onClick={() => setActiveTab('customers')}
            className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 font-semibold transition cursor-pointer"
          >
            <Users className="w-4 h-4 text-slate-600" />
            <span>Customers</span>
          </button>
        </div>
      </div>

      {/* Itemized Receipt Modal */}
      {viewingReceiptSale && (
        <ReceiptModal
          sale={viewingReceiptSale}
          onClose={() => setViewingReceiptSale(null)}
        />
      )}

      {/* Edit Invoice Modal */}
      {editingSale && (
        <EditInvoiceModal
          sale={editingSale}
          onClose={() => setEditingSale(null)}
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
