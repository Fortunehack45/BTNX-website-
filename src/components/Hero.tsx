import { useState, useEffect, useRef, useMemo } from "react";
import { ArrowRight, Pause, Play } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { HERO_SLIDES, HeroSlide, LOCAL_PRODUCT_IMAGES, HERO_MEDIA } from "../data";
import { Product } from "../types";
import GalleryImage from "./GalleryImage";
import { loadCachedSiteContent, subscribeSiteContent } from "../utils/siteContent";

interface HeroProps {
  onOpenProduct?: (product: Product) => void;
  products?: Product[];
}

const TAPE_PHRASES = [
  "BTNX TO THE WORLD",
  "NEW SEASON DROP",
  "NATIONWIDE DELIVERY",
  "THE WORLD IS YOURS",
  "BTNX TO THE WORLD",
  "NEW SEASON DROP",
  "NATIONWIDE DELIVERY",
  "THE WORLD IS YOURS",
];

function computeSlides(
  sourceProducts?: Product[]
): { slides: HeroSlide[]; map: Record<string, Product> } {
  const list = sourceProducts || [];
  const pinned = list.filter((p) => Boolean(p.isPinnedHero));
  if (pinned.length === 0) {
    if (sourceProducts && sourceProducts.length === 0) {
      return {
        slides: [
          {
            id: "slide-empty",
            lookNumber: "NEW DROP",
            title: "BTNX TO THE WORLD",
            subtitle: "Heavyweight Fits · Nationwide Delivery",
            image: HERO_MEDIA.image,
            alt: "BTNX Collection",
          },
        ],
        map: {},
      };
    }
    return { slides: HERO_SLIDES, map: {} };
  }
  const sorted = [...pinned].sort((a, b) => (a.heroOrder ?? 0) - (b.heroOrder ?? 0));
  const dynamicSlides: HeroSlide[] = sorted.map((prod, idx) => {
    const localFallback = prod.id ? LOCAL_PRODUCT_IMAGES[prod.id] : undefined;
    const slideImg =
      prod.heroImage && !prod.heroImage.includes("/og/")
        ? prod.heroImage
        : prod.image && !prod.image.includes("/og/")
        ? prod.image
        : localFallback || prod.heroImage || prod.image;

    return {
      id: `hero-pinned-${prod.id}`,
      lookNumber: prod.heroLookNumber || `LOOK 0${idx + 1}`,
      title: prod.heroHeadline || prod.name,
      subtitle: prod.heroSubheadline || `${prod.category} · Featured Drop`,
      image: slideImg,
      alt: prod.name,
      productId: prod.id,
    };
  });
  const map: Record<string, Product> = {};
  sorted.forEach((p) => {
    map[p.id] = p;
  });
  return { slides: dynamicSlides, map };
}

export default function Hero({ onOpenProduct, products }: HeroProps) {
  const navigate = useNavigate();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [heroTape, setHeroTape] = useState<string[]>(() => loadCachedSiteContent().heroTape);
  const touchStartX = useRef<number | null>(null);
  const stickyRef = useRef<HTMLDivElement | null>(null);
  const heroRef = useRef<HTMLElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const mediaRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const navRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return subscribeSiteContent((content) => {
      setHeroTape(content.heroTape);
    });
  }, []);

  const repeatedTapePhrases = useMemo(() => {
    const base = heroTape.length > 0 ? heroTape : TAPE_PHRASES;
    const out: string[] = [];
    while (out.length < 8) {
      out.push(...base);
    }
    return out;
  }, [heroTape]);

  const { slides, map: pinnedProductsMap } = useMemo(() => computeSlides(products), [products]);

  const visibleSlides = slides.slice(0, 4);
  const totalSlides = visibleSlides.length || 1;
  const safeIndex = activeIndex % totalSlides;
  const currentSlide = visibleSlides[safeIndex] || HERO_SLIDES[0];

  useEffect(() => {
    if (isPaused || totalSlides <= 1) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % totalSlides);
    }, 5000);
    return () => clearInterval(timer);
  }, [isPaused, totalSlides]);

  useEffect(() => {
    const heroEl = heroRef.current;
    const stickyEl = stickyRef.current;
    const frameEl = frameRef.current;
    const mediaEl = mediaRef.current;
    const contentEl = contentRef.current;
    if (!heroEl || !stickyEl || !frameEl || !mediaEl || !contentEl) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motionQuery.matches) {
      heroEl.classList.remove("is-covered");
      frameEl.style.transform = "";
      mediaEl.style.transform = "";
      contentEl.style.transform = "";
      contentEl.style.opacity = "";
      if (navRef.current) navRef.current.style.opacity = "";
      return;
    }

    let cachedHeight = heroEl.offsetHeight || window.innerHeight || 1;
    let cachedStartY = 0;

    const measure = () => {
      cachedHeight = heroEl.offsetHeight || window.innerHeight || 1;
      const mainEl = stickyEl.parentElement;
      if (mainEl) {
        const marginTop = parseFloat(window.getComputedStyle(stickyEl).marginTop) || 0;
        const mainDocTop = mainEl.getBoundingClientRect().top + window.scrollY;
        cachedStartY = Math.max(0, mainDocTop + marginTop);
      } else {
        cachedStartY = 0;
      }
    };

    let rafId: number | null = null;
    let lastP = -1;

    const applyTransforms = () => {
      rafId = null;
      const scrolled = Math.max(0, window.scrollY - cachedStartY);
      const p = Math.max(0, Math.min(1, scrolled / cachedHeight));
      if (Math.abs(p - lastP) < 0.0005) return;
      lastP = p;

      const frameScale = 1 - p * 0.055;
      const mediaScale = 1.06 - p * 0.06;
      const contentY = -p * 48;
      const contentOpacity = Math.max(0, 1 - p * 1.65);
      const navOpacity = Math.max(0, 1 - p * 2.1);

      frameEl.style.transform = `translate3d(0, 0, 0) scale3d(${frameScale.toFixed(4)}, ${frameScale.toFixed(4)}, 1)`;
      mediaEl.style.transform = `translate3d(0, 0, 0) scale3d(${mediaScale.toFixed(4)}, ${mediaScale.toFixed(4)}, 1)`;
      contentEl.style.transform = `translate3d(0, ${contentY.toFixed(2)}px, 0)`;
      contentEl.style.opacity = contentOpacity.toFixed(3);
      if (navRef.current) {
        navRef.current.style.opacity = navOpacity.toFixed(3);
      }

      heroEl.classList.toggle("is-inset", p > 0.004);
      heroEl.classList.toggle("is-covered", p >= 0.999);
    };

    const scheduleUpdate = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(applyTransforms);
    };

    const handleResize = () => {
      measure();
      lastP = -1;
      scheduleUpdate();
    };

    measure();
    applyTransforms();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", handleResize, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(handleResize);
      ro.observe(heroEl);
    }

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", handleResize);
      ro?.disconnect();
    };
  }, []);

  const handleInspectSlide = () => {
    if (currentSlide.productId && onOpenProduct) {
      const target =
        pinnedProductsMap[currentSlide.productId] ||
        products?.find((p) => p.id === currentSlide.productId);
      if (target) {
        onOpenProduct(target);
        return;
      }
    }
    navigate("/shop");
  };

  return (
    <>
      <div ref={stickyRef} className="cc-hero-sticky -mt-[70px] sm:-mt-[78px] bg-[#0B0B0C]">
        {/* 1. Exact ZTTW Sticky Scroll-Inset Hero Carousel */}
        <section
          ref={heroRef}
          id="hero-section"
          onTouchStart={(e) => {
            touchStartX.current = e.touches[0].clientX;
          }}
          onTouchEnd={(e) => {
            if (touchStartX.current !== null) {
              const delta = e.changedTouches[0].clientX - touchStartX.current;
              if (Math.abs(delta) > 40) {
                if (delta < 0) setActiveIndex((prev) => (prev + 1) % totalSlides);
                else setActiveIndex((prev) => (prev - 1 + totalSlides) % totalSlides);
              }
            }
            touchStartX.current = null;
          }}
          className="cc-hero select-none"
          aria-roledescription="carousel"
          aria-label="BTNX featured drops"
        >
          <div ref={frameRef} onClick={handleInspectSlide} className="cc-hero__frame cursor-pointer">
            <div ref={mediaRef} className="cc-hero__media">
              <GalleryImage
                key={currentSlide.id}
                priority
                src={currentSlide.image}
                fallbackSrc={
                  currentSlide.productId ? LOCAL_PRODUCT_IMAGES[currentSlide.productId] : undefined
                }
                alt={currentSlide.alt}
                id="hero-bg-img"
                className="w-full h-full object-cover object-center"
              />
            </div>

            {/* Subtle Dark Editorial Scrims */}
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B0B0C]/80 via-[#0B0B0C]/18 to-[#0B0B0C]/25 pointer-events-none" />
          </div>

          {/* Bottom-Left Headline + ZTTW Coin Pill CTA & Bottom-Right Progress Scrub Bars */}
          <div className="absolute inset-x-0 bottom-0 z-10 w-full max-w-[1720px] mx-auto px-4 sm:px-7 lg:px-10 pb-12 sm:pb-16 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
            <div ref={contentRef} className="cc-hero__content space-y-3 sm:space-y-4 max-w-2xl">
            <div className="space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/80">
                {currentSlide.subtitle}
              </p>
              <h1
                id="hero-headline"
                className="font-display text-[clamp(2.25rem,6vw,4.75rem)] font-bold uppercase leading-[0.95] tracking-[-0.035em] text-[#F3F2EE]"
              >
                {currentSlide.title}
              </h1>
            </div>

            <div className="pt-1 flex flex-wrap items-center gap-3">
              <button
                type="button"
                id="hero-explore-btn"
                onClick={handleInspectSlide}
                className="cc-btn-light"
              >
                <span>SHOP LATEST</span>
                <span className="cc-coin">
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>
            </div>
          </div>

          {/* ZTTW Bottom-Right 4-Bar Progress Scrubs + Pause Button */}
          {totalSlides > 1 && (
            <div ref={navRef} className="cc-hero__nav flex items-center gap-3 self-start sm:self-end">
              <div className="flex items-center gap-2" role="group" aria-label="Hero slides">
                {visibleSlides.map((slide, idx) => {
                  const active = idx === safeIndex;
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      aria-label={`Slide ${idx + 1}`}
                      className="py-2 cursor-pointer"
                    >
                      <span className="block w-8 sm:w-10 h-[2.5px] rounded-full bg-white/30 overflow-hidden">
                        <span
                          className={`block h-full bg-white transition-transform duration-300 origin-left ${
                            active ? "scale-x-100" : idx < safeIndex ? "scale-x-100 opacity-60" : "scale-x-0"
                          }`}
                        />
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setIsPaused((p) => !p)}
                aria-label={isPaused ? "Play slideshow" : "Pause slideshow"}
                className="w-7 h-7 rounded-full flex items-center justify-center text-white/85 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
              >
                {isPaused ? (
                  <Play className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Pause className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          )}
        </div>
      </section>
      </div>

      {/* 2. Exact ZTTW Tilted Brand Tape Marquee Gliding Over the Sticky Hero/Sheet Seam */}
      <div
        id="hero-marquee-bar"
        className="cc-tape-wrap cc-marquee-wrap"
      >
        <div className="w-[106%] -ml-[3%] -rotate-[1.4deg] bg-[#0B0B0C] border-y border-white/15 py-2.5 sm:py-3 shadow-lg pointer-events-auto will-change-transform">
          <div className="cc-marquee-track items-center" style={{ ["--marquee-dur" as any]: "28s" }}>
            {[0, 1].map((dup) => (
              <div key={dup} className="flex items-center shrink-0" aria-hidden={dup === 1}>
                {repeatedTapePhrases.map((phrase, i) => (
                  <span
                    key={`${dup}-${i}`}
                    className="inline-flex items-center font-display text-sm sm:text-base font-bold uppercase tracking-[-0.01em] text-[#F3F2EE] whitespace-nowrap"
                  >
                    <span className="px-4 sm:px-6">{phrase}</span>
                    <span className="text-white/70 text-xs" aria-hidden="true">
                      ✦
                    </span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
