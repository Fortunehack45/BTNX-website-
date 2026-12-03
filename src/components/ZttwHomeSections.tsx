import React, { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { CartItem, Product } from "../types";
import {
  ATELIER_BACKDROP,
  END_YEAR_SALES,
  HERO_SLIDES,
  NEW_ARRIVALS,
} from "../data";
import ProductCard from "./ProductCard";
import GalleryImage from "./GalleryImage";
import RunwaySection, { RunwayLook } from "./RunwaySection";
import {
  loadCachedSiteContent,
  subscribeSiteContent,
  StorefrontSiteContent,
} from "../utils/siteContent";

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
  activeQuickAddId?: string | null;
  onCloseQuickAdd?: () => void;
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
  activeQuickAddId = null,
  onCloseQuickAdd,
  onAddToBag,
  onOpenCart,
  onToggleWishlist,
  onAddToast: _onAddToast,
}: ZttwHomeSectionsProps) {
  const navigate = useNavigate();
  const storeProducts = Array.isArray(products) ? products : [];

  const [activeSplitIdx, setActiveSplitIdx] = useState(0);
  const [siteContent, setSiteContent] = useState<StorefrontSiteContent>(() =>
    loadCachedSiteContent()
  );
  const lookbookScrollRef = useRef<HTMLDivElement>(null);
  const featureSectionRef = useRef<HTMLElement>(null);
  const featureFrameRef = useRef<HTMLDivElement>(null);
  const featureMediaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return subscribeSiteContent((next) => {
      setSiteContent(next);
    });
  }, []);

  // 1. Best Sellers (top 4 discounted / signature pieces)
  const bestSellers = [...storeProducts]
    .sort((a, b) => {
      const aSale = a.originalPrice && a.originalPrice > a.price ? 1 : 0;
      const bSale = b.originalPrice && b.originalPrice > b.price ? 1 : 0;
      return bSale - aSale;
    })
    .slice(0, 4);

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

  // 3. ZTTW Orbital Blur-Slide "TRY THE LOOK" Runway Looks (4 looks -> 8-slot 3D ring)
  const runwayLooks: RunwayLook[] = [
    {
      id: "look-1",
      title: "BTNX STREET TAILORING",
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
    {
      id: "look-4",
      title: "THE MODERN CLASSIC",
      image: END_YEAR_SALES[0]?.image || HERO_SLIDES[0].image,
      pieces: [storeProducts[4] || storeProducts[0], storeProducts[5] || storeProducts[1]].filter(
        Boolean
      ),
      hotspots: [
        { top: "34%", left: "48%" },
        { top: "62%", left: "56%" },
      ],
    },
  ];

  // 4. Lookbook Carousel Frames & Split Edits (live from Admin CMS)
  const splitEdits =
    siteContent.splitEdits && siteContent.splitEdits.length > 0
      ? siteContent.splitEdits
      : END_YEAR_SALES;
  const safeSplitIdx = activeSplitIdx % Math.max(1, splitEdits.length);
  const activeSplitEdit = splitEdits[safeSplitIdx] || splitEdits[0];
  const lookbookFrames = siteContent.lookbookFrames.filter((f) => Boolean(f.image));

  const scrollLookbook = (dir: -1 | 1) => {
    if (!lookbookScrollRef.current) return;
    lookbookScrollRef.current.scrollBy({ left: dir * 380, behavior: "smooth" });
  };

  // ZTTW Section 5 Feature Scrub ("enter"): smoothly expands inset frame -> full-bleed on scroll
  useEffect(() => {
    const sectionEl = featureSectionRef.current;
    const frameEl = featureFrameRef.current;
    const mediaEl = featureMediaRef.current;
    if (!sectionEl || !frameEl || !mediaEl) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motionQuery.matches) {
      frameEl.style.transform = "";
      mediaEl.style.transform = "";
      return;
    }

    let cachedTop = 0;
    let cachedHeight = 560;
    let cachedVh = window.innerHeight || 800;

    const measure = () => {
      cachedVh = window.innerHeight || 800;
      const rect = sectionEl.getBoundingClientRect();
      cachedTop = rect.top + window.scrollY;
      cachedHeight = rect.height || 560;
    };

    let rafId: number | null = null;
    let lastP = -1;

    const applyScrub = () => {
      rafId = null;
      const denom = Math.max(1, Math.min(cachedHeight, cachedVh));
      const p = Math.max(0, Math.min(1, (window.scrollY + cachedVh - cachedTop) / denom));
      if (Math.abs(p - lastP) < 0.0005) return;
      lastP = p;

      const scaleX = 0.86 + p * 0.14;
      const scaleY = 0.82 + p * 0.18;
      const mediaScale = 1.06 - p * 0.06;

      frameEl.style.transform = `translate3d(0, 0, 0) scale3d(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)}, 1)`;
      mediaEl.style.transform = `translate3d(0, 0, 0) scale3d(${mediaScale.toFixed(4)}, ${mediaScale.toFixed(4)}, 1)`;
      frameEl.classList.toggle("is-full", p >= 0.996);
    };

    const scheduleUpdate = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(applyScrub);
    };

    const handleResize = () => {
      measure();
      lastP = -1;
      scheduleUpdate();
    };

    measure();
    applyScrub();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", handleResize, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && sectionEl.parentElement) {
      ro = new ResizeObserver(handleResize);
      ro.observe(sectionEl.parentElement);
    }

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", handleResize);
      ro?.disconnect();
    };
  }, []);

  return (
    <div className="cc-sheet bg-[#F3F2EE] dark:bg-[#0B0B0C] text-[#0B0B0C] dark:text-[#F3F2EE] overflow-x-clip">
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
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
            {bestSellers.map((product, idx) => (
              <ProductCard
                key={`best-${product.id}`}
                product={product}
                cart={cart}
                isSaved={wishlist.some((p) => p.id === product.id)}
                onOpenProduct={onOpenProduct}
                onAddToBag={onAddToBag}
                onQuickAdd={onQuickAdd}
                isQuickAddActive={activeQuickAddId === product.id}
                onCloseQuickAdd={onCloseQuickAdd}
                onOpenCart={onOpenCart}
                onToggleWishlist={onToggleWishlist}
                revealDelayMs={(idx % 4) * 75}
              />
            ))}
          </div>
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
          <div id="collection-grid" className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
            {latestProducts.map((product, idx) => (
              <ProductCard
                key={product.id}
                cardId={`collection-card-${product.id}`}
                product={product}
                cart={cart}
                isSaved={wishlist.some((p) => p.id === product.id)}
                onOpenProduct={onOpenProduct}
                onAddToBag={onAddToBag}
                onQuickAdd={onQuickAdd}
                isQuickAddActive={activeQuickAddId === product.id}
                onCloseQuickAdd={onCloseQuickAdd}
                onOpenCart={onOpenCart}
                onToggleWishlist={onToggleWishlist}
                revealDelayMs={(idx % 4) * 75}
              />
            ))}
          </div>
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

      {/* SECTION 5: PLAIN FULL-BLEED EDITORIAL FEATURE (Editable Image or Video from Admin) */}
      <section
        id="end-year-sale"
        ref={featureSectionRef}
        className="cc-video-feature"
        aria-label={siteContent.featureMedia.alt || "BTNX Campaign Visual"}
      >
        <div ref={featureFrameRef} className="cc-video-feature__frame">
          <div ref={featureMediaRef} className="cc-video-feature__media">
            {siteContent.featureMedia.type === "video" ? (
              <video
                src={siteContent.featureMedia.url}
                autoPlay
                loop
                muted
                playsInline
                className="w-full h-full object-cover object-center"
              />
            ) : (
              <GalleryImage
                src={siteContent.featureMedia.url || ATELIER_BACKDROP.image}
                fallbackSrc={ATELIER_BACKDROP.image}
                alt={siteContent.featureMedia.alt || "BTNX Campaign Visual"}
                className="w-full h-full object-cover object-center"
              />
            )}
          </div>
        </div>
      </section>

      {/* SECTION 6: ZTTW ORBITAL BLUR-SLIDE "TRY THE LOOK" RUNWAY */}
      <RunwaySection
        looks={runwayLooks}
        cart={cart}
        onOpenProduct={onOpenProduct}
        onAddToBag={onAddToBag}
        onOpenCart={onOpenCart}
      />

      {/* SECTION 7: 2-COLUMN SPLIT CAMPAIGN + 2x2 PRODUCT SHOWCASE */}
      <section className="w-full max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          <div className="lg:col-span-6 relative min-h-[420px] sm:min-h-[540px] rounded-[6px] overflow-hidden bg-[#0B0B0C] group">
            <GalleryImage
              src={activeSplitEdit?.image || END_YEAR_SALES[0].image}
              fallbackSrc={END_YEAR_SALES[0].image}
              alt={activeSplitEdit?.title || "BTNX Edit"}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B0B0C]/85 via-transparent to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-6 sm:p-9 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {splitEdits.map((ed, i) => (
                  <button
                    key={ed.id}
                    type="button"
                    onClick={() => setActiveSplitIdx(i)}
                    className={`px-3 py-1 rounded-full font-mono text-[10px] uppercase tracking-[0.1em] cursor-pointer ${
                      safeSplitIdx === i
                        ? "bg-[#F3F2EE] text-[#0B0B0C] font-bold"
                        : "bg-black/55 text-white/80 border border-white/20"
                    }`}
                  >
                    {ed.index}
                  </button>
                ))}
              </div>
              <h3 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-[-0.03em] text-[#F3F2EE]">
                {activeSplitEdit?.title}
              </h3>
              <p className="text-xs sm:text-sm text-white/80 max-w-md">
                {activeSplitEdit?.description}
              </p>
              <button
                type="button"
                onClick={() =>
                  navigate(
                    activeSplitEdit?.href && activeSplitEdit.href.startsWith("/")
                      ? activeSplitEdit.href
                      : "/shop"
                  )
                }
                className="cc-btn-light mt-1"
              >
                <span>{(activeSplitEdit?.buttonText || "EXPLORE EDIT").toUpperCase()}</span>
                <span className="cc-coin">
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 grid grid-cols-2 gap-3.5 sm:gap-5 content-between">
            {storeProducts.slice(0, 4).map((product, idx) => (
              <ProductCard
                key={`split-${product.id}`}
                product={product}
                cart={cart}
                isSaved={wishlist.some((p) => p.id === product.id)}
                onOpenProduct={onOpenProduct}
                onAddToBag={onAddToBag}
                onQuickAdd={onQuickAdd}
                isQuickAddActive={activeQuickAddId === product.id}
                onCloseQuickAdd={onCloseQuickAdd}
                onOpenCart={onOpenCart}
                onToggleWishlist={onToggleWishlist}
                revealDelayMs={(idx % 2) * 85}
              />
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 8: HORIZONTAL LOOKBOOK / GALLERY CAROUSEL */}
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
                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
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
