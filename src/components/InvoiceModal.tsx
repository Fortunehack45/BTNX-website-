import { motion } from "motion/react";
import { X, Download, Printer, CheckCircle2, Truck } from "lucide-react";
import { Order } from "../types";
import { formatNaira } from "../utils/currency";
import { downloadOrderInvoice, InvoiceClientInfo } from "../utils/invoice";
import { BTNX_WHATSAPP_DISPLAY, isSafeWhatsAppUrl } from "../utils/whatsappCheckout";
import BrandLogo from "./BrandLogo";
import { WhatsAppIcon } from "./WhatsAppIcon";
import { modalBackdropVariants, modalPanelVariants, modalItemVariants } from "../utils/motion";

interface InvoiceModalProps {
  order: Order | null;
  clientInfo?: InvoiceClientInfo;
  onClose: () => void;
  onAddToast?: (message: string, type: "success" | "error" | "info") => void;
}

export default function InvoiceModal({
  order,
  clientInfo,
  onClose,
  onAddToast,
}: InvoiceModalProps) {
  if (!order) return null;

  const invoiceNumber = `INV-${order.id}`;
  const trackingNumber = `TRK-${order.id.replace(/^(KB-|BX-)/, "")}`;
  const computedSubtotal =
    typeof order.subtotal === "number"
      ? order.subtotal
      : order.items.reduce((sum, item) => sum + (item.product?.price || 0) * item.quantity, 0);
  const shippingFee = typeof order.shippingFee === "number" ? order.shippingFee : 0;
  const voucherDiscount =
    typeof order.discountAmount === "number"
      ? order.discountAmount
      : Math.max(0, computedSubtotal + shippingFee - order.total);

  const resolvedName = order.customerName || clientInfo?.name || "BTNX Customer";
  const resolvedEmail = order.customerEmail || order.userEmail || clientInfo?.email || "";
  const resolvedPhone = order.customerPhone || order.phone || clientInfo?.phone || "";
  const addressLine =
    order.shippingAddress ||
    [
      order.shippingStreet || clientInfo?.shippingStreet,
      order.shippingCity || clientInfo?.shippingCity,
      order.shippingState || clientInfo?.shippingState,
      order.shippingZip || clientInfo?.shippingZip,
      order.shippingCountry || clientInfo?.shippingCountry,
    ]
      .filter(Boolean)
      .join(", ");

  const isPendingPayment = ["pending", "awaiting payment", "awaiting_payment"].includes(
    String(order.status || "").toLowerCase()
  );

  const handleDownload = () => {
    downloadOrderInvoice(order, clientInfo);
    onAddToast?.(`Downloaded ${invoiceNumber}.html.`, "success");
  };

  const handlePrint = () => {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <motion.div
        variants={modalBackdropVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        onClick={onClose}
        className="fixed inset-0 bg-[#0B0B0C]/60 backdrop-blur-sm no-print"
      />

      <motion.div
        id="invoice-print-sheet"
        variants={modalPanelVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        className="relative z-10 w-full max-w-3xl bg-[#F3F2EE] dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/14 rounded-[24px] shadow-2xl overflow-hidden my-auto text-[#0B0B0C] dark:text-[#F3F2EE]"
      >
        {/* ZTTW Dark Capsule Toolbar */}
        <div className="px-5 sm:px-8 py-4 bg-[#0B0B0C] text-[#F3F2EE] border-b border-white/12 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2.5">
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] px-2.5 py-1 rounded-full bg-[#FFCF00] text-[#0B0B0C]">
              RECEIPT
            </span>
            <span className="font-mono text-xs text-[#F3F2EE] tabular-nums">{invoiceNumber}</span>
          </div>

          <div className="flex items-center gap-2">
            {isSafeWhatsAppUrl(order.whatsappUrl) && isPendingPayment && (
              <a
                href={order.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="h-9 px-4 bg-[#25D366] hover:bg-[#20BD5A] text-[#0B0B0C] font-display text-[11px] font-bold uppercase tracking-[0.06em] rounded-full inline-flex items-center gap-1.5 transition-colors"
              >
                <WhatsAppIcon className="w-3.5 h-3.5 shrink-0" />
                <span>PAY ON WHATSAPP</span>
              </a>
            )}
            <button
              type="button"
              onClick={handlePrint}
              className="h-9 px-4 rounded-full border border-white/25 hover:border-white text-[#F3F2EE] font-display text-[11px] font-bold uppercase tracking-[0.06em] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">PRINT / PDF</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="h-9 px-4 rounded-full bg-[#F3F2EE] text-[#0B0B0C] hover:opacity-90 font-display text-[11px] font-bold uppercase tracking-[0.06em] inline-flex items-center gap-1.5 transition-opacity cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>DOWNLOAD</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice"
              className="w-9 h-9 rounded-full flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Invoice Document Body */}
        <div className="p-5 sm:p-8 lg:p-10 space-y-7 max-h-[82vh] overflow-y-auto">
          <motion.div
            variants={modalItemVariants}
            className="flex flex-col sm:flex-row sm:items-start justify-between gap-5 border-b border-[#D8D5CD] dark:border-white/12 pb-6"
          >
            <div className="space-y-2">
              <BrandLogo className="h-7 w-auto text-[#0B0B0C] dark:text-[#F3F2EE]" />
              <p className="font-mono text-[11px] text-[#62605B] dark:text-white/60 leading-relaxed">
                BTNX STORE · NATIONWIDE DELIVERY
                <br />
                WHATSAPP: {BTNX_WHATSAPP_DISPLAY}
              </p>
            </div>

            <div className="sm:text-right space-y-1">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#62605B] dark:text-white/55">
                OFFICIAL ORDER RECEIPT
              </p>
              <h2 className="font-mono text-lg font-bold tabular-nums">{invoiceNumber}</h2>
              <p className="text-xs text-[#62605B] dark:text-white/60">Issued {order.date}</p>
            </div>
          </motion.div>

          <motion.div variants={modalItemVariants} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 bg-white dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-white/12 rounded-2xl space-y-1.5">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#62605B] dark:text-white/55 block">
                BILLED &amp; SHIPPED TO
              </span>
              <p className="font-display text-sm font-bold uppercase">{resolvedName}</p>
              {resolvedEmail && (
                <p className="font-mono text-xs text-[#62605B] dark:text-white/65 break-all">
                  {resolvedEmail}
                </p>
              )}
              {resolvedPhone && (
                <p className="font-mono text-xs text-[#62605B] dark:text-white/65">
                  {resolvedPhone}
                </p>
              )}
              <p className="text-xs text-[#62605B] dark:text-white/65 leading-relaxed pt-1">
                {addressLine || "Express Shipping · Address on File"}
              </p>
              {order.deliveryNotes && (
                <p className="text-[11px] font-mono text-[#0B0B0C] dark:text-[#FFCF00] pt-1">
                  NOTE: {order.deliveryNotes}
                </p>
              )}
            </div>

            <div className="p-4 bg-white dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-white/12 rounded-2xl space-y-2 text-xs">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#62605B] dark:text-white/55 block">
                ORDER SUMMARY
              </span>
              <div className="flex justify-between gap-2">
                <span className="text-[#62605B] dark:text-white/60">Order ID</span>
                <span className="font-mono font-bold">{order.id}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#62605B] dark:text-white/60">Tracking</span>
                <span className="font-mono font-bold">{trackingNumber}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#62605B] dark:text-white/60">Status</span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold uppercase">
                  <Truck className="w-3 h-3" />
                  {order.status}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#62605B] dark:text-white/60">Payment</span>
                <span className="inline-flex items-center gap-1 font-medium">
                  <CheckCircle2 className="w-3 h-3" />
                  {order.paymentMethod || (isPendingPayment ? "WhatsApp" : "Confirmed")}
                </span>
              </div>
            </div>
          </motion.div>

          <motion.div
            variants={modalItemVariants}
            className="border border-[#D8D5CD] dark:border-white/12 rounded-2xl bg-white dark:bg-[#0B0B0C] overflow-x-auto"
          >
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#EFEBE3] dark:bg-white/[0.05] border-b border-[#D8D5CD] dark:border-white/12 font-mono text-[10px] uppercase tracking-[0.12em] text-[#62605B] dark:text-white/60">
                  <th className="py-3.5 px-4 font-semibold">PIECE &amp; SPECIFICATION</th>
                  <th className="py-3.5 px-3 font-semibold text-center">QTY</th>
                  <th className="py-3.5 px-3 font-semibold text-right">UNIT</th>
                  <th className="py-3.5 px-4 font-semibold text-right">AMOUNT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8D5CD] dark:divide-white/10">
                {order.items.map((item, idx) => (
                  <tr key={`${item.product?.id || idx}-${idx}`}>
                    <td className="py-3.5 px-4">
                      <p className="font-display font-bold text-sm uppercase">
                        {item.product?.name || "BTNX Piece"}
                      </p>
                      <p className="font-mono text-[11px] text-[#62605B] dark:text-white/60 mt-0.5">
                        SIZE {item.size} · {item.color}
                      </p>
                    </td>
                    <td className="py-3.5 px-3 text-center font-mono tabular-nums">
                      {item.quantity}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#62605B] dark:text-white/65">
                      {formatNaira(item.product?.price || 0)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-bold tabular-nums">
                      {formatNaira((item.product?.price || 0) * item.quantity)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </motion.div>

          <motion.div
            variants={modalItemVariants}
            className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pt-2"
          >
            <p className="text-[11px] text-[#62605B] dark:text-white/60 max-w-xs leading-relaxed">
              Keep this receipt as proof of purchase for 14-day complimentary size exchanges and client care support.
            </p>

            <div className="w-full sm:w-72 space-y-2 text-xs">
              <div className="flex justify-between text-[#62605B] dark:text-white/65">
                <span>Subtotal</span>
                <span className="font-mono font-semibold text-[#0B0B0C] dark:text-[#F3F2EE] tabular-nums">
                  {formatNaira(computedSubtotal)}
                </span>
              </div>
              {voucherDiscount > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                  <span>Promo Discount{order.promoCode ? ` (${order.promoCode})` : ""}</span>
                  <span className="font-mono font-semibold tabular-nums">
                    -{formatNaira(voucherDiscount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[#62605B] dark:text-white/65">
                <span>Nationwide Delivery</span>
                <span className="font-mono font-semibold text-[#0B0B0C] dark:text-[#F3F2EE]">
                  {shippingFee === 0 ? "FREE" : formatNaira(shippingFee)}
                </span>
              </div>
              <div className="pt-3 border-t border-[#0B0B0C] dark:border-white/25 flex justify-between items-baseline">
                <span className="font-display font-bold uppercase text-sm">TOTAL AMOUNT</span>
                <span className="font-mono text-xl font-bold tabular-nums">
                  {formatNaira(order.total)}
                </span>
              </div>
            </div>
          </motion.div>
        </div>
      </motion.div>
    </div>
  );
}
