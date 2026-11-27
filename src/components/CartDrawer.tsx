import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { CartItem, Order } from "../types";
import {
  X,
  ShoppingBag,
  Trash2,
  Plus,
  Minus,
  Check,
  ArrowRight,
  MessageCircle,
  ExternalLink,
} from "lucide-react";
import { Link } from "react-router-dom";
import { formatNaira } from "../utils/currency";
import GalleryImage from "./GalleryImage";
import WhatsAppCheckoutForm from "./WhatsAppCheckoutForm";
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

  // Promo codes apply ONLY to full-price products
  const eligibleSubtotal = cart.reduce((sum, item) => {
    const hasExistingDiscount = Boolean(
      item.product.originalPrice && item.product.originalPrice > item.product.price
    );
    return hasExistingDiscount ? sum : sum + item.product.price * item.quantity;
  }, 0);
  const discountAmount = eligibleSubtotal * appliedDiscount;
  const hasExcludedDiscountedItems =
    appliedDiscount > 0 &&
    cart.some(
      (item) => Boolean(item.product.originalPrice && item.product.originalPrice > item.product.price)
    );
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

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 overflow-hidden">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          onClick={onClose}
          className="absolute inset-0 bg-[#141413]/45 dark:bg-black/65 backdrop-blur-sm cursor-pointer"
        />

        <div className="absolute inset-y-0 right-0 max-w-full flex pl-0 sm:pl-6">
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "tween", duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="w-screen sm:max-w-md bg-[#FAF9F7] dark:bg-[#111110] text-[#141413] dark:text-[#F3F1EC] sm:border-l border-[#E6E2DA] dark:border-[#2C2A26] flex flex-col h-full shadow-2xl"
          >
            {/* Header */}
            <div className="px-6 py-5 m3-haze-bar border-b border-[#E6E2DA] dark:border-[#2C2A26] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <h3 className="font-display text-2xl font-medium text-[#141413] dark:text-[#F3F1EC]">
                  Shopping Bag
                </h3>
                <span className="font-mono text-xs text-[#66625B] dark:text-[#A7A299] tabular-nums">
                  ({totalCount})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  to="/bag"
                  onClick={onClose}
                  className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#66625B] dark:text-[#A7A299] hover:text-[#141413] dark:hover:text-[#F3F1EC] underline"
                >
                  Full Page
                </Link>
                <button
                  onClick={onClose}
                  className="p-2 text-[#66625B] dark:text-[#A7A299] hover:text-[#141413] dark:hover:text-[#F3F1EC] transition-colors cursor-pointer"
                  aria-label="Close bag"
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
                    className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-white dark:bg-[#191816]"
                  >
                    <div className="w-12 h-12 bg-[#25D366]/15 border border-[#25D366] rounded-sm flex items-center justify-center mb-6">
                      <Check className="w-5 h-5 text-[#15803D] dark:text-[#4ADE80]" />
                    </div>

                    <span className="text-[11px] uppercase tracking-[0.18em] text-[#966830] dark:text-[#C89B62] font-medium mb-2">
                      WhatsApp Concierge · {BTNX_WHATSAPP_DISPLAY}
                    </span>
                    <h4 className="font-display text-3xl font-medium text-[#141413] dark:text-[#F3F1EC] mb-3">
                      Order Ready on WhatsApp
                    </h4>
                    <p className="font-mono text-xs text-[#66625B] dark:text-[#A7A299] mb-6">
                      Reference: <strong className="text-[#141413] dark:text-[#F3F1EC]">#{orderId}</strong>
                    </p>

                    {lastWhatsappUrl && (
                      <a
                        href={lastWhatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full max-w-xs py-3.5 mb-3 bg-[#25D366] hover:bg-[#20BD5A] text-[#0B141A] font-semibold text-xs uppercase tracking-[0.14em] rounded-sm transition-colors flex items-center justify-center gap-2"
                      >
                        <MessageCircle className="w-4 h-4 fill-current" />
                        <span>Open WhatsApp Chat</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}

                    <button
                      onClick={handleSuccessClose}
                      className="w-full max-w-xs py-3.5 bg-[#141413] dark:bg-[#F3F1EC] text-[#FAF9F7] dark:text-[#141413] text-xs font-medium uppercase tracking-[0.14em] hover:bg-[#2B2A28] dark:hover:bg-[#E2DFD7] rounded-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>Continue Browsing</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </motion.div>
                ) : checkoutStep === "payment" ? (
                  <motion.div
                    key="payment"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex-1 overflow-y-auto p-6 bg-white dark:bg-[#191816] space-y-5"
                  >
                    <button
                      onClick={() => setCheckoutStep("cart")}
                      className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#66625B] dark:text-[#A7A299] hover:text-[#141413] dark:hover:text-[#F3F1EC] cursor-pointer"
                    >
                      ← Back to Bag
                    </button>

                    <div className="border-b border-[#E6E2DA] dark:border-[#2C2A26] pb-4 flex items-baseline justify-between">
                      <h4 className="font-display text-2xl font-medium text-[#141413] dark:text-[#F3F1EC]">
                        Delivery Details
                      </h4>
                      <span className="font-mono text-sm font-semibold text-[#141413] dark:text-[#F3F1EC] tabular-nums">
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
                    {/* Free Packaging Progress */}
                    {cart.length > 0 && (
                      <div className="px-6 py-4 bg-white dark:bg-[#191816] border-b border-[#E6E2DA] dark:border-[#2C2A26]">
                        <div className="flex justify-between items-center text-[11px] mb-2">
                          <span className="uppercase tracking-[0.12em] text-[#66625B] dark:text-[#A7A299]">
                            Free Nationwide Delivery
                          </span>
                          <span className="font-mono text-[#141413] dark:text-[#F3F1EC] tabular-nums">
                            {subtotal >= 150000
                              ? "Unlocked"
                              : `${formatNaira(Math.max(0, 150000 - subtotal))} away`}
                          </span>
                        </div>
                        <div className="w-full h-1 bg-[#F4F1EC] dark:bg-[#22211E] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#141413] dark:bg-[#C89B62] transition-all duration-300"
                            style={{ width: `${Math.min((subtotal / 150000) * 100, 100)}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Bag Items */}
                    <div className="flex-1 overflow-y-auto divide-y divide-[#E6E2DA] dark:divide-[#2C2A26] bg-white dark:bg-[#191816]">
                      {cart.map((item) => (
                        <div
                          key={`${item.product.id}-${item.selectedSize}-${item.selectedColor}`}
                          className="p-5 flex gap-4"
                        >
                          <div className="w-20 h-24 bg-[#F4F1EC] dark:bg-[#22211E] rounded-sm shrink-0 overflow-hidden">
                            <GalleryImage
                              src={item.product.image}
                              alt={item.product.name}
                              className="w-full h-full object-cover"
                            />
                          </div>

                          <div className="flex-1 flex flex-col justify-between min-w-0">
                            <div>
                              <div className="flex items-baseline justify-between gap-2">
                                <h4 className="text-sm font-medium text-[#141413] dark:text-[#F3F1EC] truncate">
                                  {item.product.name}
                                </h4>
                                <span className="font-mono text-xs font-medium text-[#141413] dark:text-[#F3F1EC] tabular-nums shrink-0">
                                  {formatNaira(item.product.price * item.quantity)}
                                </span>
                              </div>
                              <p className="text-[11px] text-[#66625B] dark:text-[#A7A299] mt-1">
                                Size {item.selectedSize || "M"} · {item.selectedColor || "Default"}
                              </p>
                            </div>

                            <div className="flex items-center justify-between pt-2">
                              <div className="flex items-center border border-[#E6E2DA] dark:border-[#2C2A26] bg-[#FAF9F7] dark:bg-[#22211E] rounded-sm">
                                <button
                                  onClick={() =>
                                    onUpdateQuantity(
                                      item.product.id,
                                      item.selectedSize || "M",
                                      item.selectedColor || "Default",
                                      item.quantity - 1
                                    )
                                  }
                                  className="min-w-[38px] min-h-[38px] flex items-center justify-center text-[#66625B] dark:text-[#A7A299] hover:text-[#141413] dark:hover:text-[#F3F1EC] cursor-pointer"
                                  aria-label="Decrease quantity"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="px-2.5 font-mono text-xs tabular-nums text-[#141413] dark:text-[#F3F1EC]">
                                  {item.quantity}
                                </span>
                                <button
                                  onClick={() =>
                                    onUpdateQuantity(
                                      item.product.id,
                                      item.selectedSize || "M",
                                      item.selectedColor || "Default",
                                      item.quantity + 1
                                    )
                                  }
                                  className="min-w-[38px] min-h-[38px] flex items-center justify-center text-[#66625B] dark:text-[#A7A299] hover:text-[#141413] dark:hover:text-[#F3F1EC] cursor-pointer"
                                  aria-label="Increase quantity"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              <button
                                onClick={() =>
                                  onRemoveItem(
                                    item.product.id,
                                    item.selectedSize || "M",
                                    item.selectedColor || "Default"
                                  )
                                }
                                className="min-w-[38px] min-h-[38px] flex items-center justify-center text-[#66625B] dark:text-[#A7A299] hover:text-rose-700 dark:hover:text-rose-400 cursor-pointer"
                                aria-label="Remove item"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}

                      {cart.length === 0 && (
                        <div className="py-24 px-6 text-center">
                          <ShoppingBag className="w-8 h-8 text-[#66625B] dark:text-[#A7A299] mx-auto mb-3 stroke-[1.25]" />
                          <p className="font-display text-2xl text-[#141413] dark:text-[#F3F1EC] mb-1">
                            Your bag is empty
                          </p>
                          <p className="text-xs text-[#66625B] dark:text-[#A7A299]">
                            Add pieces from the shop to get started.
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Footer Totals */}
                    {cart.length > 0 && (
                      <div className="border-t border-[#E6E2DA] dark:border-[#2C2A26] p-6 bg-[#FAF9F7] dark:bg-[#111110] space-y-4">
                        <div className="flex border border-[#E6E2DA] dark:border-[#2C2A26] bg-white dark:bg-[#22211E] rounded-sm overflow-hidden">
                          <input
                            type="text"
                            placeholder="Voucher code (e.g. BTNX50)"
                            value={voucherInput}
                            onChange={(e) => setVoucherInput(e.target.value)}
                            className="flex-1 px-3.5 py-2.5 text-xs font-mono uppercase text-[#141413] dark:text-[#F3F1EC] placeholder-[#66625B] dark:placeholder-[#A7A299] outline-none bg-transparent"
                          />
                          <button
                            onClick={handleApplyClick}
                            className="px-4 py-2.5 bg-[#141413] dark:bg-[#F3F1EC] text-[#FAF9F7] dark:text-[#141413] hover:bg-[#2B2A28] dark:hover:bg-[#E2DFD7] text-[11px] font-medium uppercase tracking-[0.12em] transition-colors cursor-pointer"
                          >
                            Apply
                          </button>
                        </div>

                        <div className="space-y-2 text-xs text-[#66625B] dark:text-[#A7A299]">
                          <div className="flex justify-between">
                            <span>Subtotal</span>
                            <span className="font-mono text-[#141413] dark:text-[#F3F1EC] tabular-nums">
                              {formatNaira(subtotal)}
                            </span>
                          </div>
                          {appliedDiscount > 0 && (
                            <>
                              <div className="flex justify-between text-[#966830] dark:text-[#C89B62]">
                                <span>Promo ({appliedCode || "50%"})</span>
                                <span className="font-mono tabular-nums">
                                  -{formatNaira(discountAmount)}
                                </span>
                              </div>
                              {hasExcludedDiscountedItems && (
                                <p className="text-[10px] text-[#8C877D] italic leading-tight">
                                  * Discount applied only to full-price items. Already discounted pieces are excluded.
                                </p>
                              )}
                            </>
                          )}
                          <div className="flex justify-between">
                            <span>Nationwide Delivery</span>
                            <span className="font-mono text-[#141413] dark:text-[#F3F1EC]">
                              {shippingFee === 0 ? "Free" : formatNaira(shippingFee)}
                            </span>
                          </div>
                          <div className="pt-2 border-t border-[#E6E2DA] dark:border-[#2C2A26] flex justify-between items-baseline text-[#141413] dark:text-[#F3F1EC]">
                            <span className="font-medium text-sm">Total</span>
                            <span className="font-mono text-lg font-medium tabular-nums">
                              {formatNaira(finalTotal)}
                            </span>
                          </div>
                        </div>

                        <button
                          onClick={handleCheckout}
                          className="w-full py-4 bg-[#141413] dark:bg-[#F3F1EC] hover:bg-[#2B2A28] dark:hover:bg-[#E2DFD7] text-[#FAF9F7] dark:text-[#141413] text-xs font-medium uppercase tracking-[0.14em] rounded-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <MessageCircle className="w-4 h-4 text-[#25D366] dark:text-[#15803D]" />
                          <span>Proceed to WhatsApp Checkout</span>
                        </button>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </div>
      </div>
    </AnimatePresence>
  );
}
