import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { X, ShoppingBag } from "lucide-react";
import { Product } from "../types";
import { LOCAL_PRODUCT_IMAGES } from "../data";
import { formatNaira } from "../utils/currency";
import { getSwatchHex, getColorImage } from "../utils/colors";
import GalleryImage from "./GalleryImage";

interface QuickAddDrawerProps {
  product: Product | null;
  onClose: () => void;
  onAddToBag: (product: Product, size: string, color: string) => void;
  onOpenCartDrawer: () => void;
  onOpenFullDetails: (product: Product) => void;
}

const STANDARD_SIZES = ["XS", "S", "M", "L", "XL", "2XL"];

export default function QuickAddDrawer({
  product,
  onClose,
  onAddToBag,
  onOpenCartDrawer,
  onOpenFullDetails,
}: QuickAddDrawerProps) {
  const [selectedSize, setSelectedSize] = useState("M");
  const [selectedColor, setSelectedColor] = useState("Default");
  const lastProductRef = useRef<Product | null>(product);
  if (product) {
    lastProductRef.current = product;
  }
  const activeProduct = product ?? lastProductRef.current;

  useEffect(() => {
    if (product) {
      setSelectedSize(product.sizes?.[0] || "M");
      setSelectedColor(product.colors?.[0] || "Default");
    }
  }, [product]);

  const availableSizes =
    activeProduct?.sizes && activeProduct.sizes.length > 0
      ? activeProduct.sizes
      : ["S", "M", "L", "XL"];
  const displaySizes = Array.from(new Set([...STANDARD_SIZES, ...availableSizes])).filter((sz) =>
    sz === "XS" ? availableSizes.includes("XS") : true
  );
  const isSoldOut = activeProduct?.stock === 0;

  const handleConfirmAdd = () => {
    if (!activeProduct || isSoldOut) return;
    onAddToBag(activeProduct, selectedSize, selectedColor);
    onClose();
    onOpenCartDrawer();
  };

  return (
    <AnimatePresence>
      {Boolean(product && activeProduct) && activeProduct && (
        <div key="quick-add-shell" className="fixed inset-0 z-[65] overflow-hidden">
          <motion.div
            key="quick-add-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={onClose}
            className="fixed inset-0 bg-[#0B0B0C]/60 cursor-pointer"
          />

          <motion.aside
            key="quick-add-panel"
            initial={{ x: "104%" }}
            animate={{ x: 0 }}
            exit={{ x: "104%" }}
            transition={{ type: "tween", duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
            style={{ willChange: "transform" }}
            className="fixed top-3 bottom-3 right-3 w-[calc(100vw-24px)] sm:w-[460px] rounded-[20px] cc-glass-drawer flex flex-col justify-between overflow-hidden z-10"
            role="dialog"
            aria-modal="true"
            aria-label={`Quick add ${activeProduct.name}`}
          >
            {/* Header */}
            <div className="px-6 py-4.5 border-b border-white/12 flex items-center justify-between gap-4 shrink-0">
              <h3 className="font-display text-lg sm:text-xl font-bold uppercase tracking-[-0.02em] text-[#F3F2EE] truncate">
                {activeProduct.name}
              </h3>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close quick add"
                className="w-9 h-9 rounded-full flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              <div className="aspect-[4/3] sm:aspect-square max-h-[300px] w-full bg-[#EFEBE3] rounded-2xl overflow-hidden mx-auto">
                <GalleryImage
                  src={getColorImage(activeProduct, selectedColor)}
                  fallbackSrc={LOCAL_PRODUCT_IMAGES[activeProduct.id]}
                  alt={activeProduct.name}
                  className="w-full h-full object-cover object-center"
                />
              </div>

              <div className="flex items-baseline gap-2.5 font-mono text-base sm:text-lg tabular-nums">
                <span className="font-semibold text-[#F3F2EE]">
                  {formatNaira(activeProduct.price)}
                </span>
                {activeProduct.originalPrice && activeProduct.originalPrice > activeProduct.price && (
                  <span className="text-sm text-white/50 line-through">
                    {formatNaira(activeProduct.originalPrice)}
                  </span>
                )}
              </div>

              {/* Size Selector (Exact ZTTW Style with Diagonal Strikethrough for Unavailable Sizes) */}
              <div className="space-y-2.5">
                <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-white/75">
                  SIZE : <strong className="text-[#F3F2EE]">{selectedSize}</strong>
                </p>
                <div className="flex flex-wrap gap-2">
                  {displaySizes.map((sz) => {
                    const available = availableSizes.includes(sz) && !isSoldOut;
                    const selected = selectedSize === sz && available;
                    return (
                      <button
                        key={sz}
                        type="button"
                        disabled={!available}
                        onClick={() => available && setSelectedSize(sz)}
                        className={`min-w-[52px] h-11 px-3 rounded-md font-mono text-xs uppercase transition-colors ${
                          selected
                            ? "bg-[#F3F2EE] text-[#0B0B0C] font-bold border border-[#F3F2EE] cursor-pointer"
                            : available
                            ? "bg-transparent text-[#F3F2EE] border border-white/30 hover:border-white cursor-pointer"
                            : "bg-transparent text-white/35 border border-dashed border-white/20 cc-size-soldout cursor-not-allowed"
                        }`}
                      >
                        {sz}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Color Selector */}
              {activeProduct.colors && activeProduct.colors.length > 0 && (
                <div className="space-y-2.5">
                  <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-white/75">
                    COLOR : <strong className="text-[#F3F2EE]">{selectedColor.toUpperCase()}</strong>
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {activeProduct.colors.map((color) => {
                      const active = selectedColor === color;
                      return (
                        <button
                          key={color}
                          type="button"
                          onClick={() => setSelectedColor(color)}
                          title={color}
                          aria-label={`Select color ${color}`}
                          className={`w-9 h-9 rounded-full p-0.5 transition-shadow cursor-pointer ${
                            active ? "ring-2 ring-[#F3F2EE]" : "ring-1 ring-white/25 hover:ring-white/60"
                          }`}
                        >
                          <span
                            className="block w-full h-full rounded-full border border-black/20"
                            style={{ backgroundColor: getSwatchHex(color) }}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenFullDetails(activeProduct);
                  }}
                  className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#F3F2EE] underline underline-offset-4 hover:opacity-75 cursor-pointer"
                >
                  VIEW FULL DETAILS
                </button>
              </div>
            </div>

            {/* Sticky Bottom Add-to-Cart Bar */}
            <div className="px-6 py-4 border-t border-white/12 shrink-0">
              <button
                type="button"
                disabled={isSoldOut}
                onClick={handleConfirmAdd}
                className="w-full h-[52px] px-5 rounded-xl bg-[#0B0B0C] hover:bg-black text-[#F3F2EE] border border-white/12 flex items-center justify-between font-display text-xs font-bold uppercase tracking-[0.08em] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <span>{isSoldOut ? "SOLD OUT" : "ADD TO CART"}</span>
                <span className="w-8 h-8 rounded-full bg-[#F3F2EE] text-[#0B0B0C] flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-4 h-4 stroke-[1.8]" />
                </span>
              </button>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
