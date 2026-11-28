import React, { useState, useEffect, useLayoutEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Plus,
  ShoppingBag,
  Pause,
  Play,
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
  onAddToast: _onAddToast,
}: ZttwHomeSectionsProps) {
  const navigate = useNavigate();
  const storeProducts = Array.isArray(products) ? products : [];

  // Infinite 3-Look Auto-Sliding Runway State (Tripled Track: 9 slots, centered at index 3..5)
  const [trackIdx, setTrackIdx] = useState(3);
  const [isTransitioning, setIsTransitioning] = useState(true);
  const [isRunwayPlaying, setIsRunwayPlaying] = useState(true);
  const [isHoveringRunway, setIsHoveringRunway] = useState(false);

  const [activeSplitIdx, setActiveSplitIdx] = useState(0);
  const lookbookScrollRef = useRef<HTMLDivElement>(null);
  const runwayTouchStartX = useRef<number | null>(null);
  const featureSectionRef = useRef<HTMLElement>(null);
  const featureFrameRef = useRef<HTMLDivElement>(null);
  const featureMediaRef = useRef<HTMLDivElement>(null);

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

  // 3. Interactive Infinite Auto-Sliding "TRY THE LOOK" Runway Data (3 Looks)
  const runwayLooks = [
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
  ];

  const lookCount = runwayLooks.length; // 3
  const infiniteLooks = [...runwayLooks, ...runwayLooks, ...runwayLooks]; // 9 slots
  const activeLookIdx = ((trackIdx % lookCount) + lookCount) % lookCount;
  const currentLook = runwayLooks[activeLookIdx];

  // Auto-advance infinite 3-image slide every 3.4s (pauses on hover, touch, or hidden tab)
  useEffect(() => {
    if (!isRunwayPlaying || isHoveringRunway) return;
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      setIsTransitioning(true);
      setTrackIdx((prev) => (prev >= lookCount * 2 + 1 ? lookCount : prev + 1));
    }, 3400);
    return () => clearInterval(timer);
  }, [isRunwayPlaying, isHoveringRunway, lookCount]);

  // Synchronous pre-paint guard so trackIdx never drifts past clone bounds
  useLayoutEffect(() => {
    if (trackIdx >= lookCount * 2 + 2 || trackIdx <= 0) {
      setIsTransitioning(false);
      setTrackIdx(lookCount + activeLookIdx);
    }
  }, [trackIdx, lookCount, activeLookIdx]);

  const handleRunwayTransitionEnd = (e: React.TransitionEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || e.propertyName !== "transform") return;
    if (trackIdx >= lookCount * 2) {
      setIsTransitioning(false);
      setTrackIdx((prev) => prev - lookCount);
    } else if (trackIdx < lookCount) {
      setIsTransitioning(false);
      setTrackIdx((prev) => prev + lookCount);
    }
  };

  const stepRunway = (delta: -1 | 1) => {
    setIsTransitioning(true);
    setTrackIdx((prev) => {
      const next = prev + delta;
      if (next >= lookCount * 2 + 2) return lookCount + 1;
      if (next <= 0) return lookCount * 2 - 1;
      return next;
    });
  };

  const goToLook = (targetModIdx: number) => {
    setIsTransitioning(true);
    setTrackIdx((prev) => {
      const currentMod = ((prev % lookCount) + lookCount) % lookCount;
      const diff = targetModIdx - currentMod;
      const candidate = prev + diff;
      if (candidate >= lookCount && candidate < lookCount * 2) return candidate;
      return lookCount + targetModIdx;
    });
  };

  const handleAddFullLook = () => {
    if (!currentLook?.pieces.length) return;
    currentLook.pieces.forEach((p) => {
      if (p && p.stock !== 0) {
        onAddToBag(p, p.sizes?.[0] || "M", p.colors?.[0] || "Default");
      }
    });
    onOpenCart();
  };

  // 4. Lookbook Carousel Frames
  const lookbookFrames = [
    { id: "lb-1", image: HERO_SLIDES[0]?.image, caption: "LOOK 01 · BTNX ATELIER" },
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

  // ZTTW Section 5 Feature Scrub ("enter"): smoothly expands inset frame -> full-bleed on scroll
  useEffect(() => {
    const sectionEl = featureSectionRef.current;
    const frameEl = featureFrameRef.current;
    const mediaEl = featureMediaRef.current;
    if (!sectionEl || !frameEl || !mediaEl) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motionQuery.matches) {
      frameEl.classList.add("is-full");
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

      {/* SECTION 5: PLAIN FULL-BLEED EDITORIAL FEATURE (ZTTW Video Section Placeholder with Enter Scrub) */}
      <section
        id="end-year-sale"
        ref={featureSectionRef}
        className="cc-video-feature"
        aria-label="BTNX Campaign Visual"
      >
        <div ref={featureFrameRef} className="cc-video-feature__frame">
          <div ref={featureMediaRef} className="cc-video-feature__media">
            <GalleryImage
              src={ATELIER_BACKDROP.image}
              alt="BTNX Campaign Visual"
              className="w-full h-full object-cover object-center"
            />
          </div>
        </div>
      </section>

      {/* SECTION 6: AUTO-SLIDING INFINITE 3-IMAGE "TRY THE LOOK" RUNWAY */}
      {currentLook && currentLook.pieces.length > 0 && (
        <section className="w-full border-b border-[#D8D5CD] dark:border-white/12">
          <div className="w-full max-w-[1720px] mx-auto grid grid-cols-1 lg:grid-cols-12">
            {/* Left Auto-Playing Infinite 3-Look Runway Stage */}
            <div
              onMouseEnter={() => setIsHoveringRunway(true)}
              onMouseLeave={() => setIsHoveringRunway(false)}
              onTouchStart={(e) => {
                runwayTouchStartX.current = e.touches[0].clientX;
                setIsHoveringRunway(true);
              }}
              onTouchEnd={(e) => {
                if (runwayTouchStartX.current !== null) {
                  const delta = e.changedTouches[0].clientX - runwayTouchStartX.current;
                  if (Math.abs(delta) > 36) {
                    stepRunway(delta < 0 ? 1 : -1);
                  }
                }
                runwayTouchStartX.current = null;
                setIsHoveringRunway(false);
              }}
              onTouchCancel={() => {
                runwayTouchStartX.current = null;
                setIsHoveringRunway(false);
              }}
              className="lg:col-span-7 px-4 sm:px-6 lg:px-10 py-12 sm:py-16 lg:border-r border-[#D8D5CD] dark:border-white/12 flex flex-col justify-between overflow-hidden"
            >
              <div className="flex items-start justify-between gap-4 mb-8">
                <div className="space-y-1.5">
                  <h2 className="font-display text-3xl sm:text-5xl font-bold uppercase tracking-[-0.035em]">
                    TRY THE LOOK
                  </h2>
                  <p className="text-xs sm:text-sm text-[#62605B] dark:text-white/65 max-w-sm">
                    Full-fit rotation. Tap any pin or swipe between fits to cop the whole look.
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => stepRunway(-1)}
                    aria-label="Previous look"
                    className="w-9 h-9 rounded-full border border-[#0B0B0C]/25 dark:border-white/25 flex items-center justify-center hover:border-[#0B0B0C] dark:hover:border-white transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => stepRunway(1)}
                    aria-label="Next look"
                    className="w-9 h-9 rounded-full border border-[#0B0B0C]/25 dark:border-white/25 flex items-center justify-center hover:border-[#0B0B0C] dark:hover:border-white transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Hardware-Accelerated Infinite 3-Look Track */}
              <div className="cc-runway-stage relative w-full overflow-hidden py-3 select-none">
                <div
                  onTransitionEnd={handleRunwayTransitionEnd}
                  style={{
                    transform: `translate3d(calc(var(--rw-offset) - (${trackIdx} * var(--rw-item))), 0, 0)`,
                    transition: isTransitioning
                      ? "transform 680ms cubic-bezier(0.22, 1, 0.36, 1)"
                      : "none",
                  }}
                  className="flex items-center will-change-transform"
                >
                  {infiniteLooks.map((lk, idx) => {
                    const isCenter = idx === trackIdx;
                    return (
                      <div
                        key={`${lk.id}-${idx}`}
                        style={{ width: "var(--rw-item)" }}
                        className="shrink-0 px-2 sm:px-3"
                      >
                        <div
                          onClick={() => {
                            if (!isCenter) {
                              setIsTransitioning(true);
                              setTrackIdx(idx);
                            }
                          }}
                          style={{ backfaceVisibility: "hidden" }}
                          className={`relative aspect-[3/4] bg-[#EFEBE3] dark:bg-[#1A1A1D] rounded-[4px] overflow-hidden will-change-transform ${
                            isTransitioning
                              ? "transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                              : ""
                          } ${
                            isCenter
                              ? "scale-100 opacity-100"
                              : "scale-[0.86] opacity-50 hover:opacity-75 cursor-pointer"
                          }`}
                        >
                          <GalleryImage
                            src={lk.image}
                            alt={lk.title}
                            className="w-full h-full object-cover"
                          />

                          {/* Numbered Hotspot Pins on Active Center Look */}
                          {isCenter &&
                            lk.pieces.map((piece, pIdx) => {
                              const pos = lk.hotspots[pIdx] || { top: "50%", left: "50%" };
                              return (
                                <button
                                  key={piece.id}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onQuickAdd(piece);
                                  }}
                                  style={{ top: pos.top, left: pos.left }}
                                  aria-label={`Inspect ${piece.name}`}
                                  className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white text-[#0B0B0C] font-mono text-xs font-bold shadow-md ring-4 ring-white/30 hover:scale-110 transition-transform flex items-center justify-center cursor-pointer"
                                >
                                  {pIdx + 1}
                                </button>
                              );
                            })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Runway Scrub Bars + Play/Pause Control */}
              <div className="mt-7 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  {runwayLooks.map((lk, idx) => {
                    const active = idx === activeLookIdx;
                    return (
                      <button
                        key={lk.id}
                        type="button"
                        onClick={() => goToLook(idx)}
                        aria-label={`Select ${lk.title}`}
                        className="py-2 cursor-pointer"
                      >
                        <span
                          className={`block h-[2.5px] rounded-full transition-[width,background-color] duration-200 ${
                            active
                              ? "w-12 bg-[#0B0B0C] dark:bg-[#F3F2EE]"
                              : "w-7 bg-[#0B0B0C]/20 dark:bg-white/25"
                          }`}
                        />
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setIsRunwayPlaying((p) => !p)}
                    aria-label={isRunwayPlaying ? "Pause look carousel" : "Play look carousel"}
                    className="w-7 h-7 rounded-full flex items-center justify-center text-[#0B0B0C]/70 dark:text-white/70 hover:text-[#0B0B0C] dark:hover:text-white cursor-pointer"
                  >
                    {isRunwayPlaying ? (
                      <Pause className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current" />
                    )}
                  </button>
                </div>

                <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#62605B] dark:text-white/60 truncate">
                  0{activeLookIdx + 1} / 0{lookCount} · {currentLook.title}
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

      {/* SECTION 7: 2-COLUMN SPLIT CAMPAIGN + 2x2 PRODUCT SHOWCASE */}
      <section className="w-full max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          <div className="lg:col-span-6 relative min-h-[420px] sm:min-h-[540px] rounded-[6px] overflow-hidden bg-[#0B0B0C] group">
            <GalleryImage
              src={END_YEAR_SALES[activeSplitIdx]?.image || END_YEAR_SALES[0].image}
              alt={END_YEAR_SALES[activeSplitIdx]?.title || "BTNX Edit"}
              className="w-full h-full object-cover"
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
                        : "bg-black/55 text-white/80 border border-white/20"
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
