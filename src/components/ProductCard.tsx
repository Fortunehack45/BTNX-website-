import { motion } from "motion/react";
import { Heart, Plus, Trash2, Check } from "lucide-react";
import { CartItem, Product } from "../types";
import { formatNaira } from "../utils/currency";
import { getDiscountPercent } from "../utils/invoice";
import { galleryCardVariants } from "../utils/motion";
import { LOCAL_PRODUCT_IMAGES } from "../data";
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
  onToggleWishlist?: (product: Product) => void;
  wishlistVariant?: "heart" | "trash";
  showInspectBadge?: boolean;
  cardId?: string;
}

export default function ProductCard({
  product,
  cart,
  isSaved,
  onOpenProduct,
  onAddToBag,
  onOpenCart,
  onQuickAdd,
  onToggleWishlist,
  wishlistVariant = "heart",
  cardId,
}: ProductCardProps) {
  const secondaryImage =
    product.images && product.images.length > 1 && product.images[1] !== product.image
      ? product.images[1]
      : null;

  const defaultSize = product.sizes?.[0] || "M";
  const defaultColor = product.colors?.[0] || "Default";
  const matchingItems = cart.filter((item) => item.product.id === product.id);
  const totalInBag = matchingItems.reduce((sum, item) => sum + item.quantity, 0);
  const discountPct = getDiscountPercent(product.price, product.originalPrice);
  const isSoldOut = product.stock === 0;

  return (
    <motion.article
      id={cardId}
      variants={galleryCardVariants}
      onClick={() => onOpenProduct(product)}
      className="group cursor-pointer flex flex-col"
    >
      {/* Exact ZTTW 1:1 Square Stone Media Frame */}
      <div className="relative aspect-square w-full bg-[#EFEBE3] dark:bg-[#1A1A1D] rounded-[4px] overflow-hidden">
        <GalleryImage
          src={product.image}
          fallbackSrc={LOCAL_PRODUCT_IMAGES[product.id]}
          alt={product.name}
          className={`w-full h-full object-cover object-center transition-all duration-500 ease-out ${
            secondaryImage ? "group-hover:opacity-0" : "group-hover:scale-[1.03]"
          }`}
        />

        {secondaryImage && (
          <GalleryImage
            src={secondaryImage}
            alt={`${product.name} alternate view`}
            className="absolute inset-0 w-full h-full object-cover object-center opacity-0 group-hover:opacity-100 group-hover:scale-[1.03] transition-all duration-500 ease-out"
          />
        )}

        {/* Top-Left ZTTW Stamp Badges */}
        <div className="absolute top-2.5 left-2.5 sm:top-3 sm:left-3 z-10 flex flex-col items-start gap-1.5 pointer-events-none">
          {isSoldOut ? (
            <span className="-rotate-3 px-2 py-0.5 bg-[#0B0B0C] text-[#F3F2EE] ring-1 ring-inset ring-white/55 shadow-xs font-mono text-[9.5px] sm:text-[10px] font-bold uppercase tracking-[0.08em]">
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

        {/* Bottom-Right ZTTW Frosted Quick-Add '+' Button */}
        {!isSoldOut && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (onQuickAdd) {
                onQuickAdd(product);
              } else {
                onAddToBag(product, defaultSize, defaultColor);
                onOpenCart?.();
              }
            }}
            aria-label={`Quick add ${product.name}`}
            className="absolute bottom-2.5 right-2.5 sm:bottom-3 sm:right-3 z-10 w-8 h-8 sm:w-9 sm:h-9 rounded-full cc-quick-btn flex items-center justify-center opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-all cursor-pointer shadow-xs"
          >
            {totalInBag > 0 ? (
              <Check className="w-4 h-4 stroke-[2]" />
            ) : (
              <Plus className="w-4 h-4 stroke-[1.8]" />
            )}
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
      </div>
    </motion.article>
  );
}
