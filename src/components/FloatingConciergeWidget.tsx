import { useState } from "react";
import { MessageCircle, Headphones, X, ArrowUpRight } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { BTNX_WHATSAPP_NUMBER, BTNX_WHATSAPP_DISPLAY } from "../utils/whatsappCheckout";

interface FloatingConciergeWidgetProps {
  onOpenSupport: () => void;
}

export default function FloatingConciergeWidget({ onOpenSupport }: FloatingConciergeWidgetProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const directWaUrl = `https://wa.me/${BTNX_WHATSAPP_NUMBER}?text=${encodeURIComponent(
    "Hello BTNX Concierge, I need assistance with an item or order on BTNX Store."
  )}`;

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-40 flex flex-col items-end gap-2.5 no-print">
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="w-72 rounded-[20px] cc-glass-drawer p-4 space-y-2.5"
          >
            <div className="flex items-center justify-between pb-2 border-b border-white/12">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-white/70">
                BTNX CONCIERGE · OSUN
              </span>
              <button
                type="button"
                onClick={() => setIsExpanded(false)}
                aria-label="Close concierge options"
                className="text-white/60 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setIsExpanded(false);
                onOpenSupport();
              }}
              className="w-full p-3 rounded-xl bg-white/10 hover:bg-white/16 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Headphones className="w-4 h-4 text-[#F3F2EE] shrink-0" />
                <div className="min-w-0">
                  <p className="font-display text-xs font-bold uppercase text-[#F3F2EE]">
                    LIVE SUPPORT DESK
                  </p>
                  <p className="text-[11px] text-white/65 truncate">
                    Orders, sizing &amp; 14-day exchanges
                  </p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-white/70 shrink-0" />
            </button>

            <a
              href={directWaUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setIsExpanded(false)}
              className="w-full p-3 rounded-xl bg-[#25D366]/18 hover:bg-[#25D366]/28 border border-[#25D366]/35 text-left flex items-center justify-between gap-3 transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <MessageCircle className="w-4 h-4 text-[#4ADE80] fill-current shrink-0" />
                <div className="min-w-0">
                  <p className="font-display text-xs font-bold uppercase text-[#F3F2EE]">
                    WHATSAPP DESK
                  </p>
                  <p className="font-mono text-[10px] text-white/75 truncate">
                    {BTNX_WHATSAPP_DISPLAY}
                  </p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-[#4ADE80] shrink-0" />
            </a>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ZTTW Signature "Chat with us" Pill + Green WhatsApp Badge */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setIsExpanded((v) => !v)}
          className="h-10 px-4 rounded-xl bg-white text-[#0B0B0C] shadow-[0_10px_28px_-6px_rgba(0,0,0,0.28)] border border-black/8 font-display text-xs font-bold tracking-[-0.01em] hover:bg-[#F3F2EE] transition-colors cursor-pointer"
        >
          Chat with us
        </button>
        <button
          type="button"
          onClick={() => setIsExpanded((v) => !v)}
          aria-label="Chat with BTNX Concierge"
          className="relative w-12 h-12 rounded-full bg-[#25D366] hover:bg-[#20BD5A] text-white shadow-[0_10px_28px_-6px_rgba(0,0,0,0.34)] border-2 border-white flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
        >
          <MessageCircle className="w-6 h-6 fill-current" />
          <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#EF4444] text-white font-mono text-[9px] font-bold flex items-center justify-center">
            1
          </span>
        </button>
      </div>
    </div>
  );
}
