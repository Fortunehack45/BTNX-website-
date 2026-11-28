import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { collection, onSnapshot } from "firebase/firestore";
import { Copy, Check, ArrowRight, ShoppingBag, Tag } from "lucide-react";
import { motion } from "motion/react";
import { db, handleFirestoreError, OperationType } from "../lib/firebase";
import { Product } from "../types";
import ProductCard from "../components/ProductCard";
import { PromoCardSkeleton } from "../components/StoreSkeleton";
import { galleryContainerVariants } from "../utils/motion";

interface PromoRecord {
  id: string;
  code: string;
  discountPercentage: number;
  expiresAt?: string;
  createdAt?: string;
  isActive?: boolean;
  title?: string;
  note?: string;
}

interface PromosProps {
  onApplyPromoToBag: (code: string) => void;
  onAddToast: (message: string, type: "success" | "error" | "info") => void;
  onOpenProduct: (product: Product) => void;
  onQuickAdd?: (product: Product) => void;
  products?: Product[];
}

const FLAGSHIP_PROMO: PromoRecord = {
  id: "flagship-btnx50",
  code: "BTNX50",
  discountPercentage: 50,
  expiresAt: "2026-12-31T23:59:59Z",
  isActive: true,
  title: "SEASONAL ARCHIVE VOUCHER",
  note: "Take 50% off eligible full-price outerwear, knitwear, and heavyweight fleece at checkout.",
};

export default function Promos({
  onApplyPromoToBag,
  onAddToast,
  onOpenProduct,
  onQuickAdd,
  products = [],
}: PromosProps) {
  const navigate = useNavigate();
  const [firestorePromos, setFirestorePromos] = useState<PromoRecord[]>([]);
  const [isLoadingPromos, setIsLoadingPromos] = useState(true);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [lookupCode, setLookupCode] = useState("");
  const [lookupResult, setLookupResult] = useState<{
    status: "valid" | "expired" | "inactive" | "not_found";
    message: string;
    code?: string;
  } | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    const unsub = onSnapshot(
      collection(db, "promoCodes"),
      (snap) => {
        const rows = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PromoRecord, "id">),
        }));
        setFirestorePromos(rows);
        setIsLoadingPromos(false);
      },
      (err) => {
        setIsLoadingPromos(false);
        handleFirestoreError(err, OperationType.LIST, "promoCodes");
      }
    );
    return () => unsub();
  }, []);

  const allPromos: PromoRecord[] = (() => {
    const normalizedFirestore = firestorePromos.map((p) => ({
      ...p,
      code: (p.code || "").toUpperCase(),
    }));
    const hasFlagship = normalizedFirestore.some((p) => p.code === "BTNX50");
    return hasFlagship ? normalizedFirestore : [FLAGSHIP_PROMO, ...normalizedFirestore];
  })();

  const activePromos = allPromos.filter((p) => {
    if (p.isActive === false) return false;
    if (p.expiresAt && new Date(p.expiresAt) < new Date()) return false;
    return true;
  });

  const handleCopy = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(code);
    onAddToast(`Voucher code ${code} copied to clipboard.`, "success");
    setTimeout(() => setCopiedCode(null), 2500);
  };

  const handleVerifyLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = lookupCode.trim().toUpperCase();
    if (!clean) return;

    if (clean === "BTNX50" || clean === "KLAMBY50") {
      setLookupResult({
        status: "valid",
        code: clean,
        message: `${clean} is active — unlocks 50% off eligible full-price pieces.`,
      });
      return;
    }

    const match = allPromos.find((p) => p.code.toUpperCase() === clean);
    if (!match) {
      setLookupResult({
        status: "not_found",
        message: `No active promo code matches "${clean}". Try BTNX50.`,
      });
      return;
    }
    if (match.isActive === false) {
      setLookupResult({
        status: "inactive",
        message: `Promo code "${clean}" is currently paused.`,
      });
      return;
    }
    if (match.expiresAt && new Date(match.expiresAt) < new Date()) {
      setLookupResult({
        status: "expired",
        message: `Voucher "${clean}" has expired.`,
      });
      return;
    }
    setLookupResult({
      status: "valid",
      code: match.code,
      message: `${match.code} is active — unlocks ${match.discountPercentage || 0}% off eligible items.`,
    });
  };

  const formatExpiry = (iso?: string) => {
    if (!iso) return "SEASONAL";
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return "SEASONAL";
    return parsed.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const featuredPieces = (products || []).slice(0, 4);

  return (
    <div className="min-h-screen bg-[#F3F2EE] dark:bg-[#0B0B0C] text-[#0B0B0C] dark:text-[#F3F2EE] pb-20">
      <div className="w-full max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12 space-y-12">
        {/* ZTTW Header + Code Verifier */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end pb-8 border-b border-[#D8D5CD] dark:border-white/14">
          <div className="lg:col-span-7 space-y-3">
            <span className="inline-block px-2.5 py-1 bg-[#FFCF00] text-[#0B0B0C] font-mono text-[10px] font-bold uppercase tracking-[0.1em]">
              OFFERS &amp; VOUCHERS
            </span>
            <h1 className="font-display text-4xl sm:text-6xl font-bold uppercase tracking-[-0.035em] leading-none">
              PROMO CODES
            </h1>
            <p className="text-sm text-[#62605B] dark:text-white/65 max-w-lg">
              Copy any active voucher code or apply it directly to your cart. Limit one code per order on eligible full-price garments.
            </p>
          </div>

          <div className="lg:col-span-5">
            <form
              onSubmit={handleVerifyLookup}
              className="flex items-center rounded-full border border-[#0B0B0C]/45 dark:border-white/30 px-4 py-1.5 gap-2"
            >
              <input
                type="text"
                placeholder="VERIFY CODE (E.G. BTNX50)"
                value={lookupCode}
                onChange={(e) => {
                  setLookupCode(e.target.value);
                  if (lookupResult) setLookupResult(null);
                }}
                className="flex-1 h-9 bg-transparent font-mono text-xs uppercase outline-none"
              />
              <button
                type="submit"
                className="h-9 px-5 rounded-full bg-[#0B0B0C] text-[#F3F2EE] dark:bg-[#F3F2EE] dark:text-[#0B0B0C] font-display text-xs font-bold uppercase tracking-[0.08em] cursor-pointer"
              >
                CHECK
              </button>
            </form>

            {lookupResult && (
              <div className="mt-3 px-4 py-3 rounded-2xl bg-white dark:bg-white/5 border border-[#D8D5CD] dark:border-white/12 flex items-center justify-between gap-3 text-xs">
                <span>{lookupResult.message}</span>
                {lookupResult.status === "valid" && lookupResult.code && (
                  <button
                    type="button"
                    onClick={() => onApplyPromoToBag(lookupResult.code!)}
                    className="px-4 py-1.5 rounded-full bg-[#0B0B0C] text-[#F3F2EE] font-mono text-[10.5px] uppercase cursor-pointer shrink-0"
                  >
                    APPLY
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Active Promo Cards */}
        {isLoadingPromos ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <PromoCardSkeleton featured />
            <PromoCardSkeleton />
          </div>
        ) : (
          <motion.div
            variants={galleryContainerVariants}
            initial="hidden"
            animate="visible"
            className="grid grid-cols-1 lg:grid-cols-2 gap-6"
          >
            {activePromos.map((promo, index) => {
              const isFlagship = index === 0;
              const isCopied = copiedCode === promo.code;

              return (
                <article
                  key={promo.id}
                  className={`rounded-[22px] p-6 sm:p-8 flex flex-col justify-between gap-6 ${
                    isFlagship
                      ? "bg-[#0B0B0C] text-[#F3F2EE] border border-white/15"
                      : "bg-[#EFEBE3] dark:bg-[#161618] text-[#0B0B0C] dark:text-[#F3F2EE] border border-[#D8D5CD] dark:border-white/12"
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.1em]">
                      <Tag className={`w-3.5 h-3.5 ${isFlagship ? "text-[#FFCF00]" : ""}`} />
                      <span className={isFlagship ? "text-[#FFCF00]" : "opacity-75"}>
                        {promo.discountPercentage || 0}% OFF · UNTIL {formatExpiry(promo.expiresAt)}
                      </span>
                    </div>

                    <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-[-0.03em]">
                      {promo.title || `${promo.discountPercentage}% OFF VOUCHER`}
                    </h2>

                    <p className={`text-xs sm:text-sm leading-relaxed ${isFlagship ? "text-white/75" : "opacity-75"}`}>
                      {promo.note ||
                        `Apply code ${promo.code} in your cart for ${promo.discountPercentage}% off eligible BTNX pieces.`}
                    </p>
                  </div>

                  <div className="pt-5 border-t border-current/12 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <span className="px-4 py-2.5 rounded-full border border-current/25 font-mono text-sm font-bold tracking-[0.16em] text-center">
                      {promo.code}
                    </span>

                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleCopy(promo.code)}
                        className="h-11 px-4 rounded-full border border-current/30 font-mono text-[11px] uppercase inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{isCopied ? "COPIED" : "COPY"}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onApplyPromoToBag(promo.code)}
                        className={isFlagship ? "cc-btn-light" : "cc-btn-solid"}
                      >
                        <span>APPLY TO CART</span>
                        <span className="cc-coin">
                          <ShoppingBag className="w-3.5 h-3.5" />
                        </span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </motion.div>
        )}

        {/* Featured Eligible Pieces */}
        {featuredPieces.length > 0 && (
          <div className="pt-6 space-y-7">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-[-0.03em]">
                ELIGIBLE &amp; FEATURED PIECES
              </h2>
              <button
                type="button"
                onClick={() => navigate("/shop")}
                className="cc-btn-outline"
              >
                <span>SHOP ALL</span>
                <span className="cc-coin">
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
              {featuredPieces.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  cart={[]}
                  isSaved={false}
                  onOpenProduct={onOpenProduct}
                  onQuickAdd={onQuickAdd}
                  onAddToBag={() => {}}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
