import { useState, useEffect, useRef } from "react";
import { ArrowRight, Pause, Play } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import { HERO_SLIDES, HeroSlide, LOCAL_PRODUCT_IMAGES, HERO_MEDIA } from "../data";
import { Product } from "../types";
import GalleryImage from "./GalleryImage";
import { db } from "../lib/firebase";
import { collection, query, where, onSnapshot } from "firebase/firestore";

interface HeroProps {
  onOpenProduct?: (product: Product) => void;
  products?: Product[];
}

const TAPE_PHRASES = [
  "THE WORLD IS YOURS",
  "OSUN TO THE WORLD",
  "BTNX ATELIER",
  "ZERO COMPROMISE",
  "THE WORLD IS YOURS",
  "OSUN TO THE WORLD",
  "BTNX ATELIER",
  "ZERO COMPROMISE",
];

export default function Hero({ onOpenProduct, products }: HeroProps) {
  const navigate = useNavigate();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const getPinnedSlides = (
    sourceProducts?: Product[]
  ): { slides: HeroSlide[]; map: Record<string, Product> } => {
    const list = sourceProducts || [];
    const pinned = list.filter((p) => Boolean(p.isPinnedHero));
    if (pinned.length === 0) {
      if (sourceProducts && sourceProducts.length === 0) {
        return {
          slides: [
            {
              id: "slide-empty",
              lookNumber: "BTNX ATELIER",
              title: "OSUN TO THE WORLD",
              subtitle: "BTNX Store · Nationwide Delivery",
              image: HERO_MEDIA.image,
              alt: "BTNX Collection",
            },
          ],
          map: {},
        };
      }
      return { slides: HERO_SLIDES, map: {} };
    }
    pinned.sort((a, b) => (a.heroOrder ?? 0) - (b.heroOrder ?? 0));
    const dynamicSlides: HeroSlide[] = pinned.map((prod, idx) => {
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
    pinned.forEach((p) => {
      map[p.id] = p;
    });
    return { slides: dynamicSlides, map };
  };

  const initialPinned = getPinnedSlides(products);
  const [slides, setSlides] = useState<HeroSlide[]>(initialPinned.slides);
  const [pinnedProductsMap, setPinnedProductsMap] = useState<Record<string, Product>>(
    initialPinned.map
  );
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (products && products.length > 0) {
      const res = getPinnedSlides(products);
      if (res.slides.length > 0 && res.slides !== HERO_SLIDES) {
        setSlides(res.slides);
        setPinnedProductsMap(res.map);
      }
    }
  }, [products]);

  useEffect(() => {
    try {
      const q = query(collection(db, "products"), where("isPinnedHero", "==", true));
      const unsubscribe = onSnapshot(
        q,
        (snapshot) => {
          if (!snapshot.empty) {
            const fetched = snapshot.docs.map((d) => ({
              id: d.id,
              ...d.data(),
            })) as Product[];
            const res = getPinnedSlides(fetched);
            setPinnedProductsMap(res.map);
            setSlides(res.slides);
            setActiveIndex(0);
          }
        },
        () => {}
      );
      return () => unsubscribe();
    } catch {}
  }, []);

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
    <div className="relative bg-[#0B0B0C] -mt-[70px] sm:-mt-[78px]">
      {/* 1. Exact ZTTW Fullscreen Bleed Hero Carousel */}
      <section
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
        className="relative w-full h-[84vh] sm:h-[90vh] lg:h-[93vh] min-h-[560px] bg-[#0B0B0C] overflow-hidden select-none"
        aria-roledescription="carousel"
        aria-label="BTNX featured drops"
      >
        <AnimatePresence initial={false}>
          <motion.div
            key={currentSlide.id}
            initial={{ opacity: 0, scale: 1.03 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            onClick={handleInspectSlide}
            className="absolute inset-0 cursor-pointer"
          >
            <GalleryImage
              src={currentSlide.image}
              fallbackSrc={
                currentSlide.productId ? LOCAL_PRODUCT_IMAGES[currentSlide.productId] : undefined
              }
              alt={currentSlide.alt}
              id="hero-bg-img"
              className="w-full h-full object-cover object-center"
            />
          </motion.div>
        </AnimatePresence>

        {/* Subtle Dark Editorial Scrims */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0B0C]/80 via-[#0B0B0C]/18 to-[#0B0B0C]/25 pointer-events-none" />

        {/* Bottom-Left Headline + ZTTW Coin Pill CTA & Bottom-Right Progress Scrub Bars */}
        <div className="absolute inset-x-0 bottom-0 z-10 w-full max-w-[1720px] mx-auto px-4 sm:px-7 lg:px-10 pb-12 sm:pb-16 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
          <div className="space-y-3 sm:space-y-4 max-w-2xl">
            <AnimatePresence mode="wait">
              <motion.div
                key={currentSlide.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-2"
              >
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/80">
                  {currentSlide.subtitle}
                </p>
                <h1
                  id="hero-headline"
                  className="font-display text-[clamp(2.25rem,6vw,4.75rem)] font-bold uppercase leading-[0.95] tracking-[-0.035em] text-[#F3F2EE]"
                >
                  {currentSlide.title}
                </h1>
              </motion.div>
            </AnimatePresence>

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
            <div className="flex items-center gap-3 self-start sm:self-end">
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
                          className={`block h-full bg-white transition-all duration-500 ${
                            active ? "w-full" : idx < safeIndex ? "w-full opacity-60" : "w-0"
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
                {isPaused ? <Play className="w-3.5 h-3.5 fill-current" /> : <Pause className="w-3.5 h-3.5" />}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 2. Exact ZTTW Tilted Brand Tape Marquee Overlapping the Hero/Sheet Seam */}
      <div
        id="hero-marquee-bar"
        className="relative z-20 -mt-5 -mb-5 overflow-hidden py-3 pointer-events-auto cc-marquee-wrap"
      >
        <div className="w-[106%] -ml-[3%] -rotate-[1.35deg] bg-[#0B0B0C] border-y border-white/15 py-2.5 sm:py-3 shadow-xl">
          <div className="cc-marquee-track items-center" style={{ ["--marquee-dur" as any]: "28s" }}>
            {[0, 1].map((dup) => (
              <div key={dup} className="flex items-center shrink-0" aria-hidden={dup === 1}>
                {TAPE_PHRASES.map((phrase, i) => (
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
    </div>
  );
}
