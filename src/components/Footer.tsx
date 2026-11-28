import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Check, X, Sun, Moon, Monitor } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { collection, addDoc } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../lib/firebase";
import BrandLogo from "./BrandLogo";
import { useTheme, ThemePreference } from "../context/ThemeContext";
import { BTNX_WHATSAPP_NUMBER, BTNX_WHATSAPP_DISPLAY } from "../utils/whatsappCheckout";
import { modalBackdropVariants, modalPanelVariants } from "../utils/motion";

interface FooterProps {
  onAddToast?: (message: string, type: "success" | "error" | "info") => void;
  onNavigateHome?: (sectionId?: string) => void;
  onOpenSupport?: () => void;
}

const THEME_OPTIONS: {
  value: ThemePreference;
  label: string;
  icon: typeof Monitor;
}[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

const CUSTOMER_CARE_POLICIES: Record<
  string,
  { eyebrow: string; title: string; paragraphs: string[] }
> = {
  "Shipping Policy": {
    eyebrow: "DELIVERY & DISPATCH",
    title: "SHIPPING POLICY",
    paragraphs: [
      "Orders placed at BTNX Store are inspected and dispatched from our Osogbo, Osun hub within 24 hours and delivered nationwide across Nigeria within 2 to 4 business days.",
      "Orders over ₦150,000 qualify automatically for complimentary nationwide delivery and arrive in our signature BTNX cotton garment box.",
      "Live courier tracking references are issued immediately upon order confirmation.",
    ],
  },
  "Privacy Policy": {
    eyebrow: "DATA PROTECTION",
    title: "PRIVACY POLICY",
    paragraphs: [
      "BTNX Store collects only the personal details required to fulfill your orders, synchronize your shopping bag, and deliver your packages accurately across Nigeria.",
      "Your shipping address, contact information, and order history are stored securely and are never sold or shared with third-party marketers.",
      "You can update your profile details or revoke Personal AI Access Keys at any time from your BTNX Account settings.",
    ],
  },
  "Refund Policy": {
    eyebrow: "EXCHANGES & RETURNS",
    title: "REFUND & EXCHANGE POLICY",
    paragraphs: [
      "We offer complimentary size exchanges and returns within 14 days of delivery on unworn items with original BTNX tags and packaging intact.",
      "To initiate an exchange or return, message our Customer Service desk or WhatsApp Concierge with your BX- order reference.",
    ],
  },
  "Terms of Service": {
    eyebrow: "STORE TERMS",
    title: "TERMS OF SERVICE",
    paragraphs: [
      "All prices on BTNX Store are listed in Nigerian Naira (₦). Promotional voucher codes (such as BTNX50) apply to eligible full-price items in your cart and are limited to one code per order.",
      "Limited-run drops are allocated on a first-come basis. Official digital receipts and tracking IDs are available immediately in your account.",
    ],
  },
};

export default function Footer({ onAddToast, onNavigateHome }: FooterProps) {
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const [email, setEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [activePolicyKey, setActivePolicyKey] = useState<string | null>(null);

  const handleJoinNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !email.includes("@")) {
      onAddToast?.("Please enter a valid email address.", "error");
      return;
    }
    setIsSubmitting(true);
    try {
      await addDoc(collection(db, "newsletters"), {
        email: email.trim().toLowerCase(),
        createdAt: new Date().toISOString(),
      });
      setIsSubscribed(true);
      setEmail("");
      onAddToast?.("Subscribed to BTNX drops and releases.", "success");
    } catch (err) {
      onAddToast?.("Unable to subscribe right now. Please try again.", "error");
      handleFirestoreError(err, OperationType.CREATE, "newsletters");
    } finally {
      setIsSubmitting(false);
    }
  };

  const activePolicy = activePolicyKey ? CUSTOMER_CARE_POLICIES[activePolicyKey] : null;

  return (
    <footer className="bg-[#0B0B0C] text-[#F3F2EE] border-t border-white/10" id="footer-section">
      <div className="w-full max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="py-14 sm:py-20 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-8">
          {/* Col 1: ZTTW Bold Brand Statement + Pill Email Signup */}
          <div className="sm:col-span-2 lg:col-span-4 space-y-4">
            <button
              type="button"
              onClick={() => {
                navigate("/");
                onNavigateHome?.();
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              aria-label="BTNX Home"
              className="inline-block text-[#F3F2EE] hover:opacity-80 transition-opacity cursor-pointer"
            >
              <BrandLogo className="h-7 w-auto" />
            </button>

            <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase leading-[0.96] tracking-[-0.035em] text-[#F3F2EE]">
              OSUN TO
              <br />
              THE WORLD
            </h2>

            <p className="text-xs sm:text-sm text-white/65">
              Drops and releases, straight to your inbox.
            </p>

            {isSubscribed ? (
              <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-white/25 text-xs font-mono uppercase text-[#FFCF00]">
                <Check className="w-3.5 h-3.5" />
                <span>SUBSCRIBED TO BTNX DROPS</span>
              </div>
            ) : (
              <form
                onSubmit={handleJoinNewsletter}
                id="newsletter-email-form"
                className="max-w-sm flex items-center rounded-full border border-white/35 focus-within:border-white px-5 py-2.5 gap-2 transition-colors"
              >
                <input
                  type="email"
                  required
                  disabled={isSubmitting}
                  placeholder="Email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="flex-1 bg-transparent text-xs sm:text-sm text-[#F3F2EE] placeholder-white/50 outline-none min-w-0"
                />
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-[0.08em] text-[#F3F2EE] hover:opacity-75 transition-opacity shrink-0 cursor-pointer"
                >
                  <span>{isSubmitting ? "..." : "JOIN"}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </form>
            )}
          </div>

          {/* Col 2: SOCIALS */}
          <div className="lg:col-span-2 space-y-4">
            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-white/55">
              SOCIALS
            </p>
            <div className="flex items-center gap-4 text-[#F3F2EE]">
              <a
                href={`https://wa.me/${BTNX_WHATSAPP_NUMBER}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="BTNX WhatsApp"
                className="w-9 h-9 rounded-full border border-white/20 hover:border-white flex items-center justify-center transition-colors"
              >
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                  <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.82 14.01c-.24.68-1.41 1.3-1.95 1.38-.5.08-1.13.11-1.83-.11-.42-.13-.97-.31-1.67-.61-2.94-1.27-4.86-4.25-5.01-4.45-.15-.2-1.2-1.59-1.2-3.04 0-1.45.76-2.16 1.03-2.46.27-.3.59-.37.79-.37.2 0 .4.01.57.01.18 0 .43-.07.67.51.24.59.84 2.04.91 2.19.07.15.12.32.02.52-.1.2-.15.32-.3.49-.15.17-.31.38-.44.51-.15.15-.3.31-.13.61.17.3.76 1.25 1.63 2.02 1.12 1 2.06 1.31 2.36 1.46.3.15.47.12.64-.07.17-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.72.81 2.02.96.3.15.49.22.57.35.07.12.07.71-.17 1.39z" />
                </svg>
              </a>
              <a
                href="https://instagram.com"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="BTNX Instagram"
                className="w-9 h-9 rounded-full border border-white/20 hover:border-white flex items-center justify-center transition-colors"
              >
                <svg
                  className="w-4 h-4 stroke-current"
                  fill="none"
                  strokeWidth="1.8"
                  viewBox="0 0 24 24"
                >
                  <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                  <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                  <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                </svg>
              </a>
              <a
                href="https://tiktok.com"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="BTNX TikTok"
                className="w-9 h-9 rounded-full border border-white/20 hover:border-white flex items-center justify-center transition-colors"
              >
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                  <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
                </svg>
              </a>
            </div>
          </div>

          {/* Col 3: RESOURCES */}
          <div className="lg:col-span-2 space-y-3.5">
            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-white/55">
              RESOURCES
            </p>
            <nav className="flex flex-col gap-2 text-xs sm:text-[13px] font-medium text-[#F3F2EE]">
              <Link to="/support" className="hover:opacity-70 transition-opacity w-fit">
                FAQ
              </Link>
              <Link to="/track" className="hover:opacity-70 transition-opacity w-fit">
                Track Order
              </Link>
              <button
                type="button"
                onClick={() => setActivePolicyKey("Shipping Policy")}
                className="text-left hover:opacity-70 transition-opacity w-fit cursor-pointer"
              >
                Shipping Policy
              </button>
              <button
                type="button"
                onClick={() => setActivePolicyKey("Privacy Policy")}
                className="text-left hover:opacity-70 transition-opacity w-fit cursor-pointer"
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => setActivePolicyKey("Refund Policy")}
                className="text-left hover:opacity-70 transition-opacity w-fit cursor-pointer"
              >
                Refund Policy
              </button>
              <button
                type="button"
                onClick={() => setActivePolicyKey("Terms of Service")}
                className="text-left hover:opacity-70 transition-opacity w-fit cursor-pointer"
              >
                Terms of Service
              </button>
            </nav>
          </div>

          {/* Col 4: SUPPORT */}
          <div className="lg:col-span-2 space-y-3.5">
            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-white/55">
              SUPPORT
            </p>
            <nav className="flex flex-col gap-2 text-xs sm:text-[13px] font-medium text-[#F3F2EE]">
              <Link to="/about" className="hover:opacity-70 transition-opacity w-fit">
                About us
              </Link>
              <Link to="/gallery" className="hover:opacity-70 transition-opacity w-fit">
                Lookbook
              </Link>
              <Link to="/promos" className="hover:opacity-70 transition-opacity w-fit">
                Promos &amp; Offers
              </Link>
              <Link to="/support" className="hover:opacity-70 transition-opacity w-fit">
                Contact us
              </Link>
            </nav>
          </div>

          {/* Col 5: STORE ADDRESS */}
          <div className="lg:col-span-2 space-y-3.5">
            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-white/55">
              STORE ADDRESS
            </p>
            <div className="text-xs sm:text-[13px] text-white/85 leading-relaxed space-y-1">
              <p>BTNX Atelier Hub</p>
              <p>Osogbo, Osun State,</p>
              <p>Nigeria · Nationwide</p>
              <p className="font-mono text-[11.5px] text-white/70 pt-1">{BTNX_WHATSAPP_DISPLAY}</p>
            </div>
          </div>
        </div>

        {/* Bottom ZTTW Bar */}
        <div className="py-6 border-t border-white/12 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/70">
          <p className="font-mono text-[11px]">
            © 2026 <span className="underline text-[#F3F2EE]">BTNX</span>.
          </p>

          <div className="flex items-center gap-4">
            <div
              role="radiogroup"
              aria-label="Theme mode"
              className="inline-flex items-center p-0.5 rounded-full border border-white/18 bg-white/5"
            >
              {THEME_OPTIONS.map((option) => {
                const Icon = option.icon;
                const selected = theme === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={`${option.label} mode`}
                    onClick={() => setTheme(option.value)}
                    className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                      selected ? "bg-[#F3F2EE] text-[#0B0B0C]" : "text-white/60 hover:text-white"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2.5">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-white/55">
                COUNTRY
              </span>
              <span className="px-4 py-2 rounded-full border border-white/30 font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#F3F2EE]">
                NIGERIA (NGN ₦)
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ZTTW Glass Policy Modal */}
      <AnimatePresence>
        {activePolicy && (
          <motion.div
            variants={modalBackdropVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={() => setActivePolicyKey(null)}
            className="fixed inset-0 z-[70] bg-[#0B0B0C]/65 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              variants={modalPanelVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              onClick={(e) => e.stopPropagation()}
              className="cc-glass-drawer rounded-[22px] max-w-lg w-full p-6 sm:p-8 space-y-5"
            >
              <div className="flex items-start justify-between gap-4 border-b border-white/12 pb-4">
                <div>
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/60 block mb-1">
                    {activePolicy.eyebrow}
                  </span>
                  <h3 className="font-display text-2xl sm:text-3xl font-bold uppercase text-[#F3F2EE]">
                    {activePolicy.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePolicyKey(null)}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 cursor-pointer"
                  aria-label="Close policy window"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3.5 text-xs sm:text-sm text-white/80 leading-relaxed">
                {activePolicy.paragraphs.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>

              <div className="pt-3 flex items-center justify-between gap-4 border-t border-white/12">
                <span className="font-mono text-[11px] text-white/65">hello@btnx.store</span>
                <button
                  type="button"
                  onClick={() => setActivePolicyKey(null)}
                  className="cc-btn-light"
                >
                  <span>CLOSE</span>
                  <span className="cc-coin">
                    <Check className="w-3.5 h-3.5" />
                  </span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </footer>
  );
}
