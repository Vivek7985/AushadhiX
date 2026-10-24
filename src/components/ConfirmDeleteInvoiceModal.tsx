import React, { useState } from 'react';
import { Trash2, AlertTriangle, RotateCcw, X, CheckCircle2, PackageCheck } from 'lucide-react';
import { Sale } from '../types';

interface ConfirmDeleteInvoiceModalProps {
  sale: Sale | null;
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (saleId: string) => Promise<boolean | void> | void;
}

export const ConfirmDeleteInvoiceModal: React.FC<ConfirmDeleteInvoiceModalProps> = ({
  sale,
  isOpen,
  onClose,
  onConfirm,
}) => {
  const [isDeleting, setIsDeleting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  if (!isOpen || !sale) return null;

  const totalAmount = Number(sale.grandTotal ?? sale.totalAmount ?? 0);
  const totalProfit = Number(sale.totalProfit ?? sale.netProfit ?? 0);
  const items = sale.items || [];

  const handleConfirm = async () => {
    try {
      setIsDeleting(true);
      await onConfirm(sale.id);
      setSuccessMessage(`Invoice #${sale.invoiceNumber} deleted. Sales entry removed & stock restored.`);
      setTimeout(() => {
        setSuccessMessage(null);
        setIsDeleting(false);
        onClose();
      }, 1000);
    } catch (err) {
      console.error('Delete failed:', err);
      setIsDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150">
      <div 
        className="bg-white rounded-2xl sm:rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden transform transition-all animate-in zoom-in-95 duration-150"
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="bg-rose-600 px-5 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center text-white backdrop-blur-xs">
              <Trash2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base tracking-tight leading-tight">Delete Invoice / Sales Entry</h3>
              <p className="text-xs text-rose-100 font-mono mt-0.5">Invoice #{sale.invoiceNumber}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="text-white/80 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition cursor-pointer"
            title="Cancel"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto text-slate-700">
          {successMessage ? (
            <div className="p-6 text-center space-y-3">
              <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <p className="font-bold text-slate-900 text-sm">{successMessage}</p>
              <p className="text-xs text-slate-500">Closing dialog...</p>
            </div>
          ) : (
            <>
              {/* Prominent Deletion Warning */}
              <div className="flex items-start gap-3 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-950">
                <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <span className="font-bold block text-rose-900 text-sm">
                    This will delete this sales entry from the system.
                  </span>
                  <p className="text-xs text-rose-800 leading-relaxed">
                    Invoice <strong className="font-semibold">#{sale.invoiceNumber}</strong> and its billing record will be permanently deleted from the database. New sales will follow the active invoice number series rather than continuing from the deleted one.
                  </p>
                </div>
              </div>

              {/* Invoice Summary Box */}
              <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 text-xs space-y-2">
                <div className="flex justify-between items-center text-slate-500">
                  <span>Customer:</span>
                  <span className="font-bold text-slate-800">{sale.customerName || 'Walk-in Customer'}</span>
                </div>
                <div className="flex justify-between items-center text-slate-500">
                  <span>Date & Time:</span>
                  <span className="font-medium text-slate-700">{sale.dateTime ? new Date(sale.dateTime).toLocaleString() : 'N/A'}</span>
                </div>
                <div className="flex justify-between items-center text-slate-500">
                  <span>Payment Mode:</span>
                  <span className="font-medium text-slate-700">{sale.paymentMethod || 'Cash'}</span>
                </div>
                <div className="pt-2 border-t border-slate-200 flex justify-between items-baseline">
                  <span className="font-bold text-slate-700">Invoice Total:</span>
                  <span className="text-base font-extrabold text-rose-700">₹{totalAmount.toFixed(2)}</span>
                </div>
              </div>

              {/* Automatic Stock Restitution Preview */}
              <div className="border border-emerald-100 bg-emerald-50/60 rounded-xl p-3.5 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                  <PackageCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Automatic Inventory Restitution ({items.length} item{items.length === 1 ? '' : 's'})</span>
                </div>
                <p className="text-[11px] text-emerald-800 leading-relaxed">
                  Deleting this sales entry will automatically return the sold medicines back to batch inventory:
                </p>
                <div className="space-y-1.5 max-h-36 overflow-y-auto pt-1">
                  {items.map((it, idx) => {
                    const returnQty = Number(
                      it.totalBaseQuantity ?? 
                      it.baseQuantity ?? 
                      ((it.quantityInUnit || it.quantity || 1) * (it.conversionFactor || it.multiplierToBase || 1))
                    );
                    const unitLabel = it.unitName || it.packagingUnit || 'Units';
                    return (
                      <div key={idx} className="flex items-center justify-between text-[11px] bg-white p-2 rounded-lg border border-emerald-200/60 shadow-2xs">
                        <span className="font-semibold text-slate-800 truncate max-w-[210px]">
                          {it.productName || 'Medicine'}
                        </span>
                        <div className="flex items-center gap-1 font-bold text-emerald-700 shrink-0">
                          <RotateCcw className="w-3 h-3 text-emerald-600" />
                          <span>+{returnQty} {unitLabel}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Today's Sales Adjustment Notice */}
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1 leading-relaxed">
                  <span className="font-bold block text-amber-950">Revenue & Profit Metrics Update</span>
                  <p className="text-[11px] text-amber-900">
                    Deducts <strong className="font-bold">₹{totalAmount.toFixed(2)}</strong> from revenue and <strong className="font-bold">₹{totalProfit.toFixed(2)}</strong> from net profit across reports and dashboard.
                  </p>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer Actions with Cancel and Delete options */}
        {!successMessage && (
          <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isDeleting}
              className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 bg-white hover:bg-slate-100 text-xs font-semibold transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={isDeleting}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-60"
            >
              {isDeleting ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Deleting Sales Entry...</span>
                </>
              ) : (
                <>
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Sales Entry</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

