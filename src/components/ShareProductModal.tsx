import { useState } from "react";
import { X, Copy, Check, Share2, MessageCircle, Twitter } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { Product } from "../types";
import { LOCAL_PRODUCT_IMAGES } from "../data";
import { formatNaira } from "../utils/currency";
import GalleryImage from "./GalleryImage";

interface ShareProductModalProps {
  product: Product | null;
  isOpen: boolean;
  onClose: () => void;
  onAddToast: (message: string, type: "success" | "error" | "info") => void;
}

export default function ShareProductModal({
  product,
  isOpen,
  onClose,
  onAddToast,
}: ShareProductModalProps) {
  const [hasCopied, setHasCopied] = useState(false);

  if (!isOpen || !product) return null;

  const isLocalhost =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1" ||
      window.location.hostname.startsWith("192.168."));

  const shareBaseUrl = isLocalhost
    ? typeof window !== "undefined"
      ? window.location.origin
      : "http://localhost:3000"
    : (typeof import.meta !== "undefined" && (import.meta as any).env?.VITE_PUBLIC_URL) ||
      (typeof window !== "undefined" ? window.location.origin : "https://btnx-website-k3he.vercel.app");

  const shareUrl = `${shareBaseUrl}/product/${encodeURIComponent(product.id)}`;
  const shareText = `Check out ${product.name} (${formatNaira(product.price)}) on BTNX:\n${shareUrl}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setHasCopied(true);
      onAddToast("Product link copied to clipboard!", "success");
      setTimeout(() => setHasCopied(false), 2500);
    } catch {
      onAddToast("Unable to copy link.", "error");
    }
  };

  const handleWhatsAppShare = () => {
    const waUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
  };

  const handleTwitterShare = () => {
    const twUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
      `Check out ${product.name} on BTNX:`
    )}&url=${encodeURIComponent(shareUrl)}`;
    window.open(twUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-[#0B0B0C]/65 backdrop-blur-xs"
        />

        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 10 }}
          className="relative w-full max-w-md rounded-[22px] cc-glass-drawer p-6 z-10 overflow-hidden"
        >
          <div className="flex items-center justify-between border-b border-white/12 pb-3.5 mb-4">
            <div className="flex items-center gap-2">
              <Share2 className="w-4 h-4 text-[#FFCF00]" />
              <h2 className="font-display text-sm font-bold uppercase tracking-[0.06em] text-[#F3F2EE]">
                SHARE PRODUCT
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full flex items-center justify-center text-white/75 hover:text-white cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3 rounded-xl bg-white/8 border border-white/12 flex items-center gap-3.5 mb-5">
            <div className="w-16 h-16 aspect-square bg-[#EFEBE3] rounded-lg overflow-hidden shrink-0">
              <GalleryImage
                src={product.image}
                fallbackSrc={LOCAL_PRODUCT_IMAGES[product.id]}
                alt={product.name}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-display text-xs font-bold uppercase text-[#F3F2EE] truncate">
                {product.name}
              </h3>
              <p className="font-mono text-xs text-white/80 mt-0.5 tabular-nums">
                {formatNaira(product.price)}
              </p>
              <p className="font-mono text-[10px] text-white/55 truncate mt-0.5">{shareUrl}</p>
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleWhatsAppShare}
              className="w-full h-11 px-4 bg-[#25D366] hover:bg-[#22bf5b] text-[#0B0B0C] font-display font-bold text-xs uppercase tracking-[0.08em] rounded-full flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <MessageCircle className="w-4 h-4 fill-current" />
              <span>SHARE ON WHATSAPP</span>
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleCopyLink}
                className="h-10 px-3 rounded-full border border-white/25 hover:border-white text-[#F3F2EE] font-mono text-[11px] uppercase flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {hasCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                    <span>COPIED</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>COPY LINK</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleTwitterShare}
                className="h-10 px-3 rounded-full border border-white/25 hover:border-white text-[#F3F2EE] font-mono text-[11px] uppercase flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Twitter className="w-3.5 h-3.5" />
                <span>SHARE ON X</span>
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
