import { CartItem, OrderItem } from "../types";
import { formatNaira } from "./currency";

export const BTNX_WHATSAPP_DISPLAY = "+234 902 006 0736";
export const BTNX_WHATSAPP_NUMBER = "2349020060736";
export const CHECKOUT_AUTOFILL_STORAGE_KEY = "btnx_saved_checkout_details_v1";

export const NIGERIAN_STATES = [
  "Osun State",
  "Lagos State",
  "Abuja (FCT)",
  "Oyo State",
  "Ogun State",
  "Rivers State",
  "Delta State",
  "Edo State",
  "Ondo State",
  "Ekiti State",
  "Kwara State",
  "Anambra State",
  "Enugu State",
  "Imo State",
  "Abia State",
  "Akwa Ibom State",
  "Cross River State",
  "Bayelsa State",
  "Ebonyi State",
  "Kaduna State",
  "Kano State",
  "Plateau State",
  "Benue State",
  "Kogi State",
  "Nasarawa State",
  "Niger State",
  "Adamawa State",
  "Bauchi State",
  "Borno State",
  "Gombe State",
  "Jigawa State",
  "Katsina State",
  "Kebbi State",
  "Sokoto State",
  "Taraba State",
  "Yobe State",
  "Zamfara State",
  "International Delivery",
];

export interface CheckoutCustomerDetails {
  fullName: string;
  phone: string;
  email: string;
  streetAddress: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  deliveryNotes: string;
}

export function getPublicStoreOrigin(): string {
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    const isLocal =
      host === "localhost" || host === "127.0.0.1" || host.startsWith("192.168.");
    if (!isLocal) {
      return window.location.origin;
    }
  }
  return (
    (typeof import.meta !== "undefined" && (import.meta as any).env?.VITE_PUBLIC_URL) ||
    "https://btnx-website-k3he.vercel.app"
  );
}

export function buildProductShareUrl(productId: string): string {
  const origin = getPublicStoreOrigin();
  return `${origin}/product/${encodeURIComponent(productId)}`;
}

export function isSafeWhatsAppUrl(url?: string | null): boolean {
  if (!url || typeof url !== "string") return false;
  return /^https:\/\/(wa\.me|api\.whatsapp\.com)\//i.test(url.trim());
}

export function loadSavedCheckoutDetails(): Partial<CheckoutCustomerDetails> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(CHECKOUT_AUTOFILL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function saveCheckoutDetailsToStorage(details: CheckoutCustomerDetails): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(CHECKOUT_AUTOFILL_STORAGE_KEY, JSON.stringify(details));
  } catch {
    // ignore storage errors
  }
}

export interface WhatsAppOrderPayload {
  orderId: string;
  items: Array<CartItem | OrderItem>;
  subtotal: number;
  discountAmount: number;
  appliedCode?: string;
  shippingFee: number;
  finalTotal: number;
  customer: CheckoutCustomerDetails;
}

export function buildWhatsAppOrderMessage(payload: WhatsAppOrderPayload): string {
  const {
    orderId,
    items,
    subtotal,
    discountAmount,
    appliedCode,
    shippingFee,
    finalTotal,
    customer,
  } = payload;

  const origin = getPublicStoreOrigin();
  const itemLines = items
    .map((item, idx) => {
      const size = "size" in item ? item.size || "M" : item.selectedSize || "M";
      const color =
        "color" in item ? item.color || "Default" : item.selectedColor || "Default";
      const lineTotal = (item.product?.price || 0) * (item.quantity || 1);
      const productUrl = buildProductShareUrl(item.product.id);
      return [
        `${idx + 1}. *${item.product.name}* (ID: ${item.product.id})`,
        `   • Size: ${size} | Color: ${color} | Qty: ${item.quantity}`,
        `   • Unit Price: ${formatNaira(item.product.price)} | Line Total: ${formatNaira(lineTotal)}`,
        `   • Product Link: ${productUrl}`,
      ].join("\n");
    })
    .join("\n\n");

  const fullLocation = [
    customer.streetAddress.trim(),
    customer.city.trim(),
    customer.state.trim(),
    customer.postalCode.trim() ? `Postal: ${customer.postalCode.trim()}` : "",
    customer.country.trim() || "Nigeria",
  ]
    .filter(Boolean)
    .join(", ");

  const lines: string[] = [
    `🏛️ *NEW BTNX STORE ORDER — #${orderId}*`,
    `Hello BTNX Concierge, I would like to place and complete payment for the following order:`,
    ``,
    `🛍️ *ORDERED ITEMS (${items.reduce((s, i) => s + (i.quantity || 1), 0)}):*`,
    itemLines,
    ``,
    `💳 *PAYMENT SUMMARY:*`,
    `• Subtotal: ${formatNaira(subtotal)}`,
  ];

  if (discountAmount > 0) {
    lines.push(
      `• Promo Discount${appliedCode ? ` (${appliedCode})` : ""}: -${formatNaira(discountAmount)}`
    );
  }

  lines.push(
    `• Nationwide Delivery: ${shippingFee === 0 ? "FREE" : formatNaira(shippingFee)}`,
    `• *TOTAL AMOUNT TO PAY: ${formatNaira(finalTotal)}*`,
    ``,
    `👤 *CUSTOMER & DELIVERY INFORMATION:*`,
    `• Full Name: ${customer.fullName.trim()}`,
    `• Phone / WhatsApp: ${customer.phone.trim()}`,
    `• Email Address: ${customer.email.trim() || "Not provided"}`,
    `• Street Address: ${customer.streetAddress.trim()}`,
    `• City / Town: ${customer.city.trim()}`,
    `• State / Region: ${customer.state.trim()}`,
    `• Country: ${customer.country.trim() || "Nigeria"}`
  );

  if (customer.postalCode.trim()) {
    lines.push(`• Postal Code: ${customer.postalCode.trim()}`);
  }
  lines.push(`• Full Destination: ${fullLocation}`);

  if (customer.deliveryNotes.trim()) {
    lines.push(`• Delivery Notes: ${customer.deliveryNotes.trim()}`);
  }

  lines.push(
    ``,
    `🔗 *Order Tracking Reference:* ${origin}/track?order=${encodeURIComponent(orderId)}`,
    ``,
    `Please share payment confirmation instructions to finalize dispatch. Thank you!`
  );

  return lines.join("\n");
}

export function buildWhatsAppOrderUrl(payload: WhatsAppOrderPayload): string {
  const message = buildWhatsAppOrderMessage(payload);
  return `https://wa.me/${BTNX_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}
