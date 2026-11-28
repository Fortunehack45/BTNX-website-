import { useState, useEffect } from "react";
import { ArrowRight, X } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { Product } from "../types";
import {
  HERO_SLIDES,
  NEW_ARRIVALS,
  END_YEAR_SALES,
  ATELIER_BACKDROP,
  LOCAL_PRODUCT_IMAGES,
} from "../data";
import { formatNaira } from "../utils/currency";
import GalleryImage from "../components/GalleryImage";

interface GalleryProps {
  products: Product[];
  onOpenProduct: (product: Product) => void;
}

export default function Gallery({ products, onOpenProduct }: GalleryProps) {
  const [selectedFrame, setSelectedFrame] = useState<{
    image: string;
    title: string;
    product?: Product;
  } | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const frames = [
    {
      id: "g-1",
      image: HERO_SLIDES[0]?.image,
      title: "LOOK 01 · OSUN ATELIER OVERCOAT",
      product: products[5] || products[0],
    },
    {
      id: "g-2",
      image: NEW_ARRIVALS[1]?.image,
      title: "LOOK 02 · STRUCTURED MENSWEAR",
      product: products[2] || products[0],
    },
    {
      id: "g-3",
      image: NEW_ARRIVALS[2]?.image,
      title: "LOOK 03 · CROPPED CHECK SILHOUETTE",
      product: products[1] || products[0],
    },
    {
      id: "g-4",
      image: END_YEAR_SALES[0]?.image,
      title: "LOOK 04 · THE MODERN CLASSIC",
      product: products[4] || products[0],
    },
    {
      id: "g-5",
      image: END_YEAR_SALES[1]?.image,
      title: "LOOK 05 · HERITAGE UTILITY",
      product: products[0],
    },
    {
      id: "g-6",
      image: ATELIER_BACKDROP.image,
      title: "LOOK 06 · OSOGBO STUDIO",
      product: products[3] || products[0],
    },
  ].filter((f) => Boolean(f.image));

  return (
    <div className="min-h-screen bg-[#F3F2EE] dark:bg-[#0B0B0C] text-[#0B0B0C] dark:text-[#F3F2EE] pb-20">
      <div className="w-full max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12 space-y-10">
        <header className="space-y-2">
          <h1 className="font-display text-4xl sm:text-6xl lg:text-[64px] font-bold uppercase tracking-[-0.035em] leading-none">
            LOOKBOOK
          </h1>
          <p className="font-mono text-xs uppercase tracking-[0.1em] text-[#62605B] dark:text-white/60">
            BTNX SEASONAL EDITORIAL ARCHIVE · OSUN TO THE WORLD
          </p>
        </header>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
          {frames.map((frame) => (
            <div
              key={frame.id}
              onClick={() => setSelectedFrame(frame)}
              className="group relative aspect-[4/5] bg-[#EFEBE3] dark:bg-[#1A1A1D] rounded-[4px] overflow-hidden cursor-pointer"
            >
              <GalleryImage
                src={frame.image}
                alt={frame.title}
                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-700"
              />
              <div className="absolute inset-x-0 bottom-0 p-5 bg-gradient-to-t from-[#0B0B0C]/85 via-[#0B0B0C]/30 to-transparent flex items-end justify-between gap-3">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-white/75">
                    {frame.title}
                  </p>
                  {frame.product && (
                    <p className="font-display text-sm font-bold uppercase text-[#F3F2EE] mt-0.5">
                      {frame.product.name} · {formatNaira(frame.product.price)}
                    </p>
                  )}
                </div>
                {frame.product && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenProduct(frame.product!);
                    }}
                    className="w-9 h-9 rounded-full bg-[#F3F2EE] text-[#0B0B0C] flex items-center justify-center shrink-0 hover:scale-105 transition-transform cursor-pointer"
                    aria-label={`Shop ${frame.product.name}`}
                  >
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Lightbox */}
      <AnimatePresence>
        {selectedFrame && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedFrame(null)}
            className="fixed inset-0 z-[70] bg-[#0B0B0C]/90 backdrop-blur-md flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-w-4xl w-full rounded-[20px] cc-glass-drawer overflow-hidden grid grid-cols-1 md:grid-cols-12"
            >
              <div className="md:col-span-7 aspect-[4/5] bg-[#EFEBE3]">
                <GalleryImage
                  src={selectedFrame.image}
                  alt={selectedFrame.title}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="md:col-span-5 p-6 sm:p-8 flex flex-col justify-between">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-white/60">
                      EDITORIAL LOOK
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedFrame(null)}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-white/75 hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <h2 className="font-display text-2xl font-bold uppercase text-[#F3F2EE]">
                    {selectedFrame.title}
                  </h2>

                  {selectedFrame.product && (
                    <div className="pt-4 border-t border-white/12 flex items-center gap-3.5">
                      <div className="w-16 h-16 rounded-lg bg-[#EFEBE3] overflow-hidden shrink-0">
                        <GalleryImage
                          src={selectedFrame.product.image}
                          fallbackSrc={LOCAL_PRODUCT_IMAGES[selectedFrame.product.id]}
                          alt={selectedFrame.product.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="font-display text-xs font-bold uppercase text-[#F3F2EE] truncate">
                          {selectedFrame.product.name}
                        </p>
                        <p className="font-mono text-xs text-white/75 mt-0.5">
                          {formatNaira(selectedFrame.product.price)}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {selectedFrame.product && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedFrame.product!;
                      setSelectedFrame(null);
                      onOpenProduct(target);
                    }}
                    className="w-full cc-btn-light mt-6"
                  >
                    <span>SHOP THIS PIECE</span>
                    <span className="cc-coin">
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
