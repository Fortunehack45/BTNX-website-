import { Order } from "../types";
import { formatNaira } from "./currency";
import { BTNX_WHATSAPP_DISPLAY } from "./whatsappCheckout";

export interface InvoiceClientInfo {
  name?: string;
  email?: string;
  phone?: string;
  shippingStreet?: string;
  shippingCity?: string;
  shippingState?: string;
  shippingZip?: string;
  shippingCountry?: string;
}

export function getDiscountPercent(price: number, originalPrice?: number): number | null {
  if (!originalPrice || originalPrice <= price || originalPrice <= 0) return null;
  const pct = Math.round(((originalPrice - price) / originalPrice) * 100);
  return pct > 0 ? pct : null;
}

function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function downloadOrderInvoice(order: Order, client?: InvoiceClientInfo): void {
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

  const clientName = order.customerName?.trim() || client?.name?.trim() || "BTNX Customer";
  const clientEmail =
    order.customerEmail?.trim() ||
    order.userEmail?.trim() ||
    client?.email?.trim() ||
    "customer@btnx.store";
  const clientPhone = order.customerPhone?.trim() || order.phone?.trim() || client?.phone?.trim() || "";
  const addressParts =
    order.shippingAddress?.trim() ||
    [
      order.shippingStreet || client?.shippingStreet,
      order.shippingCity || client?.shippingCity,
      order.shippingState || client?.shippingState,
      order.shippingZip || client?.shippingZip,
      order.shippingCountry || client?.shippingCountry,
    ]
      .filter(Boolean)
      .join(", ");

  const paymentLabel =
    order.paymentMethod || `WhatsApp Concierge (${BTNX_WHATSAPP_DISPLAY})`;

  const rowsHtml = order.items
    .map(
      (item) => `
      <tr>
        <td style="padding:14px 12px;border-bottom:1px solid #D8D5CD;">
          <div style="font-weight:700;color:#0B0B0C;font-size:13px;text-transform:uppercase;">${escapeHtml(item.product?.name || "BTNX Piece")}</div>
          <div style="color:#62605B;font-size:11px;font-family:monospace;margin-top:3px;">SIZE ${escapeHtml(item.size)} &middot; ${escapeHtml(item.color)}</div>
        </td>
        <td style="padding:14px 12px;border-bottom:1px solid #D8D5CD;text-align:center;font-family:monospace;font-size:12px;">${item.quantity}</td>
        <td style="padding:14px 12px;border-bottom:1px solid #D8D5CD;text-align:right;font-family:monospace;font-size:12px;">${escapeHtml(formatNaira(item.product?.price || 0))}</td>
        <td style="padding:14px 12px;border-bottom:1px solid #D8D5CD;text-align:right;font-family:monospace;font-weight:700;font-size:12px;">${escapeHtml(formatNaira((item.product?.price || 0) * item.quantity))}</td>
      </tr>`
    )
    .join("");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>BTNX Receipt — ${escapeHtml(invoiceNumber)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #F3F2EE; color: #0B0B0C; margin: 0; padding: 36px 20px; }
    .sheet { max-width: 780px; margin: 0 auto; background: #FFFFFF; border: 1px solid #D8D5CD; border-radius: 20px; padding: 40px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1px solid #D8D5CD; padding-bottom: 24px; margin-bottom: 28px; }
    .brand { font-size: 26px; font-weight: 800; letter-spacing: -0.03em; text-transform: uppercase; }
    .muted { color: #62605B; font-size: 10.5px; font-family: monospace; letter-spacing: 0.12em; text-transform: uppercase; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 28px; }
    .box { background: #F3F2EE; border: 1px solid #D8D5CD; border-radius: 14px; padding: 16px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
    th { text-align: left; font-size: 10px; font-family: monospace; letter-spacing: 0.12em; text-transform: uppercase; color: #62605B; border-bottom: 1px solid #0B0B0C; padding: 10px 12px; }
    .totals { max-width: 320px; margin-left: auto; font-size: 13px; }
    .totals-row { display: flex; justify-content: space-between; padding: 6px 0; color: #62605B; }
    .totals-grand { display: flex; justify-content: space-between; padding: 12px 0 0; margin-top: 8px; border-top: 1px solid #0B0B0C; font-size: 16px; font-weight: 700; color: #0B0B0C; }
    @media print { body { background: #FFFFFF; padding: 0; } .sheet { border: none; padding: 16px; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        <div class="brand">BTNX</div>
        <div style="font-size:11px;font-family:monospace;color:#62605B;margin-top:6px;">BTNX TO THE WORLD &middot; NATIONWIDE DELIVERY<br/>WhatsApp Concierge: ${escapeHtml(BTNX_WHATSAPP_DISPLAY)}</div>
      </div>
      <div style="text-align:right;">
        <div class="muted">Order Invoice</div>
        <div style="font-family:monospace;font-size:16px;font-weight:600;margin-top:4px;">${escapeHtml(invoiceNumber)}</div>
        <div style="font-size:12px;color:#66625B;margin-top:4px;">Issued: ${escapeHtml(order.date)}</div>
      </div>
    </div>

    <div class="grid">
      <div class="box">
        <div class="muted" style="margin-bottom:6px;">Billed &amp; Shipped To</div>
        <div style="font-weight:600;font-size:14px;">${escapeHtml(clientName)}</div>
        <div style="font-size:12px;color:#66625B;margin-top:4px;">${escapeHtml(clientEmail)}</div>
        ${clientPhone ? `<div style="font-size:12px;color:#66625B;margin-top:2px;">${escapeHtml(clientPhone)}</div>` : ""}
        ${addressParts ? `<div style="font-size:12px;color:#66625B;margin-top:6px;line-height:1.4;">${escapeHtml(addressParts)}</div>` : ""}
        ${order.deliveryNotes ? `<div style="font-size:11px;color:#966830;margin-top:6px;">Note: ${escapeHtml(order.deliveryNotes)}</div>` : ""}
      </div>
      <div class="box">
        <div class="muted" style="margin-bottom:6px;">Order Summary</div>
        <div style="font-size:12px;margin-bottom:4px;"><strong>Order ID:</strong> <span style="font-family:monospace;">${escapeHtml(order.id)}</span></div>
        <div style="font-size:12px;margin-bottom:4px;"><strong>Tracking:</strong> <span style="font-family:monospace;">${escapeHtml(trackingNumber)}</span></div>
        <div style="font-size:12px;margin-bottom:4px;"><strong>Status:</strong> ${escapeHtml(order.status)}</div>
        <div style="font-size:12px;"><strong>Channel:</strong> ${escapeHtml(paymentLabel)}</div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Garment Description</th>
          <th style="text-align:center;">Qty</th>
          <th style="text-align:right;">Unit Price</th>
          <th style="text-align:right;">Line Total</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    <div class="totals">
      <div class="totals-row">
        <span>Subtotal</span>
        <span style="font-family:monospace;color:#141413;">${escapeHtml(formatNaira(computedSubtotal))}</span>
      </div>
      ${
        voucherDiscount > 0
          ? `<div class="totals-row" style="color:#966830;">
               <span>Promo Discount${order.promoCode ? ` (${escapeHtml(order.promoCode)})` : ""}</span>
               <span style="font-family:monospace;">-${escapeHtml(formatNaira(voucherDiscount))}</span>
             </div>`
          : ""
      }
      <div class="totals-row">
        <span>Nationwide Delivery</span>
        <span style="font-family:monospace;color:#141413;">${shippingFee === 0 ? "Free" : escapeHtml(formatNaira(shippingFee))}</span>
      </div>
      <div class="totals-grand">
        <span>Total Amount</span>
        <span style="font-family:monospace;">${escapeHtml(formatNaira(order.total))}</span>
      </div>
    </div>

    <div style="margin-top:36px;padding-top:16px;border-top:1px solid #E6E2DA;font-size:11px;color:#66625B;display:flex;justify-content:space-between;">
      <span>Thank you for shopping with BTNX.</span>
      <span>14-Day Free Exchanges</span>
    </div>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `BTNX-Invoice-${order.id}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
