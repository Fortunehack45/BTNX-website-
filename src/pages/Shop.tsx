import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import { Product, CartItem } from "../types";
import { formatNaira } from "../utils/currency";
import { SlidersHorizontal, X, Check, Columns2, LayoutGrid } from "lucide-react";
import ProductCard from "../components/ProductCard";
import CustomSelect from "../components/CustomSelect";
import { getSwatchHex } from "../utils/colors";
import { galleryContainerVariants } from "../utils/motion";

interface ShopProps {
  cart: CartItem[];
  onOpenProduct: (product: Product) => void;
  onQuickAdd?: (product: Product) => void;
  activeQuickAddId?: string | null;
  onCloseQuickAdd?: () => void;
  onAddToBag: (product: Product, size?: string, color?: string) => void;
  onUpdateQuantity: (productId: string, size: string, color: string, quantity: number) => void;
  onAddToast: (message: string, type: "success" | "error" | "info") => void;
  onOpenCart: () => void;
  wishlist?: Product[];
  onToggleWishlist?: (product: Product) => void;
  globalSearchQuery?: string;
  products?: Product[];
  isLoading?: boolean;
}

const CATEGORIES = [
  "All Pieces",
  "Outerwear",
  "Tops & Knitwear",
  "Jersey & Fleece",
  "Unisex",
  "On Sale",
];

const COLLECTION_TAGS = [
  "Limited Run",
  "New Season",
  "Core Essential",
  "Classic",
  "Signature",
];

export default function Shop({
  cart,
  onOpenProduct,
  onQuickAdd,
  activeQuickAddId = null,
  onCloseQuickAdd,
  onAddToBag,
  onUpdateQuantity,
  onAddToast,
  onOpenCart,
  wishlist = [],
  onToggleWishlist,
  globalSearchQuery = "",
  products = [],
  isLoading = false,
}: ShopProps) {
  const storeProducts = Array.isArray(products) ? products : [];
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQuery = searchParams.get("q") || "";

  const [searchQuery, setSearchQuery] = useState(urlQuery || globalSearchQuery);
  const [gridMode, setGridMode] = useState<"large" | "compact">("compact");
  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false);
  const [availabilityFilter, setAvailabilityFilter] = useState<"all" | "in_stock" | "out_of_stock">(
    "all"
  );

  const [categoryFilter, setCategoryFilter] = useState(() => {
    try {
      const saved = sessionStorage.getItem("btnx_shop_filters");
      return saved ? JSON.parse(saved).categoryFilter || "All Pieces" : "All Pieces";
    } catch {
      return "All Pieces";
    }
  });

  const [badgeFilter, setBadgeFilter] = useState(() => {
    try {
      const saved = sessionStorage.getItem("btnx_shop_filters");
      return saved ? JSON.parse(saved).badgeFilter || "" : "";
    } catch {
      return "";
    }
  });

  const [colorFilter, setColorFilter] = useState(() => {
    try {
      const saved = sessionStorage.getItem("btnx_shop_filters");
      return saved ? JSON.parse(saved).colorFilter || "" : "";
    } catch {
      return "";
    }
  });

  const [minPrice, setMinPrice] = useState<number>(() => {
    try {
      const saved = sessionStorage.getItem("btnx_shop_filters");
      return saved ? Number(JSON.parse(saved).minPrice ?? 0) : 0;
    } catch {
      return 0;
    }
  });

  const [maxPrice, setMaxPrice] = useState<number>(() => {
    try {
      const saved = sessionStorage.getItem("btnx_shop_filters");
      if (saved) {
        const val = Number(JSON.parse(saved).maxPrice);
        if (val && val > 150) return val;
      }
      return 500000;
    } catch {
      return 500000;
    }
  });

  const [sortBy, setSortBy] = useState<string>(() => {
    try {
      const saved = sessionStorage.getItem("btnx_shop_filters");
      return saved ? JSON.parse(saved).sortBy || "featured" : "featured";
    } catch {
      return "featured";
    }
  });

  useEffect(() => {
    setSearchQuery(urlQuery || globalSearchQuery);
  }, [urlQuery, globalSearchQuery]);

  useEffect(() => {
    try {
      sessionStorage.setItem(
        "btnx_shop_filters",
        JSON.stringify({ categoryFilter, badgeFilter, colorFilter, minPrice, maxPrice, sortBy })
      );
    } catch {}
  }, [categoryFilter, badgeFilter, colorFilter, minPrice, maxPrice, sortBy]);

  const handleResetFilters = () => {
    setSearchQuery("");
    setCategoryFilter("All Pieces");
    setBadgeFilter("");
    setColorFilter("");
    setAvailabilityFilter("all");
    setMinPrice(0);
    setMaxPrice(500000);
    setSortBy("featured");
    if (searchParams.has("q")) {
      const next = new URLSearchParams(searchParams);
      next.delete("q");
      setSearchParams(next, { replace: true });
    }
    try {
      sessionStorage.removeItem("btnx_shop_filters");
    } catch {}
    onAddToast("Filters cleared.", "info");
  };

  const matchesCategoryName = (product: Product, cat: string) => {
    if (cat === "All Pieces") return true;
    if (cat === "On Sale")
      return Boolean(product.originalPrice && product.originalPrice > product.price);
    const combined = `${product.category} ${product.name} ${product.description}`.toLowerCase();
    if (cat === "Outerwear") {
      return (
        combined.includes("outerwear") ||
        combined.includes("jacket") ||
        combined.includes("overshirt") ||
        combined.includes("leather")
      );
    }
    if (cat === "Tops & Knitwear") {
      return (
        combined.includes("knitwear") ||
        combined.includes("cardigan") ||
        combined.includes("crewneck") ||
        combined.includes("pullover")
      );
    }
    if (cat === "Jersey & Fleece") {
      return (
        combined.includes("fleece") || combined.includes("jersey") || combined.includes("hoodie")
      );
    }
    if (cat === "Unisex") {
      return combined.includes("unisex") || product.id === "ny-3" || product.id === "ny-4";
    }
    return true;
  };

  const inStockCount = storeProducts.filter((p) => p.stock !== 0).length;
  const outOfStockCount = storeProducts.filter((p) => p.stock === 0).length;

  const availableColors = Array.from(
    new Set(
      storeProducts.flatMap((p) => p.colors || []).map((c) => c.trim()).filter(Boolean)
    )
  );

  const filteredProducts = storeProducts.filter((product) => {
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      product.name.toLowerCase().includes(q) ||
      product.category.toLowerCase().includes(q) ||
      (product.description || "").toLowerCase().includes(q);

    if (!matchesSearch) return false;
    if (availabilityFilter === "in_stock" && product.stock === 0) return false;
    if (availabilityFilter === "out_of_stock" && product.stock !== 0) return false;
    if (product.price < minPrice || product.price > maxPrice) return false;
    if (badgeFilter && product.badge !== badgeFilter) return false;
    if (
      colorFilter &&
      !(product.colors || []).some((c) => c.trim().toLowerCase() === colorFilter.toLowerCase())
    ) {
      return false;
    }

    return matchesCategoryName(product, categoryFilter);
  });

  const sortedProducts = [...filteredProducts].sort((a, b) => {
    if (sortBy === "price-asc") return a.price - b.price;
    if (sortBy === "price-desc") return b.price - a.price;
    if (sortBy === "name-asc") return a.name.localeCompare(b.name);
    if (sortBy === "name-desc") return b.name.localeCompare(a.name);
    return 0;
  });

  const activeFilterCount =
    (categoryFilter !== "All Pieces" ? 1 : 0) +
    (badgeFilter !== "" ? 1 : 0) +
    (colorFilter !== "" ? 1 : 0) +
    (availabilityFilter !== "all" ? 1 : 0) +
    (minPrice > 0 || maxPrice < 500000 ? 1 : 0) +
    (searchQuery.trim() ? 1 : 0);

  const pageHeading =
    categoryFilter !== "All Pieces" ? categoryFilter.toUpperCase() : "PRODUCTS";

  return (
    <div className="min-h-screen bg-[#F3F2EE] dark:bg-[#0B0B0C] text-[#0B0B0C] dark:text-[#F3F2EE] pb-20">
      <div className="w-full max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12">
        {/* 1. ZTTW Oversized Heading + 2-Button Grid Density Switcher */}
        <div className="space-y-5 pb-6">
          <h1 className="font-display text-4xl sm:text-6xl lg:text-[64px] font-bold uppercase tracking-[-0.035em] leading-none">
            {pageHeading}
          </h1>

          <div className="flex items-center gap-2" role="group" aria-label="Grid view density">
            <button
              type="button"
              onClick={() => setGridMode("large")}
              aria-label="Larger images"
              aria-pressed={gridMode === "large"}
              className={`w-10 h-10 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                gridMode === "large"
                  ? "bg-[#0B0B0C] text-[#F3F2EE] border-[#0B0B0C] dark:bg-[#F3F2EE] dark:text-[#0B0B0C] dark:border-[#F3F2EE]"
                  : "border-[#0B0B0C]/25 dark:border-white/25 text-[#0B0B0C]/70 dark:text-white/70 hover:border-[#0B0B0C] dark:hover:border-white"
              }`}
            >
              <Columns2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setGridMode("compact")}
              aria-label="More products per row"
              aria-pressed={gridMode === "compact"}
              className={`w-10 h-10 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                gridMode === "compact"
                  ? "bg-[#0B0B0C] text-[#F3F2EE] border-[#0B0B0C] dark:bg-[#F3F2EE] dark:text-[#0B0B0C] dark:border-[#F3F2EE]"
                  : "border-[#0B0B0C]/25 dark:border-white/25 text-[#0B0B0C]/70 dark:text-white/70 hover:border-[#0B0B0C] dark:hover:border-white"
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 2. Exact ZTTW Hairline Filter & Sort Toolbar */}
        <div className="py-3.5 border-y border-[#D8D5CD] dark:border-white/14 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() => setIsFilterDrawerOpen(true)}
              className="h-10 px-5 rounded-full border border-[#0B0B0C]/55 dark:border-white/35 hover:bg-[#0B0B0C] hover:text-[#F3F2EE] dark:hover:bg-[#F3F2EE] dark:hover:text-[#0B0B0C] inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.06em] transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>FILTER{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}</span>
            </button>

            <span className="font-mono text-xs uppercase tracking-[0.06em] text-[#62605B] dark:text-white/60 tabular-nums">
              {sortedProducts.length} {sortedProducts.length === 1 ? "PRODUCT" : "PRODUCTS"}
            </span>

            {searchQuery.trim() && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0B0B0C]/8 dark:bg-white/12 font-mono text-[10.5px] uppercase">
                <span>&ldquo;{searchQuery.trim()}&rdquo;</span>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    if (searchParams.has("q")) {
                      const next = new URLSearchParams(searchParams);
                      next.delete("q");
                      setSearchParams(next, { replace: true });
                    }
                  }}
                  aria-label="Clear search filter"
                  className="cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="font-mono text-[10.5px] uppercase tracking-[0.08em] underline underline-offset-4 hover:opacity-70 cursor-pointer"
              >
                CLEAR ALL
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden sm:inline font-mono text-[11px] uppercase tracking-[0.08em] text-[#62605B] dark:text-white/60">
              SORT
            </span>
            <div className="w-52 sm:w-58">
              <CustomSelect
                pill
                size="sm"
                ariaLabel="Sort products"
                value={sortBy}
                onChange={setSortBy}
                options={[
                  { value: "featured", label: "FEATURED" },
                  { value: "name-asc", label: "ALPHABETICALLY, A-Z" },
                  { value: "price-asc", label: "PRICE, LOW TO HIGH" },
                  { value: "price-desc", label: "PRICE, HIGH TO LOW" },
                ]}
              />
            </div>
          </div>
        </div>

        {/* 3. Product Grid */}
        <div className="pt-7 sm:pt-9">
          {isLoading && storeProducts.length === 0 ? (
            <div className="py-24 text-center">
              <div className="inline-block w-7 h-7 border-2 border-[#0B0B0C] dark:border-[#F3F2EE] border-t-transparent rounded-full animate-spin mb-4" />
              <p className="font-display text-xl font-bold uppercase">LOADING CATALOG...</p>
            </div>
          ) : sortedProducts.length > 0 ? (
            <motion.div
              key={`${categoryFilter}-${badgeFilter}-${sortBy}-${gridMode}`}
              variants={galleryContainerVariants}
              initial="hidden"
              animate="visible"
              className={
                gridMode === "large"
                  ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6"
                  : "grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5"
              }
            >
              {sortedProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  cart={cart}
                  isSaved={wishlist.some((p) => p.id === product.id)}
                  onOpenProduct={onOpenProduct}
                  onQuickAdd={onQuickAdd}
                  isQuickAddActive={activeQuickAddId === product.id}
                  onCloseQuickAdd={onCloseQuickAdd}
                  onAddToBag={onAddToBag}
                  onUpdateQuantity={onUpdateQuantity}
                  onOpenCart={onOpenCart}
                  onToggleWishlist={onToggleWishlist}
                />
              ))}
            </motion.div>
          ) : (
            <div className="py-24 text-center space-y-4">
              <p className="font-display text-3xl font-bold uppercase">NO MATCHING PRODUCTS</p>
              <p className="text-sm text-[#62605B] dark:text-white/65 max-w-sm mx-auto">
                Adjust your price range, availability, or category filters to view available BTNX pieces.
              </p>
              <button
                type="button"
                onClick={handleResetFilters}
                className="cc-btn-solid mx-auto"
              >
                <span>CLEAR ALL FILTERS</span>
                <span className="cc-coin">
                  <X className="w-3.5 h-3.5" />
                </span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 4. Exact ZTTW 12px-Inset Left Floating Dark-Glass FILTER Drawer */}
      <AnimatePresence>
        {isFilterDrawerOpen && (
          <div className="fixed inset-0 z-[65]">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsFilterDrawerOpen(false)}
              className="fixed inset-0 bg-[#0B0B0C]/58 cursor-pointer"
            />

            <motion.aside
              initial={{ x: "-105%" }}
              animate={{ x: 0 }}
              exit={{ x: "-105%" }}
              transition={{ type: "tween", duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="fixed top-3 bottom-3 left-3 w-[calc(100vw-24px)] sm:w-[400px] rounded-[20px] cc-glass-drawer flex flex-col justify-between overflow-hidden z-10"
              role="dialog"
              aria-modal="true"
              aria-label="Filter products"
            >
              {/* Header */}
              <div className="px-6 py-4.5 border-b border-white/12 flex items-center justify-between">
                <h2 className="font-display text-2xl font-bold uppercase tracking-[-0.03em] text-[#F3F2EE]">
                  FILTER
                </h2>
                <button
                  type="button"
                  onClick={() => setIsFilterDrawerOpen(false)}
                  aria-label="Close filters"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Filter Groups */}
              <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6 divide-y divide-white/12">
                {/* Availability */}
                <div className="space-y-3">
                  <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-white/70">
                    AVAILABILITY
                  </p>
                  <div className="space-y-2.5">
                    {[
                      { key: "in_stock", label: `In stock (${inStockCount})` },
                      { key: "out_of_stock", label: `Out of stock (${outOfStockCount})` },
                    ].map((opt) => {
                      const checked = availabilityFilter === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() =>
                            setAvailabilityFilter(
                              checked ? "all" : (opt.key as "in_stock" | "out_of_stock")
                            )
                          }
                          className="w-full flex items-center gap-3 text-sm text-[#F3F2EE] cursor-pointer"
                        >
                          <span
                            className={`w-5 h-5 rounded-xs border flex items-center justify-center transition-colors ${
                              checked
                                ? "bg-[#F3F2EE] border-[#F3F2EE] text-[#0B0B0C]"
                                : "bg-white/90 border-white/60 text-transparent"
                            }`}
                          >
                            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                          </span>
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Price */}
                <div className="pt-5 space-y-3">
                  <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-white/70">
                    PRICE (₦)
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-mono text-[10px] uppercase tracking-[0.08em] text-white/60 mb-1.5">
                        FROM
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={5000}
                        value={minPrice || ""}
                        placeholder="0"
                        onChange={(e) => setMinPrice(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full h-11 px-3.5 rounded-xl bg-transparent border border-white/30 focus:border-white font-mono text-xs text-[#F3F2EE] placeholder-white/40 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-mono text-[10px] uppercase tracking-[0.08em] text-white/60 mb-1.5">
                        TO
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={5000}
                        value={maxPrice >= 500000 ? "" : maxPrice}
                        placeholder="500000"
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setMaxPrice(v > 0 ? v : 500000);
                        }}
                        className="w-full h-11 px-3.5 rounded-xl bg-transparent border border-white/30 focus:border-white font-mono text-xs text-[#F3F2EE] placeholder-white/40 outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Category */}
                <div className="pt-5 space-y-3">
                  <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-white/70">
                    CATEGORY
                  </p>
                  <div className="space-y-2">
                    {CATEGORIES.map((cat) => {
                      const active = categoryFilter === cat;
                      const count = storeProducts.filter((p) => matchesCategoryName(p, cat)).length;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setCategoryFilter(cat)}
                          className="w-full flex items-center justify-between py-1 text-left text-sm text-[#F3F2EE] cursor-pointer"
                        >
                          <span className="flex items-center gap-3">
                            <span
                              className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                                active ? "border-[#F3F2EE] bg-[#F3F2EE]" : "border-white/40"
                              }`}
                            >
                              {active && <span className="w-1.5 h-1.5 rounded-full bg-[#0B0B0C]" />}
                            </span>
                            <span className={active ? "font-bold" : "text-white/80"}>{cat}</span>
                          </span>
                          <span className="font-mono text-xs text-white/55">({count})</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Release Tags */}
                <div className="pt-5 space-y-3">
                  <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-white/70">
                    EDITION
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {COLLECTION_TAGS.map((tag) => {
                      const active = badgeFilter === tag;
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setBadgeFilter(active ? "" : tag)}
                          className={`px-3 py-1.5 rounded-full font-mono text-[10.5px] uppercase tracking-[0.06em] border transition-colors cursor-pointer ${
                            active
                              ? "bg-[#F3F2EE] text-[#0B0B0C] border-[#F3F2EE] font-semibold"
                              : "border-white/25 text-white/80 hover:border-white"
                          }`}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Color Filter */}
                {availableColors.length > 0 && (
                  <div className="pt-5 space-y-3">
                    <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-white/70">
                      COLOR
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {availableColors.map((color) => {
                        const active = colorFilter.toLowerCase() === color.toLowerCase();
                        return (
                          <button
                            key={color}
                            type="button"
                            onClick={() => setColorFilter(active ? "" : color)}
                            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full font-mono text-[10.5px] uppercase tracking-[0.06em] border transition-colors cursor-pointer ${
                              active
                                ? "bg-[#F3F2EE] text-[#0B0B0C] border-[#F3F2EE] font-semibold"
                                : "border-white/25 text-white/80 hover:border-white"
                            }`}
                          >
                            <span
                              className="w-3 h-3 rounded-full border border-white/30 shrink-0"
                              style={{ backgroundColor: getSwatchHex(color) }}
                            />
                            <span>{color}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Sticky Footer */}
              <div className="px-6 py-4 border-t border-white/12 flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="font-mono text-xs uppercase tracking-[0.08em] text-[#F3F2EE] underline underline-offset-4 hover:opacity-75 cursor-pointer"
                >
                  CLEAR ALL
                </button>
                <button
                  type="button"
                  onClick={() => setIsFilterDrawerOpen(false)}
                  className="px-6 h-11 rounded-full bg-[#0B0B0C] hover:bg-black text-[#F3F2EE] border border-white/15 font-display text-xs font-bold uppercase tracking-[0.08em] cursor-pointer"
                >
                  VIEW RESULTS ({sortedProducts.length})
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
