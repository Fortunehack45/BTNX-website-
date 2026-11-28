import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import { Heart, ArrowRight } from "lucide-react";
import { Product, CartItem } from "../types";
import ProductCard from "../components/ProductCard";
import { galleryContainerVariants } from "../utils/motion";

interface SavedProps {
  wishlist: Product[];
  cart: CartItem[];
  onToggleWishlist: (product: Product) => void;
  onOpenProduct: (product: Product) => void;
  onQuickAdd?: (product: Product) => void;
  activeQuickAddId?: string | null;
  onCloseQuickAdd?: () => void;
  onAddToBag: (product: Product, size?: string, color?: string) => void;
  onUpdateQuantity: (productId: string, size: string, color: string, quantity: number) => void;
  onOpenCart: () => void;
}

export default function Saved({
  wishlist,
  cart,
  onToggleWishlist,
  onOpenProduct,
  onQuickAdd,
  activeQuickAddId = null,
  onCloseQuickAdd,
  onAddToBag,
  onUpdateQuantity,
  onOpenCart,
}: SavedProps) {
  const navigate = useNavigate();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="min-h-screen bg-[#F3F2EE] dark:bg-[#0B0B0C] text-[#0B0B0C] dark:text-[#F3F2EE] pb-20">
      <div className="w-full max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#D8D5CD] dark:border-white/14">
          <div className="space-y-2">
            <h1 className="font-display text-4xl sm:text-6xl font-bold uppercase tracking-[-0.035em] leading-none">
              SAVED
            </h1>
            <p className="font-mono text-xs uppercase tracking-[0.08em] text-[#62605B] dark:text-white/60">
              {wishlist.length} {wishlist.length === 1 ? "PIECE" : "PIECES"} IN WISHLIST
            </p>
          </div>

          <button type="button" onClick={() => navigate("/shop")} className="cc-btn-outline self-start sm:self-auto">
            <span>SHOP ALL</span>
            <span className="cc-coin">
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>
        </div>

        {wishlist.length > 0 ? (
          <motion.div
            variants={galleryContainerVariants}
            initial="hidden"
            animate="visible"
            className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5"
          >
            {wishlist.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                cart={cart}
                isSaved={true}
                onOpenProduct={onOpenProduct}
                onQuickAdd={onQuickAdd}
                isQuickAddActive={activeQuickAddId === product.id}
                onCloseQuickAdd={onCloseQuickAdd}
                onAddToBag={onAddToBag}
                onUpdateQuantity={onUpdateQuantity}
                onOpenCart={onOpenCart}
                onToggleWishlist={onToggleWishlist}
                wishlistVariant="trash"
              />
            ))}
          </motion.div>
        ) : (
          <div className="py-24 text-center space-y-4">
            <Heart className="w-8 h-8 mx-auto opacity-45 stroke-[1.3]" />
            <h2 className="font-display text-3xl font-bold uppercase">NO SAVED PIECES YET</h2>
            <p className="text-sm text-[#62605B] dark:text-white/65 max-w-md mx-auto">
              Tap the heart icon on any BTNX piece to keep it saved for quick access.
            </p>
            <button type="button" onClick={() => navigate("/shop")} className="cc-btn-solid mx-auto">
              <span>EXPLORE PRODUCTS</span>
              <span className="cc-coin">
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
