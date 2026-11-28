import { useState, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Plus,
  ShoppingBag,
  Pause,
  Play,
  Check,
  Copy,
} from "lucide-react";
import { CartItem, Product } from "../types";
import {
  ATELIER_BACKDROP,
  END_YEAR_SALES,
  HERO_SLIDES,
  LOCAL_PRODUCT_IMAGES,
  NEW_ARRIVALS,
} from "../data";
import { formatNaira } from "../utils/currency";
import ProductCard from "./ProductCard";
import GalleryImage from "./GalleryImage";
import { galleryContainerVariants, EDITORIAL_VIEWPORT } from "../utils/motion";

interface ZttwHomeSectionsProps {
  products: Product[];
  cart: CartItem[];
  wishlist: Product[];
  categoryFilter: string;
  searchQuery: string;
  onCategoryFilter: (cat: string) => void;
  onResetFilter: () => void;
  onOpenProduct: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
  onAddToBag: (product: Product, size?: string, color?: string) => void;
  onOpenCart: () => void;
  onToggleWishlist: (product: Product) => void;
  onAddToast: (msg: string, type: "success" | "error" | "info") => void;
}

const FILTER_PILLS = [
  { key: "", label: "ALL" },
  { key: "Women", label: "WOMENSWEAR" },
  { key: "Men", label: "MENSWEAR" },
  { key: "under-100", label: "UNDER ₦125K" },
];

export default function ZttwHomeSections({
  products,
  cart,
  wishlist,
  categoryFilter,
  searchQuery,
  onCategoryFilter,
  onResetFilter,
  onOpenProduct,
  onQuickAdd,
  onAddToBag,
  onOpenCart,
  onToggleWishlist,
  onAddToast,
}: ZttwHomeSectionsProps) {
  const navigate = useNavigate();
  const storeProducts = Array.isArray(products) ? products : [];

  const [activeLookIdx, setActiveLookIdx] = useState(0);
  const [activeSplitIdx, setActiveSplitIdx] = useState(0);
  const [isBannerPlaying, setIsBannerPlaying] = useState(true);
  const [copiedCode, setCopiedCode] = useState(false);
  const lookbookScrollRef = useRef<HTMLDivElement>(null);

  // 1. Best Sellers (top 4 discounted / signature pieces)
  const bestSellers = (() => {
    const prioritized = [...storeProducts].sort((a, b) => {
      const aSale = a.originalPrice && a.originalPrice > a.price ? 1 : 0;
      const bSale = b.originalPrice && b.originalPrice > b.price ? 1 : 0;
      return bSale - aSale;
    });
    return prioritized.slice(0, 4);
  })();

  // 2. Filtered Latest / Seasonal Collection
  const isSearchActive = Boolean(searchQuery.trim());
  const matchesCategory = (product: Product) => {
    if (!categoryFilter) return true;
    if (categoryFilter === "under-100") return product.price <= 125000;
    if (categoryFilter === "Women") {
      return product.category.includes("Womenswear") || product.category.includes("Outerwear");
    }
    if (categoryFilter === "Men") {
      return (
        product.category.includes("Unisex") ||
        product.id === "ny-2" ||
        product.id === "ny-3" ||
        product.id === "ny-6"
      );
    }
    return true;
  };

  const latestProducts = storeProducts.filter((product) => {
    if (isSearchActive) {
      const q = searchQuery.toLowerCase().trim();
      const hit =
        product.name.toLowerCase().includes(q) ||
        product.category.toLowerCase().includes(q) ||
        (product.description || "").toLowerCase().includes(q);
      if (!hit) return false;
    }
    return matchesCategory(product);
  });

  // 3. Interactive "TRY THE LOOK" Runway Data
  const runwayLooks = [
    {
      id: "look-1",
      title: "OSUN STREET TAILORING",
      image: NEW_ARRIVALS[1]?.image || ATELIER_BACKDROP.image,
      pieces: [storeProducts[5] || storeProducts[0], storeProducts[2] || storeProducts[1]].filter(
        Boolean
      ),
      hotspots: [
        { top: "36%", left: "52%" },
        { top: "64%", left: "46%" },
      ],
    },
    {
      id: "look-2",
      title: "MODERN LAYERED FLEECE",
      image: NEW_ARRIVALS[2]?.image || HERO_SLIDES[0].image,
      pieces: [storeProducts[1] || storeProducts[0], storeProducts[4] || storeProducts[1]].filter(
        Boolean
      ),
      hotspots: [
        { top: "38%", left: "48%" },
        { top: "68%", left: "54%" },
      ],
    },
    {
      id: "look-3",
      title: "HEAVYWEIGHT ARCHIVE SET",
      image: NEW_ARRIVALS[0]?.image || ATELIER_BACKDROP.image,
      pieces: [storeProducts[0], storeProducts[3] || storeProducts[2]].filter(Boolean),
      hotspots: [
        { top: "40%", left: "50%" },
        { top: "66%", left: "44%" },
      ],
    },
  ];

  const currentLook = runwayLooks[activeLookIdx % runwayLooks.length];
  const prevLook = runwayLooks[(activeLookIdx - 1 + runwayLooks.length) % runwayLooks.length];
  const nextLook = runwayLooks[(activeLookIdx + 1) % runwayLooks.length];

  const handleAddFullLook = () => {
    if (!currentLook.pieces.length) return;
    currentLook.pieces.forEach((p) => {
      if (p && p.stock !== 0) {
        onAddToBag(p, p.sizes?.[0] || "M", p.colors?.[0] || "Default");
      }
    });
    onOpenCart();
  };

  // 4. Lookbook Carousel Frames
  const lookbookFrames = [
    { id: "lb-1", image: HERO_SLIDES[0]?.image, caption: "LOOK 01 · OSUN ATELIER" },
    { id: "lb-2", image: NEW_ARRIVALS[1]?.image, caption: "LOOK 02 · MENSWEAR EDIT" },
    { id: "lb-3", image: NEW_ARRIVALS[2]?.image, caption: "LOOK 03 · WOMENSWEAR EDIT" },
    { id: "lb-4", image: END_YEAR_SALES[0]?.image, caption: "LOOK 04 · MODERN CLASSIC" },
    { id: "lb-5", image: END_YEAR_SALES[1]?.image, caption: "LOOK 05 · HERITAGE UTILITY" },
    { id: "lb-6", image: ATELIER_BACKDROP.image, caption: "LOOK 06 · STUDIO ARCHIVE" },
  ].filter((f) => Boolean(f.image));

  const scrollLookbook = (dir: -1 | 1) => {
    if (!lookbookScrollRef.current) return;
    lookbookScrollRef.current.scrollBy({ left: dir * 380, behavior: "smooth" });
  };

  const handleCopyVoucher = () => {
    navigator.clipboard?.writeText("BTNX50").catch(() => {});
    setCopiedCode(true);
    onAddToast("Promo code BTNX50 copied — 50% off eligible items.", "success");
    setTimeout(() => setCopiedCode(false), 2500);
  };

  return (
    <div className="relative z-10 rounded-t-[28px] bg-[#F3F2EE] dark:bg-[#0B0B0C] text-[#0B0B0C] dark:text-[#F3F2EE] overflow-hidden">
      {/* SECTION 3: BEST SELLERS (4-Col ZTTW Square Grid) */}
      <section
        id="new-arrivals"
        className="w-full max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 pt-14 sm:pt-20 pb-10 sm:pb-14"
      >
        <header className="flex items-center justify-between gap-4 mb-7 sm:mb-9">
          <h2
            id="arrivals-heading"
            className="font-display text-2xl sm:text-3xl lg:text-[34px] font-bold uppercase tracking-[-0.03em]"
          >
            BEST SELLERS
          </h2>
          <Link to="/shop" className="cc-btn-outline shrink-0">
            <span>SHOP NOW</span>
            <span className="cc-coin">
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>
        </header>

        {bestSellers.length > 0 && (
          <motion.div
            variants={galleryContainerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={EDITORIAL_VIEWPORT}
            className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5"
          >
            {bestSellers.map((product) => (
              <ProductCard
                key={`best-${product.id}`}
                product={product}
                cart={cart}
                isSaved={wishlist.some((p) => p.id === product.id)}
                onOpenProduct={onOpenProduct}
                onAddToBag={onAddToBag}
                onQuickAdd={onQuickAdd}
                onOpenCart={onOpenCart}
                onToggleWishlist={onToggleWishlist}
              />
            ))}
          </motion.div>
        )}
      </section>

      {/* SECTION 4: LATEST / SEASONAL COLLECTION (4-Col ZTTW Square Grid) */}
      <section
        id="collection"
        className="w-full max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16 sm:pb-24 space-y-7"
      >
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 sm:gap-6">
            <h2
              id="collection-heading"
              className="font-display text-2xl sm:text-3xl lg:text-[34px] font-bold uppercase tracking-[-0.03em]"
            >
              LATEST
            </h2>

            <div
              className="inline-flex flex-wrap items-center gap-1.5"
              role="tablist"
              aria-label="Collection Category Filter"
            >
              {FILTER_PILLS.map((pill) => {
                const active = categoryFilter === pill.key;
                return (
                  <button
                    key={pill.label}
                    type="button"
                    onClick={() => {
                      if (pill.key === "") onResetFilter();
                      else onCategoryFilter(pill.key);
                    }}
                    className={`h-8 px-3.5 rounded-full font-mono text-[10.5px] uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                      active
                        ? "bg-[#0B0B0C] text-[#F3F2EE] dark:bg-[#F3F2EE] dark:text-[#0B0B0C] font-semibold"
                        : "border border-[#0B0B0C]/20 dark:border-white/20 text-[#0B0B0C]/75 dark:text-white/75 hover:border-[#0B0B0C] dark:hover:border-white"
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>
          </div>

          <Link to="/shop" className="cc-btn-outline self-start sm:self-auto shrink-0">
            <span>SHOP NOW</span>
            <span className="cc-coin">
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>
        </header>

        {latestProducts.length > 0 ? (
          <motion.div
            key={categoryFilter || "all"}
            id="collection-grid"
            variants={galleryContainerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={EDITORIAL_VIEWPORT}
            className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5"
          >
            {latestProducts.map((product) => (
              <ProductCard
                key={product.id}
                cardId={`collection-card-${product.id}`}
                product={product}
                cart={cart}
                isSaved={wishlist.some((p) => p.id === product.id)}
                onOpenProduct={onOpenProduct}
                onAddToBag={onAddToBag}
                onQuickAdd={onQuickAdd}
                onOpenCart={onOpenCart}
                onToggleWishlist={onToggleWishlist}
              />
            ))}
          </motion.div>
        ) : (
          <div className="py-16 text-center border border-[#D8D5CD] dark:border-white/15 rounded-2xl">
            <p className="font-display text-xl font-bold uppercase mb-2">NO MATCHING PIECES</p>
            <button type="button" onClick={onResetFilter} className="cc-btn-outline mt-2">
              <span>RESET FILTERS</span>
              <span className="cc-coin">
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          </div>
        )}
      </section>

      {/* SECTION 5: FULL-BLEED EDITORIAL CAMPAIGN BANNER (ZTTW Visual Feature) */}
      <section
        id="end-year-sale"
        className="relative w-full h-[62vh] sm:h-[74vh] min-h-[440px] bg-[#0B0B0C] overflow-hidden"
      >
        <div
          className={`w-full h-full transition-transform duration-[6000ms] ease-out ${
            isBannerPlaying ? "scale-105" : "scale-100"
          }`}
        >
          <GalleryImage
            src={ATELIER_BACKDROP.image}
            alt="BTNX Osun Campaign"
            className="w-full h-full object-cover object-center opacity-85"
          />
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0B0C]/85 via-[#0B0B0C]/25 to-transparent" />

        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-10 lg:p-14 max-w-[1720px] mx-auto flex flex-col sm:flex-row sm:items-end justify-between gap-6">
          <div className="space-y-3 max-w-xl">
            <span className="inline-block px-2.5 py-1 bg-[#FFCF00] text-[#0B0B0C] font-mono text-[10px] font-bold uppercase tracking-[0.1em]">
              SEASONAL VOUCHER · 50% OFF
            </span>
            <h2 className="font-display text-3xl sm:text-5xl font-bold uppercase tracking-[-0.035em] text-[#F3F2EE] leading-[0.98]">
              CRAFTED IN OSUN. BUILT FOR THE WORLD.
            </h2>
            <p className="text-xs sm:text-sm text-white/80 max-w-md">
              Use code <strong className="font-mono text-white">BTNX50</strong> at checkout for 50% off eligible full-price outerwear, knitwear, and heavyweight fleece.
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-3">
              <button type="button" onClick={handleCopyVoucher} className="cc-btn-light">
                <span>{copiedCode ? "COPIED: BTNX50" : "COPY CODE BTNX50"}</span>
                <span className="cc-coin">
                  {copiedCode ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </span>
              </button>
              <Link
                to="/promos"
                className="font-mono text-xs uppercase tracking-[0.1em] text-[#F3F2EE] underline underline-offset-4 hover:opacity-80"
              >
                ALL PROMO CODES →
              </Link>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsBannerPlaying((v) => !v)}
            aria-label={isBannerPlaying ? "Pause ambient motion" : "Play ambient motion"}
            className="w-9 h-9 rounded-full bg-black/55 border border-white/25 text-white flex items-center justify-center self-end cursor-pointer"
          >
            {isBannerPlaying ? (
              <Pause className="w-3.5 h-3.5" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
          </button>
        </div>
      </section>

      {/* SECTION 6: EXACT ZTTW "TRY THE LOOK" INTERACTIVE RUNWAY SPLIT */}
      {currentLook && currentLook.pieces.length > 0 && (
        <section className="w-full border-b border-[#D8D5CD] dark:border-white/12">
          <div className="w-full max-w-[1720px] mx-auto grid grid-cols-1 lg:grid-cols-12">
            {/* Left Interactive Runway Stage */}
            <div className="lg:col-span-7 px-4 sm:px-6 lg:px-10 py-12 sm:py-16 lg:border-r border-[#D8D5CD] dark:border-white/12 flex flex-col justify-between">
              <div className="space-y-1.5 mb-8">
                <h2 className="font-display text-3xl sm:text-5xl font-bold uppercase tracking-[-0.035em]">
                  TRY THE LOOK
                </h2>
                <p className="text-xs sm:text-sm text-[#62605B] dark:text-white/65 max-w-sm">
                  Styled head to toe. Open a look and tap a dot to inspect the piece.
                </p>
              </div>

              {/* 3-Card Blurred Side / Sharp Center Runway Stage */}
              <div className="relative flex items-center justify-center gap-4 sm:gap-6 py-2 overflow-hidden">
                <button
                  type="button"
                  onClick={() =>
                    setActiveLookIdx((prev) => (prev - 1 + runwayLooks.length) % runwayLooks.length)
                  }
                  aria-label="Previous look"
                  className="hidden sm:block w-1/4 aspect-[3/4] rounded-[4px] overflow-hidden opacity-55 blur-[2px] hover:opacity-80 hover:blur-none transition-all duration-300 cursor-pointer shrink-0"
                >
                  <GalleryImage
                    src={prevLook.image}
                    alt={prevLook.title}
                    className="w-full h-full object-cover"
                  />
                </button>

                <div className="relative w-full sm:w-1/2 max-w-[360px] aspect-[3/4] bg-[#EFEBE3] rounded-[4px] overflow-hidden shadow-lg shrink-0">
                  <GalleryImage
                    src={currentLook.image}
                    alt={currentLook.title}
                    className="w-full h-full object-cover"
                  />

                  {/* Interactive Numbered Hotspot Dots */}
                  {currentLook.pieces.map((piece, idx) => {
                    const pos = currentLook.hotspots[idx] || { top: "50%", left: "50%" };
                    return (
                      <button
                        key={piece.id}
                        type="button"
                        onClick={() => onQuickAdd(piece)}
                        style={{ top: pos.top, left: pos.left }}
                        aria-label={`Inspect ${piece.name}`}
                        className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white text-[#0B0B0C] font-mono text-xs font-bold shadow-md ring-4 ring-white/30 hover:scale-110 transition-transform flex items-center justify-center cursor-pointer"
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setActiveLookIdx((prev) => (prev + 1) % runwayLooks.length)}
                  aria-label="Next look"
                  className="hidden sm:block w-1/4 aspect-[3/4] rounded-[4px] overflow-hidden opacity-55 blur-[2px] hover:opacity-80 hover:blur-none transition-all duration-300 cursor-pointer shrink-0"
                >
                  <GalleryImage
                    src={nextLook.image}
                    alt={nextLook.title}
                    className="w-full h-full object-cover"
                  />
                </button>
              </div>

              {/* Runway Look Scrub Bars */}
              <div className="mt-8 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {runwayLooks.map((lk, idx) => (
                    <button
                      key={lk.id}
                      type="button"
                      onClick={() => setActiveLookIdx(idx)}
                      aria-label={`Select ${lk.title}`}
                      className="py-2 cursor-pointer"
                    >
                      <span
                        className={`block h-[2.5px] rounded-full transition-all ${
                          idx === activeLookIdx
                            ? "w-12 bg-[#0B0B0C] dark:bg-[#F3F2EE]"
                            : "w-7 bg-[#0B0B0C]/20 dark:bg-white/25"
                        }`}
                      />
                    </button>
                  ))}
                </div>
                <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#62605B] dark:text-white/60">
                  {currentLook.title}
                </span>
              </div>
            </div>

            {/* Right "IN THIS LOOK" Tagged Garments Panel */}
            <div className="lg:col-span-5 px-4 sm:px-6 lg:px-10 py-10 sm:py-16 flex flex-col justify-between bg-[#F3F2EE] dark:bg-[#0B0B0C]">
              <div>
                <div className="flex items-baseline justify-between pb-4 border-b border-[#D8D5CD] dark:border-white/12">
                  <h3 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-[-0.03em]">
                    IN THIS LOOK
                  </h3>
                  <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#62605B] dark:text-white/60">
                    {currentLook.pieces.length} PIECES
                  </span>
                </div>

                <div className="divide-y divide-[#D8D5CD] dark:divide-white/12">
                  {currentLook.pieces.map((piece, idx) => (
                    <div key={piece.id} className="py-5 flex items-center justify-between gap-4">
                      <button
                        type="button"
                        onClick={() => onOpenProduct(piece)}
                        className="flex items-center gap-4 text-left group min-w-0 cursor-pointer"
                      >
                        <div className="relative w-20 h-20 bg-[#EFEBE3] dark:bg-[#1A1A1D] rounded-[4px] overflow-hidden shrink-0">
                          <GalleryImage
                            src={piece.image}
                            fallbackSrc={LOCAL_PRODUCT_IMAGES[piece.id]}
                            alt={piece.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                          <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-white text-[#0B0B0C] font-mono text-[10px] font-bold flex items-center justify-center shadow-xs">
                            {idx + 1}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-display text-xs sm:text-sm font-bold uppercase group-hover:underline truncate">
                            {piece.name}
                          </h4>
                          <div className="flex items-baseline gap-2 font-mono text-xs tabular-nums mt-1">
                            <span>{formatNaira(piece.price)}</span>
                            {piece.originalPrice && piece.originalPrice > piece.price && (
                              <span className="text-[#7A7872] line-through text-[11px]">
                                {formatNaira(piece.originalPrice)}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => onQuickAdd(piece)}
                        aria-label={`Quick add ${piece.name}`}
                        className="w-10 h-10 rounded-full border border-[#0B0B0C]/25 dark:border-white/25 hover:bg-[#0B0B0C] hover:text-[#F3F2EE] dark:hover:bg-[#F3F2EE] dark:hover:text-[#0B0B0C] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-6 border-t border-[#D8D5CD] dark:border-white/12 space-y-4">
                <div className="flex items-baseline justify-between">
                  <div>
                    <p className="font-display text-xs font-bold uppercase">COMPLETE THE LOOK</p>
                    <p className="text-xs text-[#62605B] dark:text-white/60">Styled head to toe</p>
                  </div>
                  <span className="font-mono text-sm font-semibold tabular-nums">
                    {formatNaira(currentLook.pieces.reduce((s, p) => s + p.price, 0))}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleAddFullLook}
                  className="w-full cc-btn-solid"
                >
                  <span>ADD FULL LOOK TO CART</span>
                  <span className="cc-coin">
                    <ShoppingBag className="w-3.5 h-3.5" />
                  </span>
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* SECTION 7: 2-COLUMN SPLIT CAMPAIGN + 2x2 PRODUCT SHOWCASE (ZTTW cc-split) */}
      <section className="w-full max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          {/* Left Campaign Feature */}
          <div className="lg:col-span-6 relative min-h-[420px] sm:min-h-[540px] rounded-[6px] overflow-hidden bg-[#0B0B0C] group">
            <GalleryImage
              src={END_YEAR_SALES[activeSplitIdx]?.image || END_YEAR_SALES[0].image}
              alt={END_YEAR_SALES[activeSplitIdx]?.title || "BTNX Edit"}
              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-700"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B0B0C]/85 via-transparent to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-6 sm:p-9 space-y-3">
              <div className="flex items-center gap-2">
                {END_YEAR_SALES.map((ed, i) => (
                  <button
                    key={ed.id}
                    type="button"
                    onClick={() => setActiveSplitIdx(i)}
                    className={`px-3 py-1 rounded-full font-mono text-[10px] uppercase tracking-[0.1em] cursor-pointer ${
                      activeSplitIdx === i
                        ? "bg-[#F3F2EE] text-[#0B0B0C] font-bold"
                        : "bg-black/45 text-white/80 border border-white/20"
                    }`}
                  >
                    {ed.index}
                  </button>
                ))}
              </div>
              <h3 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-[-0.03em] text-[#F3F2EE]">
                {END_YEAR_SALES[activeSplitIdx]?.title}
              </h3>
              <p className="text-xs sm:text-sm text-white/80 max-w-md">
                {END_YEAR_SALES[activeSplitIdx]?.description}
              </p>
              <button
                type="button"
                onClick={() => navigate("/shop")}
                className="cc-btn-light mt-1"
              >
                <span>EXPLORE EDIT</span>
                <span className="cc-coin">
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>
            </div>
          </div>

          {/* Right 2x2 Always-2 Product Grid */}
          <div className="lg:col-span-6 grid grid-cols-2 gap-3.5 sm:gap-5 content-between">
            {storeProducts.slice(0, 4).map((product) => (
              <ProductCard
                key={`split-${product.id}`}
                product={product}
                cart={cart}
                isSaved={wishlist.some((p) => p.id === product.id)}
                onOpenProduct={onOpenProduct}
                onAddToBag={onAddToBag}
                onQuickAdd={onQuickAdd}
                onOpenCart={onOpenCart}
                onToggleWishlist={onToggleWishlist}
              />
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 8: HORIZONTAL LOOKBOOK / GALLERY CAROUSEL (Exact ZTTW Lookbook Strip) */}
      <section className="w-full pb-16 sm:pb-24">
        <div className="w-full max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-4 mb-7">
            <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-[-0.03em]">
              LOOKBOOK
            </h2>

            <div className="flex items-center gap-2">
              <Link to="/gallery" className="cc-btn-outline">
                <span>VIEW GALLERY</span>
                <span className="cc-coin">
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </Link>
              <button
                type="button"
                onClick={() => scrollLookbook(-1)}
                aria-label="Scroll lookbook left"
                className="hidden sm:flex w-10 h-10 rounded-full border border-[#0B0B0C]/25 dark:border-white/25 items-center justify-center hover:border-[#0B0B0C] dark:hover:border-white transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollLookbook(1)}
                aria-label="Scroll lookbook right"
                className="hidden sm:flex w-10 h-10 rounded-full border border-[#0B0B0C]/25 dark:border-white/25 items-center justify-center hover:border-[#0B0B0C] dark:hover:border-white transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            ref={lookbookScrollRef}
            className="flex gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-2"
          >
            {lookbookFrames.map((frame) => (
              <Link
                key={frame.id}
                to="/gallery"
                className="snap-start shrink-0 w-[76vw] sm:w-[360px] lg:w-[420px] aspect-[4/5] bg-[#EFEBE3] dark:bg-[#1A1A1D] rounded-[4px] overflow-hidden relative group"
              >
                <GalleryImage
                  src={frame.image}
                  alt={frame.caption}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-700"
                />
                <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/70 to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-white">
                    {frame.caption}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
