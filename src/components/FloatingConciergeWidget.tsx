import React, { useState, useRef, useEffect } from "react";
import { X, Smile, Send } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { BTNX_WHATSAPP_NUMBER } from "../utils/whatsappCheckout";
import { WhatsAppIcon } from "./WhatsAppIcon";
import BrandLogo from "./BrandLogo";
import { useAuth } from "../context/AuthContext";

interface FloatingConciergeWidgetProps {
  onOpenSupport?: () => void;
}

const QUICK_EMOJIS = ["👋", "🔥", "🖤", "🙌", "📦", "✅"];

export default function FloatingConciergeWidget(_props: FloatingConciergeWidgetProps) {
  const { currentUser, userData } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [messageText, setMessageText] = useState("Hey, quick question about a fit");
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);

  // Draggable viewport-clamped offset (GPU transform updated directly via rAF — zero per-pixel re-renders)
  const posRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragStateRef = useRef<{
    dragging: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    maxLeft: number;
    maxUp: number;
  }>({
    dragging: false,
    moved: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    maxLeft: -300,
    maxUp: -400,
  });
  const dragRafRef = useRef<number | null>(null);
  const suppressNextClickRef = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const firstName = (userData?.name || currentUser?.displayName || "").trim().split(" ")[0];

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const targetEl = e.target as HTMLElement;
    if (targetEl.closest("[data-no-drag='true']")) return;

    const el = containerRef.current;
    const w = el?.offsetWidth || 160;
    const h = el?.offsetHeight || 56;

    dragStateRef.current = {
      dragging: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origX: posRef.current.x,
      origY: posRef.current.y,
      maxLeft: -(window.innerWidth - w - 20),
      maxUp: -(window.innerHeight - h - 20),
    };
  };

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const ds = dragStateRef.current;
      if (!ds.dragging) return;
      const dx = e.clientX - ds.startX;
      const dy = e.clientY - ds.startY;
      if (!ds.moved && Math.hypot(dx, dy) > 6) {
        ds.moved = true;
      }
      if (!ds.moved) return;

      const clampedX = Math.max(ds.maxLeft, Math.min(12, ds.origX + dx));
      const clampedY = Math.max(ds.maxUp, Math.min(12, ds.origY + dy));
      posRef.current = { x: clampedX, y: clampedY };

      if (dragRafRef.current === null) {
        dragRafRef.current = window.requestAnimationFrame(() => {
          dragRafRef.current = null;
          if (containerRef.current) {
            const { x, y } = posRef.current;
            containerRef.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
          }
        });
      }
    };

    const handlePointerUp = () => {
      if (dragStateRef.current.moved) {
        suppressNextClickRef.current = true;
        setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 60);
      }
      dragStateRef.current.dragging = false;
      dragStateRef.current.moved = false;
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      if (dragRafRef.current !== null) window.cancelAnimationFrame(dragRafRef.current);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, []);

  const handleToggleOpen = () => {
    if (suppressNextClickRef.current) return;
    setIsOpen((prev) => !prev);
  };

  const handleSendToWhatsApp = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanText = messageText.trim() || "Yo BTNX, quick question on a fit";
    const waUrl = `https://wa.me/${BTNX_WHATSAPP_NUMBER}?text=${encodeURIComponent(cleanText)}`;
    try {
      const popup = window.open(waUrl, "_blank", "noopener,noreferrer");
      if (!popup) {
        window.location.href = waUrl;
      }
    } catch {
      window.location.href = waUrl;
    }
    setShowEmojiPicker(false);
    setIsOpen(false);
  };

  return (
    <div
      ref={containerRef}
      style={{ transform: "translate3d(0px, 0px, 0)", willChange: "transform" }}
      className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-40 flex flex-col items-end gap-2.5 no-print select-none"
    >
      {/* ZTTW Chat Popup — Hybrid #1E1E20 Curved Header + Clean White Message Body + Direct WhatsApp Send */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="w-[min(368px,calc(100vw-24px))] rounded-[10px] bg-white text-[#1E1E20] shadow-[0_12px_36px_rgba(0,0,0,0.28)] border border-black/10 overflow-hidden"
          >
            {/* Dark Charcoal Header (Draggable Handle) */}
            <div
              onPointerDown={handlePointerDown}
              className="relative bg-[#1E1E20] text-white px-6 pt-5 pb-8 cursor-grab active:cursor-grabbing touch-none"
            >
              <button
                type="button"
                data-no-drag="true"
                onClick={() => setIsOpen(false)}
                aria-label="Close chat"
                className="absolute top-3 right-3 w-8 h-8 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <h2 className="font-sans text-[22px] font-medium leading-tight tracking-[-0.01em] text-white">
                Hi there
              </h2>
              <p className="font-sans text-[13.5px] text-white/85 mt-1">
                {firstName ? `Welcome ${firstName}` : "Welcome Guest"}
              </p>
              <p className="font-sans text-[13px] font-semibold text-white mt-4">
                We typically reply within minutes
              </p>

              {/* Subtle Curved Bottom Wave Divider Matching ZTTW */}
              <svg
                viewBox="0 0 376 18"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="absolute bottom-0 left-0 w-full h-[14px] text-white pointer-events-none"
              >
                <path d="M0,18 L0,10 Q188,0 376,12 L376,18 Z" fill="currentColor" />
              </svg>
            </div>

            {/* Clean White Greeting Body */}
            <div className="bg-white px-5 pt-4 pb-6 min-h-[210px] sm:min-h-[245px] flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-[#F3F2EE] border border-black/10 flex items-center justify-center shrink-0 p-1.5">
                <BrandLogo className="w-full h-auto text-[#0B0B0C]" />
              </div>

              <div className="bg-[#EEF1F5] text-[#1E1E20] rounded-[12px] px-4 py-3.5 text-[13px] leading-[1.48] max-w-[270px] space-y-1.5 font-sans">
                <p>Hey! Welcome to BTNX.</p>
                <p>Need to check on an order? Drop your order number below.</p>
                <p>Questions on sizing or a piece? Send a quick text, we reply fast.</p>
              </div>
            </div>

            {/* Emoji Quick Bar (Optional) */}
            {showEmojiPicker && (
              <div
                data-no-drag="true"
                className="bg-[#F8F9FA] border-t border-black/8 px-4 py-2 flex items-center gap-2"
              >
                {QUICK_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => {
                      setMessageText((prev) => `${prev}${prev.endsWith(" ") || !prev ? "" : " "}${em}`);
                      setShowEmojiPicker(false);
                    }}
                    className="w-8 h-8 rounded-lg hover:bg-black/6 text-base flex items-center justify-center cursor-pointer"
                  >
                    {em}
                  </button>
                ))}
              </div>
            )}

            {/* White Message Composer Footer -> Redirects to BTNX WhatsApp */}
            <form
              data-no-drag="true"
              onSubmit={handleSendToWhatsApp}
              className="bg-white border-t border-black/10 px-4 py-2 flex items-center gap-2"
            >
              <input
                type="text"
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                placeholder="Send a message"
                aria-label="Write your message"
                className="flex-1 h-10 bg-transparent text-[13.5px] text-[#1E1E20] placeholder-[#8E9299] outline-none border-0 min-w-0"
              />

              <button
                type="button"
                onClick={() => setShowEmojiPicker((v) => !v)}
                aria-label="Insert emoji"
                className="w-8 h-9 flex items-center justify-center text-[#75787E] hover:text-[#1E1E20] transition-colors cursor-pointer shrink-0"
              >
                <Smile className="w-[18px] h-[18px] stroke-[1.7]" />
              </button>

              <button
                type="submit"
                aria-label="Send message on WhatsApp"
                className="w-8 h-9 flex items-center justify-center text-[#1E1E20] hover:opacity-75 transition-opacity cursor-pointer shrink-0"
              >
                <Send className="w-[18px] h-[18px] fill-current" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Draggable Floating ZTTW Trigger Bar */}
      <div
        onPointerDown={handlePointerDown}
        className="flex items-center gap-2 cursor-grab active:cursor-grabbing touch-none"
      >
        {isOpen ? (
          <button
            type="button"
            onClick={handleToggleOpen}
            aria-label="Close chat"
            className="w-[60px] h-[40px] rounded-[50px] bg-[#1E1E20] hover:bg-[#2B2B2E] text-white shadow-[0_6px_20px_rgba(0,0,0,0.28)] flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={handleToggleOpen}
              className="h-10 px-4 rounded-xl bg-white text-[#0B0B0C] shadow-[0_10px_28px_-6px_rgba(0,0,0,0.28)] border border-black/8 font-display text-xs font-bold tracking-[-0.01em] hover:bg-[#F3F2EE] transition-colors cursor-pointer"
            >
              Chat with us
            </button>
            <button
              type="button"
              onClick={handleToggleOpen}
              aria-label="Chat with BTNX"
              className="relative w-12 h-12 rounded-full bg-[#25D366] hover:bg-[#20BD5A] text-white shadow-[0_10px_28px_-6px_rgba(0,0,0,0.34)] border-2 border-white flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
            >
              <WhatsAppIcon className="w-6 h-6 text-white" />
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#EF4444] text-white font-mono text-[9px] font-bold flex items-center justify-center">
                1
              </span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
