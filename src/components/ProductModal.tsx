import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Product, CartItem } from "../types";
import {
  ArrowLeft,
  Heart,
  ChevronDown,
  ChevronUp,
  ShoppingBag,
  Truck,
  Star,
  Trash2,
  Ruler,
  Maximize2,
  X,
  Minus,
  Plus,
  Share2,
  ArrowRight,
} from "lucide-react";
import ShareProductModal from "./ShareProductModal";
import ProductCard from "./ProductCard";
import { LOCAL_PRODUCT_IMAGES } from "../data";
import { formatNaira } from "../utils/currency";
import { getSwatchHex, getColorImage } from "../utils/colors";
import { getDiscountPercent } from "../utils/invoice";
import { useAuth } from "../context/AuthContext";
import { db, handleFirestoreError, OperationType } from "../lib/firebase";
import { collection, query, where, onSnapshot, setDoc, deleteDoc, doc } from "firebase/firestore";
import GalleryImage from "./GalleryImage";
import { modalBackdropVariants, modalPanelVariants } from "../utils/motion";

interface ProductModalProps {
  product: Product | null;
  cart?: CartItem[];
  onClose: () => void;
  onAddToBag: (product: Product, size: string, color: string) => void;
  onUpdateQuantity?: (productId: string, size: string, color: string, quantity: number) => void;
  onOpenCart?: () => void;
  onQuickAdd?: (product: Product) => void;
  onSelectProduct?: (product: Product) => void;
  isWishlisted?: boolean;
  onToggleWishlist?: (product: Product) => void;
  onOpenAuth?: () => void;
  onAddToast?: (message: string, type: "success" | "error" | "info") => void;
  allProducts?: Product[];
}

const SIZE_CHART = [
  { size: "XS", chest: "102", shoulder: "46", sleeve: "61", length: "64" },
  { size: "S", chest: "108", shoulder: "48", sleeve: "62.5", length: "66" },
  { size: "M", chest: "114", shoulder: "50", sleeve: "64", length: "68.5" },
  { size: "L", chest: "120", shoulder: "52", sleeve: "65.5", length: "71" },
  { size: "XL", chest: "126", shoulder: "54", sleeve: "67", length: "73.5" },
  { size: "2XL", chest: "132", shoulder: "56", sleeve: "68", length: "75" },
];

const STANDARD_SIZES = ["XS", "S", "M", "L", "XL", "2XL"];

export default function ProductModal({
  product,
  cart = [],
  onClose,
  onAddToBag,
  onOpenCart,
  onQuickAdd,
  onSelectProduct,
  isWishlisted = false,
  onToggleWishlist,
  onOpenAuth,
  allProducts = [],
}: ProductModalProps) {
  const [selectedSize, setSelectedSize] = useState("M");
  const [selectedColor, setSelectedColor] = useState("Default");
  const [orderQty, setOrderQty] = useState(1);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [isDescOpen, setIsDescOpen] = useState(true);
  const [isShippingOpen, setIsShippingOpen] = useState(false);
  const [isReviewsOpen, setIsReviewsOpen] = useState(false);
  const [isSizeGuideOpen, setIsSizeGuideOpen] = useState(false);
  const [isZoomOpen, setIsZoomOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [showStickyBar, setShowStickyBar] = useState(false);

  const { currentUser, userData } = useAuth();
  const [firestoreReviews, setFirestoreReviews] = useState<any[]>([]);
  const [localReviews, setLocalReviews] = useState<any[]>(() => {
    try {
      const saved = localStorage.getItem("btnx_product_reviews");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [newRating, setNewRating] = useState(5);
  const [newComment, setNewComment] = useState("");
  const [isEditingReview, setIsEditingReview] = useState(false);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [reviewSuccess, setReviewSuccess] = useState("");

  const parseTimestampMs = (val: any): number => {
    if (!val) return 0;
    if (typeof val?.toMillis === "function") return val.toMillis();
    if (typeof val?.toDate === "function") return val.toDate().getTime();
    const parsed = new Date(val).getTime();
    return Number.isNaN(parsed) ? 0 : parsed;
  };

  const stickyBarRef = useRef(false);
  useEffect(() => {
    let ticking = false;
    const handleScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        const nextShow = window.scrollY > 520;
        if (nextShow !== stickyBarRef.current) {
          stickyBarRef.current = nextShow;
          setShowStickyBar(nextShow);
        }
        ticking = false;
      });
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    if (!product) return;
    const q = query(collection(db, "reviews"), where("productId", "==", product.id));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const fetched = snapshot.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        }));
        fetched.sort((a: any, b: any) => parseTimestampMs(b.createdAt) - parseTimestampMs(a.createdAt));
        setFirestoreReviews(fetched);
      },
      () => {}
    );
    return () => unsubscribe();
  }, [product?.id]);

  useEffect(() => {
    if (product) {
      setSelectedSize(product.sizes?.[0] || "M");
      setSelectedColor(product.colors?.[0] || "Default");
      setOrderQty(1);
      setActiveImageIndex(0);
      setIsZoomOpen(false);
      setIsEditingReview(false);
      setReviewError("");
      setReviewSuccess("");
      window.scrollTo(0, 0);
    }
  }, [product]);

  if (!product) return null;

  const baseReviews = [
    {
      id: "base-1",
      name: "Amara Okafor",
      rating: 5,
      date: "13 Oct 2026",
      comment: "Thick, heavy fabric that holds up well after washing. Stitching is really clean.",
      isStatic: true,
      userId: "static-1",
      email: "",
    },
    {
      id: "base-2",
      name: "Daniel Adeyemi",
      rating: 5,
      date: "29 Oct 2026",
      comment: "Fits true to size and the sleeve proportions are spot on. Arrived neatly boxed in two days.",
      isStatic: true,
      userId: "static-2",
      email: "",
    },
  ];

  const combinedRawReviews = [
    ...firestoreReviews,
    ...localReviews.filter((lr) => lr.productId === product.id),
  ].sort((a: any, b: any) => parseTimestampMs(b.createdAt) - parseTimestampMs(a.createdAt));

  const seenUserKeys = new Set<string>();
  const deduplicatedProductReviews = combinedRawReviews.filter((r) => {
    const uidKey = r.userId ? `uid:${r.userId}` : "";
    const emailKey = r.userEmail ? `email:${String(r.userEmail).toLowerCase()}` : "";
    if (uidKey && seenUserKeys.has(uidKey)) return false;
    if (emailKey && seenUserKeys.has(emailKey)) return false;
    if (uidKey) seenUserKeys.add(uidKey);
    if (emailKey) seenUserKeys.add(emailKey);
    return true;
  });

  const formattedFirestoreReviews = deduplicatedProductReviews.map((r) => {
    const ms = parseTimestampMs(r.createdAt);
    const dateLabel = ms
      ? new Date(ms).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
      : "Recent";

    return {
      id: r.id,
      name: r.userName || "Verified Buyer",
      email: r.userEmail || "",
      rating: Number(r.rating) || 5,
      date: dateLabel,
      comment: r.comment,
      userId: r.userId,
      isStatic: false,
    };
  });

  const existingUserReview = currentUser
    ? formattedFirestoreReviews.find(
        (r) =>
          r.userId === currentUser.uid ||
          (currentUser.email && r.email && r.email.toLowerCase() === currentUser.email.toLowerCase())
      ) || null
    : null;

  const reviews = [...formattedFirestoreReviews, ...baseReviews];
  const totalReviewsCount = reviews.length;
  const averageRating =
    totalReviewsCount > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / totalReviewsCount).toFixed(1)
      : "5.0";

  const saveLocalReviewsList = (nextList: any[]) => {
    setLocalReviews(nextList);
    try {
      localStorage.setItem("btnx_product_reviews", JSON.stringify(nextList));
    } catch {}
  };

  const handleDeleteReview = async (reviewId: string) => {
    const updatedLocal = localReviews.filter(
      (r) =>
        r.id !== reviewId &&
        !(r.productId === product.id && currentUser && r.userId === currentUser.uid)
    );
    saveLocalReviewsList(updatedLocal);
    setIsEditingReview(false);
    setNewComment("");
    setNewRating(5);

    try {
      await deleteDoc(doc(db, "reviews", reviewId));
      setReviewSuccess("Your review has been removed.");
      setTimeout(() => setReviewSuccess(""), 3000);
    } catch (err) {
      setReviewError("Failed to remove review.");
      handleFirestoreError(err, OperationType.DELETE, `reviews/${reviewId}`);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      setReviewError("Please sign in to leave a review.");
      return;
    }
    if (!newComment.trim()) {
      setReviewError("Please share a few words about the fit or fabric.");
      return;
    }

    setIsSubmittingReview(true);
    setReviewError("");
    setReviewSuccess("");

    const reviewDocId = `${product.id}_${currentUser.uid}`;
    const reviewPayload = {
      id: reviewDocId,
      productId: product.id,
      userId: currentUser.uid,
      userName: (userData?.name || currentUser.displayName || "Verified Buyer").slice(0, 120),
      userEmail: (currentUser.email || "").slice(0, 254),
      rating: newRating,
      comment: newComment.trim().slice(0, 2000),
      createdAt: new Date().toISOString(),
    };

    const filteredLocal = localReviews.filter(
      (r) => !(r.productId === product.id && r.userId === currentUser.uid)
    );
    saveLocalReviewsList([reviewPayload, ...filteredLocal]);

    try {
      await setDoc(doc(db, "reviews", reviewDocId), reviewPayload);
      setNewComment("");
      setNewRating(5);
      setIsEditingReview(false);
      setReviewSuccess("Review published.");
      setTimeout(() => setReviewSuccess(""), 4000);
    } catch (err) {
      setReviewError("Unable to publish review right now.");
      handleFirestoreError(err, OperationType.CREATE, `reviews/${reviewDocId}`);
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const images =
    product.images && product.images.length > 0
      ? Array.from(new Set([product.image, ...product.images])).filter(Boolean)
      : [product.image];

  const availableSizes = product.sizes && product.sizes.length > 0 ? product.sizes : ["S", "M", "L", "XL"];
  const displaySizes = Array.from(new Set([...STANDARD_SIZES, ...availableSizes])).filter((sz) =>
    sz === "XS" ? availableSizes.includes("XS") : true
  );

  const discountPct = getDiscountPercent(product.price, product.originalPrice);
  const isSoldOut = product.stock === 0;
  const complementaryPieces = (allProducts || []).filter((p) => p.id !== product.id).slice(0, 4);

  const handleAddToCart = () => {
    if (isSoldOut) return;
    for (let i = 0; i < orderQty; i++) {
      onAddToBag(product, selectedSize, selectedColor);
    }
    onOpenCart?.();
  };

  return (
    <div
      id="product-details-page-viewport"
      className="min-h-screen bg-[#F3F2EE] dark:bg-[#0B0B0C] text-[#0B0B0C] dark:text-[#F3F2EE] pb-24"
    >
      {/* Top Breadcrumb Bar */}
      <div className="w-full max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-4 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onClose}
          id="back-to-home-btn"
          className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.08em] text-[#62605B] dark:text-white/65 hover:text-[#0B0B0C] dark:hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>BACK</span>
          <span className="opacity-40">/</span>
          <span className="text-[#0B0B0C] dark:text-[#F3F2EE] truncate max-w-[200px] sm:max-w-xs">
            {product.name}
          </span>
        </button>

        <div className="flex items-center gap-2">
          {onToggleWishlist && (
            <button
              type="button"
              onClick={() => onToggleWishlist(product)}
              aria-label={isWishlisted ? "Remove from saved" : "Save piece"}
              className="h-9 px-3 rounded-full border border-[#0B0B0C]/25 dark:border-white/25 inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase cursor-pointer"
            >
              <Heart className={`w-3.5 h-3.5 ${isWishlisted ? "fill-current" : ""}`} />
              <span className="hidden sm:inline">{isWishlisted ? "SAVED" : "SAVE"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsShareModalOpen(true)}
            className="h-9 px-3 rounded-full border border-[#0B0B0C]/25 dark:border-white/25 inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>SHARE</span>
          </button>
        </div>
      </div>

      {/* Exact ZTTW 2-Column Split PDP */}
      <div className="w-full max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Left: ZTTW Stone Media Frames */}
          <div className="lg:col-span-7 space-y-4">
            <div
              onClick={() => setIsZoomOpen(true)}
              className="relative aspect-square w-full bg-[#EFEBE3] dark:bg-[#1A1A1D] rounded-[4px] overflow-hidden cursor-zoom-in group"
            >
              <GalleryImage
                src={images[activeImageIndex] || product.image}
                fallbackSrc={LOCAL_PRODUCT_IMAGES[product.id]}
                alt={product.name}
                priority
                id="main-showcase-image"
                className="w-full h-full object-cover object-center group-hover:scale-[1.02] transition-transform duration-500"
              />
              <span className="absolute bottom-3.5 right-3.5 px-3 py-1.5 rounded-full cc-quick-btn font-mono text-[10px] uppercase tracking-[0.08em] inline-flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                <Maximize2 className="w-3 h-3" />
                <span>ZOOM</span>
              </span>
            </div>

            {images.length > 1 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                {images.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveImageIndex(idx)}
                    className={`aspect-square bg-[#EFEBE3] dark:bg-[#1A1A1D] rounded-[4px] overflow-hidden border transition-all cursor-pointer ${
                      idx === activeImageIndex
                        ? "border-[#0B0B0C] dark:border-[#F3F2EE]"
                        : "border-transparent opacity-75 hover:opacity-100"
                    }`}
                  >
                    <GalleryImage
                      src={img}
                      fallbackSrc={LOCAL_PRODUCT_IMAGES[product.id]}
                      alt={`${product.name} view ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Sticky ZTTW Purchase Column */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
            {/* Badges & Title */}
            <div className="space-y-3">
              <div>
                {isSoldOut ? (
                  <span className="inline-block px-2.5 py-1 bg-[#0B0B0C] text-[#F3F2EE] font-mono text-[10px] font-bold uppercase tracking-[0.08em]">
                    SOLD OUT
                  </span>
                ) : discountPct ? (
                  <span className="inline-block px-2.5 py-1 bg-[#0B0B0C] text-[#F3F2EE] rounded-[2px] font-mono text-[10px] font-semibold uppercase tracking-[0.06em]">
                    {discountPct}% OFF
                  </span>
                ) : product.badge ? (
                  <span className="inline-block px-2.5 py-1 bg-[#0B0B0C] text-[#F3F2EE] rounded-[2px] font-mono text-[10px] font-semibold uppercase tracking-[0.06em]">
                    {product.badge}
                  </span>
                ) : null}
              </div>

              <h1
                id="details-product-title"
                className="font-display text-3xl sm:text-4xl xl:text-[42px] font-bold uppercase leading-[0.98] tracking-[-0.03em]"
              >
                {product.name}
              </h1>

              <div className="space-y-1 pt-0.5">
                <div className="flex items-baseline gap-3 font-mono text-base sm:text-lg tabular-nums">
                  <span className="font-medium">{formatNaira(product.price)}</span>
                  {product.originalPrice && product.originalPrice > product.price && (
                    <span className="text-sm text-[#7A7872] dark:text-white/45 line-through">
                      {formatNaira(product.originalPrice)}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#62605B] dark:text-white/60">
                  <span className="underline">Shipping</span> calculated at checkout · Nationwide Express Delivery.
                </p>
              </div>
            </div>

            {/* Size Selector + Size Guide */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#62605B] dark:text-white/70">
                  SIZE : <strong className="text-[#0B0B0C] dark:text-[#F3F2EE]">{selectedSize}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setIsSizeGuideOpen(true)}
                  className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.06em] underline underline-offset-4 hover:opacity-75 cursor-pointer"
                >
                  <Ruler className="w-3.5 h-3.5" />
                  <span>SIZE GUIDE</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {displaySizes.map((sz) => {
                  const available = availableSizes.includes(sz) && !isSoldOut;
                  const active = selectedSize === sz && available;
                  return (
                    <button
                      key={sz}
                      type="button"
                      disabled={!available}
                      onClick={() => available && setSelectedSize(sz)}
                      className={`min-w-[54px] h-11 px-3.5 rounded-md font-mono text-xs uppercase transition-colors ${
                        active
                          ? "bg-[#0B0B0C] text-[#F3F2EE] dark:bg-[#F3F2EE] dark:text-[#0B0B0C] font-bold border border-[#0B0B0C] dark:border-[#F3F2EE] cursor-pointer"
                          : available
                          ? "bg-transparent border border-[#0B0B0C]/35 dark:border-white/30 hover:border-[#0B0B0C] dark:hover:border-white cursor-pointer"
                          : "bg-transparent border border-dashed border-[#0B0B0C]/20 dark:border-white/20 text-[#0B0B0C]/35 dark:text-white/30 cc-size-soldout cursor-not-allowed"
                      }`}
                    >
                      {sz}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Colorway Circular Swatches (Exact ZTTW 36px Double-Ring) */}
            {product.colors && product.colors.length > 0 && (
              <div className="space-y-2.5">
                <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#62605B] dark:text-white/70 block">
                  COLOR :{" "}
                  <strong className="text-[#0B0B0C] dark:text-[#F3F2EE]">
                    {selectedColor.toUpperCase()}
                  </strong>
                </span>
                <div className="flex flex-wrap items-center gap-2.5">
                  {product.colors.map((color) => {
                    const active = selectedColor === color;
                    return (
                      <button
                        key={color}
                        type="button"
                        onClick={() => {
                          setSelectedColor(color);
                          const colorImg = getColorImage(product, color);
                          if (colorImg && colorImg !== product.image) {
                            const idx = images.indexOf(colorImg);
                            if (idx >= 0) setActiveImageIndex(idx);
                          }
                        }}
                        title={color}
                        aria-label={`Select color ${color}`}
                        className={`w-9 h-9 rounded-full p-0.5 transition-all cursor-pointer ${
                          active
                            ? "ring-2 ring-[#0B0B0C] dark:ring-[#F3F2EE]"
                            : "ring-1 ring-[#0B0B0C]/25 dark:ring-white/25 hover:ring-[#0B0B0C]/60"
                        }`}
                      >
                        <span
                          className="block w-full h-full rounded-full border border-black/15"
                          style={{ backgroundColor: getSwatchHex(color) }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Exact ZTTW Stepper + ADD TO CART Coin Button Row */}
            <div className="space-y-3 pt-1">
              <div className="flex items-stretch gap-3">
                <div className="h-[52px] px-2 rounded-md border border-[#0B0B0C]/45 dark:border-white/30 inline-flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setOrderQty((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="w-8 h-8 flex items-center justify-center hover:opacity-70 cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-6 text-center font-mono text-xs font-medium tabular-nums">
                    {orderQty}
                  </span>
                  <button
                    type="button"
                    onClick={() => setOrderQty((q) => q + 1)}
                    aria-label="Increase quantity"
                    className="w-8 h-8 flex items-center justify-center hover:opacity-70 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  id="add-to-cart-cta-btn"
                  disabled={isSoldOut}
                  onClick={handleAddToCart}
                  className="flex-1 h-[52px] px-5 rounded-md bg-[#0B0B0C] hover:bg-black dark:bg-[#F3F2EE] dark:text-[#0B0B0C] text-[#F3F2EE] flex items-center justify-between font-display text-xs font-bold uppercase tracking-[0.08em] transition-opacity cursor-pointer disabled:opacity-45"
                >
                  <span>{isSoldOut ? "SOLD OUT" : "ADD TO CART"}</span>
                  <span className="w-8 h-8 rounded-full bg-[#F3F2EE] text-[#0B0B0C] dark:bg-[#0B0B0C] dark:text-[#F3F2EE] flex items-center justify-center shrink-0">
                    <ShoppingBag className="w-4 h-4 stroke-[1.8]" />
                  </span>
                </button>
              </div>
            </div>

            {/* Delivery Line */}
            <div className="flex items-center gap-2.5 text-xs text-[#62605B] dark:text-white/70 pt-1">
              <Truck className="w-4 h-4 shrink-0 text-[#0B0B0C] dark:text-[#F3F2EE]" />
              <span>Arrives in {product.deliveryTimeline || "2 to 4 working days"} across Nigeria.</span>
            </div>

            {/* Clean ZTTW Hairline Accordions */}
            <div className="border-t border-[#D8D5CD] dark:border-white/14 divide-y divide-[#D8D5CD] dark:divide-white/14">
              {/* Description & Fabric */}
              <div className="py-4">
                <button
                  type="button"
                  onClick={() => setIsDescOpen((v) => !v)}
                  className="w-full flex items-center justify-between font-display text-xs font-bold uppercase tracking-[0.06em] cursor-pointer"
                >
                  <span>DESCRIPTION &amp; FABRIC</span>
                  {isDescOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
                {isDescOpen && (
                  <div className="pt-3 space-y-2.5 text-xs sm:text-[13px] text-[#62605B] dark:text-white/70 leading-relaxed">
                    {product.description && (
                      <p id="details-product-description">{product.description}</p>
                    )}
                    {product.fabricAndCare && <p>{product.fabricAndCare}</p>}
                    {product.fitDetails && <p>{product.fitDetails}</p>}
                  </div>
                )}
              </div>

              {/* Shipping & Exchanges */}
              <div className="py-4">
                <button
                  type="button"
                  onClick={() => setIsShippingOpen((v) => !v)}
                  className="w-full flex items-center justify-between font-display text-xs font-bold uppercase tracking-[0.06em] cursor-pointer"
                >
                  <span>SHIPPING &amp; RETURNS</span>
                  {isShippingOpen ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>
                {isShippingOpen && (
                  <div className="pt-3 space-y-2 text-xs sm:text-[13px] text-[#62605B] dark:text-white/70 leading-relaxed">
                    <p>
                      Dispatched within 24 hours from BTNX Store.{" "}
                      {product.isFreeShipping || product.shippingFee === 0
                        ? "Qualifies for complimentary nationwide shipping."
                        : `Standard nationwide shipping: ${formatNaira(product.shippingFee || 3500)} (Free over ₦150,000).`}
                    </p>
                    <p>
                      {product.returnPolicy || "14-Day Free Exchanges"} on unworn items in original{" "}
                      {product.packagingType || "Cotton Garment Box"}.
                    </p>
                  </div>
                )}
              </div>

              {/* Reviews */}
              <div className="py-4" id="garment-experience">
                <button
                  type="button"
                  onClick={() => setIsReviewsOpen((v) => !v)}
                  className="w-full flex items-center justify-between font-display text-xs font-bold uppercase tracking-[0.06em] cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <span>REVIEWS ({totalReviewsCount})</span>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] font-normal">
                      <Star className="w-3 h-3 fill-current" />
                      {averageRating}
                    </span>
                  </span>
                  {isReviewsOpen ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>
                {isReviewsOpen && (
                  <div className="pt-4 space-y-4">
                    <div className="space-y-3">
                      {reviews.slice(0, 4).map((rev) => (
                        <div
                          key={rev.id}
                          className="p-3.5 rounded-xl bg-white/60 dark:bg-white/5 border border-[#D8D5CD] dark:border-white/10 space-y-1.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-display text-xs font-bold uppercase">
                              {rev.name}
                            </span>
                            <span className="font-mono text-[10px] text-[#62605B] dark:text-white/55">
                              {rev.date}
                            </span>
                          </div>
                          <p className="text-xs text-[#62605B] dark:text-white/75 leading-relaxed">
                            {rev.comment}
                          </p>
                          {!rev.isStatic && currentUser && rev.userId === currentUser.uid && (
                            <button
                              type="button"
                              onClick={() => handleDeleteReview(rev.id)}
                              className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>DELETE</span>
                            </button>
                          )}
                        </div>
                      ))}
                    </div>

                    {currentUser ? (
                      (!existingUserReview || isEditingReview) && (
                        <form onSubmit={handleReviewSubmit} className="space-y-2.5 pt-2">
                          <div className="flex items-center gap-1">
                            {[1, 2, 3, 4, 5].map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => setNewRating(st)}
                                className="p-0.5 cursor-pointer"
                              >
                                <Star
                                  className={`w-4 h-4 ${
                                    st <= newRating ? "fill-current" : "opacity-30"
                                  }`}
                                />
                              </button>
                            ))}
                          </div>
                          <textarea
                            rows={2}
                            placeholder="Share feedback on fit & fabric..."
                            value={newComment}
                            onChange={(e) => setNewComment(e.target.value)}
                            className="w-full p-3 rounded-xl bg-white/70 dark:bg-white/5 border border-[#D8D5CD] dark:border-white/15 text-xs outline-none"
                          />
                          {reviewError && <p className="text-xs text-rose-600">{reviewError}</p>}
                          {reviewSuccess && (
                            <p className="text-xs text-emerald-700">{reviewSuccess}</p>
                          )}
                          <button
                            type="submit"
                            disabled={isSubmittingReview}
                            className="px-4 py-2 rounded-full bg-[#0B0B0C] text-[#F3F2EE] font-mono text-[10.5px] uppercase cursor-pointer"
                          >
                            {isSubmittingReview ? "POSTING..." : "POST REVIEW"}
                          </button>
                        </form>
                      )
                    ) : (
                      <button
                        type="button"
                        onClick={onOpenAuth}
                        className="font-mono text-[11px] uppercase underline cursor-pointer"
                      >
                        SIGN IN TO WRITE A REVIEW
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Complementary 4-Column ZTTW Grid */}
        {complementaryPieces.length > 0 && (
          <div className="pt-12 border-t border-[#D8D5CD] dark:border-white/12 space-y-7">
            <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-[-0.03em]">
              YOU MAY ALSO LIKE
            </h2>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
              {complementaryPieces.map((item) => (
                <ProductCard
                  key={`comp-${item.id}`}
                  product={item}
                  cart={cart}
                  isSaved={false}
                  onOpenProduct={(p) => onSelectProduct?.(p)}
                  onQuickAdd={onQuickAdd}
                  onAddToBag={onAddToBag}
                  onOpenCart={onOpenCart}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ZTTW Floating Bottom Smoked-Glass Sticky Add-to-Cart Bar */}
      <AnimatePresence>
        {showStickyBar && !isSoldOut && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            className="fixed bottom-3 left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-[560px] z-30 rounded-full cc-capsule-dark px-3.5 py-2.5 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-[#EFEBE3] overflow-hidden shrink-0">
                <GalleryImage
                  src={product.image}
                  fallbackSrc={LOCAL_PRODUCT_IMAGES[product.id]}
                  alt={product.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <p className="font-display text-xs font-bold uppercase text-[#F3F2EE] truncate">
                  {product.name}
                </p>
                <p className="font-mono text-[11px] text-white/75">
                  {formatNaira(product.price)} · {selectedSize}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleAddToCart}
              className="cc-btn-light shrink-0"
            >
              <span>ADD TO CART</span>
              <span className="cc-coin">
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Size Guide Modal */}
      <AnimatePresence>
        {isSizeGuideOpen && (
          <motion.div
            variants={modalBackdropVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={() => setIsSizeGuideOpen(false)}
            className="fixed inset-0 z-[70] bg-[#0B0B0C]/68 flex items-center justify-center p-4"
          >
            <motion.div
              variants={modalPanelVariants}
              onClick={(e) => e.stopPropagation()}
              className="cc-glass-drawer rounded-[22px] max-w-lg w-full p-6 sm:p-7 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-white/12 pb-3.5">
                <h3 className="font-display text-xl font-bold uppercase text-[#F3F2EE]">
                  BTNX SIZE GUIDE (CM)
                </h3>
                <button
                  type="button"
                  onClick={() => setIsSizeGuideOpen(false)}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-white/70 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left font-mono text-xs text-white/85">
                  <thead>
                    <tr className="border-b border-white/15 text-white/55 text-[10px] uppercase">
                      <th className="py-2">SIZE</th>
                      <th className="py-2">CHEST</th>
                      <th className="py-2">SHOULDER</th>
                      <th className="py-2">SLEEVE</th>
                      <th className="py-2">LENGTH</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {SIZE_CHART.map((row) => (
                      <tr key={row.size}>
                        <td className="py-2.5 font-bold text-[#F3F2EE]">{row.size}</td>
                        <td className="py-2.5">{row.chest}</td>
                        <td className="py-2.5">{row.shoulder}</td>
                        <td className="py-2.5">{row.sleeve}</td>
                        <td className="py-2.5">{row.length}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Lightbox Zoom */}
      <AnimatePresence>
        {isZoomOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsZoomOpen(false)}
            className="fixed inset-0 z-[75] bg-[#0B0B0C]/94 flex items-center justify-center p-4 cursor-zoom-out"
          >
            <button
              type="button"
              onClick={() => setIsZoomOpen(false)}
              aria-label="Close zoom"
              className="fixed top-5 right-5 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="max-w-3xl max-h-[88vh] bg-[#EFEBE3] rounded-lg overflow-hidden">
              <GalleryImage
                src={images[activeImageIndex] || product.image}
                fallbackSrc={LOCAL_PRODUCT_IMAGES[product.id]}
                alt={product.name}
                className="w-full h-full max-h-[88vh] object-contain"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Share Modal */}
      <ShareProductModal
        product={product}
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        onAddToast={() => {}}
      />
    </div>
  );
}
