import { useState, memo, type CSSProperties } from "react";
import { Heart, Plus, Trash2 } from "lucide-react";
import { CartItem, Product } from "../types";
import { formatNaira } from "../utils/currency";
import { getDiscountPercent } from "../utils/invoice";
import { LOCAL_PRODUCT_IMAGES } from "../data";
import { useScrollReveal } from "../utils/scrollReveal";
import { getSwatchHex, getColorImage } from "../utils/colors";
import GalleryImage from "./GalleryImage";

interface ProductCardProps {
  product: Product;
  cart: CartItem[];
  isSaved: boolean;
  onOpenProduct: (product: Product) => void;
  onAddToBag: (product: Product, size?: string, color?: string) => void;
  onUpdateQuantity?: (productId: string, size: string, color: string, quantity: number) => void;
  onOpenCart?: () => void;
  onQuickAdd?: (product: Product) => void;
  isQuickAddActive?: boolean;
  onCloseQuickAdd?: () => void;
  onToggleWishlist?: (product: Product) => void;
  wishlistVariant?: "heart" | "trash";
  showInspectBadge?: boolean;
  cardId?: string;
  revealDelayMs?: number;
}

function ProductCard({
  product,
  cart: _cart,
  isSaved,
  onOpenProduct,
  onAddToBag,
  onOpenCart,
  onQuickAdd,
  isQuickAddActive = false,
  onCloseQuickAdd,
  onToggleWishlist,
  wishlistVariant = "heart",
  cardId,
  revealDelayMs = 0,
}: ProductCardProps) {
  const [hasHovered, setHasHovered] = useState(false);
  const [selectedColor, setSelectedColor] = useState<string>(product.colors?.[0] || "Default");
  const { ref: revealRef, isIn } = useScrollReveal<HTMLElement>();

  const secondaryImage =
    product.images && product.images.length > 1 && product.images[1] !== product.image
      ? product.images[1]
      : null;

  const defaultSize = product.sizes?.[0] || "M";
  const defaultColor = selectedColor || product.colors?.[0] || "Default";
  const displayImage = getColorImage(product, selectedColor);
  const discountPct = getDiscountPercent(product.price, product.originalPrice);
  const isSoldOut = product.stock === 0;

  return (
    <article
      ref={revealRef}
      id={cardId}
      onClick={() => onOpenProduct(product)}
      onMouseEnter={() => {
        if (secondaryImage && !hasHovered) setHasHovered(true);
      }}
      style={
        revealDelayMs > 0
          ? ({ "--cc-delay": `${revealDelayMs}ms` } as CSSProperties)
          : undefined
      }
      className={`group cursor-pointer flex flex-col cc-reveal${isIn ? " is-in" : ""}`}
    >
      {/* Exact ZTTW 1:1 Square Stone Media Frame */}
      <div className="relative aspect-square w-full bg-[#EFEBE3] dark:bg-[#1A1A1D] rounded-[4px] overflow-hidden">
        <GalleryImage
          src={displayImage}
          fallbackSrc={LOCAL_PRODUCT_IMAGES[product.id]}
          alt={product.name}
          className="w-full h-full object-cover object-center transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />

        {secondaryImage && hasHovered && (
          <GalleryImage
            src={secondaryImage}
            alt={`${product.name} alternate view`}
            className="absolute inset-0 z-[5] w-full h-full object-cover object-center opacity-0 group-hover:opacity-100 transition-opacity duration-300 ease-out"
          />
        )}

        {/* Top-Left ZTTW Stamp Badges */}
        <div className="absolute top-2.5 left-2.5 sm:top-3 sm:left-3 z-10 flex flex-col items-start gap-1.5 pointer-events-none">
          {isSoldOut ? (
            <span className="-rotate-3 px-2 py-0.5 bg-[#0B0B0C] text-[#F3F2EE] ring-1 ring-inset ring-white/55 font-mono text-[9.5px] sm:text-[10px] font-bold uppercase tracking-[0.08em]">
              SOLD OUT
            </span>
          ) : discountPct ? (
            <span className="px-2.5 py-1 bg-[#0B0B0C] text-[#F3F2EE] rounded-[2px] font-mono text-[9.5px] sm:text-[10px] font-semibold uppercase tracking-[0.06em]">
              {discountPct}% OFF
            </span>
          ) : product.badge ? (
            <span className="px-2.5 py-1 bg-[#0B0B0C] text-[#F3F2EE] rounded-[2px] font-mono text-[9.5px] sm:text-[10px] font-semibold uppercase tracking-[0.06em]">
              {product.badge}
            </span>
          ) : null}
        </div>

        {/* Top-Right Save / Remove Button */}
        {onToggleWishlist && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleWishlist(product);
            }}
            aria-label={
              wishlistVariant === "trash"
                ? `Remove ${product.name} from saved pieces`
                : isSaved
                ? `Remove ${product.name} from saved`
                : `Save ${product.name}`
            }
            className={`absolute top-2.5 right-2.5 sm:top-3 sm:right-3 z-10 w-8 h-8 rounded-full cc-quick-btn flex items-center justify-center transition-opacity cursor-pointer ${
              wishlistVariant === "trash" || isSaved
                ? "opacity-100"
                : "opacity-100 lg:opacity-0 lg:group-hover:opacity-100"
            }`}
          >
            {wishlistVariant === "trash" ? (
              <Trash2 className="w-3.5 h-3.5" />
            ) : (
              <Heart className={`w-3.5 h-3.5 ${isSaved ? "fill-current text-[#0B0B0C]" : ""}`} />
            )}
          </button>
        )}

        {/* Bottom-Right ZTTW Frosted Blur '+' Quick-Add Button (rotates 45deg to X when open) */}
        {!isSoldOut && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (isQuickAddActive && onCloseQuickAdd) {
                onCloseQuickAdd();
              } else if (onQuickAdd) {
                onQuickAdd(product);
              } else {
                onAddToBag(product, defaultSize, defaultColor);
                onOpenCart?.();
              }
            }}
            aria-label={isQuickAddActive ? `Close quick add for ${product.name}` : `Quick add ${product.name}`}
            aria-expanded={isQuickAddActive}
            className={`absolute bottom-2.5 right-2.5 sm:bottom-3 sm:right-3 z-10 w-8 h-8 sm:w-9 sm:h-9 rounded-full cc-quick-btn flex items-center justify-center cursor-pointer ${
              isQuickAddActive
                ? "is-open opacity-100"
                : "opacity-100 lg:opacity-0 lg:group-hover:opacity-100"
            }`}
          >
            <Plus className="cc-quick-plus w-4 h-4 stroke-[1.9]" />
          </button>
        )}
      </div>

      {/* Exact ZTTW Minimal Meta Below Media */}
      <div className="pt-2.5 sm:pt-3 space-y-1 text-left">
        <h3 className="font-display text-[11.5px] sm:text-[12.5px] font-bold uppercase tracking-[0.01em] text-[#0B0B0C] dark:text-[#F3F2EE] leading-snug group-hover:underline underline-offset-2 truncate">
          {product.name}
        </h3>

        <div className="flex items-baseline gap-2 font-mono text-[11px] sm:text-[11.5px] tabular-nums">
          <span className="text-[#0B0B0C] dark:text-[#F3F2EE] font-normal">
            {formatNaira(product.price)}
          </span>
          {product.originalPrice && product.originalPrice > product.price && (
            <span className="text-[#7A7872] dark:text-white/45 line-through text-[10.5px]">
              {formatNaira(product.originalPrice)}
            </span>
          )}
        </div>

        {/* ZTTW Product Card Circular Color Swatches */}
        {product.colors && product.colors.length > 0 && (
          <ul
            className="cc-card-swatches"
            role="list"
            aria-label={`Available colors for ${product.name}`}
            onClick={(e) => e.stopPropagation()}
          >
            {product.colors.map((color) => {
              const isSelected = selectedColor === color;
              return (
                <li key={color}>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedColor(color);
                    }}
                    title={color}
                    aria-label={`${product.name}, ${color}`}
                    aria-current={isSelected ? "true" : undefined}
                    className={`cc-card-swatch ${isSelected ? "is-selected" : ""}`}
                  >
                    <span
                      className="cc-card-swatch-dot"
                      style={{ backgroundColor: getSwatchHex(color) }}
                      aria-hidden="true"
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </article>
  );
}

export default memo(ProductCard);
