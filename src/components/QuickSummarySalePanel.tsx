import React, { useState, useMemo } from 'react';
import {
  Zap,
  BookOpen,
  Banknote,
  Smartphone,
  CreditCard,
  Clock,
  CheckCircle2,
  Printer,
  Calendar,
  TrendingUp,
  Calculator,
  Receipt,
  AlertTriangle,
} from 'lucide-react';
import { usePharmacy } from '../context/PharmacyContext';
import { Sale } from '../types';

interface QuickSummarySalePanelProps {
  defaultDate: string;
  onSaleCreated: (sale: Sale) => void;
  onInspectReceipt: (sale: Sale) => void;
}

const PRESET_LABELS = [
  { label: 'Quick Counter Sale', icon: Zap, hint: 'Fast single counter bill without selecting medicines' },
  { label: 'Day-End Notebook Summary', icon: BookOpen, hint: 'Combine all handwritten notebook bills into one entry' },
  { label: 'Cash Register Summary', icon: Banknote, hint: 'Total cash counter collection & profit' },
  { label: 'UPI Collection Summary', icon: Smartphone, hint: 'Total UPI / QR counter sales & profit' },
];

const QUICK_MARGINS = [15, 20, 25, 30];

export const QuickSummarySalePanel: React.FC<QuickSummarySalePanelProps> = ({
  defaultDate,
  onSaleCreated,
  onInspectReceipt,
}) => {
  const { sales, processQuickSummarySale } = usePharmacy();

  const todayStr = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, []);

  const [entryLabel, setEntryLabel] = useState('Quick Counter Sale');
  const [saleDate, setSaleDate] = useState(defaultDate || todayStr);
  const [sellingInput, setSellingInput] = useState('');
  const [calcMode, setCalcMode] = useState<'profit' | 'cost'>('profit');
  const [profitInput, setProfitInput] = useState('');
  const [costInput, setCostInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<Sale['paymentMethod']>('Cash');
  const [billCountInput, setBillCountInput] = useState('1');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [lastCreated, setLastCreated] = useState<Sale | null>(null);

  const sellingAmount = Math.max(0, Number(sellingInput) || 0);

  const computed = useMemo(() => {
    if (sellingAmount <= 0) {
      return { selling: 0, cost: 0, profit: 0, marginPct: 0 };
    }
    if (calcMode === 'profit') {
      const profit = Number(profitInput) || 0;
      const cost = Math.max(0, Number((sellingAmount - profit).toFixed(2)));
      const marginPct = Number(((profit / sellingAmount) * 100).toFixed(1));
      return { selling: sellingAmount, cost, profit: Number(profit.toFixed(2)), marginPct };
    } else {
      const cost = Math.max(0, Number(costInput) || 0);
      const profit = Number((sellingAmount - cost).toFixed(2));
      const marginPct = Number(((profit / sellingAmount) * 100).toFixed(1));
      return { selling: sellingAmount, cost: Number(cost.toFixed(2)), profit, marginPct };
    }
  }, [sellingAmount, calcMode, profitInput, costInput]);

  const applyMarginPercent = (pct: number) => {
    if (sellingAmount <= 0) {
      setError('Enter the Total Selling Value first to apply a margin percentage.');
      return;
    }
    setError(null);
    const p = Number(((sellingAmount * pct) / 100).toFixed(2));
    const c = Number((sellingAmount - p).toFixed(2));
    setProfitInput(String(p));
    setCostInput(String(c));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (sellingAmount <= 0) {
      setError('Please enter a valid Selling Amount greater than ₹0.');
      return;
    }

    if (calcMode === 'profit' && profitInput.trim() === '') {
      setError('Please enter the Gross Profit amount (or switch to Purchase Cost / tap a margin %).');
      return;
    }

    if (calcMode === 'cost' && costInput.trim() === '') {
      setError('Please enter the Purchase Cost amount (or switch to Gross Profit).');
      return;
    }

    if (computed.profit > sellingAmount) {
      setError('Gross profit cannot be greater than the Selling Amount.');
      return;
    }

    try {
      const created = processQuickSummarySale({
        label: entryLabel.trim() || 'Quick Counter Sale',
        dateTime: saleDate || todayStr,
        sellingAmount: computed.selling,
        profitAmount: computed.profit,
        costAmount: computed.cost,
        paymentMethod,
        billCount: Math.max(1, parseInt(billCountInput, 10) || 1),
        notes: notes.trim(),
      });

      setLastCreated(created);
      onSaleCreated(created);

      // Clear numeric inputs for rapid next entry
      setSellingInput('');
      setProfitInput('');
      setCostInput('');
      setBillCountInput('1');
      setNotes('');
    } catch (err: any) {
      setError(err?.message || 'Failed to save quick entry.');
    }
  };

  // Recent quick summary entries
  const recentQuickEntries = useMemo(() => {
    return (sales || [])
      .filter((s) => {
        const noteStr = String(s.notes || '');
        return (
          noteStr.includes('[QUICK_ENTRY]') ||
          (!Array.isArray(s.items) || s.items.length === 0)
        );
      })
      .slice(0, 8);
  }, [sales]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
      {/* LEFT 7 COLUMNS: Quick Value & Profit Entry Form */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center">
                <Calculator className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  Quick Value & Profit Entry (No Product Selection)
                </h2>
                <p className="text-[11px] text-slate-500">
                  Record a fast sale or combine an entire day's notebook bills in one entry — inventory stock stays untouched
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Preset Quick Labels */}
        <div className="space-y-1.5">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            Quick Entry Type
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {PRESET_LABELS.map((preset) => {
              const Icon = preset.icon;
              const active = entryLabel === preset.label;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setEntryLabel(preset.label);
                    if (preset.label.includes('UPI')) setPaymentMethod('UPI');
                    else if (preset.label.includes('Cash')) setPaymentMethod('Cash');
                  }}
                  title={preset.hint}
                  className={`p-2 rounded-xl border text-left transition cursor-pointer flex items-center gap-2 ${
                    active
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-900 shadow-2xs'
                      : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-emerald-600' : 'text-slate-400'}`} />
                  <span className="text-[11px] font-bold leading-tight">{preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Success Alert */}
        {lastCreated && (
          <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <div>
                <span className="font-bold">Saved {lastCreated.invoiceNumber}!</span>{' '}
                <span>
                  Sales ₹{Number(lastCreated.grandTotal || 0).toFixed(2)} · Profit ₹{Number(lastCreated.totalProfit || 0).toFixed(2)} ({Number(lastCreated.profitMarginPercent || 0).toFixed(1)}%)
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onInspectReceipt(lastCreated)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg font-bold text-[11px] transition cursor-pointer shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Receipt</span>
            </button>
          </div>
        )}

        {/* Selling Value + Profit / Cost Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* Selling Value */}
          <div className="space-y-1.5">
            <label htmlFor="quick-selling-input" className="block text-xs font-bold text-slate-700">
              Total Selling Value (₹) *
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-base">
                ₹
              </span>
              <input
                id="quick-selling-input"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                placeholder="e.g. 2450.00"
                value={sellingInput}
                onChange={(e) => {
                  setSellingInput(e.target.value);
                  setError(null);
                }}
                className="w-full pl-8 pr-3.5 py-3 bg-slate-50 focus:bg-white border border-slate-300 rounded-xl text-base font-extrabold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 transition"
                required
              />
            </div>
          </div>

          {/* Profit OR Cost Toggle Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="quick-profit-or-cost-input"
                className="block text-xs font-bold text-slate-700"
              >
                {calcMode === 'profit' ? 'Gross Profit (₹) *' : 'Purchase Cost (₹) *'}
              </label>
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => {
                    if (calcMode === 'cost' && sellingAmount > 0 && costInput !== '') {
                      setProfitInput(String(Number((sellingAmount - (Number(costInput) || 0)).toFixed(2))));
                    }
                    setCalcMode('profit');
                  }}
                  className={`px-2 py-0.5 rounded-md transition cursor-pointer ${
                    calcMode === 'profit' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-500'
                  }`}
                >
                  By Profit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (calcMode === 'profit' && sellingAmount > 0 && profitInput !== '') {
                      setCostInput(String(Math.max(0, Number((sellingAmount - (Number(profitInput) || 0)).toFixed(2)))));
                    }
                    setCalcMode('cost');
                  }}
                  className={`px-2 py-0.5 rounded-md transition cursor-pointer ${
                    calcMode === 'cost' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                  }`}
                >
                  By Cost
                </button>
              </div>
            </div>

            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-base">
                ₹
              </span>
              <input
                id="quick-profit-or-cost-input"
                type="number"
                inputMode="decimal"
                step="0.01"
                placeholder={calcMode === 'profit' ? 'e.g. 610.00' : 'e.g. 1840.00'}
                value={calcMode === 'profit' ? profitInput : costInput}
                onChange={(e) => {
                  if (calcMode === 'profit') setProfitInput(e.target.value);
                  else setCostInput(e.target.value);
                  setError(null);
                }}
                className="w-full pl-8 pr-3.5 py-3 bg-slate-50 focus:bg-white border border-slate-300 rounded-xl text-base font-extrabold text-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 transition"
                required
              />
            </div>

            {/* Quick Margin Chips */}
            <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
              <span className="text-[10px] text-slate-400 font-semibold">Quick margin:</span>
              {QUICK_MARGINS.map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => applyMarginPercent(pct)}
                  className="px-2 py-0.5 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold transition cursor-pointer"
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Label, Date, Bills Combined */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-6 space-y-1">
            <label htmlFor="quick-entry-label" className="block text-xs font-semibold text-slate-700">
              Entry Name / Customer
            </label>
            <input
              id="quick-entry-label"
              type="text"
              value={entryLabel}
              onChange={(e) => setEntryLabel(e.target.value)}
              placeholder="e.g. Day-End Notebook Summary or Walk-in"
              className="w-full px-3 py-2 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
            />
          </div>

          <div className="sm:col-span-4 space-y-1">
            <label htmlFor="quick-entry-date" className="block text-xs font-semibold text-slate-700">
              Invoice Date
            </label>
            <div className="relative">
              <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="quick-entry-date"
                type="date"
                value={saleDate}
                max={todayStr}
                onChange={(e) => setSaleDate(e.target.value || todayStr)}
                className="w-full pl-8 pr-2.5 py-2 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="sm:col-span-2 space-y-1">
            <label htmlFor="quick-bill-count" className="block text-xs font-semibold text-slate-700">
              Bills #
            </label>
            <input
              id="quick-bill-count"
              type="number"
              min="1"
              value={billCountInput}
              onChange={(e) => setBillCountInput(e.target.value)}
              title="How many notebook bills are combined in this entry"
              className="w-full px-3 py-2 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-900 text-center focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
            />
          </div>
        </div>

        {/* Payment Method */}
        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-slate-700">Payment Mode</span>
          <div className="grid grid-cols-4 gap-2">
            {(['Cash', 'UPI', 'Card', 'Credit'] as Sale['paymentMethod'][]).map((method) => {
              const active = paymentMethod === method;
              return (
                <button
                  key={method}
                  type="button"
                  onClick={() => setPaymentMethod(method)}
                  className={`py-2 px-2 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  {method === 'Cash' && <Banknote className="w-3.5 h-3.5" />}
                  {method === 'UPI' && <Smartphone className="w-3.5 h-3.5" />}
                  {method === 'Card' && <CreditCard className="w-3.5 h-3.5" />}
                  {method === 'Credit' && <Clock className="w-3.5 h-3.5" />}
                  <span>{method}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Notes */}
        <div className="space-y-1">
          <label htmlFor="quick-entry-notes" className="block text-xs font-semibold text-slate-700">
            Note / Notebook Reference (Optional)
          </label>
          <input
            id="quick-entry-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Notebook page 14 — Morning + Evening counter sales"
            className="w-full px-3 py-2 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
          />
        </div>

        {/* Live Calculation Summary & Submit */}
        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div>
            <span className="text-[10px] font-bold uppercase text-slate-400 block">Selling Total</span>
            <span className="text-sm font-extrabold text-slate-900">₹{computed.selling.toFixed(2)}</span>
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase text-slate-400 block">Derived Cost</span>
            <span className="text-sm font-bold text-slate-700">₹{computed.cost.toFixed(2)}</span>
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase text-slate-400 block">Gross Profit</span>
            <span className="text-sm font-extrabold text-emerald-700">₹{computed.profit.toFixed(2)}</span>
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase text-slate-400 block">Margin %</span>
            <span className="text-sm font-extrabold text-emerald-800">{computed.marginPct.toFixed(1)}%</span>
          </div>
        </div>

        <button
          id="quick-summary-save-btn"
          type="submit"
          className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-bold shadow-sm transition active:scale-[0.99] cursor-pointer flex items-center justify-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>Save Quick Sale Entry (₹{computed.selling.toFixed(2)})</span>
        </button>
      </form>

      {/* RIGHT 5 COLUMNS: Recent Quick Summary Entries */}
      <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-600" />
            <h3 className="text-sm font-bold text-slate-900">Recent Quick / Summary Entries</h3>
          </div>
          <span className="text-[11px] font-semibold text-slate-400">{recentQuickEntries.length} shown</span>
        </div>

        {recentQuickEntries.length === 0 ? (
          <div className="py-10 text-center space-y-1.5 text-xs text-slate-400">
            <Receipt className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="font-semibold text-slate-600">No quick summary entries yet</p>
            <p className="max-w-xs mx-auto">
              Use this mode whenever you want to log a bill by total selling value & profit without selecting individual medicines.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentQuickEntries.map((s) => {
              const rev = Number(s.grandTotal ?? s.totalAmount ?? 0) || 0;
              const prof = Number(s.totalProfit ?? s.netProfit ?? 0) || 0;
              const margin = rev > 0 ? (prof / rev) * 100 : 0;
              return (
                <div
                  key={s.id}
                  onClick={() => onInspectReceipt(s)}
                  className="py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50 px-2 -mx-2 rounded-xl transition cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs font-bold text-slate-900">
                        {s.invoiceNumber}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold">
                        {s.paymentMethod}
                      </span>
                    </div>
                    <div className="text-xs font-medium text-slate-700 truncate">
                      {s.customerName || 'Quick Counter Sale'}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {s.dateTime ? new Date(s.dateTime).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-xs font-extrabold text-slate-900">₹{rev.toFixed(2)}</div>
                    <div className="text-[10px] font-bold text-emerald-700">
                      +₹{prof.toFixed(2)} ({margin.toFixed(1)}%)
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
