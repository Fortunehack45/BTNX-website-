import React, { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  ShoppingBag,
  Plus,
  Minus,
  Check,
  ArrowRight,
  X,
  ArrowLeft,
  FileText,
  Download,
  Truck,
  ExternalLink,
} from "lucide-react";
import { CartItem, Order, Product, StoreShippingSettings } from "../types";
import { LOCAL_PRODUCT_IMAGES } from "../data";
import { formatNaira } from "../utils/currency";
import GalleryImage from "../components/GalleryImage";
import WhatsAppCheckoutForm from "../components/WhatsAppCheckoutForm";
import { WhatsAppIcon } from "../components/WhatsAppIcon";
import { BTNX_WHATSAPP_DISPLAY } from "../utils/whatsappCheckout";
import { db } from "../lib/firebase";
import { doc, onSnapshot } from "firebase/firestore";

interface BagProps {
  cart: CartItem[];
  onUpdateQuantity: (productId: string, size: string, color: string, quantity: number) => void;
  onRemoveItem: (productId: string, size: string, color: string) => void;
  onClearCart: () => void;
  onAddToast: (message: string, type: "success" | "error" | "info") => void;
  onPlaceOrder?: (order: Order) => void;
  currentUser: any | null;
  userData?: any | null;
  onOpenAuth: () => void;
  onOpenProduct: (product: Product) => void;
  appliedDiscount: number;
  appliedCode: string;
  onApplyVoucher: (code: string) => Promise<boolean>;
  onRemoveVoucher: () => void;
  onOpenOrders?: () => void;
  onViewInvoice?: (order: Order) => void;
  onDownloadInvoice?: (order: Order) => void;
}

export default function Bag({
  cart,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onAddToast,
  onPlaceOrder,
  currentUser,
  userData,
  onOpenAuth,
  onOpenProduct,
  appliedDiscount,
  appliedCode,
  onApplyVoucher,
  onRemoveVoucher,
  onViewInvoice,
  onDownloadInvoice,
}: BagProps) {
  const navigate = useNavigate();
  const [voucherInput, setVoucherInput] = useState("");
  const [orderNote, setOrderNote] = useState("");
  const [isApplyingVoucher, setIsApplyingVoucher] = useState(false);
  const [checkoutStep, setCheckoutStep] = useState<"cart" | "payment" | "success">(() => {
    try {
      const saved = sessionStorage.getItem("btnx_checkout_step");
      if (saved === "payment" && cart.length > 0) return "payment";
    } catch {}
    return "cart";
  });
  const [lastPlacedOrder, setLastPlacedOrder] = useState<Order | null>(null);
  const [lastWhatsappUrl, setLastWhatsappUrl] = useState<string>("");

  useEffect(() => {
    window.scrollTo(0, 0);
    try {
      if (checkoutStep === "cart" || checkoutStep === "payment") {
        sessionStorage.setItem("btnx_checkout_step", checkoutStep);
      } else {
        sessionStorage.removeItem("btnx_checkout_step");
      }
    } catch {}
  }, [checkoutStep]);

  const [shippingSettings, setShippingSettings] = useState<StoreShippingSettings>({
    defaultShippingFee: 3500,
    freeShippingThreshold: 150000,
    isFreeShippingGlobal: false,
    defaultDeliveryTimeline: "2–4 Business Days",
    defaultPackagingType: "Cotton Garment Box",
    defaultReturnPolicy: "14-Day Free Exchanges",
  });

  useEffect(() => {
    try {
      const unsub = onSnapshot(doc(db, "settings", "shipping"), (snapshot) => {
        if (snapshot.exists()) {
          setShippingSettings(snapshot.data() as StoreShippingSettings);
        }
      });
      return () => unsub();
    } catch {}
  }, []);

  const subtotal = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);

  const eligibleSubtotal = cart.reduce((sum, item) => {
    const hasExistingDiscount = Boolean(
      item.product.originalPrice && item.product.originalPrice > item.product.price
    );
    return hasExistingDiscount ? sum : sum + item.product.price * item.quantity;
  }, 0);
  const discountAmount = eligibleSubtotal * appliedDiscount;

  const isEligibleForFreeShipping =
    shippingSettings.isFreeShippingGlobal ||
    subtotal >= shippingSettings.freeShippingThreshold ||
    (cart.length > 0 &&
      cart.every((item) => item.product.isFreeShipping || item.product.shippingFee === 0));

  const shippingFee =
    cart.length === 0
      ? 0
      : isEligibleForFreeShipping
      ? 0
      : Math.max(
          ...cart.map((item) => item.product.shippingFee ?? shippingSettings.defaultShippingFee),
          shippingSettings.defaultShippingFee
        );

  const finalTotal = Math.max(0, subtotal - discountAmount) + shippingFee;
  const totalCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const handleVoucherSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voucherInput.trim() || isApplyingVoucher) return;
    setIsApplyingVoucher(true);
    const ok = await onApplyVoucher(voucherInput);
    if (ok) {
      setVoucherInput("");
    }
    setIsApplyingVoucher(false);
  };

  const handleCheckout = () => {
    if (cart.length === 0) return;
    if (!currentUser) {
      onAddToast("Please sign in or create a BTNX account to place an order.", "info");
      onOpenAuth();
      return;
    }
    if (orderNote.trim()) {
      try {
        const existing = JSON.parse(localStorage.getItem("btnx_saved_checkout_details") || "{}");
        localStorage.setItem(
          "btnx_saved_checkout_details",
          JSON.stringify({ ...existing, deliveryNotes: orderNote.trim() })
        );
      } catch {}
    }
    setCheckoutStep("payment");
  };

  const handleOrderCreated = (newOrder: Order, whatsappUrl: string) => {
    onPlaceOrder?.(newOrder);
    setLastPlacedOrder(newOrder);
    setLastWhatsappUrl(whatsappUrl);
    setCheckoutStep("success");
    onRemoveVoucher();
    onClearCart();
    onAddToast(`Order #${newOrder.id} created! Complete payment on WhatsApp.`, "success");
  };

  const handleSuccessReset = (targetPath: string) => {
    setCheckoutStep("cart");
    navigate(targetPath);
  };

  return (
    <div className="min-h-screen bg-[#F3F2EE] dark:bg-[#0B0B0C] text-[#0B0B0C] dark:text-[#F3F2EE] pb-20">
      <div className="w-full max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12">
        {/* Oversized ZTTW CART Title */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 sm:pb-12">
          <h1 className="font-display text-[clamp(3.25rem,8vw,6rem)] font-bold uppercase tracking-[-0.04em] leading-[0.92]">
            {checkoutStep === "payment"
              ? "CHECKOUT"
              : checkoutStep === "success"
              ? "CONFIRMED"
              : "CART"}
          </h1>

          {checkoutStep === "payment" && (
            <button
              type="button"
              onClick={() => setCheckoutStep("cart")}
              className="cc-btn-outline self-start sm:self-auto"
            >
              <span>BACK TO CART</span>
              <span className="cc-coin">
                <ArrowLeft className="w-3.5 h-3.5" />
              </span>
            </button>
          )}
        </div>

        {checkoutStep === "success" ? (
          <div className="max-w-xl mx-auto rounded-[24px] cc-glass-drawer p-8 sm:p-10 text-center space-y-6">
            <div className="w-12 h-12 bg-[#25D366]/20 border border-[#25D366] rounded-full flex items-center justify-center mx-auto">
              <Check className="w-5 h-5 text-[#4ADE80]" />
            </div>

            <div className="space-y-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#FFCF00] block">
                WHATSAPP ORDER · {BTNX_WHATSAPP_DISPLAY}
              </span>
              <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase text-[#F3F2EE]">
                ORDER #{lastPlacedOrder?.id} READY
              </h2>
              <p className="text-xs sm:text-sm text-white/75 leading-relaxed">
                Your order summary, product links, and delivery details for{" "}
                <strong className="text-white">
                  {lastPlacedOrder?.customerName || "your delivery address"}
                </strong>{" "}
                are pre-filled for WhatsApp. Send the message to{" "}
                <span className="font-mono text-white">{BTNX_WHATSAPP_DISPLAY}</span> to complete payment.
              </p>
            </div>

            {lastWhatsappUrl && (
              <a
                href={lastWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[50px] px-5 py-3.5 bg-[#25D366] hover:bg-[#20BD5A] text-[#0B0B0C] font-display font-bold text-xs uppercase tracking-[0.08em] rounded-full inline-flex items-center justify-center gap-2 transition-colors"
              >
                <WhatsAppIcon className="w-4 h-4 shrink-0" />
                <span>OPEN WHATSAPP CHAT ({BTNX_WHATSAPP_DISPLAY})</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}

            {lastPlacedOrder && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                {onViewInvoice && (
                  <button
                    type="button"
                    onClick={() => onViewInvoice(lastPlacedOrder)}
                    className="min-h-[44px] px-4 py-2.5 border border-white/25 hover:border-white text-[#F3F2EE] font-mono text-[11px] uppercase rounded-full inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>VIEW INVOICE</span>
                  </button>
                )}
                {onDownloadInvoice && (
                  <button
                    type="button"
                    onClick={() => onDownloadInvoice(lastPlacedOrder)}
                    className="min-h-[44px] px-4 py-2.5 border border-white/25 hover:border-white text-[#F3F2EE] font-mono text-[11px] uppercase rounded-full inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>DOWNLOAD</span>
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              {lastPlacedOrder && (
                <button
                  type="button"
                  onClick={() =>
                    handleSuccessReset(`/track?order=${encodeURIComponent(lastPlacedOrder.id)}`)
                  }
                  className="flex-1 cc-btn-light"
                >
                  <span>TRACK ORDER</span>
                  <span className="cc-coin">
                    <Truck className="w-3.5 h-3.5" />
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => handleSuccessReset("/shop")}
                className="flex-1 min-h-[46px] px-5 rounded-full border border-white/25 text-[#F3F2EE] font-display text-xs font-bold uppercase tracking-[0.08em] cursor-pointer"
              >
                CONTINUE SHOPPING
              </button>
            </div>
          </div>
        ) : cart.length === 0 ? (
          <div className="py-24 text-center space-y-4 border-t border-[#D8D5CD] dark:border-white/12">
            <ShoppingBag className="w-9 h-9 mx-auto opacity-45 stroke-[1.3]" />
            <h2 className="font-display text-3xl font-bold uppercase">YOUR CART IS EMPTY</h2>
            <p className="text-sm text-[#62605B] dark:text-white/65 max-w-md mx-auto">
              Explore BTNX latest releases or check active voucher codes before checking out.
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => navigate("/shop")}
                className="cc-btn-solid"
              >
                <span>SHOP ALL PRODUCTS</span>
                <span className="cc-coin">
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>
              <Link to="/promos" className="cc-btn-outline">
                <span>PROMO CODES</span>
                <span className="cc-coin">
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </Link>
            </div>
          </div>
        ) : checkoutStep === "payment" ? (
          <div className="max-w-2xl mx-auto bg-white dark:bg-[#161618] border border-[#D8D5CD] dark:border-white/12 rounded-[22px] p-5 sm:p-8 space-y-6 shadow-sm">
            <div className="border-b border-[#D8D5CD] dark:border-white/12 pb-4 flex items-baseline justify-between gap-4">
              <div>
                <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#62605B] dark:text-white/60 block">
                  ORDER TOTAL ({totalCount} {totalCount === 1 ? "ITEM" : "ITEMS"})
                </span>
                <span className="text-xs text-[#62605B] dark:text-white/60">
                  {shippingFee === 0
                    ? "Includes Free Nationwide Delivery"
                    : `Includes ${formatNaira(shippingFee)} Nationwide Delivery`}
                </span>
              </div>
              <span className="font-mono text-2xl font-semibold tabular-nums shrink-0">
                {formatNaira(finalTotal)}
              </span>
            </div>

            <WhatsAppCheckoutForm
              cart={cart}
              subtotal={subtotal}
              discountAmount={discountAmount}
              appliedCode={appliedCode}
              shippingFee={shippingFee}
              finalTotal={finalTotal}
              currentUser={currentUser}
              userData={userData}
              onOpenAuth={onOpenAuth}
              onAddToast={onAddToast}
              onOrderCreated={handleOrderCreated}
            />
          </div>
        ) : (
          /* Exact ZTTW 2-Column /cart Layout */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
            {/* Left Column: Hairline-Divided Line Items */}
            <div className="lg:col-span-7 divide-y divide-[#D8D5CD] dark:divide-white/14 border-b border-[#D8D5CD] dark:border-white/14">
              {cart.map((item) => (
                <div
                  key={`${item.product.id}-${item.selectedSize}-${item.selectedColor}`}
                  className="py-6 flex items-start justify-between gap-4 sm:gap-6"
                >
                  <div className="flex items-start gap-4 sm:gap-5 min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpenProduct(item.product)}
                      className="w-24 h-28 sm:w-28 sm:h-32 bg-[#EFEBE3] dark:bg-[#1A1A1D] rounded-xl overflow-hidden shrink-0 cursor-pointer"
                    >
                      <GalleryImage
                        src={item.product.image}
                        fallbackSrc={LOCAL_PRODUCT_IMAGES[item.product.id]}
                        alt={item.product.name}
                        className="w-full h-full object-cover"
                      />
                    </button>

                    <div className="space-y-3 min-w-0">
                      <div>
                        <button
                          type="button"
                          onClick={() => onOpenProduct(item.product)}
                          className="font-display text-xs sm:text-sm font-bold uppercase tracking-[0.01em] hover:underline text-left block truncate cursor-pointer"
                        >
                          {item.product.name}
                        </button>
                        <p className="font-mono text-[11px] uppercase text-[#62605B] dark:text-white/60 mt-0.5">
                          {item.selectedSize || "M"}
                          {item.selectedColor && item.selectedColor !== "Default"
                            ? ` · ${item.selectedColor}`
                            : ""}
                        </p>
                      </div>

                      {/* Exact ZTTW Pill Quantity Stepper */}
                      <div className="inline-flex items-center h-10 sm:h-11 rounded-full border border-[#0B0B0C]/65 dark:border-white/35 px-2">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQuantity(
                              item.product.id,
                              item.selectedSize || "M",
                              item.selectedColor || "Default",
                              item.quantity - 1
                            )
                          }
                          aria-label="Decrease quantity"
                          className="w-8 h-8 flex items-center justify-center hover:opacity-70 cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-8 text-center font-mono text-xs font-medium tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQuantity(
                              item.product.id,
                              item.selectedSize || "M",
                              item.selectedColor || "Default",
                              item.quantity + 1
                            )
                          }
                          aria-label="Increase quantity"
                          className="w-8 h-8 flex items-center justify-center hover:opacity-70 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div>
                        <button
                          type="button"
                          onClick={() =>
                            onRemoveItem(
                              item.product.id,
                              item.selectedSize || "M",
                              item.selectedColor || "Default"
                            )
                          }
                          className="font-mono text-[10.5px] uppercase tracking-[0.06em] underline underline-offset-4 hover:opacity-70 cursor-pointer"
                        >
                          REMOVE
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0 pt-0.5">
                    <span className="font-mono text-xs sm:text-sm font-medium tabular-nums">
                      {formatNaira(item.product.price * item.quantity)}
                    </span>
                    {item.product.originalPrice && item.product.originalPrice > item.product.price && (
                      <span className="block font-mono text-[11px] text-[#7A7872] line-through tabular-nums">
                        {formatNaira(item.product.originalPrice * item.quantity)}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Right Column: Exact ZTTW Dark Rounded Summary Card */}
            <aside className="lg:col-span-5 lg:sticky lg:top-24 rounded-[22px] bg-[#48484C] dark:bg-[#1A1A1D] text-[#F3F2EE] p-6 sm:p-7 space-y-5 shadow-[0_22px_50px_-14px_rgba(0,0,0,0.32)]">
              <div className="space-y-2">
                <label className="block font-display text-xs font-bold uppercase tracking-[0.06em] text-[#F3F2EE]">
                  ORDER NOTE
                </label>
                <textarea
                  rows={3}
                  value={orderNote}
                  onChange={(e) => setOrderNote(e.target.value)}
                  placeholder="Delivery instructions or gift note..."
                  className="w-full p-3.5 rounded-xl bg-transparent border border-white/30 focus:border-white text-xs text-[#F3F2EE] placeholder-white/45 outline-none resize-y"
                />
              </div>

              {/* Voucher Input */}
              <form onSubmit={handleVoucherSubmit} className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="PROMO CODE (E.G. BTNX50)"
                  value={voucherInput}
                  onChange={(e) => setVoucherInput(e.target.value)}
                  className="flex-1 h-10 px-4 rounded-full bg-white/8 border border-white/25 font-mono text-xs uppercase text-[#F3F2EE] placeholder-white/50 outline-none"
                />
                <button
                  type="submit"
                  disabled={isApplyingVoucher}
                  className="h-10 px-4 rounded-full bg-[#F3F2EE] text-[#0B0B0C] font-display text-[11px] font-bold uppercase tracking-[0.06em] cursor-pointer shrink-0"
                >
                  {isApplyingVoucher ? "..." : "APPLY"}
                </button>
              </form>

              {appliedDiscount > 0 && (
                <div className="px-3.5 py-2 rounded-xl bg-black/25 border border-white/15 flex items-center justify-between text-xs font-mono">
                  <span className="text-[#FFCF00]">
                    {appliedCode} (-{formatNaira(discountAmount)})
                  </span>
                  <button
                    type="button"
                    onClick={onRemoveVoucher}
                    aria-label="Remove promo code"
                    className="text-white/70 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="pt-1 space-y-2">
                <div className="flex items-baseline justify-between">
                  <span className="font-display text-xs font-bold uppercase tracking-[0.06em]">
                    SUBTOTAL
                  </span>
                  <span className="font-mono text-xl font-semibold tabular-nums">
                    {formatNaira(Math.max(0, subtotal - discountAmount))}
                  </span>
                </div>

                <p className="text-xs text-white/75">
                  {shippingFee === 0
                    ? "Free nationwide shipping unlocked."
                    : `Taxes and nationwide shipping (${formatNaira(shippingFee)}) finalized at checkout.`}
                </p>
              </div>

              <button
                type="button"
                onClick={handleCheckout}
                className="w-full h-[52px] px-5 rounded-full bg-[#0B0B0C] hover:bg-black text-[#F3F2EE] flex items-center justify-between font-display text-xs font-bold uppercase tracking-[0.08em] transition-colors cursor-pointer"
              >
                <span>{currentUser ? "CHECK OUT" : "SIGN IN TO CHECK OUT"}</span>
                <span className="w-8 h-8 rounded-full bg-[#F3F2EE] text-[#0B0B0C] flex items-center justify-center shrink-0">
                  <ArrowRight className="w-4 h-4" />
                </span>
              </button>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
