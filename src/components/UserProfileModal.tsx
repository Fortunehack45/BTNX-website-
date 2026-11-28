import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Package,
  ChevronDown,
  ChevronUp,
  Search,
  RefreshCw,
  User,
  ArrowLeft,
  ArrowRight,
  Download,
  Lock,
  Heart,
  Trash2,
  ShoppingBag,
  FileText,
  Truck,
  Headphones,
  Bot,
  Key,
  Copy,
  Check,
  MessageSquare,
  Phone,
} from "lucide-react";
import { Product, Order } from "../types";
import { useAuth } from "../context/AuthContext";
import { db } from "../lib/firebase";
import { doc, updateDoc, setDoc, collection, getDocs, query, where } from "firebase/firestore";
import { formatNaira } from "../utils/currency";
import { downloadOrderInvoice } from "../utils/invoice";
import GalleryImage from "./GalleryImage";
import BrandLogo from "./BrandLogo";
import CustomSelect from "./CustomSelect";
import { LOCAL_PRODUCT_IMAGES } from "../data";
import { EDITORIAL_EASE } from "../utils/motion";

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  orders: Order[];
  products?: Product[];
  wishlist?: Product[];
  onToggleWishlist?: (product: Product) => void;
  onOpenProduct?: (product: Product) => void;
  onAddToast: (message: string, type: "success" | "error" | "info") => void;
  onAddToBag: (product: Product, size?: string, color?: string) => void;
  onOpenCart: () => void;
  onViewInvoice?: (order: Order) => void;
  onTrackOrder?: (order: Order) => void;
  onOpenSupport?: (orderId?: string) => void;
  initialTab?: "profile" | "orders" | "favorites";
  onTabChange?: (tab: "profile" | "orders" | "favorites") => void;
}

interface McpTokenItem {
  id: string;
  name: string;
  createdAt: string;
  maskedToken: string;
}

export default function UserProfileModal({
  isOpen,
  onClose,
  orders,
  products = [],
  wishlist = [],
  onToggleWishlist,
  onOpenProduct,
  onAddToast,
  onAddToBag,
  onOpenCart,
  onViewInvoice,
  onTrackOrder,
  onOpenSupport,
  initialTab = "profile",
  onTabChange,
}: UserProfileModalProps) {
  const { userData, currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState<"profile" | "orders" | "favorites">(initialTab);
  const [keyExpiration, setKeyExpiration] = useState<string>("never");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "All" | "Processing" | "In Transit" | "Delivered"
  >("All");
  const [expandedOrders, setExpandedOrders] = useState<Record<string, boolean>>({});

  const [profileName, setProfileName] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [profileBirthday, setProfileBirthday] = useState("");
  const [shippingStreet, setShippingStreet] = useState("");
  const [shippingCity, setShippingCity] = useState("");
  const [shippingZip, setShippingZip] = useState("");
  const [shippingCountry, setShippingCountry] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const [mcpTokens, setMcpTokens] = useState<McpTokenItem[]>([]);
  const [newlyCreatedToken, setNewlyCreatedToken] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [isGeneratingMcpKey, setIsGeneratingMcpKey] = useState(false);
  const [revokingTokenId, setRevokingTokenId] = useState<string | null>(null);

  const handleSelectTab = (tab: "profile" | "orders" | "favorites") => {
    setActiveTab(tab);
    onTabChange?.(tab);
  };

  const loadMcpTokens = async () => {
    if (!currentUser) return;
    try {
      const idToken = await currentUser.getIdToken();
      const endpoints = [
        "/api/user/mcp-token/list",
        "https://btnx-website-mcp.vercel.app/api/user/mcp-token/list",
      ];
      for (const endpoint of endpoints) {
        try {
          const res = await fetch(endpoint, {
            headers: { Authorization: `Bearer ${idToken}` },
          });
          if (res.ok) {
            const data = await res.json();
            if (data && data.success && Array.isArray(data.tokens)) {
              setMcpTokens(data.tokens);
              return;
            }
          }
        } catch {}
      }
    } catch {}

    try {
      const q = query(
        collection(db, "personal_access_tokens"),
        where("uid", "==", currentUser.uid)
      );
      const snap = await getDocs(q);
      const items: McpTokenItem[] = [];
      snap.forEach((d) => {
        const data = d.data();
        if (!data.revokedAt) {
          if (!data.expiresAt || new Date(data.expiresAt).getTime() > Date.now()) {
            items.push({
              id: d.id,
              name: data.name || "Personal AI Key",
              createdAt: data.createdAt || new Date().toISOString(),
              maskedToken: "btnx_pat_••••••••" + d.id.slice(-4),
            });
          }
        }
      });
      setMcpTokens(items);
    } catch (fsErr) {
      console.warn("[MCP Tokens] Fallback read notice:", fsErr);
    }
  };

  useEffect(() => {
    if (currentUser) {
      loadMcpTokens();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser]);

  useEffect(() => {
    if (userData) {
      setProfileName(userData.name || "");
      setProfilePhone(userData.phone || "");
      setProfileBirthday(userData.birthday || "");
      setShippingStreet(userData.shippingStreet || "");
      setShippingCity(userData.shippingCity || "");
      setShippingZip(userData.shippingZip || "");
      setShippingCountry(userData.shippingCountry || "");
    }
  }, [userData]);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  const handleGenerateMcpToken = async () => {
    if (!currentUser) return;
    setIsGeneratingMcpKey(true);
    try {
      const idToken = await currentUser.getIdToken(true);
      const endpoints = [
        "/api/user/mcp-token/create",
        "https://btnx-website-mcp.vercel.app/api/user/mcp-token/create",
      ];

      let tokenData: any = null;
      let lastError = "";

      for (const endpoint of endpoints) {
        try {
          const res = await fetch(endpoint, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({
              name: "Personal AI Assistant Token",
              expiresIn: keyExpiration,
            }),
          });
          if (res.ok) {
            try {
              const data = await res.json();
              if (data && data.token) {
                tokenData = data;
                break;
              } else if (data && data.error) {
                lastError = data.error;
              }
            } catch {}
          } else {
            try {
              const errJson = await res.json();
              if (errJson?.error) lastError = errJson.error;
            } catch {}
          }
        } catch (e: any) {
          lastError = e?.message || String(e);
        }
      }

      if (!tokenData || !tokenData.token) {
        try {
          const rawBytes = new Uint8Array(20);
          window.crypto.getRandomValues(rawBytes);
          const rawHex = Array.from(rawBytes)
            .map((b) => b.toString(16).padStart(2, "0"))
            .join("");
          const rawToken = "btnx_pat_" + rawHex;

          const hashBuf = await window.crypto.subtle.digest(
            "SHA-256",
            new TextEncoder().encode(rawToken)
          );
          const tokenHash = Array.from(new Uint8Array(hashBuf))
            .map((b) => b.toString(16).padStart(2, "0"))
            .join("");
          const tokenId = "pat_" + rawHex.slice(0, 12);

          let expiresAt: string | null = null;
          let days = 0;
          if (keyExpiration === "7d") days = 7;
          else if (keyExpiration === "30d") days = 30;
          else if (keyExpiration === "90d") days = 90;
          else if (keyExpiration === "1y") days = 365;

          if (days > 0) {
            expiresAt = new Date(Date.now() + days * 86400 * 1000).toISOString();
          }

          const formattedShipAddr = [
            userData?.shippingStreet || shippingStreet,
            userData?.shippingCity || shippingCity,
            userData?.shippingState,
            userData?.shippingCountry || shippingCountry || "Nigeria",
          ]
            .filter(Boolean)
            .join(", ");

          const record: Record<string, any> = {
            id: tokenId,
            uid: currentUser.uid,
            tokenHash,
            name: "Personal AI Key",
            scopes: ["orders:read", "invoices:read", "tracking:read", "cart:read", "cart:write"],
            createdAt: new Date().toISOString(),
            expiresAt,
            lastUsedAt: null,
            revokedAt: null,
          };
          if (currentUser.email || userData?.email) {
            record.userEmail = String(currentUser.email || userData?.email).slice(0, 254);
          }
          if (userData?.name || profileName || currentUser.displayName) {
            record.userName = String(
              userData?.name || profileName || currentUser.displayName
            ).slice(0, 120);
          }
          if (userData?.phone || profilePhone) {
            record.userPhone = String(userData?.phone || profilePhone).slice(0, 40);
          }
          if (formattedShipAddr) {
            record.shippingAddress = formattedShipAddr.slice(0, 500);
          }

          await setDoc(doc(db, "personal_access_tokens", tokenId), record);

          tokenData = {
            token: rawToken,
            id: tokenId,
            name: "Personal AI Key",
            createdAt: record.createdAt,
            expiresAt,
            maskedToken: "btnx_pat_••••••••" + tokenId.slice(-4),
          };
        } catch (clientErr: any) {
          throw new Error(
            clientErr?.message ||
              (lastError && !lastError.includes("<!DOCTYPE") ? lastError : "") ||
              "Could not generate key from server."
          );
        }
      }

      setNewlyCreatedToken(tokenData.token);
      setMcpTokens((prev) => [
        {
          id: tokenData.id,
          name: tokenData.name || "Personal AI Key",
          createdAt: tokenData.createdAt || new Date().toISOString(),
          maskedToken: tokenData.maskedToken || "btnx_pat_••••••••" + tokenData.id.slice(-4),
        },
        ...prev.filter((t) => t.id !== tokenData.id),
      ]);

      try {
        await updateDoc(doc(db, "users", currentUser.uid), {
          connectedMcp: true,
          lastMcpActiveAt: new Date().toISOString(),
        });
      } catch {}

      onAddToast("Personal AI Access Key generated! Copy it now.", "success");
    } catch (err: any) {
      console.error("[MCP Key Error]", err);
      onAddToast(`Failed to generate AI key: ${err?.message || "Please check connection"}`, "error");
    } finally {
      setIsGeneratingMcpKey(false);
    }
  };

  const handleRevokeMcpToken = async (tokenId: string) => {
    if (!currentUser) return;
    setRevokingTokenId(tokenId);
    try {
      const idToken = await currentUser.getIdToken();
      const endpoints = [
        "/api/user/mcp-token/revoke",
        "https://btnx-website-mcp.vercel.app/api/user/mcp-token/revoke",
      ];
      let revokedOnServer = false;
      for (const endpoint of endpoints) {
        try {
          const res = await fetch(endpoint, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({ tokenId }),
          });
          if (res.ok) {
            revokedOnServer = true;
            break;
          }
        } catch {}
      }

      if (!revokedOnServer) {
        try {
          await updateDoc(doc(db, "personal_access_tokens", tokenId), {
            revokedAt: new Date().toISOString(),
          });
        } catch {}
      }

      setMcpTokens((prev) => prev.filter((t) => t.id !== tokenId));
      if (newlyCreatedToken) setNewlyCreatedToken(null);
      await loadMcpTokens();
      onAddToast("AI Key revoked successfully.", "info");
    } catch (err: any) {
      onAddToast(`Failed to revoke key: ${err?.message || "Unknown error"}`, "error");
    } finally {
      setRevokingTokenId(null);
    }
  };

  const toggleOrderExpand = (orderId: string) => {
    setExpandedOrders((prev) => ({
      ...prev,
      [orderId]: !prev[orderId],
    }));
  };

  const handleReorder = (order: Order, e: React.MouseEvent) => {
    e.stopPropagation();
    order.items.forEach((item) => {
      onAddToBag(item.product, item.size, item.color);
    });
    onAddToast(`Added items from Order ${order.id} to bag.`, "success");
    onOpenCart();
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onAddToast("Sign in to save account details.", "error");
      return;
    }

    const userPath = `users/${currentUser.uid}`;
    setIsSaving(true);
    const profilePayload = {
      id: currentUser.uid,
      uid: currentUser.uid,
      email: currentUser.email || "",
      name: profileName.trim().slice(0, 120),
      phone: profilePhone.trim().slice(0, 40),
      birthday: profileBirthday.trim().slice(0, 32),
      shippingStreet: shippingStreet.trim().slice(0, 250),
      shippingCity: shippingCity.trim().slice(0, 120),
      shippingZip: shippingZip.trim().slice(0, 32),
      shippingCountry: shippingCountry.trim().slice(0, 120),
      updatedAt: new Date().toISOString(),
    };

    let saved = false;
    try {
      await setDoc(doc(db, "users", currentUser.uid), profilePayload, { merge: true });
      saved = true;
    } catch (clientErr: any) {
      console.warn("[Profile Save Client Error, attempting server fallback]:", clientErr?.message);
    }

    if (!saved) {
      try {
        const idToken = await currentUser.getIdToken(true);
        const endpoints = [
          "/api/user/profile",
          "https://btnx-website-mcp.vercel.app/api/user/profile",
        ];
        for (const ep of endpoints) {
          try {
            const res = await fetch(ep, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${idToken}`,
              },
              body: JSON.stringify(profilePayload),
            });
            if (res.ok) {
              saved = true;
              break;
            }
          } catch {}
        }
      } catch (adminFallbackErr) {
        console.warn("[Profile Save Server Fallback Notice]:", adminFallbackErr);
      }
    }

    if (saved) {
      onAddToast("Profile and shipping details updated successfully.", "success");
    } else {
      console.error("[Profile Save Failed]", { userPath, profilePayload });
      onAddToast("Unable to save profile changes. Please try again or check your connection.", "error");
    }
    setIsSaving(false);
  };

  const handleDownloadInvoice = (order: Order, e: React.MouseEvent) => {
    e.stopPropagation();
    downloadOrderInvoice(order, {
      name: profileName || userData?.name,
      email: currentUser?.email || "",
      phone: profilePhone || userData?.phone,
      shippingStreet: shippingStreet || userData?.shippingStreet,
      shippingCity: shippingCity || userData?.shippingCity,
      shippingZip: shippingZip || userData?.shippingZip,
      shippingCountry: shippingCountry || userData?.shippingCountry,
    });
    onAddToast(`Downloaded Invoice-${order.id}.html.`, "success");
  };

  const filteredOrders = orders.filter((order) => {
    const matchesStatus = statusFilter === "All" || order.status === statusFilter;
    const matchesSearch =
      order.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      order.items.some((item) =>
        item.product.name.toLowerCase().includes(searchQuery.toLowerCase())
      );
    return matchesStatus && matchesSearch;
  });

  const totalSpent = orders.reduce((sum, o) => sum + o.total, 0);
  const inTransitCount = orders.filter((o) => o.status === "In Transit").length;
  const deliveredCount = orders.filter((o) => o.status === "Delivered").length;

  const initials = profileName
    ? profileName
        .split(" ")
        .filter(Boolean)
        .map((n) => n[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : currentUser?.email
    ? currentUser.email.slice(0, 2).toUpperCase()
    : "BX";

  if (!isOpen) return null;

  const inputClass =
    "w-full h-11 px-4 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-white/15 focus:border-[#0B0B0C] dark:focus:border-white rounded-xl text-sm text-[#0B0B0C] dark:text-[#F3F2EE] placeholder-[#62605B] dark:placeholder-white/40 outline-none transition-colors";
  const labelClass =
    "block font-mono text-[10px] uppercase tracking-[0.12em] text-[#62605B] dark:text-white/60 mb-1.5";
  const cardClass =
    "rounded-[20px] bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/12 p-5 sm:p-7";

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 8 }}
      transition={{ duration: 0.2, ease: EDITORIAL_EASE }}
      className="fixed inset-0 z-[55] bg-[#F3F2EE] dark:bg-[#0B0B0C] flex flex-col overflow-hidden text-[#0B0B0C] dark:text-[#F3F2EE]"
      id="user-profile-fullscreen-page"
    >
      {/* ZTTW Capsule Header Bar */}
      <header className="px-3 sm:px-6 lg:px-8 pt-3 pb-2 shrink-0 bg-[#F3F2EE]/90 dark:bg-[#0B0B0C]/90 backdrop-blur-md border-b border-[#D8D5CD] dark:border-white/10">
        <div className="w-full max-w-[1720px] mx-auto h-12 sm:h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            id="profile-back-to-store"
            className="h-9 px-3.5 rounded-full border border-[#0B0B0C]/20 dark:border-white/20 hover:border-[#0B0B0C] dark:hover:border-white inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.08em] text-[#0B0B0C] dark:text-[#F3F2EE] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>BACK</span>
          </button>

          <BrandLogo className="h-6 w-auto text-[#0B0B0C] dark:text-[#F3F2EE]" />

          <div className="flex items-center gap-2.5">
            <span className="hidden md:inline font-mono text-[11px] text-[#62605B] dark:text-white/65 max-w-[220px] truncate">
              {currentUser?.email || "Guest"}
            </span>
            <div className="w-9 h-9 bg-[#0B0B0C] dark:bg-[#F3F2EE] text-[#F3F2EE] dark:text-[#0B0B0C] font-mono text-xs font-bold rounded-full flex items-center justify-center">
              {initials}
            </div>
          </div>
        </div>
      </header>

      {/* Main ZTTW Split Account Layout */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden max-w-[1720px] w-full mx-auto">
        {/* Left ZTTW Pill Sidebar / Mobile Pill Segmented Bar */}
        <aside className="w-full lg:w-80 border-b lg:border-b-0 lg:border-r border-[#D8D5CD] dark:border-white/10 p-3.5 sm:p-6 lg:p-8 flex flex-col justify-between shrink-0 bg-[#F3F2EE] dark:bg-[#0B0B0C]">
          <div className="space-y-4 lg:space-y-6">
            <div className="hidden lg:block rounded-[20px] bg-[#0B0B0C] dark:bg-[#141416] text-[#F3F2EE] p-6 border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-11 h-11 bg-[#FFCF00] text-[#0B0B0C] font-mono text-xs font-bold rounded-full flex items-center justify-center">
                  {initials}
                </div>
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] px-2.5 py-1 rounded-full bg-white/10 text-white/80">
                  BTNX MEMBER
                </span>
              </div>
              <div>
                <h3 className="font-display text-2xl font-bold uppercase tracking-[-0.03em] text-[#F3F2EE] truncate">
                  {profileName || "MY ACCOUNT"}
                </h3>
                <p className="font-mono text-[11px] text-white/60 truncate mt-0.5">
                  {currentUser?.email || "Guest Session"}
                </p>
              </div>
            </div>

            <nav className="grid grid-cols-3 lg:flex lg:flex-col gap-1.5 p-1 lg:p-0 rounded-full lg:rounded-none bg-[#E6E3DC] dark:bg-white/[0.06] lg:bg-transparent lg:dark:bg-transparent">
              <button
                type="button"
                onClick={() => handleSelectTab("profile")}
                className={`h-10 lg:h-11 flex items-center justify-center lg:justify-start gap-1.5 sm:gap-2.5 px-3 lg:px-5 font-display text-[11px] sm:text-xs font-bold uppercase tracking-[0.06em] rounded-full whitespace-nowrap transition-all cursor-pointer ${
                  activeTab === "profile"
                    ? "bg-[#0B0B0C] text-[#F3F2EE] dark:bg-[#F3F2EE] dark:text-[#0B0B0C]"
                    : "text-[#62605B] dark:text-white/65 hover:text-[#0B0B0C] dark:hover:text-white lg:hover:bg-black/5 lg:dark:hover:bg-white/8"
                }`}
              >
                <User className="w-3.5 h-3.5 shrink-0" />
                <span>PROFILE</span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectTab("orders")}
                id="orders-tab-trigger"
                className={`h-10 lg:h-11 flex items-center justify-center lg:justify-start gap-1.5 sm:gap-2.5 px-3 lg:px-5 font-display text-[11px] sm:text-xs font-bold uppercase tracking-[0.06em] rounded-full whitespace-nowrap transition-all cursor-pointer ${
                  activeTab === "orders"
                    ? "bg-[#0B0B0C] text-[#F3F2EE] dark:bg-[#F3F2EE] dark:text-[#0B0B0C]"
                    : "text-[#62605B] dark:text-white/65 hover:text-[#0B0B0C] dark:hover:text-white lg:hover:bg-black/5 lg:dark:hover:bg-white/8"
                }`}
              >
                <Package className="w-3.5 h-3.5 shrink-0" />
                <span>ORDERS ({orders.length})</span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectTab("favorites")}
                className={`h-10 lg:h-11 flex items-center justify-center lg:justify-start gap-1.5 sm:gap-2.5 px-3 lg:px-5 font-display text-[11px] sm:text-xs font-bold uppercase tracking-[0.06em] rounded-full whitespace-nowrap transition-all cursor-pointer ${
                  activeTab === "favorites"
                    ? "bg-[#0B0B0C] text-[#F3F2EE] dark:bg-[#F3F2EE] dark:text-[#0B0B0C]"
                    : "text-[#62605B] dark:text-white/65 hover:text-[#0B0B0C] dark:hover:text-white lg:hover:bg-black/5 lg:dark:hover:bg-white/8"
                }`}
              >
                <Heart className="w-3.5 h-3.5 shrink-0" />
                <span>SAVED ({wishlist.length})</span>
              </button>
            </nav>

            {onOpenSupport && (
              <div className="lg:pt-4 lg:border-t border-[#D8D5CD] dark:border-white/10">
                <button
                  type="button"
                  onClick={() => onOpenSupport()}
                  className="w-full h-10 flex items-center justify-center lg:justify-start gap-2 px-4 rounded-full border border-[#D8D5CD] dark:border-white/15 hover:border-[#0B0B0C] dark:hover:border-white font-mono text-[11px] uppercase tracking-[0.1em] text-[#0B0B0C] dark:text-[#F3F2EE] transition-colors cursor-pointer"
                >
                  <Headphones className="w-3.5 h-3.5 shrink-0" />
                  <span>CUSTOMER SERVICE</span>
                </button>
              </div>
            )}
          </div>

          <p className="hidden lg:block font-mono text-[10px] uppercase tracking-[0.12em] text-[#62605B] dark:text-white/40">
            BTNX TO THE WORLD · ACCOUNT PORTAL
          </p>
        </aside>

        {/* Main Scrollable Content Area */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-8 lg:p-10 pb-20">
          <AnimatePresence mode="wait">
            {activeTab === "profile" && (
              <motion.div
                key="profile-tab"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: EDITORIAL_EASE }}
                className="space-y-6 max-w-3xl"
              >
                <div>
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#62605B] dark:text-white/55 block mb-1">
                    ACCOUNT SETTINGS
                  </span>
                  <h1 className="font-display text-3xl sm:text-5xl font-bold uppercase tracking-[-0.035em] leading-[0.96]">
                    PROFILE &amp; SHIPPING
                  </h1>
                </div>

                <form onSubmit={handleSaveProfile} className="space-y-6">
                  <div className={`${cardClass} space-y-5`}>
                    <h2 className="font-display text-base font-bold uppercase tracking-[0.02em]">
                      PERSONAL DETAILS
                    </h2>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className={labelClass}>FULL NAME</label>
                        <input
                          type="text"
                          required
                          value={profileName}
                          onChange={(e) => setProfileName(e.target.value)}
                          placeholder="Your full name"
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <label className={labelClass}>REGISTERED EMAIL</label>
                        <div className="relative">
                          <input
                            type="email"
                            disabled
                            value={currentUser?.email || ""}
                            className="w-full h-11 pl-4 pr-9 bg-[#EFEBE3] dark:bg-white/[0.04] border border-[#D8D5CD] dark:border-white/10 rounded-xl text-xs font-mono text-[#62605B] dark:text-white/50 cursor-not-allowed"
                          />
                          <Lock className="absolute right-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#62605B] dark:text-white/45" />
                        </div>
                      </div>

                      <div>
                        <label className={labelClass}>PHONE NUMBER</label>
                        <input
                          type="text"
                          value={profilePhone}
                          onChange={(e) => setProfilePhone(e.target.value)}
                          placeholder="+234 ..."
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <label className={labelClass}>DATE OF BIRTH</label>
                        <input
                          type="date"
                          value={profileBirthday}
                          onChange={(e) => setProfileBirthday(e.target.value)}
                          className={inputClass}
                        />
                      </div>
                    </div>
                  </div>

                  <div className={`${cardClass} space-y-5`}>
                    <h2 className="font-display text-base font-bold uppercase tracking-[0.02em]">
                      PRIMARY SHIPPING DESTINATION
                    </h2>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="sm:col-span-2">
                        <label className={labelClass}>STREET ADDRESS</label>
                        <input
                          type="text"
                          required
                          value={shippingStreet}
                          onChange={(e) => setShippingStreet(e.target.value)}
                          placeholder="House number, street, area"
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <label className={labelClass}>CITY</label>
                        <input
                          type="text"
                          required
                          value={shippingCity}
                          onChange={(e) => setShippingCity(e.target.value)}
                          placeholder="e.g. Lagos, Abuja, Ibadan"
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <label className={labelClass}>POSTAL CODE</label>
                        <input
                          type="text"
                          required
                          value={shippingZip}
                          onChange={(e) => setShippingZip(e.target.value)}
                          placeholder="100001"
                          className={`${inputClass} font-mono`}
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className={labelClass}>COUNTRY</label>
                        <input
                          type="text"
                          required
                          value={shippingCountry}
                          onChange={(e) => setShippingCountry(e.target.value)}
                          placeholder="Nigeria"
                          className={inputClass}
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <button
                      type="submit"
                      disabled={isSaving}
                      className="cc-btn-dark dark:bg-[#F3F2EE] dark:text-[#0B0B0C] disabled:opacity-50"
                    >
                      <span>{isSaving ? "SAVING..." : "SAVE ACCOUNT SETTINGS"}</span>
                      <span className="cc-coin dark:!bg-[#0B0B0C] dark:!text-[#F3F2EE]">
                        {isSaving ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <ArrowRight className="w-3.5 h-3.5" />
                        )}
                      </span>
                    </button>
                  </div>
                </form>

                {/* Connected AI & ChatGPT Personal Access Key */}
                <div className={`${cardClass} space-y-4`}>
                  <div className="flex flex-row items-center justify-between gap-2.5 border-b border-[#D8D5CD] dark:border-white/10 pb-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-[#0B0B0C] dark:bg-[#F3F2EE] text-[#F3F2EE] dark:text-[#0B0B0C] flex items-center justify-center shrink-0">
                        <Bot className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#62605B] dark:text-white/55 block truncate">
                          CONNECTED AI &amp; CHATGPT (MCP)
                        </span>
                        <h3 className="font-display text-base sm:text-lg font-bold uppercase tracking-[-0.02em] truncate">
                          PERSONAL ACCOUNT ACCESS KEYS
                        </h3>
                      </div>
                    </div>
                    {mcpTokens.length > 0 || userData?.connectedMcp ? (
                      <span className="shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1 bg-[#FFCF00] text-[#0B0B0C] text-[10px] font-mono font-bold uppercase rounded-full">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#0B0B0C]" />
                        {mcpTokens.length > 0 ? `ACTIVE (${mcpTokens.length})` : "CONNECTED"}
                      </span>
                    ) : (
                      <span className="shrink-0 whitespace-nowrap text-[10px] font-mono text-[#62605B] dark:text-white/60 uppercase tracking-wider px-3 py-1 rounded-full bg-[#EFEBE3] dark:bg-white/8">
                        NOT CONNECTED
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-[#62605B] dark:text-white/70 leading-relaxed">
                    Access Keys are <strong className="text-[#0B0B0C] dark:text-white">optional</strong>. You can connect your BTNX account via Claude OAuth (Google / email) or generate a Personal AI Key to sync your shopping bag, orders, and receipts directly.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3.5 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-white/12 rounded-xl space-y-1">
                      <span className="text-[9.5px] font-mono uppercase text-[#62605B] dark:text-white/55 block">
                        1. SERVER NAME
                      </span>
                      <p className="font-mono text-xs font-bold">BTNX Luxury Store</p>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText("BTNX Luxury Store");
                          onAddToast("Copied server name!", "info");
                        }}
                        className="text-[10px] font-mono uppercase underline underline-offset-4 cursor-pointer"
                      >
                        COPY NAME
                      </button>
                    </div>

                    <div className="p-3.5 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-white/12 rounded-xl space-y-1">
                      <span className="text-[9.5px] font-mono uppercase text-[#62605B] dark:text-white/55 block">
                        2. SERVER URL (REMOTE MCP)
                      </span>
                      <p className="font-mono text-xs font-bold truncate">
                        https://btnx-website-mcp.vercel.app/mcp
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText("https://btnx-website-mcp.vercel.app/mcp");
                          onAddToast("Copied MCP URL!", "info");
                        }}
                        className="text-[10px] font-mono uppercase underline underline-offset-4 cursor-pointer"
                      >
                        COPY URL
                      </button>
                    </div>
                  </div>

                  {newlyCreatedToken && (
                    <div className="p-4 bg-[#0B0B0C] text-[#F3F2EE] rounded-2xl space-y-2.5 border border-[#FFCF00]/40">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-[#FFCF00] font-bold">
                          COPY YOUR NEW SECRET KEY NOW
                        </span>
                        <span className="text-[10px] font-mono text-white/60">ONE-TIME DISPLAY</span>
                      </div>
                      <p className="text-[11px] text-white/75">
                        This token will not be shown again. Paste it as your Bearer token in Claude, ChatGPT, or Cursor.
                      </p>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          readOnly
                          value={newlyCreatedToken}
                          className="flex-1 font-mono text-xs px-3 py-2 bg-white/10 border border-white/20 rounded-xl text-[#F3F2EE] outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(newlyCreatedToken);
                            setCopiedToken(true);
                            onAddToast("Secret token copied to clipboard!", "success");
                            setTimeout(() => setCopiedToken(false), 3000);
                          }}
                          className="h-9 px-3.5 bg-[#FFCF00] text-[#0B0B0C] text-[10.5px] font-mono font-bold uppercase rounded-full cursor-pointer inline-flex items-center gap-1.5 shrink-0"
                        >
                          {copiedToken ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedToken ? "COPIED" : "COPY"}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {mcpTokens.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <span className="text-[10px] font-mono uppercase text-[#62605B] dark:text-white/55 block">
                        ACTIVE PERSONAL ACCESS TOKENS
                      </span>
                      <div className="space-y-2">
                        {mcpTokens.map((tok) => (
                          <div
                            key={tok.id}
                            className="p-3.5 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-white/12 rounded-xl flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="font-mono text-xs font-bold truncate">
                                {tok.name || "Personal Token"}
                              </p>
                              <p className="font-mono text-[10px] text-[#62605B] dark:text-white/55 truncate">
                                {tok.maskedToken} · Created{" "}
                                {new Date(tok.createdAt).toLocaleDateString()}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRevokeMcpToken(tok.id)}
                              disabled={revokingTokenId === tok.id}
                              className="px-3 py-1.5 rounded-full border border-rose-500/40 text-[10px] font-mono uppercase text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer disabled:opacity-50 shrink-0"
                            >
                              {revokingTokenId === tok.id ? "REVOKING..." : "REVOKE"}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-2 flex flex-col sm:flex-row sm:items-end gap-3">
                    <div className="flex-1 max-w-xs">
                      <label className={labelClass}>KEY EXPIRATION</label>
                      <CustomSelect
                        value={keyExpiration}
                        onChange={setKeyExpiration}
                        options={[
                          { value: "never", label: "Never Expires (Permanent)" },
                          { value: "30d", label: "30 Days (Default)" },
                          { value: "7d", label: "7 Days (Short-term)" },
                          { value: "90d", label: "90 Days" },
                          { value: "1y", label: "1 Year" },
                        ]}
                        ariaLabel="AI Key Expiration Period"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleGenerateMcpToken}
                      disabled={isGeneratingMcpKey}
                      className="h-11 px-5 rounded-full bg-[#0B0B0C] dark:bg-[#F3F2EE] text-[#F3F2EE] dark:text-[#0B0B0C] font-display text-xs font-bold uppercase tracking-[0.06em] inline-flex items-center justify-center gap-2 hover:opacity-90 cursor-pointer disabled:opacity-50 transition-opacity"
                    >
                      {isGeneratingMcpKey ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Key className="w-3.5 h-3.5" />
                      )}
                      <span>GENERATE NEW AI KEY</span>
                    </button>
                  </div>
                </div>

                {/* WhatsApp Concierge Card */}
                <div className={`${cardClass} space-y-4`}>
                  <div className="flex items-center justify-between gap-2 border-b border-[#D8D5CD] dark:border-white/10 pb-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-[#25D366] text-[#0B0B0C] flex items-center justify-center shrink-0">
                        <MessageSquare className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#62605B] dark:text-white/55 block">
                          WHATSAPP CONCIERGE
                        </span>
                        <h3 className="font-display text-base sm:text-lg font-bold uppercase tracking-[-0.02em] truncate">
                          DIRECT ORDER &amp; PAYMENT DESK
                        </h3>
                      </div>
                    </div>
                    <span className="shrink-0 whitespace-nowrap inline-flex items-center gap-1 px-3 py-1 bg-[#EFEBE3] dark:bg-white/10 text-[#0B0B0C] dark:text-[#F3F2EE] text-[10px] font-mono uppercase rounded-full">
                      BOT PAUSED
                    </span>
                  </div>

                  <p className="text-xs text-[#62605B] dark:text-white/70 leading-relaxed">
                    Our automated WhatsApp bot is currently paused during development. Direct WhatsApp Checkout &amp; Concierge payment assistance is active on{" "}
                    <strong className="font-mono text-[#0B0B0C] dark:text-white">
                      +234 902 006 0736
                    </strong>
                    . Save your delivery details above to enable instant 1-click autofill at checkout.
                  </p>

                  <a
                    href="https://wa.me/2349020060736"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-11 px-6 rounded-full bg-[#25D366] hover:bg-[#20BD5A] text-[#0B0B0C] font-display text-xs font-bold uppercase tracking-[0.06em] inline-flex items-center gap-2 transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>MESSAGE CONCIERGE (+234 902 006 0736)</span>
                  </a>
                </div>
              </motion.div>
            )}

            {activeTab === "orders" && (
              <motion.div
                key="orders-tab"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: EDITORIAL_EASE }}
                className="space-y-6"
              >
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#62605B] dark:text-white/55 block mb-1">
                      YOUR ORDERS
                    </span>
                    <h1 className="font-display text-3xl sm:text-5xl font-bold uppercase tracking-[-0.035em] leading-[0.96]">
                      ORDER HISTORY
                    </h1>
                  </div>
                  <span className="font-mono text-xs text-[#62605B] dark:text-white/65 tabular-nums">
                    TOTAL ORDERS:{" "}
                    <strong className="text-[#0B0B0C] dark:text-white">{orders.length}</strong>
                  </span>
                </div>

                {/* 4-Column ZTTW Metrics */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/12">
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#62605B] dark:text-white/55">
                      TOTAL SPEND
                    </p>
                    <p className="font-mono text-lg sm:text-xl font-bold tabular-nums mt-1.5">
                      {formatNaira(totalSpent)}
                    </p>
                  </div>
                  <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/12">
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#62605B] dark:text-white/55">
                      ORDERS
                    </p>
                    <p className="font-mono text-lg sm:text-xl font-bold tabular-nums mt-1.5">
                      {orders.length}
                    </p>
                  </div>
                  <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/12">
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#62605B] dark:text-white/55">
                      IN TRANSIT
                    </p>
                    <p className="font-mono text-lg sm:text-xl font-bold tabular-nums mt-1.5">
                      {inTransitCount}
                    </p>
                  </div>
                  <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/12">
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#62605B] dark:text-white/55">
                      DELIVERED
                    </p>
                    <p className="font-mono text-lg sm:text-xl font-bold tabular-nums mt-1.5">
                      {deliveredCount}
                    </p>
                  </div>
                </div>

                {/* ZTTW Pill Filter & Search Bar */}
                <div className="flex flex-col md:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-[#62605B] dark:text-white/50 absolute left-4 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search by Order ID or item name..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full h-11 pl-11 pr-4 rounded-full bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/12 focus:border-[#0B0B0C] dark:focus:border-white text-sm outline-none"
                    />
                  </div>

                  <div className="flex items-center rounded-full bg-[#E6E3DC] dark:bg-white/[0.06] p-1 gap-1 overflow-x-auto no-scrollbar">
                    {(["All", "Processing", "In Transit", "Delivered"] as const).map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setStatusFilter(status)}
                        className={`flex-1 sm:flex-initial h-9 px-4 font-display text-[11px] font-bold uppercase tracking-[0.05em] rounded-full whitespace-nowrap transition-all cursor-pointer ${
                          statusFilter === status
                            ? "bg-[#0B0B0C] text-[#F3F2EE] dark:bg-[#F3F2EE] dark:text-[#0B0B0C]"
                            : "text-[#62605B] dark:text-white/65 hover:text-[#0B0B0C] dark:hover:text-white"
                        }`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Orders List */}
                <div className="space-y-3">
                  {filteredOrders.length > 0 ? (
                    filteredOrders.map((order) => {
                      const isExpanded = !!expandedOrders[order.id];
                      const trackingNumber = `TRK-${order.id.replace(/^(KB-|BX-)/, "")}`;
                      const computedSubtotal = order.items.reduce(
                        (sum, i) => sum + (i.product?.price || 0) * i.quantity,
                        0
                      );
                      const computedDiscount = Math.max(0, computedSubtotal - order.total);

                      return (
                        <div
                          key={order.id}
                          className="rounded-[20px] bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/12 overflow-hidden"
                        >
                          <div
                            onClick={() => toggleOrderExpand(order.id)}
                            className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 cursor-pointer hover:bg-black/[0.015] dark:hover:bg-white/[0.02] transition-colors"
                          >
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 flex-1">
                              <div>
                                <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#62605B] dark:text-white/55">
                                  REFERENCE
                                </p>
                                <p className="font-mono text-xs font-bold mt-1">{order.id}</p>
                              </div>
                              <div>
                                <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#62605B] dark:text-white/55">
                                  DATE
                                </p>
                                <p className="text-xs font-medium mt-1">{order.date}</p>
                              </div>
                              <div>
                                <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#62605B] dark:text-white/55">
                                  TOTAL
                                </p>
                                <p className="font-mono text-xs font-bold tabular-nums mt-1">
                                  {formatNaira(order.total)}
                                </p>
                              </div>
                              <div>
                                <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#62605B] dark:text-white/55">
                                  STATUS
                                </p>
                                <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full bg-[#EFEBE3] dark:bg-white/10 font-mono text-[10px] font-bold uppercase">
                                  {order.status}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 self-end md:self-auto">
                              {onTrackOrder && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onTrackOrder(order);
                                  }}
                                  className="h-9 px-4 rounded-full border border-[#D8D5CD] dark:border-white/20 hover:border-[#0B0B0C] dark:hover:border-white font-display text-[11px] font-bold uppercase tracking-[0.05em] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                                >
                                  <Truck className="w-3 h-3" />
                                  <span>TRACK</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={(e) => handleReorder(order, e)}
                                className="h-9 px-4 rounded-full bg-[#0B0B0C] dark:bg-[#F3F2EE] text-[#F3F2EE] dark:text-[#0B0B0C] font-display text-[11px] font-bold uppercase tracking-[0.05em] inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
                              >
                                <RefreshCw className="w-3 h-3" />
                                <span>REORDER</span>
                              </button>
                              <div className="w-9 h-9 rounded-full border border-[#D8D5CD] dark:border-white/15 flex items-center justify-center text-[#62605B] dark:text-white/65">
                                {isExpanded ? (
                                  <ChevronUp className="w-4 h-4" />
                                ) : (
                                  <ChevronDown className="w-4 h-4" />
                                )}
                              </div>
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="border-t border-[#D8D5CD] dark:border-white/10 bg-[#F3F2EE]/60 dark:bg-[#0B0B0C]/60 p-5 sm:p-6 space-y-5">
                              {(() => {
                                const s = (order.status || "").toLowerCase();
                                const activeStep =
                                  s === "delivered"
                                    ? 3
                                    : s === "in transit" || s === "shipped"
                                    ? 2
                                    : s === "processing" || s === "confirmed"
                                    ? 1
                                    : 0;
                                const pct =
                                  activeStep === 3
                                    ? 100
                                    : activeStep === 2
                                    ? 75
                                    : activeStep === 1
                                    ? 50
                                    : 25;
                                const steps = [
                                  "Confirmed",
                                  "Inspected & Packed",
                                  "In Transit",
                                  "Delivered",
                                ];
                                return (
                                  <div className="pb-5 border-b border-[#D8D5CD] dark:border-white/10 space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                      <span className="font-mono text-[#62605B] dark:text-white/60">
                                        TRACKING:{" "}
                                        <strong className="text-[#0B0B0C] dark:text-white">
                                          {trackingNumber}
                                        </strong>
                                      </span>
                                      <div className="flex items-center gap-4">
                                        {onOpenSupport && (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              onOpenSupport(order.id);
                                            }}
                                            className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#62605B] dark:text-white/65 hover:text-[#0B0B0C] dark:hover:text-white cursor-pointer"
                                          >
                                            NEED HELP?
                                          </button>
                                        )}
                                        {onTrackOrder && (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              onTrackOrder(order);
                                            }}
                                            className="font-mono text-[11px] uppercase tracking-[0.08em] font-bold underline underline-offset-4 cursor-pointer"
                                          >
                                            LIVE TRACKING →
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                    <div className="w-full h-1 rounded-full bg-[#D8D5CD] dark:bg-white/12 overflow-hidden">
                                      <div
                                        className="h-full bg-[#0B0B0C] dark:bg-[#FFCF00]"
                                        style={{ width: `${pct}%` }}
                                      />
                                    </div>
                                    <div className="grid grid-cols-4 gap-2">
                                      {steps.map((stepLabel, idx) => {
                                        const reached = idx <= activeStep;
                                        return (
                                          <p
                                            key={stepLabel}
                                            className={`font-mono text-[10px] sm:text-[11px] truncate ${
                                              reached
                                                ? "font-bold text-[#0B0B0C] dark:text-[#F3F2EE]"
                                                : "text-[#62605B] dark:text-white/45"
                                            }`}
                                          >
                                            0{idx + 1} · {stepLabel}
                                          </p>
                                        );
                                      })}
                                    </div>
                                  </div>
                                );
                              })()}

                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#62605B] dark:text-white/60">
                                  LINE ITEMS ({order.items.reduce((s, i) => s + i.quantity, 0)})
                                </span>
                                <div className="flex items-center gap-3">
                                  {onViewInvoice && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onViewInvoice(order);
                                      }}
                                      className="inline-flex items-center gap-1.5 font-mono text-xs uppercase underline underline-offset-4 cursor-pointer"
                                    >
                                      <FileText className="w-3.5 h-3.5" />
                                      <span>VIEW INVOICE</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={(e) => handleDownloadInvoice(order, e)}
                                    className="inline-flex items-center gap-1.5 font-mono text-xs uppercase underline underline-offset-4 cursor-pointer"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                    <span>DOWNLOAD</span>
                                  </button>
                                </div>
                              </div>

                              <div className="divide-y divide-[#D8D5CD] dark:divide-white/10 border border-[#D8D5CD] dark:border-white/12 rounded-2xl bg-white dark:bg-[#141416] overflow-hidden">
                                {order.items.map((item, idx) => {
                                  const liveProd = products.find(
                                    (p) =>
                                      p.id === item.product?.id ||
                                      p.name?.toLowerCase() === item.product?.name?.toLowerCase()
                                  );
                                  const localImg =
                                    LOCAL_PRODUCT_IMAGES[
                                      item.product?.id || (item as any).productId || ""
                                    ] || (liveProd ? LOCAL_PRODUCT_IMAGES[liveProd.id] : undefined);
                                  const resolvedImg =
                                    liveProd?.image ||
                                    localImg ||
                                    (liveProd?.images && liveProd.images[0]) ||
                                    item.product?.image ||
                                    "";
                                  return (
                                    <div
                                      key={`${item.product?.id || idx}-${idx}`}
                                      className="p-4 flex items-center gap-4"
                                    >
                                      <div className="w-16 h-16 bg-[#EFEBE3] dark:bg-[#1A1A1D] rounded-[4px] shrink-0 overflow-hidden">
                                        <GalleryImage
                                          src={resolvedImg}
                                          fallbackSrc={localImg || liveProd?.image}
                                          alt={item.product?.name || "BTNX Piece"}
                                          className="w-full h-full object-cover"
                                        />
                                      </div>
                                      <div className="flex-1 min-w-0">
                                        <h5 className="font-display text-sm font-bold uppercase truncate">
                                          {item.product.name}
                                        </h5>
                                        <p className="font-mono text-[11px] text-[#62605B] dark:text-white/60 mt-0.5">
                                          SIZE {item.size} · {item.color}
                                        </p>
                                      </div>
                                      <div className="text-right font-mono text-xs tabular-nums">
                                        <p className="font-bold">{formatNaira(item.product.price)}</p>
                                        <p className="text-[#62605B] dark:text-white/55 mt-0.5">
                                          QTY {item.quantity}
                                        </p>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>

                              <div className="flex flex-col sm:flex-row justify-between gap-4 text-xs pt-1">
                                <div className="font-mono text-[#62605B] dark:text-white/60">
                                  DISPATCH:{" "}
                                  <strong className="text-[#0B0B0C] dark:text-white">
                                    BTNX STORE · NATIONWIDE COURIER
                                  </strong>
                                </div>
                                <div className="space-y-1 text-right font-mono tabular-nums">
                                  {computedDiscount > 0 && (
                                    <p className="text-emerald-600 dark:text-emerald-400">
                                      DISCOUNT: -{formatNaira(computedDiscount)}
                                    </p>
                                  )}
                                  <p className="font-bold text-sm">
                                    GRAND TOTAL: {formatNaira(order.total)}
                                  </p>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  ) : (
                    <div className="py-20 px-6 text-center rounded-[20px] bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/12">
                      <p className="font-display text-2xl font-bold uppercase mb-1">
                        NO ORDERS FOUND
                      </p>
                      <p className="text-xs text-[#62605B] dark:text-white/60">
                        Your past orders and live tracking details will appear here.
                      </p>
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {activeTab === "favorites" && (
              <motion.div
                key="favorites-tab"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: EDITORIAL_EASE }}
                className="space-y-6"
              >
                <div className="flex items-end justify-between">
                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#62605B] dark:text-white/55 block mb-1">
                      WISHLIST
                    </span>
                    <h1 className="font-display text-3xl sm:text-5xl font-bold uppercase tracking-[-0.035em] leading-[0.96]">
                      SAVED PIECES
                    </h1>
                  </div>
                  <span className="font-mono text-xs text-[#62605B] dark:text-white/65 tabular-nums">
                    {wishlist.length} ITEMS
                  </span>
                </div>

                {wishlist.length > 0 ? (
                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                    {wishlist.map((product) => (
                      <div key={product.id} className="group flex flex-col gap-3">
                        <div
                          onClick={() => onOpenProduct && onOpenProduct(product)}
                          className="cursor-pointer space-y-2.5"
                        >
                          <div className="aspect-square bg-[#EFEBE3] dark:bg-[#1A1A1D] rounded-[4px] overflow-hidden">
                            <GalleryImage
                              src={product.image}
                              fallbackSrc={LOCAL_PRODUCT_IMAGES[product.id]}
                              alt={product.name}
                              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                            />
                          </div>
                          <div>
                            <h3 className="font-display text-sm font-bold uppercase tracking-[-0.01em] truncate">
                              {product.name}
                            </h3>
                            <span className="font-mono text-xs tabular-nums text-[#62605B] dark:text-white/75 block mt-0.5">
                              {formatNaira(product.price)}
                            </span>
                          </div>
                        </div>

                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => onAddToBag(product)}
                            className="flex-1 h-10 rounded-full bg-[#0B0B0C] dark:bg-[#F3F2EE] text-[#F3F2EE] dark:text-[#0B0B0C] font-display text-[11px] font-bold uppercase tracking-[0.06em] inline-flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
                          >
                            <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                            <span>ADD TO BAG</span>
                          </button>
                          {onToggleWishlist && (
                            <button
                              type="button"
                              onClick={() => onToggleWishlist(product)}
                              className="w-10 h-10 rounded-full border border-[#D8D5CD] dark:border-white/20 hover:border-[#0B0B0C] dark:hover:border-white flex items-center justify-center text-[#62605B] dark:text-white/70 hover:text-[#0B0B0C] dark:hover:text-white transition-colors cursor-pointer shrink-0"
                              aria-label="Remove from saved pieces"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-20 px-6 text-center rounded-[20px] bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/12">
                    <Heart className="w-7 h-7 text-[#62605B] dark:text-white/45 mx-auto mb-3 stroke-[1.5]" />
                    <p className="font-display text-2xl font-bold uppercase mb-1">
                      NO SAVED PIECES YET
                    </p>
                    <p className="text-xs text-[#62605B] dark:text-white/60">
                      Tap the heart on any item to save it here for later.
                    </p>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </main>
      </div>
    </motion.div>
  );
}
