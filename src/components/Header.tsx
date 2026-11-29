import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  Search,
  ShoppingBag,
  User,
  X,
  Heart,
  Settings,
  LogOut,
  Package,
  Bell,
  Truck,
  ArrowRight,
  Headphones,
  ChevronDown,
  Plus,
  Minus,
  Tag,
} from "lucide-react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { CartItem, Product } from "../types";
import { LOCAL_PRODUCT_IMAGES } from "../data";
import { formatNaira } from "../utils/currency";
import { motion, AnimatePresence } from "motion/react";
import { db, handleFirestoreError, OperationType } from "../lib/firebase";
import { doc, getDoc } from "firebase/firestore";
import { useAuth } from "../context/AuthContext";
import { AppNotification } from "../hooks/useNotifications";
import GalleryImage from "./GalleryImage";
import BrandLogo from "./BrandLogo";
import { useSearchHistory } from "../hooks/useSearchHistory";

interface HeaderProps {
  cart: CartItem[];
  onOpenCart: () => void;
  onOpenFullBag?: () => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onCategoryFilter: (category: string) => void;
  onOpenProfile: (tab?: "profile" | "orders" | "favorites") => void;
  onOpenAuth: () => void;
  onOpenProduct?: (product: Product | null) => void;
  notifications: AppNotification[];
  unreadCount: number;
  isNotificationsLoading?: boolean;
  onMarkAsRead: (notif: AppNotification) => void;
  onMarkAllAsRead: () => void;
  onOpenSupport?: () => void;
  products?: Product[];
}

const SHOP_MEGA_COLUMNS = [
  [
    { label: "OUTERWEAR", category: "Outerwear", query: "outerwear" },
    { label: "JACKETS", category: "Outerwear", query: "jacket" },
    { label: "HOODIES", category: "Jersey & Fleece", query: "hoodie" },
    { label: "KNITWEAR", category: "Tops & Knitwear", query: "knitwear" },
  ],
  [
    { label: "CREWNECKS", category: "Tops & Knitwear", query: "crewneck" },
    { label: "WOMENSWEAR", category: "All Pieces", query: "womenswear" },
    { label: "UNISEX", category: "Unisex", query: "unisex" },
    { label: "ON SALE", category: "On Sale", query: "" },
  ],
];

const DEFAULT_ANNOUNCEMENTS = [
  "BTNX TO THE WORLD",
  "FRESH DROPS LIVE NOW",
  "50% OFF WITH CODE BTNX50 — DON'T SLEEP",
  "NATIONWIDE DELIVERY IN 2–4 DAYS",
];

export default function Header({
  cart,
  onOpenCart,
  searchQuery,
  onSearchChange,
  onCategoryFilter,
  onOpenProfile,
  onOpenAuth,
  onOpenProduct,
  unreadCount,
  onOpenSupport,
  products,
}: HeaderProps) {
  const { currentUser, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [activeMega, setActiveMega] = useState<"none" | "promos" | "shop">("none");
  const [hoveredShopQuery, setHoveredShopQuery] = useState<string>("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isMobileShopExpanded, setIsMobileShopExpanded] = useState(true);
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [announcements, setAnnouncements] = useState<string[]>([]);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isHeaderHidden, setIsHeaderHidden] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const headerWrapRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const lastScrollYRef = useRef<number>(0);

  const { recentSearches, saveSearchQuery, removeSearchQuery, clearSearchHistory } =
    useSearchHistory();

  const isViewingProduct = location.search.includes("product=");
  const isHomeHeroTop = location.pathname === "/" && !isViewingProduct && !isScrolled;
  const isDarkPage = location.pathname === "/about";

  useEffect(() => {
    const fetchAnnouncements = async () => {
      try {
        const docRef = doc(db, "siteContent", "hero");
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const list = docSnap.data().announcements;
          if (Array.isArray(list) && list.length > 0) {
            setAnnouncements(
              list
                .map((s: string) =>
                  String(s)
                    .trim()
                    .replace(/OSUN TO THE WORLD/gi, "BTNX TO THE WORLD")
                    .replace(/\bOSUN STORE\b/gi, "BTNX STORE")
                    .replace(/\bOSUN\b/gi, "BTNX")
                )
                .filter(Boolean)
            );
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, "siteContent/hero");
      }
    };
    fetchAnnouncements();
  }, []);

  const isScrolledRef = useRef(false);
  const isHeaderHiddenRef = useRef(false);
  const scrollRafRef = useRef<number | null>(null);

  useEffect(() => {
    const updateOnScroll = () => {
      scrollRafRef.current = null;
      const currentY = window.scrollY;
      const nextScrolled = currentY > 44;
      if (nextScrolled !== isScrolledRef.current) {
        isScrolledRef.current = nextScrolled;
        setIsScrolled(nextScrolled);
      }

      let nextHidden = isHeaderHiddenRef.current;
      if (
        currentY > 180 &&
        currentY > lastScrollYRef.current + 10 &&
        activeMega === "none" &&
        !isSearchOpen &&
        !isAccountOpen &&
        !isMobileMenuOpen
      ) {
        nextHidden = true;
      } else if (currentY < lastScrollYRef.current - 8 || currentY <= 80) {
        nextHidden = false;
      }

      if (nextHidden !== isHeaderHiddenRef.current) {
        isHeaderHiddenRef.current = nextHidden;
        const wrap = headerWrapRef.current;
        if (wrap) {
          wrap.style.transform = nextHidden ? "translate3d(0, -120%, 0)" : "translate3d(0, 0, 0)";
        }
      }
      lastScrollYRef.current = currentY;
    };

    const handleScroll = () => {
      if (scrollRafRef.current === null) {
        scrollRafRef.current = window.requestAnimationFrame(updateOnScroll);
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = null;
      }
    };
  }, [activeMega, isSearchOpen, isAccountOpen, isMobileMenuOpen]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        accountRef.current &&
        !accountRef.current.contains(event.target as Node) &&
        !(accountMenuRef.current && accountMenuRef.current.contains(event.target as Node))
      ) {
        setIsAccountOpen(false);
      }
      if (headerWrapRef.current && !headerWrapRef.current.contains(event.target as Node)) {
        setActiveMega("none");
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setActiveMega("none");
        setIsSearchOpen(false);
        setIsAccountOpen(false);
        setIsMobileMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  useEffect(() => {
    if (isSearchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 40);
    }
  }, [isSearchOpen]);

  // Close menus on route change
  useEffect(() => {
    setActiveMega("none");
    setIsMobileMenuOpen(false);
    setIsAccountOpen(false);
  }, [location.pathname, location.search]);

  const allProducts = Array.isArray(products) ? products : [];
  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);

  const marqueeItems = announcements.length > 0 ? announcements : DEFAULT_ANNOUNCEMENTS;
  const repeatedMarquee = [...marqueeItems, ...marqueeItems, ...marqueeItems, ...marqueeItems];

  const cleanQuery = searchQuery.trim().toLowerCase();
  const suggestedProducts = cleanQuery
    ? allProducts
        .filter(
          (product) =>
            product.name.toLowerCase().includes(cleanQuery) ||
            product.category.toLowerCase().includes(cleanQuery) ||
            (product.description && product.description.toLowerCase().includes(cleanQuery))
        )
        .slice(0, 6)
    : allProducts.slice(0, 4);

  const previewProduct = (() => {
    if (hoveredShopQuery) {
      const match = allProducts.find((p) =>
        `${p.name} ${p.category} ${p.description}`.toLowerCase().includes(hoveredShopQuery.toLowerCase())
      );
      if (match) return match;
    }
    return allProducts.find((p) => p.originalPrice && p.originalPrice > p.price) || allProducts[0] || null;
  })();

  const handleGoToCategory = (cat: string, q = "") => {
    setActiveMega("none");
    setIsMobileMenuOpen(false);
    try {
      sessionStorage.setItem(
        "btnx_shop_filters",
        JSON.stringify({
          categoryFilter: cat,
          badgeFilter: "",
          minPrice: 0,
          maxPrice: 500000,
          sortBy: "featured",
        })
      );
    } catch {}
    onCategoryFilter(cat === "All Pieces" ? "" : cat);
    if (q) {
      onSearchChange(q);
      navigate(`/shop?q=${encodeURIComponent(q)}`);
    } else {
      onSearchChange("");
      navigate("/shop");
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (trimmed) {
      saveSearchQuery(trimmed);
      setIsSearchOpen(false);
      navigate(`/shop?q=${encodeURIComponent(trimmed)}`);
    } else {
      setIsSearchOpen(false);
      navigate("/shop");
    }
  };

  const useLightCapsule = isHomeHeroTop && activeMega === "none" && !isDarkPage;

  const navLinkClass = (active: boolean) => {
    if (useLightCapsule) {
      return `px-3.5 py-1.5 rounded-full font-mono text-[11px] font-medium uppercase tracking-[0.06em] transition-colors duration-150 cursor-pointer whitespace-nowrap flex items-center gap-1 ${
        active
          ? "bg-[#0B0B0C]/10 text-[#0B0B0C]"
          : "text-[#0B0B0C]/85 hover:text-[#0B0B0C] hover:bg-[#0B0B0C]/6"
      }`;
    }
    return `px-3.5 py-1.5 rounded-full font-mono text-[11px] font-medium uppercase tracking-[0.06em] transition-colors duration-150 cursor-pointer whitespace-nowrap flex items-center gap-1 ${
      active
        ? "bg-white/16 text-[#F3F2EE]"
        : "text-[#F3F2EE]/85 hover:text-white hover:bg-white/10"
    }`;
  };

  const iconBtnClass = useLightCapsule
    ? "relative w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-[#0B0B0C] hover:bg-[#0B0B0C]/8 transition-colors cursor-pointer"
    : "relative w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-[#F3F2EE] hover:bg-white/12 transition-colors cursor-pointer";

  return (
    <>
      {/* 1. ZTTW Top Announcement Marquee Bar */}
      <div
        className="w-full h-9 sm:h-10 bg-[#0B0B0C] text-[#F3F2EE] overflow-hidden flex items-center border-b border-white/8 cc-marquee-wrap z-50 relative"
        role="region"
        aria-label="Store announcements"
      >
        <div className="cc-marquee-track items-center" style={{ ["--marquee-dur" as any]: "34s" }}>
          {[0, 1].map((dupIdx) => (
            <div key={dupIdx} className="flex items-center shrink-0" aria-hidden={dupIdx === 1}>
              {repeatedMarquee.map((text, idx) => (
                <span
                  key={`${dupIdx}-${idx}`}
                  className="inline-flex items-center font-display text-[10.5px] sm:text-[11px] font-bold uppercase tracking-[0.1em] text-[#F3F2EE] whitespace-nowrap"
                >
                  <span className="px-5 sm:px-7">{text}</span>
                  <span className="text-[#F3F2EE]/75 text-[10px]" aria-hidden="true">
                    ✦
                  </span>
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* 2. ZTTW Floating Rounded Glass Capsule Header */}
      <div
        ref={headerWrapRef}
        id="global-nav-container"
        className={`sticky top-0 z-40 w-full px-2.5 sm:px-4 lg:px-5 pt-2.5 sm:pt-3 pb-1 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
          isHeaderHidden ? "-translate-y-[120%]" : "translate-y-0"
        }`}
      >
        <header
          className={`relative w-full max-w-[1720px] mx-auto h-14 sm:h-[62px] rounded-full px-3.5 sm:px-6 flex items-center justify-between transition-colors duration-200 ${
            useLightCapsule ? "cc-capsule-light" : "cc-capsule-dark"
          }`}
        >
          {/* Left Zone: Mobile 2-Line Menu OR Desktop ZTTW Links */}
          <div className="flex items-center gap-1 xl:gap-1.5 min-w-0 z-10">
            {/* Mobile ZTTW 2-line Hamburger */}
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              className={`lg:hidden ${iconBtnClass}`}
              aria-label="Open menu"
            >
              <span className="w-[18px] flex flex-col gap-[5px]">
                <span className="w-full h-[1.6px] bg-current block rounded-full" />
                <span className="w-full h-[1.6px] bg-current block rounded-full" />
              </span>
            </button>

            {/* Desktop ZTTW Nav Links */}
            <nav className="hidden lg:flex items-center gap-0.5 xl:gap-1" aria-label="Main navigation">
              <button
                type="button"
                onMouseEnter={() => setActiveMega("promos")}
                onClick={() => {
                  if (activeMega === "promos") {
                    setActiveMega("none");
                    navigate("/promos");
                  } else {
                    setActiveMega("promos");
                  }
                }}
                className={navLinkClass(location.pathname === "/promos" || activeMega === "promos")}
                id="nav-item-promos"
              >
                <span>PROMOS</span>
                <ChevronDown
                  className={`w-3 h-3 transition-transform duration-200 ${
                    activeMega === "promos" ? "rotate-180" : ""
                  }`}
                />
              </button>

              <button
                type="button"
                onMouseEnter={() => setActiveMega("shop")}
                onClick={() => setActiveMega(activeMega === "shop" ? "none" : "shop")}
                className={navLinkClass(activeMega === "shop")}
                id="nav-item-shop"
              >
                <span>SHOP</span>
                <ChevronDown
                  className={`w-3 h-3 transition-transform duration-200 ${
                    activeMega === "shop" ? "rotate-180" : ""
                  }`}
                />
              </button>

              <button
                type="button"
                onMouseEnter={() => setActiveMega("none")}
                onClick={() => {
                  onCategoryFilter("");
                  onSearchChange("");
                  navigate("/shop");
                }}
                className={navLinkClass(location.pathname === "/shop" && !isViewingProduct)}
                id="nav-item-all-products"
              >
                ALL PRODUCTS
              </button>

              <Link
                to="/gallery"
                onMouseEnter={() => setActiveMega("none")}
                className={navLinkClass(location.pathname === "/gallery" && !isViewingProduct)}
                id="nav-item-gallery"
              >
                GALLERY
              </Link>

              <Link
                to="/about"
                onMouseEnter={() => setActiveMega("none")}
                className={navLinkClass(location.pathname === "/about" && !isViewingProduct)}
                id="nav-item-about"
              >
                ABOUT
              </Link>
            </nav>
          </div>

          {/* Center Zone: Centered Vector BTNX Brand Logo */}
          <button
            type="button"
            onClick={() => {
              setActiveMega("none");
              onCategoryFilter("");
              onSearchChange("");
              navigate("/");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            id="header-logo"
            aria-label="BTNX Home"
            className="absolute left-1/2 -translate-x-1/2 flex items-center justify-center py-1 hover:opacity-80 transition-opacity cursor-pointer outline-none z-10"
          >
            <BrandLogo
              className={`h-6 sm:h-7 lg:h-[30px] w-auto transition-colors ${
                useLightCapsule ? "text-[#0B0B0C]" : "text-[#F3F2EE]"
              }`}
            />
          </button>

          {/* Right Zone: Search, Account, Bag */}
          <div className="flex items-center gap-0.5 sm:gap-1.5 z-10">
            <button
              type="button"
              onClick={() => {
                setActiveMega("none");
                setIsAccountOpen(false);
                setIsSearchOpen(true);
              }}
              className={iconBtnClass}
              aria-label="Toggle Search"
              id="header-search-toggle"
            >
              <Search className="w-[18px] h-[18px] stroke-[1.6]" />
            </button>

            <div className="relative" ref={accountRef}>
              <button
                type="button"
                onClick={() => {
                  setActiveMega("none");
                  if (currentUser) {
                    setIsAccountOpen((prev) => !prev);
                  } else {
                    onOpenAuth();
                  }
                }}
                className={iconBtnClass}
                id="profile-trigger"
                aria-label={currentUser ? "Account Menu" : "Sign In"}
              >
                <User className="w-[18px] h-[18px] stroke-[1.6]" />
                {currentUser && unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#FFCF00] ring-2 ring-[#0B0B0C]" />
                )}
              </button>

              {/* Floating Frosted-Glass Account Menu (portaled to <body> so backdrop-blur samples the page, not the nav capsule) */}
              {typeof document !== "undefined" &&
                createPortal(
              <AnimatePresence>
                {currentUser && isAccountOpen && (
                  <motion.div
                    ref={accountMenuRef}
                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.98 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    style={{
                      top: (accountRef.current?.getBoundingClientRect().bottom ?? 72) + 12,
                    }}
                    className="fixed inset-x-3 sm:inset-x-auto sm:right-5 sm:w-72 rounded-[20px] cc-capsule-dark p-2 z-[60] overflow-hidden"
                  >
                    <div className="px-3.5 py-3 border-b border-white/12">
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/55">
                        BTNX ACCOUNT
                      </p>
                      <p className="text-xs font-medium text-[#F3F2EE] truncate mt-0.5">
                        {currentUser.email}
                      </p>
                    </div>

                    <div className="py-1.5 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setIsAccountOpen(false);
                          onOpenProfile("orders");
                        }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium text-[#F3F2EE] hover:bg-white/10 transition-colors cursor-pointer"
                      >
                        <Package className="w-4 h-4 text-white/65" />
                        <span>Orders &amp; Invoices</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsAccountOpen(false);
                          navigate("/track");
                        }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium text-[#F3F2EE] hover:bg-white/10 transition-colors cursor-pointer"
                      >
                        <Truck className="w-4 h-4 text-white/65" />
                        <span>Track Order</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsAccountOpen(false);
                          navigate("/notifications");
                        }}
                        className="w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium text-[#F3F2EE] hover:bg-white/10 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5">
                          <Bell className="w-4 h-4 text-white/65" />
                          <span>Notifications</span>
                        </span>
                        {unreadCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-[#FFCF00] text-[#0B0B0C] font-mono text-[10px] font-bold tabular-nums">
                            {unreadCount}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsAccountOpen(false);
                          navigate("/saved");
                        }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium text-[#F3F2EE] hover:bg-white/10 transition-colors cursor-pointer"
                      >
                        <Heart className="w-4 h-4 text-white/65" />
                        <span>Saved Pieces</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsAccountOpen(false);
                          onOpenProfile("profile");
                        }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium text-[#F3F2EE] hover:bg-white/10 transition-colors cursor-pointer"
                      >
                        <Settings className="w-4 h-4 text-white/65" />
                        <span>Profile &amp; AI Keys</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsAccountOpen(false);
                          if (onOpenSupport) onOpenSupport();
                          else navigate("/support");
                        }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium text-[#F3F2EE] hover:bg-white/10 transition-colors cursor-pointer"
                      >
                        <Headphones className="w-4 h-4 text-white/65" />
                        <span>Customer Service</span>
                      </button>

                      <div className="h-[1px] bg-white/12 my-1 mx-2" />

                      <button
                        type="button"
                        onClick={() => {
                          logout();
                          setIsAccountOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>,
                  document.body
                )}
            </div>

            <button
              type="button"
              onClick={onOpenCart}
              className={iconBtnClass}
              id="cart-trigger"
              aria-label="Open Shopping Cart"
            >
              <ShoppingBag className="w-[18px] h-[18px] stroke-[1.6]" />
              {totalItems > 0 && (
                <span className="absolute top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#0B0B0C] text-[#F3F2EE] border border-white/25 font-mono text-[10px] font-semibold flex items-center justify-center tabular-nums">
                  {totalItems}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* 3. ZTTW Frosted Dark-Glass Mega-Menus (Desktop) */}
        <AnimatePresence>
          {activeMega !== "none" && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              onMouseLeave={() => setActiveMega("none")}
              className="hidden lg:block w-full max-w-[1720px] mx-auto mt-2.5 rounded-[24px] cc-glass-drawer p-7 xl:p-9"
            >
              {activeMega === "shop" ? (
                <div className="grid grid-cols-12 gap-8 items-start">
                  <div className="col-span-8 space-y-5">
                    <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-white/60">
                      SHOP BTNX
                    </p>
                    <div className="grid grid-cols-2 gap-8">
                      {SHOP_MEGA_COLUMNS.map((col, colIdx) => (
                        <ul key={colIdx} className="space-y-2.5">
                          {col.map((item) => (
                            <li key={item.label}>
                              <button
                                type="button"
                                onMouseEnter={() => setHoveredShopQuery(item.query)}
                                onClick={() => handleGoToCategory(item.category, item.query)}
                                className="font-display text-xl xl:text-[22px] font-bold uppercase tracking-[-0.02em] text-[#F3F2EE] hover:text-white/65 transition-colors cursor-pointer text-left"
                              >
                                {item.label}
                              </button>
                            </li>
                          ))}
                        </ul>
                      ))}
                    </div>
                    <div className="pt-3 border-t border-white/12 flex items-center gap-6">
                      <button
                        type="button"
                        onClick={() => handleGoToCategory("All Pieces")}
                        className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#F3F2EE] underline underline-offset-4 hover:opacity-75 cursor-pointer"
                      >
                        VIEW ALL PRODUCTS →
                      </button>
                      <Link
                        to="/track"
                        onClick={() => setActiveMega("none")}
                        className="font-mono text-[11px] uppercase tracking-[0.1em] text-white/65 hover:text-white"
                      >
                        TRACK AN ORDER
                      </Link>
                    </div>
                  </div>

                  {previewProduct && (
                    <div className="col-span-4 flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveMega("none");
                          onOpenProduct?.(previewProduct);
                        }}
                        className="w-full max-w-[290px] group text-left cursor-pointer"
                      >
                        <div className="aspect-square w-full rounded-2xl bg-[#EFEBE3]/95 overflow-hidden p-2">
                          <GalleryImage
                            src={previewProduct.image}
                            fallbackSrc={LOCAL_PRODUCT_IMAGES[previewProduct.id]}
                            alt={previewProduct.name}
                            className="w-full h-full object-cover rounded-xl group-hover:scale-[1.03] transition-transform duration-500"
                          />
                        </div>
                        <div className="mt-2.5 flex items-baseline justify-between gap-2">
                          <span className="font-display text-xs font-bold uppercase text-[#F3F2EE] truncate group-hover:underline">
                            {previewProduct.name}
                          </span>
                          <span className="font-mono text-[11px] text-white/80 tabular-nums shrink-0">
                            {formatNaira(previewProduct.price)}
                          </span>
                        </div>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-12 gap-8 items-center">
                  <div className="col-span-8 space-y-4">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xs bg-[#FFCF00] text-[#0B0B0C] font-mono text-[10px] font-bold uppercase tracking-[0.1em]">
                      <Tag className="w-3 h-3" />
                      ACTIVE SEASONAL VOUCHER
                    </span>
                    <h3 className="font-display text-3xl xl:text-4xl font-bold uppercase tracking-[-0.03em] text-[#F3F2EE]">
                      UP TO 50% OFF — CODE: BTNX50
                    </h3>
                    <p className="text-sm text-white/75 max-w-lg leading-relaxed">
                      Apply code <span className="font-mono text-white font-semibold">BTNX50</span> in your cart for 50% off eligible full-price outerwear, knitwear, and heavyweight fleece, or shop discounted archive pieces directly.
                    </p>
                    <div className="flex items-center gap-4 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveMega("none");
                          navigate("/promos");
                        }}
                        className="cc-btn-light"
                      >
                        <span>VIEW ALL PROMOS</span>
                        <span className="cc-coin">
                          <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleGoToCategory("On Sale")}
                        className="font-mono text-xs uppercase tracking-[0.1em] text-[#F3F2EE] underline underline-offset-4 hover:opacity-80 cursor-pointer"
                      >
                        SHOP MARKDOWNS
                      </button>
                    </div>
                  </div>
                  {previewProduct && (
                    <div className="col-span-4 flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveMega("none");
                          onOpenProduct?.(previewProduct);
                        }}
                        className="w-full max-w-[260px] group text-left cursor-pointer"
                      >
                        <div className="aspect-square w-full rounded-2xl bg-[#EFEBE3] overflow-hidden">
                          <GalleryImage
                            src={previewProduct.image}
                            fallbackSrc={LOCAL_PRODUCT_IMAGES[previewProduct.id]}
                            alt={previewProduct.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                        </div>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* 4. ZTTW Centered Floating Dark-Glass Search Pill & Live Predictive Results */}
      <AnimatePresence>
        {isSearchOpen && (
          <div className="fixed inset-0 z-[65] flex flex-col items-center px-3 sm:px-6 pt-3 sm:pt-5">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setIsSearchOpen(false)}
              className="fixed inset-0 bg-[#0B0B0C]/60 cursor-pointer"
            />

            <motion.div
              initial={{ opacity: 0, y: -14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -14, scale: 0.98 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 w-full max-w-4xl space-y-2.5"
            >
              {/* Search Pill Bar */}
              <form
                onSubmit={handleSearchSubmit}
                className="w-full rounded-[22px] cc-glass-drawer px-5 sm:px-7 py-3.5 sm:py-4 flex items-center gap-4"
              >
                <Search className="w-5 h-5 text-white/75 shrink-0" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="SEARCH"
                  className="w-full bg-transparent font-display text-2xl sm:text-4xl font-bold uppercase tracking-[-0.03em] text-[#F3F2EE] placeholder-white/40 outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      onSearchChange("");
                      searchInputRef.current?.focus();
                    }}
                    className="font-mono text-[10px] uppercase tracking-[0.12em] text-white/60 hover:text-white shrink-0 cursor-pointer"
                  >
                    CLEAR
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsSearchOpen(false)}
                  aria-label="Close search"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </form>

              {/* Predictive Results Panel */}
              <div className="w-full rounded-[22px] cc-glass-drawer p-5 sm:p-6 max-h-[72vh] overflow-y-auto space-y-5">
                {recentSearches.length > 0 && !cleanQuery && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/55">
                        RECENT SEARCHES
                      </span>
                      <button
                        type="button"
                        onClick={clearSearchHistory}
                        className="font-mono text-[10px] uppercase tracking-[0.1em] text-white/55 hover:text-white underline cursor-pointer"
                      >
                        CLEAR ALL
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {recentSearches.map((term) => (
                        <div
                          key={term}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 border border-white/12 text-xs text-[#F3F2EE]"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onSearchChange(term);
                              saveSearchQuery(term);
                            }}
                            className="font-mono text-[11px] uppercase cursor-pointer"
                          >
                            {term}
                          </button>
                          <button
                            type="button"
                            onClick={() => removeSearchQuery(term)}
                            className="text-white/50 hover:text-white cursor-pointer"
                            aria-label={`Remove ${term}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-3.5">
                    <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-white/60">
                      {cleanQuery ? `PRODUCTS (${suggestedProducts.length})` : "FEATURED PIECES"}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (cleanQuery) saveSearchQuery(searchQuery.trim());
                        setIsSearchOpen(false);
                        navigate(cleanQuery ? `/shop?q=${encodeURIComponent(searchQuery.trim())}` : "/shop");
                      }}
                      className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#F3F2EE] underline underline-offset-4 hover:opacity-80 flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>VIEW ALL</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {suggestedProducts.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                      {suggestedProducts.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            if (cleanQuery) saveSearchQuery(searchQuery.trim());
                            setIsSearchOpen(false);
                            onOpenProduct?.(p);
                          }}
                          className="group text-left cursor-pointer"
                        >
                          <div className="aspect-square w-full bg-[#EFEBE3] rounded-[6px] overflow-hidden mb-2">
                            <GalleryImage
                              src={p.image}
                              fallbackSrc={LOCAL_PRODUCT_IMAGES[p.id]}
                              alt={p.name}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            />
                          </div>
                          <p className="font-display text-xs font-bold uppercase text-[#F3F2EE] truncate group-hover:underline">
                            {p.name}
                          </p>
                          <p className="font-mono text-[11px] text-white/75 tabular-nums mt-0.5">
                            {formatNaira(p.price)}
                          </p>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="py-8 text-center text-xs font-mono uppercase tracking-[0.1em] text-white/60">
                      NO PRODUCTS MATCH &ldquo;{searchQuery}&rdquo;
                    </p>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 5. ZTTW 12px-Inset Floating Dark-Glass Mobile Navigation Drawer */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 z-[65]">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setIsMobileMenuOpen(false)}
              className="fixed inset-0 bg-[#0B0B0C]/40 backdrop-blur-[6px]"
            />

            <motion.aside
              initial={{ x: "-105%" }}
              animate={{ x: 0 }}
              exit={{ x: "-105%" }}
              transition={{ type: "tween", duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="fixed top-3 bottom-3 left-3 w-[calc(100vw-24px)] max-w-[390px] rounded-[22px] cc-glass-drawer flex flex-col justify-between overflow-hidden z-10"
            >
              <div className="px-5 py-4 border-b border-white/12 flex items-center justify-between">
                <BrandLogo className="h-6 w-auto text-[#F3F2EE]" />
                <button
                  type="button"
                  onClick={() => setIsMobileMenuOpen(false)}
                  aria-label="Close navigation"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <nav className="flex-1 overflow-y-auto px-5 py-5 space-y-1">
                <Link
                  to="/promos"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex items-center justify-between py-3 border-b border-white/10 font-display text-xl font-bold uppercase tracking-[-0.02em] text-[#FFCF00]"
                >
                  <span>PROMOS &amp; 50% OFF</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>

                <div className="border-b border-white/10 py-3">
                  <button
                    type="button"
                    onClick={() => setIsMobileShopExpanded((v) => !v)}
                    className="w-full flex items-center justify-between font-display text-xl font-bold uppercase tracking-[-0.02em] text-[#F3F2EE] cursor-pointer"
                  >
                    <span>SHOP</span>
                    {isMobileShopExpanded ? <Minus className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  </button>
                  {isMobileShopExpanded && (
                    <div className="grid grid-cols-2 gap-2 pt-3 pl-1">
                      {SHOP_MEGA_COLUMNS.flat().map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => handleGoToCategory(item.category, item.query)}
                          className="py-1.5 text-left font-mono text-xs uppercase tracking-[0.06em] text-white/75 hover:text-white cursor-pointer"
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <Link
                  to="/shop"
                  onClick={() => {
                    onCategoryFilter("");
                    onSearchChange("");
                    setIsMobileMenuOpen(false);
                  }}
                  className="block py-3 border-b border-white/10 font-display text-xl font-bold uppercase tracking-[-0.02em] text-[#F3F2EE]"
                >
                  ALL PRODUCTS
                </Link>

                <Link
                  to="/gallery"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="block py-3 border-b border-white/10 font-display text-xl font-bold uppercase tracking-[-0.02em] text-[#F3F2EE]"
                >
                  GALLERY
                </Link>

                <Link
                  to="/about"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="block py-3 border-b border-white/10 font-display text-xl font-bold uppercase tracking-[-0.02em] text-[#F3F2EE]"
                >
                  ABOUT
                </Link>

                <div className="pt-4 space-y-2.5">
                  <Link
                    to="/track"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="block font-mono text-xs uppercase tracking-[0.1em] text-white/75 hover:text-white"
                  >
                    TRACK ORDER
                  </Link>
                  <Link
                    to="/saved"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="block font-mono text-xs uppercase tracking-[0.1em] text-white/75 hover:text-white"
                  >
                    SAVED PIECES
                  </Link>
                  <Link
                    to="/support"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="block font-mono text-xs uppercase tracking-[0.1em] text-white/75 hover:text-white"
                  >
                    CUSTOMER CARE &amp; FAQ
                  </Link>
                  <Link
                    to="/bag"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="block font-mono text-xs uppercase tracking-[0.1em] text-white/75 hover:text-white"
                  >
                    SHOPPING CART ({totalItems})
                  </Link>
                </div>
              </nav>

              <div className="p-5 border-t border-white/12 flex items-center justify-between gap-3">
                {currentUser ? (
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      onOpenProfile("profile");
                    }}
                    className="w-full cc-btn-light"
                  >
                    <span className="truncate">{currentUser.email || "MY ACCOUNT"}</span>
                    <span className="cc-coin">
                      <User className="w-3.5 h-3.5" />
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      onOpenAuth();
                    }}
                    className="w-full cc-btn-light"
                  >
                    <span>SIGN IN / REGISTER</span>
                    <span className="cc-coin">
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                )}
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
