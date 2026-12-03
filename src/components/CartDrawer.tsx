import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { CartItem, Order } from "../types";
import {
  X,
  ShoppingBag,
  Plus,
  Minus,
  Check,
  ArrowRight,
  ExternalLink,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { Link } from "react-router-dom";
import { LOCAL_PRODUCT_IMAGES } from "../data";
import { formatNaira } from "../utils/currency";
import GalleryImage from "./GalleryImage";
import WhatsAppCheckoutForm from "./WhatsAppCheckoutForm";
import { WhatsAppIcon } from "./WhatsAppIcon";
import { BTNX_WHATSAPP_DISPLAY } from "../utils/whatsappCheckout";

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cart: CartItem[];
  onUpdateQuantity: (productId: string, size: string, color: string, quantity: number) => void;
  onRemoveItem: (productId: string, size: string, color: string) => void;
  onClearCart: () => void;
  onAddToast: (message: string, type: "success" | "error" | "info") => void;
  onPlaceOrder?: (order: Order) => void;
  currentUser: any | null;
  userData?: any | null;
  onOpenAuth: () => void;
  appliedDiscount: number;
  appliedCode: string;
  onApplyVoucher: (code: string) => Promise<boolean>;
  onRemoveVoucher: () => void;
}

export default function CartDrawer({
  isOpen,
  onClose,
  cart,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onAddToast,
  onPlaceOrder,
  currentUser,
  userData,
  onOpenAuth,
  appliedDiscount,
  appliedCode,
  onApplyVoucher,
  onRemoveVoucher,
}: CartDrawerProps) {
  const [voucherInput, setVoucherInput] = useState("");
  const [isPromoOpen, setIsPromoOpen] = useState(false);
  const [checkoutStep, setCheckoutStep] = useState<"cart" | "payment" | "success">("cart");
  const [orderId, setOrderId] = useState("");
  const [lastWhatsappUrl, setLastWhatsappUrl] = useState("");

  const handleApplyClick = async () => {
    if (!voucherInput.trim()) return;
    const ok = await onApplyVoucher(voucherInput);
    if (ok) {
      setVoucherInput("");
    }
  };

  const subtotal = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);

  const eligibleSubtotal = cart.reduce((sum, item) => {
    const hasExistingDiscount = Boolean(
      item.product.originalPrice && item.product.originalPrice > item.product.price
    );
    return hasExistingDiscount ? sum : sum + item.product.price * item.quantity;
  }, 0);
  const discountAmount = eligibleSubtotal * appliedDiscount;
  const shippingFee =
    cart.length === 0 ||
    subtotal >= 150000 ||
    cart.every((item) => item.product.isFreeShipping || item.product.shippingFee === 0)
      ? 0
      : 3500;
  const finalTotal = Math.max(0, subtotal - discountAmount) + shippingFee;
  const totalCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const handleCheckout = () => {
    if (cart.length === 0) return;
    if (!currentUser) {
      onAddToast("Please sign in or create a BTNX account to place an order.", "info");
      onOpenAuth();
      return;
    }
    setCheckoutStep("payment");
  };

  const handleOrderCreated = (newOrder: Order, whatsappUrl: string) => {
    onPlaceOrder?.(newOrder);
    setOrderId(newOrder.id);
    setLastWhatsappUrl(whatsappUrl);
    setCheckoutStep("success");
    onRemoveVoucher();
    onClearCart();
    onAddToast(`Order #${newOrder.id} created! Complete payment on WhatsApp.`, "success");
  };

  const handleSuccessClose = () => {
    setCheckoutStep("cart");
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div key="cart-drawer-shell" className="fixed inset-0 z-[65] overflow-hidden">
          <motion.div
            key="cart-drawer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={onClose}
            className="fixed inset-0 bg-[#0B0B0C]/60 cursor-pointer"
          />

          <motion.aside
            key="cart-drawer-panel"
            initial={{ x: "104%" }}
            animate={{ x: 0 }}
            exit={{ x: "104%" }}
            transition={{ type: "tween", duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            style={{ willChange: "transform" }}
            className="fixed top-3 bottom-3 right-3 w-[calc(100vw-24px)] sm:w-[475px] rounded-[20px] cc-glass-drawer flex flex-col overflow-hidden z-10"
          role="dialog"
          aria-modal="true"
          aria-label="Shopping cart"
        >
          {/* Header */}
          <div className="px-6 py-4.5 border-b border-white/12 flex items-center justify-between shrink-0">
            <div className="flex items-baseline gap-2.5">
              <h3 className="font-display text-2xl font-bold uppercase tracking-[-0.03em] text-[#F3F2EE]">
                CART
              </h3>
              <span className="font-mono text-xs text-white/60 tabular-nums">
                ({totalCount})
              </span>
            </div>
            <div className="flex items-center gap-3">
              <Link
                to="/bag"
                onClick={onClose}
                className="font-mono text-[10px] uppercase tracking-[0.1em] text-white/75 hover:text-white underline underline-offset-4"
              >
                CART PAGE
              </Link>
              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 rounded-full flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Close cart"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 flex flex-col overflow-hidden">
            <AnimatePresence mode="wait">
              {checkoutStep === "success" ? (
                <motion.div
                  key="success"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex-1 flex flex-col items-center justify-center p-8 text-center"
                >
                  <div className="w-12 h-12 bg-[#25D366]/20 border border-[#25D366] rounded-full flex items-center justify-center mb-5">
                    <Check className="w-5 h-5 text-[#4ADE80]" />
                  </div>

                  <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#FFCF00] mb-2">
                    WHATSAPP ORDER · {BTNX_WHATSAPP_DISPLAY}
                  </span>
                  <h4 className="font-display text-3xl font-bold uppercase text-[#F3F2EE] mb-2">
                    ORDER SENT
                  </h4>
                  <p className="font-mono text-xs text-white/70 mb-6">
                    REF: <strong className="text-white">#{orderId}</strong>
                  </p>

                  {lastWhatsappUrl && (
                    <a
                      href={lastWhatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full max-w-xs py-3.5 mb-3 bg-[#25D366] hover:bg-[#20BD5A] text-[#0B0B0C] font-display font-bold text-xs uppercase tracking-[0.08em] rounded-full transition-colors flex items-center justify-center gap-2"
                    >
                      <WhatsAppIcon className="w-4 h-4 shrink-0" />
                      <span>OPEN WHATSAPP CHAT</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={handleSuccessClose}
                    className="w-full max-w-xs cc-btn-light"
                  >
                    <span>CONTINUE SHOPPING</span>
                    <span className="cc-coin">
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                </motion.div>
              ) : checkoutStep === "payment" ? (
                <motion.div
                  key="payment"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex-1 overflow-y-auto p-6 bg-[#F3F2EE] text-[#0B0B0C] space-y-4"
                >
                  <div className="flex items-center justify-between border-b border-[#D8D5CD] pb-3.5">
                    <button
                      type="button"
                      onClick={() => setCheckoutStep("cart")}
                      className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#0B0B0C] underline underline-offset-4 cursor-pointer"
                    >
                      ← BACK TO CART
                    </button>
                    <span className="font-mono text-sm font-semibold text-[#0B0B0C] tabular-nums">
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
                    compact
                    onOpenAuth={onOpenAuth}
                    onAddToast={onAddToast}
                    onOrderCreated={handleOrderCreated}
                  />
                </motion.div>
              ) : (
                <motion.div
                  key="cart"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex-1 flex flex-col overflow-hidden"
                >
                  {/* Free Delivery Bar */}
                  {cart.length > 0 && (
                    <div className="px-6 py-3.5 border-b border-white/10">
                      <div className="flex justify-between items-center font-mono text-[10px] uppercase tracking-[0.08em] mb-1.5">
                        <span className="text-white/70">FREE NATIONWIDE DELIVERY</span>
                        <span className="text-[#F3F2EE] tabular-nums">
                          {subtotal >= 150000
                            ? "UNLOCKED"
                            : `${formatNaira(Math.max(0, 150000 - subtotal))} AWAY`}
                        </span>
                      </div>
                      <div className="w-full h-1 bg-white/12 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#F3F2EE] transition-all duration-300"
                          style={{ width: `${Math.min((subtotal / 150000) * 100, 100)}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Line Items */}
                  <div className="flex-1 overflow-y-auto divide-y divide-white/10 px-6">
                    {cart.map((item) => (
                      <div
                        key={`${item.product.id}-${item.selectedSize}-${item.selectedColor}`}
                        className="py-5 flex gap-4"
                      >
                        <div className="w-20 h-20 bg-[#EFEBE3] rounded-lg shrink-0 overflow-hidden">
                          <GalleryImage
                            src={item.product.image}
                            fallbackSrc={LOCAL_PRODUCT_IMAGES[item.product.id]}
                            alt={item.product.name}
                            className="w-full h-full object-cover"
                          />
                        </div>

                        <div className="flex-1 min-w-0 flex flex-col justify-between">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h4 className="font-display text-xs sm:text-[13px] font-bold uppercase text-[#F3F2EE] truncate">
                                {item.product.name}
                              </h4>
                              <p className="font-mono text-[10px] uppercase text-white/60 mt-0.5">
                                {item.selectedSize || "M"} · {item.selectedColor || "Default"}
                              </p>
                            </div>
                            <span className="font-mono text-xs font-medium text-[#F3F2EE] tabular-nums shrink-0">
                              {formatNaira(item.product.price * item.quantity)}
                            </span>
                          </div>

                          <div className="flex items-center justify-between pt-3">
                            <div className="inline-flex items-center h-9 rounded-full border border-white/25 px-1">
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
                                className="w-7 h-7 flex items-center justify-center text-white/75 hover:text-white cursor-pointer"
                                aria-label="Decrease quantity"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="px-2.5 font-mono text-xs tabular-nums text-[#F3F2EE]">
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
                                className="w-7 h-7 flex items-center justify-center text-white/75 hover:text-white cursor-pointer"
                                aria-label="Increase quantity"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                onRemoveItem(
                                  item.product.id,
                                  item.selectedSize || "M",
                                  item.selectedColor || "Default"
                                )
                              }
                              className="font-mono text-[10px] uppercase tracking-[0.08em] text-white/60 hover:text-white underline underline-offset-4 cursor-pointer"
                            >
                              REMOVE
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}

                    {cart.length === 0 && (
                      <div className="py-24 text-center space-y-3">
                        <ShoppingBag className="w-8 h-8 text-white/45 mx-auto stroke-[1.4]" />
                        <p className="font-display text-2xl font-bold uppercase text-[#F3F2EE]">
                          YOUR CART IS EMPTY
                        </p>
                        <p className="text-xs text-white/65">
                          Explore the latest BTNX drops to fill your cart.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Footer Totals */}
                  {cart.length > 0 && (
                    <div className="border-t border-white/12 p-6 space-y-4 shrink-0">
                      {/* Collapsible Promo Code Row */}
                      <div>
                        <button
                          type="button"
                          onClick={() => setIsPromoOpen((v) => !v)}
                          className="w-full flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.08em] text-white/80 hover:text-white cursor-pointer"
                        >
                          <span>
                            {appliedDiscount > 0
                              ? `PROMO ACTIVE: ${appliedCode}`
                              : "PROMO / VOUCHER CODE"}
                          </span>
                          {isPromoOpen ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>

                        {isPromoOpen && (
                          <div className="mt-2.5 flex items-center gap-2">
                            <input
                              type="text"
                              placeholder="ENTER CODE (E.G. BTNX50)"
                              value={voucherInput}
                              onChange={(e) => setVoucherInput(e.target.value)}
                              className="flex-1 h-10 px-3.5 rounded-full bg-white/8 border border-white/20 font-mono text-xs uppercase text-[#F3F2EE] placeholder-white/45 outline-none"
                            />
                            <button
                              type="button"
                              onClick={handleApplyClick}
                              className="h-10 px-4 rounded-full bg-[#F3F2EE] text-[#0B0B0C] font-display text-[11px] font-bold uppercase tracking-[0.06em] cursor-pointer"
                            >
                              APPLY
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="space-y-1.5 text-xs">
                        {appliedDiscount > 0 && (
                          <div className="flex justify-between font-mono text-[11px] text-[#FFCF00]">
                            <span>DISCOUNT ({appliedCode})</span>
                            <span>-{formatNaira(discountAmount)}</span>
                          </div>
                        )}
                        <div className="flex justify-between items-baseline pt-1">
                          <span className="font-display text-xs font-bold uppercase tracking-[0.08em] text-[#F3F2EE]">
                            SUBTOTAL
                          </span>
                          <span className="font-mono text-lg font-semibold text-[#F3F2EE] tabular-nums">
                            {formatNaira(Math.max(0, subtotal - discountAmount))}
                          </span>
                        </div>
                        <p className="text-[11px] text-white/60">
                          Nationwide shipping ({shippingFee === 0 ? "Free" : formatNaira(shippingFee)}) &amp; WhatsApp confirmation at checkout.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={handleCheckout}
                        className="w-full h-[52px] px-5 rounded-full bg-[#0B0B0C] hover:bg-black text-[#F3F2EE] border border-white/15 flex items-center justify-between font-display text-xs font-bold uppercase tracking-[0.08em] transition-colors cursor-pointer"
                      >
                        <span>{currentUser ? "CHECK OUT" : "SIGN IN TO CHECK OUT"}</span>
                        <span className="w-8 h-8 rounded-full bg-[#F3F2EE] text-[#0B0B0C] flex items-center justify-center shrink-0">
                          <ArrowRight className="w-4 h-4" />
                        </span>
                      </button>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.aside>
      </div>
      )}
    </AnimatePresence>
  );
}
