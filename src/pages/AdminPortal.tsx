import React, { useState, useEffect, useRef } from "react";
import {
  LayoutDashboard,
  Headphones,
  ShoppingBag,
  Package,
  Tag,
  Megaphone,
  Users,
  ArrowLeft,
  Plus,
  Trash2,
  Check,
  Copy,
  Search,
  Send,
  Image as ImageIcon,
  UserCheck,
  RefreshCw,
  LogOut,
  Shield,
  Sun,
  Moon,
  Monitor,
  X,
  Download,
  Truck,
  Star,
  Palette,
  Upload,
  MessageCircle,
  ExternalLink,
  Eye,
  EyeOff,
} from "lucide-react";
import { Product, Order, StoreShippingSettings } from "../types";
import CustomDropdown from "../components/CustomDropdown";
import { getSwatchHex } from "../utils/colors";
import {
  auth,
  db,
} from "../lib/firebase";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  GoogleAuthProvider,
  signOut,
} from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
} from "firebase/firestore";
import BrandLogo from "../components/BrandLogo";
import GalleryImage from "../components/GalleryImage";
import CustomSelect from "../components/CustomSelect";
import AdminStorefrontEditor from "../components/AdminStorefrontEditor";
import { useTheme, ThemePreference } from "../context/ThemeContext";
import { formatNaira, toNaira } from "../utils/currency";
import { NEW_YEAR_PRODUCTS } from "../data";
import { downloadOrderInvoice } from "../utils/invoice";
import {
  SupportTicket,
  SupportMessage,
  SupportAttachmentOrder,
  SupportAttachmentProduct,
  subscribeToSupportTickets,
  persistTicket,
  removeTicket,
  orderToSupportAttachment,
  productToSupportAttachment,
  compressImageFile,
} from "../utils/supportStore";

type AdminTab =
  | "overview"
  | "support"
  | "orders"
  | "products"
  | "hero"
  | "shipping"
  | "promos"
  | "campaigns"
  | "clients";

const ORDER_STATUSES = [
  "Awaiting Payment",
  "Pending",
  "Confirmed",
  "Processing",
  "In Transit",
  "Shipped",
  "Delivered",
  "Cancelled",
];

const PRODUCT_CATEGORIES = [
  "Outerwear",
  "Knitwear",
  "Fleece",
  "Tops",
  "Bottoms",
  "Tailoring",
  "Accessories",
];

const SIZES_LIST = ["XS", "S", "M", "L", "XL", "XXL"];
const PRESET_COLORS = [
  "Noir Black",
  "Off-White",
  "Dusty Plum",
  "Deep Navy",
  "Olive",
  "Charcoal",
  "Sand",
  "Deep Espresso",
  "Oxblood",
  "Cream",
  "Forest Green",
  "Burgundy",
];
const CANNED_AGENT_REPLIES = [
  {
    label: "Dispatched nationwide Hub",
    text: "Your order has been inspected, packed, and handed over to our express courier at our BTNX hub. You will receive a call from the dispatch rider 30 minutes prior to delivery.",
  },
  {
    label: "Address Update Confirmed",
    text: "I have updated the destination shipping address on your active dispatch manifest. Your parcel will be routed to your updated address without delay.",
  },
  {
    label: "Size Exchange Approved",
    text: "Your 14-day complimentary size exchange has been approved. Our courier will deliver your replacement size and collect the original unworn piece simultaneously.",
  },
  {
    label: "Payment & Voucher Verified",
    text: "I have verified your payment reference and applied your promotional discount on our billing terminal. Your official receipt is ready in your account.",
  },
];

interface PromoRecord {
  id: string;
  code: string;
  discountPercentage: number;
  expiresAt: string;
  createdAt: string;
  isActive?: boolean;
}

const DEFAULT_PROMOS: PromoRecord[] = [
  {
    id: "default-btnx50",
    code: "BTNX50",
    discountPercentage: 50,
    expiresAt: "2027-12-31T23:59:59.000Z",
    createdAt: new Date().toISOString(),
    isActive: true,
  },
  {
    id: "default-klamby50",
    code: "KLAMBY50",
    discountPercentage: 50,
    expiresAt: "2027-12-31T23:59:59.000Z",
    createdAt: new Date().toISOString(),
    isActive: true,
  },
];

export default function AdminPortal() {
  const { theme, setTheme, isDark } = useTheme();
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Auth & Quick Studio Unlock State
  const [firebaseUser, setFirebaseUser] = useState<any>(null);
  const [isFirebaseAdmin, setIsFirebaseAdmin] = useState<boolean>(false);
  const [currentUserRole, setCurrentUserRole] = useState<string | null>(null);
  const [studioUnlocked, setStudioUnlocked] = useState<boolean>(() => {
    try {
      return localStorage.getItem("btnx_admin_unlocked") === "true";
    } catch {
      return false;
    }
  });
  const [authChecking, setAuthChecking] = useState(true);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [loginNotice, setLoginNotice] = useState("");
  const [isSubmittingAuth, setIsSubmittingAuth] = useState(false);

  // Store Data States
  const [cloudProducts, setCloudProducts] = useState<Product[]>(() => {
    try {
      const cached = localStorage.getItem("btnx_cloud_products");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {}
    return [];
  });
  const [deletedProductIds, setDeletedProductIds] = useState<string[]>(() => {
    try {
      const cached = localStorage.getItem("btnx_deleted_product_ids");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });
  const [deletedOrderIds, setDeletedOrderIds] = useState<string[]>(() => {
    try {
      const cached = localStorage.getItem("btnx_deleted_order_ids");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });
  const [mobileSupportView, setMobileSupportView] = useState<"list" | "chat">("list");
  const [orders, setOrders] = useState<Order[]>([]);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [promos, setPromos] = useState<PromoRecord[]>(DEFAULT_PROMOS);
  const [announcements, setAnnouncements] = useState<string[]>([
    "BTNX STORE · NATIONWIDE EXPRESS DELIVERY ACROSS NIGERIA",
    "USE CODE BTNX50 AT CHECKOUT FOR 50% OFF SEASONAL RELEASES",
    "COMPLIMENTARY 14-DAY SIZE EXCHANGES ON ALL UNWORN PIECES",
  ]);
  const [notificationsList, setNotificationsList] = useState<any[]>([]);
  const [newslettersList, setNewslettersList] = useState<any[]>([]);

  // Support Desk States
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string>("");
  const [ticketFilter, setTicketFilter] = useState<"all" | "human" | "bot" | "resolved">("all");
  const [agentName, setAgentName] = useState("Adaobi N. · BTNX Support");
  const [agentReplyText, setAgentReplyText] = useState("");
  const [agentStagedOrder, setAgentStagedOrder] = useState<SupportAttachmentOrder | undefined>();
  const [agentStagedProduct, setAgentStagedProduct] = useState<SupportAttachmentProduct | undefined>();
  const [agentStagedImages, setAgentStagedImages] = useState<string[]>([]);
  const [agentAttachmentDrawer, setAgentAttachmentDrawer] = useState<
    "none" | "order" | "product" | "image"
  >("none");
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const agentFileInputRef = useRef<HTMLInputElement>(null);

  // Orders Filter & Modal
  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("All");
  const [inspectedOrder, setInspectedOrder] = useState<Order | null>(null);

  // Products Filter & Modal
  const [productSearch, setProductSearch] = useState("");
  const [productCategoryFilter, setProductCategoryFilter] = useState("All");
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productForm, setProductForm] = useState({
    name: "",
    category: PRODUCT_CATEGORIES[0],
    price: "",
    originalPrice: "",
    discountPercent: "",
    image: "",
    images: [] as string[],
    customColorInput: "",
    customImageUrl: "",
    badge: "",
    description: "",
    sizes: ["S", "M", "L", "XL"] as string[],
    colors: ["Noir Black", "Off-White"] as string[],
    stock: "45",
    // Dynamic Attributes
    fabricAndCare: "",
    fitDetails: "",
    deliveryTimeline: "2–4 Business Days",
    packagingType: "Cotton Garment Box",
    returnPolicy: "14-Day Free Exchanges",
    shippingFee: "",
    isFreeShipping: false,
    // Hero Showcase Pinning
    isPinnedHero: false,
    heroOrder: "1",
    heroHeadline: "",
    heroSubheadline: "",
    heroLookNumber: "Look 01",
    heroImage: "",
    isDraft: false,
  });
  const [productStatusFilter, setProductStatusFilter] = useState<"all" | "live" | "draft">("all");
  const draftSubmitRef = useRef<boolean>(false);
  const productFileInputRef = useRef<HTMLInputElement>(null);
  const heroFileInputRef = useRef<HTMLInputElement>(null);
  const productFormSubmitRef = useRef<HTMLButtonElement>(null);

  // Global Shipping & Logistics State
  const [shippingSettings, setShippingSettings] = useState<StoreShippingSettings>({
    defaultShippingFee: 3500,
    freeShippingThreshold: 150000,
    isFreeShippingGlobal: false,
    defaultDeliveryTimeline: "2–4 Business Days",
    defaultPackagingType: "Cotton Garment Box",
    defaultReturnPolicy: "14-Day Free Exchanges",
  });
  const [isSavingShipping, setIsSavingShipping] = useState(false);

  // Promo Form State
  const [newPromoCode, setNewPromoCode] = useState("");
  const [newPromoPct, setNewPromoPct] = useState("25");
  const [newPromoExpiry, setNewPromoExpiry] = useState("2027-12-31");
  const [bulkPrefix, setBulkPrefix] = useState("BTNX");
  const [bulkPct, setBulkPct] = useState("20");
  const [bulkQty, setBulkQty] = useState("5");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Campaigns State
  const [newBannerText, setNewBannerText] = useState("");
  const [broadcastTitle, setBroadcastTitle] = useState("");
  const [broadcastMessage, setBroadcastMessage] = useState("");
  const [broadcastType, setBroadcastType] = useState<"promo" | "new_arrival" | "system">("promo");

  // Clients Subtab
  const [clientSubTab, setClientSubTab] = useState<"users" | "newsletters">("users");
  const [clientSearch, setClientSearch] = useState("");

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  // Shipping Settings listener
  useEffect(() => {
    try {
      const unsub = onSnapshot(doc(db, "settings", "shipping"), (snapshot) => {
        if (snapshot.exists()) {
          setShippingSettings(snapshot.data() as StoreShippingSettings);
        }
      });
      return () => unsub();
    } catch {
      // ignore
    }
  }, []);

  const handleSaveShippingSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingShipping(true);
    try {
      const payload: StoreShippingSettings = {
        ...shippingSettings,
        defaultShippingFee: Number(shippingSettings.defaultShippingFee) || 0,
        freeShippingThreshold: Number(shippingSettings.freeShippingThreshold) || 0,
        updatedAt: new Date().toISOString(),
      };
      await setDoc(doc(db, "settings", "shipping"), payload);
      showToast("Store shipping & logistics policies updated.");
    } catch {
      showToast("Failed to save shipping settings to database.");
    } finally {
      setIsSavingShipping(false);
    }
  };

  // Auth listener + Google mobile redirect completion (mount-only so logout never re-triggers)
  useEffect(() => {
    getRedirectResult(auth)
      .then(async (result) => {
        if (!result?.user) return;
        const snap = await getDoc(doc(db, "users", result.user.uid));
        const role = snap.exists() ? snap.data()?.role : null;
        if (role === "support") {
          setLoginError("Support accounts only work on /support-staff.");
          showToast("Support accounts cannot open Admin.");
          await signOut(auth);
          return;
        }
        handleUnlockStudio();
        showToast(`Signed in as ${result.user.email || "Admin"}`);
      })
      .catch((err: any) => {
        const msg = err?.message || "Google sign-in couldn't finish.";
        setLoginError(msg);
      });

    const unsub = onAuthStateChanged(auth, async (u) => {
      setFirebaseUser(u);
      if (u) {
        const emailLower = u.email?.toLowerCase() || "";
        const isBootstrap =
          emailLower === "fortunedomination@gmail.com" ||
          emailLower === "btnx@btnx.com" ||
          emailLower === "bellomarvelous523@gmail.com";
        try {
          const snap = await getDoc(doc(db, "users", u.uid));
          const role = snap.exists() ? snap.data()?.role : null;
          setCurrentUserRole(role);
          if (role === "support") {
            setIsFirebaseAdmin(false);
          } else {
            setIsFirebaseAdmin(role === "admin" || Boolean(isBootstrap));
          }
        } catch {
          setIsFirebaseAdmin(Boolean(isBootstrap));
        }
      } else {
        setIsFirebaseAdmin(false);
        setCurrentUserRole(null);
      }
      setAuthChecking(false);
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Support Tickets real-time listener
  useEffect(() => {
    const unsub = subscribeToSupportTickets((list) => {
      setTickets(list);
      setSelectedTicketId((prev) => {
        if (prev && list.some((t) => t.id === prev)) return prev;
        return list[0]?.id || "";
      });
    });
    return unsub;
  }, []);

  // Firestore / Local Data Listeners
  useEffect(() => {
    // Load local cached promos first
    try {
      const cachedPromos = localStorage.getItem("klamby_promo_codes");
      if (cachedPromos) {
        const parsed = JSON.parse(cachedPromos);
        if (Array.isArray(parsed) && parsed.length > 0) setPromos(parsed);
      }
    } catch {
      // ignore
    }

    // Load local orders fallback (excluding deleted orders)
    try {
      const delOrdCached = localStorage.getItem("btnx_deleted_order_ids");
      const deletedOrdIds: string[] = delOrdCached ? JSON.parse(delOrdCached) : [];
      const localOrds =
        localStorage.getItem("btnx_orders") || localStorage.getItem("klamby_orders");
      if (localOrds) {
        const parsed = JSON.parse(localOrds);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setOrders(parsed.filter((o: Order) => !deletedOrdIds.includes(o.id)));
        }
      }
    } catch {
      // ignore
    }

    // Load local cached products (excluding deleted products)
    try {
      const delCached = localStorage.getItem("btnx_deleted_product_ids");
      const deletedIds: string[] = delCached ? JSON.parse(delCached) : [];
      const cached = localStorage.getItem("btnx_cloud_products");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setCloudProducts((prev) => {
            const map = new Map<string, Product>();
            prev
              .filter((p) => !deletedIds.includes(p.id))
              .forEach((p) => map.set(p.id, p));
            parsed
              .filter((p: Product) => !deletedIds.includes(p.id))
              .forEach((p: Product) => map.set(p.id, { ...map.get(p.id), ...p }));
            return Array.from(map.values()).filter((p) => !deletedIds.includes(p.id));
          });
        }
      }
    } catch {}

    const unsubs: Array<() => void> = [];

    try {
      unsubs.push(
        onSnapshot(
          query(collection(db, "products")),
          (snap) => {
            const delCached = localStorage.getItem("btnx_deleted_product_ids");
            const deletedIds: string[] = delCached ? JSON.parse(delCached) : [];
            const list = snap.docs.map((d) => ({
              id: d.id,
              ...d.data(),
            })) as Product[];
            const validList = list.filter((p) => !deletedIds.includes(p.id));
            setCloudProducts((prev) => {
              const map = new Map<string, Product>();
              try {
                const cached = localStorage.getItem("btnx_cloud_products");
                if (cached) {
                  const parsed = JSON.parse(cached);
                  if (Array.isArray(parsed)) {
                    parsed
                      .filter((p: Product) => !deletedIds.includes(p.id))
                      .forEach((p: Product) => map.set(p.id, p));
                  }
                }
              } catch {}
              prev
                .filter((p) => !deletedIds.includes(p.id))
                .forEach((p) => map.set(p.id, p));
              validList.forEach((p) => map.set(p.id, { ...map.get(p.id), ...p }));
              const merged = Array.from(map.values()).filter((p) => !deletedIds.includes(p.id));
              try {
                localStorage.setItem("btnx_cloud_products", JSON.stringify(merged));
              } catch {}
              return merged;
            });
          },
          () => {}
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, "orders")),
          (snap) => {
            if (!snap.empty) {
              const delOrdCached = localStorage.getItem("btnx_deleted_order_ids");
              const deletedOrdIds: string[] = delOrdCached ? JSON.parse(delOrdCached) : [];
              const list = snap.docs.map((d) => ({
                id: d.id,
                ...d.data(),
              })) as Order[];
              const validOrders = list.filter((o) => !deletedOrdIds.includes(o.id));
              validOrders.sort((a: any, b: any) => {
                const tA = a.createdAt?.toMillis
                  ? a.createdAt.toMillis()
                  : typeof a.createdAt === "string"
                  ? Date.parse(a.createdAt) || 0
                  : a.date
                  ? new Date(a.date).getTime()
                  : 0;
                const tB = b.createdAt?.toMillis
                  ? b.createdAt.toMillis()
                  : typeof b.createdAt === "string"
                  ? Date.parse(b.createdAt) || 0
                  : b.date
                  ? new Date(b.date).getTime()
                  : 0;
                return tB - tA;
              });
              setOrders(validOrders);
            }
          },
          () => {}
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, "users")),
          (snap) => {
            const EXCLUDED_CLIENT_EMAILS = new Set([
              "mcp-service@btnx.store",
              "switchk326@gmail.com",
            ]);
            const cleaned = snap.docs
              .map((d) => ({ id: d.id, ...d.data() } as any))
              .filter((u) => {
                const emailLower = String(u.email || "").trim().toLowerCase();
                const nameLower = String(u.name || "").trim().toLowerCase();
                if (!emailLower) return false;
                if (EXCLUDED_CLIENT_EMAILS.has(emailLower)) return false;
                if (u.role === "service" || u.isServiceAccount === true) return false;
                if (nameLower.includes("mcp service worker") || nameLower.includes("(switch)")) return false;
                return true;
              })
              .sort((a, b) => {
                const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
                const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
                return tB - tA;
              });
            setUsersList(cleaned);
          },
          () => {}
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, "promoCodes")),
          (snap) => {
            if (!snap.empty) {
              const list = snap.docs.map((d) => ({
                id: d.id,
                ...d.data(),
              })) as PromoRecord[];
              setPromos(list);
              localStorage.setItem("klamby_promo_codes", JSON.stringify(list));
            }
          },
          () => {}
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, "notifications")),
          (snap) => {
            setNotificationsList(
              snap.docs.map((d) => ({ id: d.id, ...d.data() }))
            );
          },
          () => {}
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, "newsletters")),
          (snap) => {
            setNewslettersList(
              snap.docs.map((d) => ({ id: d.id, ...d.data() }))
            );
          },
          () => {}
        )
      );

      getDoc(doc(db, "siteContent", "hero"))
        .then((snap) => {
          if (snap.exists() && Array.isArray(snap.data().announcements)) {
            setAnnouncements(snap.data().announcements);
          }
        })
        .catch(() => {});
    } catch {
      // ignore if offline
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [isFirebaseAdmin, firebaseUser]);

  // Combined Catalog: Baseline store pieces merged with live database products from Firestore
  const allProducts: Product[] = React.useMemo(() => {
    const map = new Map<string, Product>();
    for (const base of NEW_YEAR_PRODUCTS) {
      if (!deletedProductIds.includes(base.id)) {
        map.set(base.id, base);
      }
    }
    for (const cloud of cloudProducts) {
      if (!deletedProductIds.includes(cloud.id) && !(cloud as any).isDeleted) {
        const prev = map.get(cloud.id);
        map.set(cloud.id, prev ? { ...prev, ...cloud, image: cloud.image || prev.image } : cloud);
      }
    }
    return Array.from(map.values());
  }, [cloudProducts, deletedProductIds]);

  // Orders: Strictly real orders from database
  const allOrders: Order[] = React.useMemo(() => {
    return orders.filter((o) => !deletedOrderIds.includes(o.id) && !(o as any).isDeleted);
  }, [orders, deletedOrderIds]);

  // KPI Metrics
  const totalRevenue = allOrders.reduce((acc, o) => {
    const st = (o.status || "").toLowerCase();
    if (st === "cancelled") return acc;
    return acc + toNaira(o.total || 0);
  }, 0);

  const pendingDispatchCount = allOrders.filter((o) =>
    ["awaiting payment", "awaiting_payment", "pending", "confirmed", "processing"].includes(
      (o.status || "").toLowerCase()
    )
  ).length;

  const lowStockCount = allProducts.filter((p) => (p.stock ?? 45) <= 10).length;
  const humanQueueCount = tickets.filter(
    (t) => t.mode === "human" && t.status !== "resolved"
  ).length;

  const selectedTicket =
    tickets.find((t) => t.id === selectedTicketId) || tickets[0] || null;

  const filteredTickets = tickets.filter((t) => {
    if (ticketFilter === "human") return t.mode === "human" && t.status !== "resolved";
    if (ticketFilter === "bot") return t.mode === "bot" && t.status !== "resolved";
    if (ticketFilter === "resolved") return t.status === "resolved";
    return true;
  });

  // Handlers
  const handleUnlockStudio = () => {
    try {
      localStorage.setItem("btnx_admin_unlocked", "true");
    } catch {
      // ignore
    }
    setStudioUnlocked(true);
    showToast("Unlocked BTNX Admin Studio.");
  };

  const handleAdminLogout = async () => {
    try {
      localStorage.removeItem("btnx_admin_unlocked");
      localStorage.removeItem("btnx_admin_email");
      sessionStorage.removeItem("btnx_admin_unlocked");
    } catch {
      // ignore
    }
    setStudioUnlocked(false);
    setIsFirebaseAdmin(false);
    setFirebaseUser(null);
    setCurrentUserRole(null);
    setLoginEmail("");
    setLoginPassword("");
    setLoginError("");
    setLoginNotice("");
    setIsForgotPassword(false);
    try {
      await signOut(auth);
    } catch {
      // ignore signOut errors when clearing local session
    }
    showToast("Signed out of BTNX Admin Studio.");
  };

  const handleAdminEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = loginEmail.trim();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setLoginError("Enter your authorized admin email address (e.g. bellomarvelous523@gmail.com).");
      return;
    }
    if (!loginPassword) {
      setLoginError("Enter the password you set when creating your BTNX account.");
      return;
    }
    setIsSubmittingAuth(true);
    setLoginError("");
    setLoginNotice("");
    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, loginPassword);
      const emailLower = (cred.user.email || cleanEmail).toLowerCase();
      const isBootstrap =
        emailLower === "fortunedomination@gmail.com" ||
        emailLower === "btnx@btnx.com" ||
        emailLower === "bellomarvelous523@gmail.com";
      const snap = await getDoc(doc(db, "users", cred.user.uid)).catch(() => null);
      const role = snap && snap.exists() ? snap.data()?.role : null;
      if (role === "support") {
        setLoginError("Access Denied: Support Staff accounts cannot access the Admin Panel. Please use the Support Team Desk at /support-staff.");
        await signOut(auth);
        return;
      }
      if (role !== "admin" && !isBootstrap) {
        setLoginError("Access Denied: This account does not have Admin Panel permissions.");
        await signOut(auth);
        return;
      }
      setIsFirebaseAdmin(true);
      handleUnlockStudio();
    } catch (err: any) {
      const code = String(err?.code || "");
      if (
        code === "auth/invalid-credential" ||
        code === "auth/user-not-found" ||
        code === "auth/wrong-password"
      ) {
        setLoginError(
          "Invalid email or password. If you haven't created your account yet, sign up on btnx.store first, then log in here with that same email and password."
        );
      } else {
        setLoginError(err?.message || "Unable to sign in. Please check your credentials and try again.");
      }
    } finally {
      setIsSubmittingAuth(false);
    }
  };

  const handleGoogleAdminLogin = async () => {
    setIsSubmittingAuth(true);
    setLoginError("");
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    try {
      const result = await signInWithPopup(auth, provider);
      const snap = await getDoc(doc(db, "users", result.user.uid));
      const role = snap.exists() ? snap.data()?.role : null;
      if (role === "support") {
        setLoginError("Support accounts only work on /support-staff.");
        showToast("Support accounts cannot open Admin.");
        await signOut(auth);
        return;
      }
      handleUnlockStudio();
      showToast(`Signed in as ${result.user.email || "Admin"}`);
    } catch (err: any) {
      const code = String(err?.code || "");
      if (
        code.includes("popup-blocked") ||
        code.includes("popup-closed-by-user") ||
        code.includes("cancelled-popup-request") ||
        code.includes("operation-not-supported")
      ) {
        try {
          await signInWithRedirect(auth, provider);
          return;
        } catch (redirectErr: any) {
          const msg = redirectErr?.message || "Google sign-in couldn't start.";
          setLoginError(msg);
          showToast(msg);
        }
      } else {
        const msg = err?.message || "Google sign-in was cancelled.";
        setLoginError(msg);
        showToast(msg);
      }
    } finally {
      setIsSubmittingAuth(false);
    }
  };

  const handleOrderStatusUpdate = async (orderId: string, newStatus: string) => {
    setOrders((prev) => {
      const base = prev.length > 0 ? prev : allOrders;
      const updated = base.map((o) =>
        o.id === orderId ? { ...o, status: newStatus as any } : o
      );
      try {
        localStorage.setItem("btnx_orders", JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });

    if (inspectedOrder?.id === orderId) {
      setInspectedOrder((prev) =>
        prev ? { ...prev, status: newStatus as any } : null
      );
    }

    let updatedInCloud = false;
    try {
      await updateDoc(doc(db, "orders", orderId), { status: newStatus });
      updatedInCloud = true;
      const targetOrder = allOrders.find((o) => o.id === orderId);
      if (targetOrder?.userId) {
        await addDoc(collection(db, "notifications"), {
          userId: targetOrder.userId,
          title: `Order #${orderId} · ${newStatus}`,
          message: `Your BTNX order #${orderId} status has been updated to "${newStatus}" by our BTNX dispatch desk.`,
          type: "order_status",
          isRead: false,
          createdAt: new Date().toISOString(),
        }).catch(() => {});
      }
    } catch {
      // Fallback to authenticated server admin endpoint
    }
    if (!updatedInCloud) {
      try {
        const idToken = await auth.currentUser?.getIdToken();
        await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
          },
          body: JSON.stringify({ status: newStatus }),
        });
      } catch {}
    }

    showToast(`Order #${orderId} updated to ${newStatus}.`);
  };

  // Support Desk Actions
  const handleAdminTakeOverTicket = async (ticket: SupportTicket) => {
    const nowIso = new Date().toISOString();
    const sysMsg: SupportMessage = {
      id: `msg-${Date.now()}-takeover`,
      sender: "system",
      senderName: "System",
      text: `${agentName} joined the conversation as Human Customer Care Specialist.`,
      createdAt: nowIso,
    };

    const updated: SupportTicket = {
      ...ticket,
      mode: "human",
      status: "human_active",
      assignedAgent: agentName,
      unreadByAdmin: false,
      unreadByCustomer: true,
      updatedAt: nowIso,
      messages: [...ticket.messages, sysMsg],
    };

    await persistTicket(updated);
    showToast(`Connected to Ticket #${ticket.id} as Human Specialist.`);
  };

  const handleAdminSendReply = async (overrideText?: string) => {
    if (!selectedTicket) return;
    const text = (overrideText !== undefined ? overrideText : agentReplyText).trim();
    const hasAttachments =
      Boolean(agentStagedOrder) ||
      Boolean(agentStagedProduct) ||
      agentStagedImages.length > 0;

    if (!text && !hasAttachments) return;

    const nowIso = new Date().toISOString();
    const msg: SupportMessage = {
      id: `msg-${Date.now()}-admin`,
      sender: "agent",
      senderName: agentName.split("·")[0].trim() || "Adaobi N.",
      senderRole: "Human Customer Care · BTNX Hub",
      text:
        text ||
        (agentStagedOrder
          ? `Shared live dispatch status for Order #${agentStagedOrder.id}.`
          : agentStagedProduct
          ? `Shared garment specifications for "${agentStagedProduct.name}".`
          : `Attached ${agentStagedImages.length} dispatch photo(s).`),
      createdAt: nowIso,
      images: agentStagedImages.length > 0 ? [...agentStagedImages] : undefined,
      attachedOrder: agentStagedOrder,
      attachedProduct: agentStagedProduct,
    };

    if (overrideText === undefined) setAgentReplyText("");
    setAgentStagedOrder(undefined);
    setAgentStagedProduct(undefined);
    setAgentStagedImages([]);
    setAgentAttachmentDrawer("none");

    const updated: SupportTicket = {
      ...selectedTicket,
      mode: "human",
      status: "human_active",
      assignedAgent: agentName,
      unreadByAdmin: false,
      unreadByCustomer: true,
      updatedAt: nowIso,
      messages: [...selectedTicket.messages, msg],
    };

    await persistTicket(updated);
    showToast(`Sent reply to ${selectedTicket.userName}.`);
  };

  const handleApproveCustomerAction = async (
    ticket: SupportTicket,
    messageId: string
  ) => {
    const nowIso = new Date().toISOString();
    const updatedMessages = ticket.messages.map((m) => {
      if (m.id === messageId && m.attachedAction) {
        return {
          ...m,
          attachedAction: {
            ...m.attachedAction,
            status: "approved" as const,
          },
        };
      }
      return m;
    });

    const targetMsg = ticket.messages.find((m) => m.id === messageId);
    const actionTitle = targetMsg?.attachedAction?.title || "Service Request";

    updatedMessages.push({
      id: `msg-${Date.now()}-approved`,
      sender: "agent",
      senderName: agentName.split("·")[0].trim(),
      senderRole: "Human Customer Care · BTNX Hub",
      text: `I have reviewed and approved your "${actionTitle}". Our BTNX dispatch & billing records have been updated accordingly.`,
      createdAt: nowIso,
    });

    const updated: SupportTicket = {
      ...ticket,
      mode: "human",
      status: "human_active",
      updatedAt: nowIso,
      messages: updatedMessages,
    };

    await persistTicket(updated);
    showToast(`Approved "${actionTitle}".`);
  };

  const handleAgentImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    try {
      const results: string[] = [];
      for (let i = 0; i < Math.min(files.length, 4); i++) {
        const compressed = await compressImageFile(files[i]);
        results.push(compressed);
      }
      setAgentStagedImages((prev) => [...prev, ...results].slice(0, 4));
      setAgentAttachmentDrawer("none");
      showToast(`Attached ${results.length} photo(s) to reply.`);
    } catch {
      showToast("Failed to process image file.");
    }
  };

  // Product Management Handlers
  const openAddProductModal = () => {
    setEditingProduct(null);
    const defaultImg = "";
    setProductForm({
      name: "",
      category: PRODUCT_CATEGORIES[0],
      price: "135000",
      originalPrice: "",
      discountPercent: "",
      image: defaultImg,
      images: defaultImg ? [defaultImg] : [],
      customColorInput: "",
      customImageUrl: "",
      badge: "NEW",
      description:
        "Crafted from heavyweight organic cotton with relaxed everyday tailoring.",
      sizes: ["S", "M", "L", "XL"],
      colors: ["Noir Black", "Off-White"],
      stock: "45",
      fabricAndCare: "Brushed wool-blend check overshirt with a cropped boxy fit, horn buttons, and dual chest pockets. Built to layer easily over tees or knits.",
      fitDetails: "Relaxed, structured fit with reinforced seams. Machine wash cold inside out or dry clean.",
      deliveryTimeline: "2–4 Business Days",
      packagingType: "Cotton Garment Box",
      returnPolicy: "14-Day Free Exchanges",
      shippingFee: "",
      isFreeShipping: false,
      isPinnedHero: false,
      heroOrder: "1",
      heroHeadline: "",
      heroSubheadline: "",
      heroLookNumber: "Look 01",
      heroImage: "",
      isDraft: false,
    });
    setIsProductModalOpen(true);
  };

  const openEditProductModal = (prod: Product) => {
    setEditingProduct(prod);
    const initialImages =
      prod.images && prod.images.length > 0
        ? [...prod.images]
        : prod.image
        ? [prod.image]
        : [];
    const hasSlash = Boolean(prod.originalPrice && prod.originalPrice > prod.price);
    const basePrice = hasSlash ? Number(prod.originalPrice) : Number(prod.price || 120000);
    const computedPct = hasSlash
      ? Math.max(1, Math.min(95, Math.round(((basePrice - Number(prod.price)) / basePrice) * 100)))
      : 0;
    setProductForm({
      name: prod.name,
      category: prod.category || PRODUCT_CATEGORIES[0],
      price: String(basePrice),
      originalPrice: prod.originalPrice ? String(prod.originalPrice) : "",
      discountPercent: computedPct > 0 ? String(computedPct) : "",
      image: prod.image || initialImages[0] || "",
      images: initialImages,
      customColorInput: "",
      customImageUrl: "",
      badge: prod.badge || "",
      description: prod.description || "",
      sizes: prod.sizes && prod.sizes.length > 0 ? [...prod.sizes] : ["S", "M", "L"],
      colors: prod.colors && prod.colors.length > 0 ? [...prod.colors] : ["Noir Black"],
      stock: String(prod.stock ?? 45),
      fabricAndCare: prod.fabricAndCare || "",
      fitDetails: prod.fitDetails || "",
      deliveryTimeline: prod.deliveryTimeline || "2–4 Business Days",
      packagingType: prod.packagingType || "Cotton Garment Box",
      returnPolicy: prod.returnPolicy || "14-Day Free Exchanges",
      shippingFee: prod.shippingFee != null ? String(prod.shippingFee) : "",
      isFreeShipping: Boolean(prod.isFreeShipping),
      isPinnedHero: Boolean(prod.isPinnedHero),
      heroOrder: String(prod.heroOrder ?? 1),
      heroHeadline: prod.heroHeadline || "",
      heroSubheadline: prod.heroSubheadline || "",
      heroLookNumber: prod.heroLookNumber || "Look 01",
      heroImage: prod.heroImage || "",
      isDraft: Boolean(prod.isDraft),
    });
    setIsProductModalOpen(true);
  };

  const handleProductImageFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    try {
      const compressed: string[] = [];
      for (let i = 0; i < files.length; i++) {
        const dataUrl = await compressImageFile(files[i]);
        compressed.push(dataUrl);
      }
      setProductForm((prev) => {
        const nextImages = [...prev.images, ...compressed];
        return {
          ...prev,
          images: nextImages,
          image: prev.image || nextImages[0] || "",
        };
      });
      showToast(`Uploaded ${files.length} product photo(s).`);
    } catch {
      showToast("Could not read image file.");
    }
  };

  const handleAddImageUrl = () => {
    const url = productForm.customImageUrl.trim();
    if (!url) return;
    setProductForm((prev) => {
      const nextImages = [...prev.images, url];
      return {
        ...prev,
        images: nextImages,
        image: prev.image || nextImages[0] || "",
        customImageUrl: "",
      };
    });
    showToast("Added image URL to product gallery.");
  };

  const handleRemoveImage = (indexToRemove: number) => {
    setProductForm((prev) => {
      const nextImages = prev.images.filter((_, i) => i !== indexToRemove);
      const nextMain = nextImages[0] || "";
      return {
        ...prev,
        images: nextImages,
        image: prev.image === prev.images[indexToRemove] ? nextMain : prev.image,
      };
    });
  };

  const handleSetMainImage = (index: number) => {
    setProductForm((prev) => {
      const chosen = prev.images[index];
      if (!chosen) return prev;
      const reordered = [chosen, ...prev.images.filter((_, i) => i !== index)];
      return {
        ...prev,
        images: reordered,
        image: chosen,
      };
    });
    showToast("Updated main showcase image.");
  };

  const handleToggleColor = (color: string) => {
    setProductForm((prev) => {
      const exists = prev.colors.includes(color);
      return {
        ...prev,
        colors: exists ? prev.colors.filter((c) => c !== color) : [...prev.colors, color],
      };
    });
  };

  const handleAddCustomColor = () => {
    const val = productForm.customColorInput.trim();
    if (!val) return;
    if (productForm.colors.includes(val)) {
      showToast(`Color "${val}" is already added.`);
      return;
    }
    setProductForm((prev) => ({
      ...prev,
      colors: [...prev.colors, val],
      customColorInput: "",
    }));
    showToast(`Added colorway "${val}".`);
  };

  const handleRemoveColor = (colorToRemove: string) => {
    setProductForm((prev) => ({
      ...prev,
      colors: prev.colors.filter((c) => c !== colorToRemove),
    }));
  };

  const handleHeroImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file);
      setProductForm((prev) => ({ ...prev, heroImage: dataUrl }));
      showToast("Hero banner image uploaded.");
    } catch {
      showToast("Could not read hero image file.");
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productForm.name.trim()) return;
    const basePrice = Math.max(0, Number(productForm.price) || 120000);
    const rawPct = Number(productForm.discountPercent) || 0;
    const clampedPct = rawPct > 0 ? Math.min(95, Math.max(0, rawPct)) : 0;
    const priceNum =
      clampedPct > 0 ? Math.max(100, Math.round(basePrice * (1 - clampedPct / 100))) : basePrice;
    const origNum = clampedPct > 0 && basePrice > priceNum ? basePrice : undefined;
    const prodId = editingProduct ? editingProduct.id : `prod-${Date.now()}`;

    const finalImages =
      productForm.images.length > 0
        ? productForm.images
        : productForm.image
        ? [productForm.image.trim()]
        : [];
    const mainImage = productForm.image.trim() || finalImages[0] || "";
    const finalColors = productForm.colors.length > 0 ? productForm.colors : ["Noir Black"];

    const newProd: Product = {
      id: prodId,
      name: productForm.name.trim(),
      category: productForm.category,
      price: priceNum,
      originalPrice: origNum,
      image: mainImage,
      images: finalImages,
      badge: productForm.badge.trim() || undefined,
      description: productForm.description.trim(),
      sizes: productForm.sizes.length > 0 ? productForm.sizes : ["M"],
      colors: finalColors,
      stock: Number(productForm.stock) || 0,
      fabricAndCare: productForm.fabricAndCare.trim() || undefined,
      fitDetails: productForm.fitDetails.trim() || undefined,
      deliveryTimeline: productForm.deliveryTimeline.trim() || "2–4 Business Days",
      packagingType: productForm.packagingType.trim() || "Cotton Garment Box",
      returnPolicy: productForm.returnPolicy.trim() || "14-Day Free Exchanges",
      shippingFee: productForm.shippingFee ? Number(productForm.shippingFee) : undefined,
      isFreeShipping: productForm.isFreeShipping,
      isPinnedHero: productForm.isPinnedHero,
      heroOrder: Number(productForm.heroOrder) || 1,
      heroHeadline: productForm.heroHeadline.trim() || undefined,
      heroSubheadline: productForm.heroSubheadline.trim() || undefined,
      heroLookNumber: productForm.heroLookNumber.trim() || "Look 01",
      heroImage: productForm.heroImage.trim() || undefined,
      isDraft: draftSubmitRef.current || Boolean(productForm.isDraft),
    };
    draftSubmitRef.current = false;

    setCloudProducts((prev) => {
      const exists = prev.some((p) => p.id === prodId);
      const next = exists
        ? prev.map((p) => (p.id === prodId ? newProd : p))
        : [newProd, ...prev];
      try {
        localStorage.setItem("btnx_cloud_products", JSON.stringify(next));
        window.dispatchEvent(new Event("storage"));
        window.dispatchEvent(new CustomEvent("btnx_products_updated"));
      } catch {}
      return next;
    });

    setDeletedProductIds((prev) => {
      if (prev.includes(prodId)) {
        const next = prev.filter((id) => id !== prodId);
        try {
          localStorage.setItem("btnx_deleted_product_ids", JSON.stringify(next));
        } catch {}
        return next;
      }
      return prev;
    });

    let syncedToCloud = false;
    const nowIso = new Date().toISOString();
    try {
      await setDoc(doc(db, "products", prodId), {
        id: prodId,
        name: newProd.name,
        category: newProd.category,
        price: newProd.price,
        originalPrice: newProd.originalPrice || null,
        image: newProd.image,
        images: newProd.images || [newProd.image],
        badge: newProd.badge || null,
        description: newProd.description,
        sizes: newProd.sizes || [],
        colors: newProd.colors || [],
        stock: newProd.stock ?? 45,
        fabricAndCare: newProd.fabricAndCare || null,
        fitDetails: newProd.fitDetails || null,
        deliveryTimeline: newProd.deliveryTimeline,
        packagingType: newProd.packagingType,
        returnPolicy: newProd.returnPolicy,
        shippingFee: newProd.shippingFee ?? null,
        isFreeShipping: newProd.isFreeShipping ?? false,
        isPinnedHero: newProd.isPinnedHero ?? false,
        heroOrder: newProd.heroOrder ?? 1,
        heroHeadline: newProd.heroHeadline || null,
        heroSubheadline: newProd.heroSubheadline || null,
        heroLookNumber: newProd.heroLookNumber || null,
        heroImage: newProd.heroImage || null,
        isDraft: Boolean(newProd.isDraft),
        createdAt: (editingProduct as any)?.createdAt || nowIso,
        updatedAt: nowIso,
      });
      syncedToCloud = true;
    } catch {
      // Saved in local state seamlessly
    }

    if (!syncedToCloud) {
      try {
        const idToken = await auth.currentUser?.getIdToken();
        const res = await fetch("/api/admin/products", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
          },
          body: JSON.stringify(newProd),
        });
        if (res.ok) syncedToCloud = true;
      } catch {}
    }

    setIsProductModalOpen(false);
    if (!syncedToCloud && !isFirebaseAdmin) {
      showToast(
        `Saved "${newProd.name}" locally. Sign in with your Admin Google/Email account to publish live.`
      );
    } else {
      showToast(
        editingProduct
          ? `Updated "${newProd.name}".`
          : `Added "${newProd.name}" to catalog.`
      );
    }
  };

  const handleDeleteProduct = async (id: string, name: string) => {
    if (!window.confirm(`Are you sure you want to permanently remove "${name}" from the catalog?`)) return;
    const currentDeleted: string[] = (() => {
      try {
        const raw = localStorage.getItem("btnx_deleted_product_ids");
        return raw ? JSON.parse(raw) : [];
      } catch {
        return [];
      }
    })();
    const nextDeleted = currentDeleted.includes(id) ? currentDeleted : [...currentDeleted, id];
    try {
      localStorage.setItem("btnx_deleted_product_ids", JSON.stringify(nextDeleted));
    } catch {}
    setDeletedProductIds(nextDeleted);

    setCloudProducts((prev) => {
      const next = prev.filter((p) => p.id !== id);
      try {
        localStorage.setItem("btnx_cloud_products", JSON.stringify(next));
      } catch {}
      return next;
    });

    try {
      window.dispatchEvent(new Event("storage"));
      window.dispatchEvent(new CustomEvent("btnx_products_updated"));
    } catch {}

    try {
      await deleteDoc(doc(db, "products", id));
    } catch {}

    try {
      const idToken = await auth.currentUser?.getIdToken();
      await fetch(`/api/admin/products/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: idToken ? { Authorization: `Bearer ${idToken}` } : undefined,
      });
    } catch {}

    showToast(`Removed "${name}" from catalog.`);
  };

  const handleDeleteOrder = async (orderId: string) => {
    if (!window.confirm(`Are you sure you want to delete Order #${orderId} from dispatch manifests?`)) return;
    const currentDeleted: string[] = (() => {
      try {
        const raw = localStorage.getItem("btnx_deleted_order_ids");
        return raw ? JSON.parse(raw) : [];
      } catch {
        return [];
      }
    })();
    const nextDeleted = currentDeleted.includes(orderId) ? currentDeleted : [...currentDeleted, orderId];
    try {
      localStorage.setItem("btnx_deleted_order_ids", JSON.stringify(nextDeleted));
    } catch {}
    setDeletedOrderIds(nextDeleted);

    setOrders((prev) => {
      const next = prev.filter((o) => o.id !== orderId);
      try {
        localStorage.setItem("btnx_orders", JSON.stringify(next));
        localStorage.setItem("klamby_orders", JSON.stringify(next));
      } catch {}
      return next;
    });

    try {
      await deleteDoc(doc(db, "orders", orderId));
    } catch {}

    try {
      const idToken = await auth.currentUser?.getIdToken();
      await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}`, {
        method: "DELETE",
        headers: idToken ? { Authorization: `Bearer ${idToken}` } : undefined,
      });
    } catch {}

    showToast(`Deleted Order #${orderId}.`);
  };

  const handleDeletePromo = async (promoId: string, promoCode: string) => {
    if (!window.confirm(`Are you sure you want to permanently delete promo code "${promoCode}"?`)) return;
    setPromos((prev) => {
      const next = prev.filter((p) => p.id !== promoId && p.code !== promoCode);
      try {
        localStorage.setItem("klamby_promo_codes", JSON.stringify(next));
      } catch {}
      return next;
    });

    try {
      await deleteDoc(doc(db, "promoCodes", promoId));
    } catch {}
    if (promoCode && promoCode !== promoId) {
      try {
        await deleteDoc(doc(db, "promoCodes", promoCode));
      } catch {}
    }

    try {
      const idToken = await auth.currentUser?.getIdToken();
      await fetch(`/api/admin/promos/${encodeURIComponent(promoId)}`, {
        method: "DELETE",
        headers: idToken ? { Authorization: `Bearer ${idToken}` } : undefined,
      });
    } catch {}

    showToast(`Deleted promo code "${promoCode}".`);
  };

  const handleSeedCatalogToCloud = async () => {
    try {
      const snap = await getDocs(collection(db, "products"));
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as Product[];
      setCloudProducts(list);
      showToast(`Refreshed ${list.length} garments directly from Firestore database.`);
    } catch {
      showToast("Unable to refresh Firestore catalog.");
    }
  };

  // Promo Handlers
  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = newPromoCode.trim().toUpperCase().replace(/\s+/g, "");
    if (!cleanCode) return;
    const pct = Math.min(100, Math.max(1, Number(newPromoPct) || 20));
    const promoId = `promo_${Date.now()}`;
    const record: PromoRecord = {
      id: promoId,
      code: cleanCode,
      discountPercentage: pct,
      expiresAt: new Date(`${newPromoExpiry}T23:59:59`).toISOString(),
      createdAt: new Date().toISOString(),
      isActive: true,
    };

    const next = [record, ...promos.filter((p) => p.code !== cleanCode)];
    setPromos(next);
    localStorage.setItem("klamby_promo_codes", JSON.stringify(next));
    setNewPromoCode("");

    try {
      await setDoc(doc(db, "promoCodes", promoId), record);
    } catch {
      // saved in localStorage
    }
    showToast(`Created voucher code ${cleanCode} (${pct}% off).`);
  };

  const handleBulkGeneratePromos = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Math.min(50, Math.max(1, Number(bulkQty) || 5));
    const pct = Math.min(100, Math.max(1, Number(bulkPct) || 20));
    const prefix = bulkPrefix.trim().toUpperCase().replace(/[^A-Z0-9]/g, "") || "BTNX";
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    const batch: PromoRecord[] = [];
    for (let i = 0; i < qty; i++) {
      let suffix = "";
      for (let j = 0; j < 4; j++) {
        suffix += chars.charAt(Math.floor(Math.random() * chars.length));
      }
      batch.push({
        id: `promo_bulk_${Date.now()}_${i}`,
        code: `${prefix}-${suffix}`,
        discountPercentage: pct,
        expiresAt: new Date("2027-12-31T23:59:59").toISOString(),
        createdAt: new Date().toISOString(),
        isActive: true,
      });
    }

    const next = [...batch, ...promos];
    setPromos(next);
    localStorage.setItem("klamby_promo_codes", JSON.stringify(next));
    await Promise.allSettled(
      batch.map((record) => setDoc(doc(db, "promoCodes", record.id), record))
    );
    showToast(`Generated ${qty} batch voucher codes (${pct}% off).`);
  };

  // Campaign Handlers
  const handleAddBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBannerText.trim()) return;
    const next = [...announcements, newBannerText.trim().toUpperCase()];
    setAnnouncements(next);
    setNewBannerText("");
    try {
      await setDoc(doc(db, "siteContent", "hero"), { announcements: next }, { merge: true });
    } catch {
      // ignore
    }
    showToast("Added announcement slide to storefront header.");
  };

  const handleRemoveBanner = async (idx: number) => {
    const next = announcements.filter((_, i) => i !== idx);
    setAnnouncements(next);
    try {
      await setDoc(doc(db, "siteContent", "hero"), { announcements: next }, { merge: true });
    } catch {
      // ignore
    }
    showToast("Removed announcement slide.");
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastTitle.trim() || !broadcastMessage.trim()) return;
    const newAlert = {
      id: `notif_${Date.now()}`,
      userId: "broadcast",
      title: broadcastTitle.trim(),
      message: broadcastMessage.trim(),
      type: broadcastType,
      createdAt: new Date().toISOString(),
      readBy: [],
    };
    setNotificationsList((prev) => [newAlert, ...prev]);
    setBroadcastTitle("");
    setBroadcastMessage("");
    try {
      await addDoc(collection(db, "notifications"), newAlert);
    } catch {
      // ignore
    }
    showToast("Broadcast notification dispatched to all client accounts.");
  };

  const hasAccess = Boolean(firebaseUser) && isFirebaseAdmin && currentUserRole !== "support";

  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#F3F2EE] dark:bg-[#0B0B0C] text-[#0B0B0C] dark:text-[#F3F2EE] flex flex-col items-center justify-center p-6">
        <RefreshCw className="w-5 h-5 animate-spin text-[#0B0B0C] dark:text-[#F3F2EE] mb-3" />
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#62605B] dark:text-white/60">
          Loading BTNX Admin Studio...
        </p>
      </div>
    );
  }

  if (firebaseUser && currentUserRole === "support") {
    return (
      <div className="min-h-screen bg-[#F3F2EE] dark:bg-[#0B0B0C] text-[#0B0B0C] dark:text-[#F3F2EE] flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md rounded-[28px] cc-glass-drawer p-7 sm:p-9 space-y-6 text-center">
          <div className="w-12 h-12 mx-auto rounded-full bg-white/10 border border-white/16 flex items-center justify-center text-[#F3F2EE]">
            <Shield className="w-5 h-5" />
          </div>
          <div className="space-y-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#FFCF00]">
              BTNX · ACCESS RESTRICTED
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-[-0.03em] text-[#F3F2EE]">
              SUPPORT ACCOUNT
            </h1>
            <p className="text-xs text-white/70 leading-relaxed">
              Signed in as <strong className="text-[#F3F2EE]">{firebaseUser.email}</strong> (Support Staff). Customer service specialists use the Support Team Desk rather than Admin Studio.
            </p>
          </div>
          <div className="pt-2 space-y-3">
            <a href="/support-staff" className="cc-btn-light w-full justify-between">
              <span className="inline-flex items-center gap-2">
                <Headphones className="w-4 h-4" />
                <span>GO TO SUPPORT DESK</span>
              </span>
              <span className="cc-coin">
                <ArrowLeft className="w-3.5 h-3.5 rotate-180" />
              </span>
            </a>
            <button
              type="button"
              onClick={handleAdminLogout}
              className="w-full h-11 rounded-full border border-white/20 hover:border-white/50 font-mono text-[11px] uppercase tracking-[0.1em] text-white/75 hover:text-white inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>SIGN OUT</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!hasAccess) {
    return (
      <div className="min-h-screen bg-[#F3F2EE] dark:bg-[#0B0B0C] text-[#0B0B0C] dark:text-[#F3F2EE] flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(11,11,12,0.08),transparent_55%)] dark:bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.06),transparent_55%)]"
        />
        <div className="relative z-10 w-full max-w-md rounded-[28px] cc-glass-drawer p-7 sm:p-9 space-y-6">
          <div className="space-y-2.5 text-center border-b border-white/12 pb-5">
            <div className="flex justify-center text-[#F3F2EE]">
              <BrandLogo className="h-7 w-auto text-[#F3F2EE]" />
            </div>
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#FFCF00]">
              BTNX STORE · ADMIN STUDIO
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-[-0.03em] text-[#F3F2EE]">
              ADMIN SIGN IN
            </h1>
          </div>

          {loginError && (
            <div className="p-3.5 rounded-2xl border border-[#FFCF00]/60 bg-[#0B0B0C]/70 text-[#F3F2EE] text-xs font-mono">
              {loginError}
            </div>
          )}

          {loginNotice && (
            <div className="p-3.5 rounded-2xl border border-emerald-400/50 bg-emerald-950/70 text-emerald-100 text-xs font-mono">
              {loginNotice}
            </div>
          )}

          <form
            onSubmit={async (e) => {
              if (!isForgotPassword) {
                await handleAdminEmailLogin(e);
                return;
              }
              e.preventDefault();
              setLoginError("");
              setLoginNotice("");
              const target = loginEmail.trim();
              if (!target || !target.includes("@")) {
                setLoginError("Enter your admin email address to receive a password reset link.");
                return;
              }
              setIsSubmittingAuth(true);
              try {
                await sendPasswordResetEmail(auth, target);
                setLoginNotice(
                  `Password reset link sent to ${target}. Check your inbox or spam folder.`
                );
              } catch (err: any) {
                setLoginError(err?.message || "Could not send password reset email.");
              } finally {
                setIsSubmittingAuth(false);
              }
            }}
            className="space-y-4"
          >
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-white/60 mb-1.5">
                Admin Email
              </label>
              <input
                type="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="e.g. bellomarvelous523@gmail.com"
                className="w-full h-11 px-4 rounded-2xl bg-white/8 border border-white/16 text-[#F3F2EE] placeholder-white/40 text-xs font-mono outline-none focus:border-white/55 transition-colors"
              />
            </div>

            {!isForgotPassword && (
              <div className="space-y-1.5">
                <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-white/60 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showLoginPassword ? "text" : "password"}
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-11 pl-4 pr-11 rounded-2xl bg-white/8 border border-white/16 text-[#F3F2EE] placeholder-white/40 text-xs font-mono outline-none focus:border-white/55 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword((p) => !p)}
                    aria-label={showLoginPassword ? "Hide password" : "Show password"}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setIsForgotPassword(true);
                      setLoginError("");
                      setLoginNotice("");
                    }}
                    className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-white/70 hover:text-[#F3F2EE] underline underline-offset-4 cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmittingAuth}
              className="cc-btn-light w-full justify-between"
            >
              <span>
                {isSubmittingAuth
                  ? isForgotPassword
                    ? "SENDING RESET LINK..."
                    : "VERIFYING..."
                  : isForgotPassword
                  ? "SEND RESET LINK"
                  : "SIGN IN TO ADMIN STUDIO"}
              </span>
              <span className="cc-coin">
                <ArrowLeft className="w-3.5 h-3.5 rotate-180" />
              </span>
            </button>

            {isForgotPassword && (
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    setIsForgotPassword(false);
                    setLoginError("");
                    setLoginNotice("");
                  }}
                  className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-white/75 hover:text-[#F3F2EE] underline underline-offset-4 cursor-pointer"
                >
                  <ArrowLeft className="w-3 h-3" />
                  <span>BACK TO SIGN IN</span>
                </button>
              </div>
            )}
          </form>

          <div className="pt-3 border-t border-white/12 text-center space-y-2">
            <p className="font-mono text-[10.5px] text-white/60 leading-relaxed">
              First time signing in? Create your account on{" "}
              <a
                href="https://btnx.store"
                className="text-[#FFCF00] underline underline-offset-4 hover:text-white transition-colors"
              >
                btnx.store
              </a>{" "}
              and use that same email and password here.
            </p>
          </div>

          <div className="text-center pt-1">
            <a
              href="https://btnx.store"
              className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.1em] text-white/65 hover:text-[#F3F2EE] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>RETURN TO STOREFRONT</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  const navItems: {
    id: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    {
      id: "support",
      label: "Customer Service",
      icon: Headphones,
      badge: humanQueueCount > 0 ? humanQueueCount : undefined,
    },
    {
      id: "orders",
      label: "Orders & Dispatch",
      icon: ShoppingBag,
      badge: pendingDispatchCount > 0 ? pendingDispatchCount : undefined,
    },
    { id: "products", label: "Catalog & Stock", icon: Package },
    { id: "hero", label: "Hero Showcase", icon: Star },
    { id: "shipping", label: "Shipping & Logistics", icon: Truck },
    { id: "promos", label: "Promos & Vouchers", icon: Tag },
    { id: "campaigns", label: "Campaigns & Bar", icon: Megaphone },
    { id: "clients", label: "Clients & Leads", icon: Users },
  ];

  const filteredOrdersList = allOrders.filter((o) => {
    const matchesStatus =
      orderStatusFilter === "All" ||
      (o.status || "").toLowerCase() === orderStatusFilter.toLowerCase();
    const cleanQ = orderSearch.trim().toLowerCase();
    const matchesQuery =
      !cleanQ ||
      o.id.toLowerCase().includes(cleanQ) ||
      (o.userId || "").toLowerCase().includes(cleanQ) ||
      (o.customerName || "").toLowerCase().includes(cleanQ) ||
      (o.customerPhone || "").toLowerCase().includes(cleanQ) ||
      (o.customerEmail || "").toLowerCase().includes(cleanQ) ||
      (o.shippingAddress || "").toLowerCase().includes(cleanQ);
    return matchesStatus && matchesQuery;
  });

  const handleToggleProductDraft = async (prod: Product) => {
    const nextDraft = !Boolean(prod.isDraft);
    const updated: Product = { ...prod, isDraft: nextDraft };
    setCloudProducts((prev) => {
      const exists = prev.some((p) => p.id === prod.id);
      const next = exists
        ? prev.map((p) => (p.id === prod.id ? updated : p))
        : [updated, ...prev];
      try {
        localStorage.setItem("btnx_cloud_products", JSON.stringify(next));
        window.dispatchEvent(new Event("storage"));
        window.dispatchEvent(new CustomEvent("btnx_products_updated"));
      } catch {}
      return next;
    });
    try {
      await setDoc(
        doc(db, "products", prod.id),
        { ...updated, updatedAt: new Date().toISOString() },
        { merge: true }
      );
    } catch {}
    showToast(
      nextDraft
        ? `"${prod.name}" moved to Drafts (hidden from storefront).`
        : `"${prod.name}" published live to storefront!`
    );
  };

  const draftProductsCount = allProducts.filter((p) => Boolean(p.isDraft)).length;

  const filteredProductsList = allProducts.filter((p) => {
    const matchesStatus =
      productStatusFilter === "all" ||
      (productStatusFilter === "draft" ? Boolean(p.isDraft) : !p.isDraft);
    const matchesCat =
      productCategoryFilter === "All" ||
      p.category.toLowerCase() === productCategoryFilter.toLowerCase();
    const cleanQ = productSearch.trim().toLowerCase();
    const matchesQuery =
      !cleanQ ||
      p.name.toLowerCase().includes(cleanQ) ||
      p.category.toLowerCase().includes(cleanQ);
    return matchesStatus && matchesCat && matchesQuery;
  });

  return (
    <div className="min-h-screen bg-[#F3F2EE] dark:bg-[#0B0B0C] text-[#0B0B0C] dark:text-[#F3F2EE] font-sans flex flex-col lg:flex-row transition-colors duration-200">
      {/* Toast Notification Banner */}
      {toastMsg && (
        <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-[95] px-4 py-3 rounded-2xl cc-glass-drawer flex items-center gap-2.5 text-xs font-medium shadow-xl">
          <Check className="w-4 h-4 text-[#FFCF00] shrink-0" />
          <span className="leading-snug">{toastMsg}</span>
        </div>
      )}

      {/* Left Sidebar (Desktop 260px pinned, Mobile sticky compact header + scrollable tab pills) */}
      <aside className="w-full lg:w-64 xl:w-72 bg-[#0B0B0C] text-[#F3F2EE] border-b lg:border-b-0 lg:border-r border-white/12 shrink-0 flex flex-col justify-between sticky top-0 z-40 lg:h-screen lg:overflow-y-auto">
        <div>
          {/* Brand Header */}
          <div className="h-16 lg:h-[68px] px-5 border-b border-white/12 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <a
                href="/"
                className="text-[#F3F2EE] hover:opacity-80 transition-opacity"
                title="BTNX Storefront"
              >
                <BrandLogo className="h-6 w-auto" />
              </a>
              <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#FFCF00] border-l border-white/15 pl-3">
                ADMIN STUDIO
              </span>
            </div>

            <div className="flex items-center gap-2">
              {!firebaseUser && (
                <button
                  type="button"
                  onClick={handleGoogleAdminLogin}
                  disabled={isSubmittingAuth}
                  className="lg:hidden h-8 px-3 rounded-full bg-white/10 hover:bg-white/18 border border-white/15 font-mono text-[10px] uppercase tracking-[0.08em] text-[#FFCF00] inline-flex items-center gap-1.5 cursor-pointer"
                  title="Sign in with Google"
                >
                  <Shield className="w-3 h-3" />
                  <span>{isSubmittingAuth ? "..." : "LOGIN"}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleAdminLogout}
                className="lg:hidden h-8 px-3 rounded-full border border-white/18 hover:border-white/45 font-mono text-[10px] uppercase tracking-[0.08em] text-white/80 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
                title="Sign Out of Admin Studio"
              >
                <LogOut className="w-3 h-3" />
                <span>LOGOUT</span>
              </button>

              <a
                href="/"
                className="h-8 px-3 rounded-full border border-white/15 hover:border-white/40 font-mono text-[10.5px] uppercase tracking-[0.1em] text-white/80 hover:text-white inline-flex items-center gap-1 transition-colors"
                title="Back to Storefront"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline lg:hidden xl:inline">STORE</span>
              </a>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="p-2.5 lg:p-4 flex lg:flex-col gap-1 overflow-x-auto no-scrollbar">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isSelected = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-full font-mono text-[11px] uppercase tracking-[0.08em] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    isSelected
                      ? "bg-[#F3F2EE] text-[#0B0B0C] font-bold"
                      : "text-white/70 hover:text-white hover:bg-white/8"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span
                      className={`font-mono text-[10px] tabular-nums ${
                        isSelected ? "text-[#0B0B0C]" : "text-[#FFCF00]"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Sidebar Controls: Theme Switcher & Store Links */}
        <div className="hidden lg:flex flex-col gap-4 p-4 border-t border-white/12 bg-[#0B0B0C]">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-white/60">
              Appearance
            </span>
            <div className="inline-flex items-center p-0.5 rounded-full border border-white/20 bg-white/5">
              {(
                [
                  { value: "system", icon: Monitor },
                  { value: "light", icon: Sun },
                  { value: "dark", icon: Moon },
                ] as { value: ThemePreference; icon: any }[]
              ).map((opt) => {
                const Icon = opt.icon;
                const active = theme === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setTheme(opt.value)}
                    className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer ${
                      active ? "bg-[#F3F2EE] text-[#0B0B0C]" : "text-white/60"
                    }`}
                    title={`${opt.value} mode`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5 pt-3 border-t border-white/12">
            <div className="px-3 py-2 rounded-2xl bg-white/6 border border-white/10">
              <p className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-white/50">
                SIGNED IN ADMIN
              </p>
              <p className="text-[11px] font-medium text-[#F3F2EE] truncate mt-0.5">
                {firebaseUser?.email ||
                  (typeof window !== "undefined" && localStorage.getItem("btnx_admin_email")) ||
                  "BTNX Admin Studio"}
              </p>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs pt-1">
              <a
                href="/support"
                className="text-[11px] font-mono text-white/75 hover:text-[#FFCF00] transition-colors"
              >
                Support Desk →
              </a>
              <button
                type="button"
                onClick={handleAdminLogout}
                className="h-8 px-3 rounded-full border border-white/18 hover:border-white/50 text-[10.5px] font-mono uppercase tracking-[0.08em] text-white/80 hover:text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>SIGN OUT</span>
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 overflow-x-hidden p-4 sm:p-6 lg:p-8 xl:p-10 max-w-[1440px] w-full mx-auto space-y-6 sm:space-y-8">
        {isProductModalOpen ? (
          <div className="space-y-8 animate-fadeIn">
            {/* Top Navigation & Action Header */}
            <div className="border-b border-[#D8D5CD] dark:border-[#262629] pb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setIsProductModalOpen(false);
                    setEditingProduct(null);
                  }}
                  className="group inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.14em] text-[#66625B] dark:text-[#A7A299] hover:text-[#0B0B0C] dark:hover:text-[#F3F1EC] mb-2.5 transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
                  <span>Back to Catalog &amp; Inventory</span>
                </button>
                <div className="flex items-center gap-2.5">
                  <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#0B0B0C] dark:text-[#FFCF00] font-semibold">
                    Garment Archive &middot; {editingProduct ? "Specification Update" : "New Piece Ingestion"}
                  </span>
                </div>
                <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0B0B0C] dark:text-[#F3F1EC] mt-1">
                  {editingProduct ? `Edit Piece: ${editingProduct.name}` : "Create Garment Piece"}
                </h1>
                <p className="text-xs text-[#66625B] dark:text-[#A7A299] font-mono mt-1">
                  {editingProduct
                    ? `SKU / Database Key: ${editingProduct.id}`
                    : "Configure identity, multi-image photography, luxury colorway swatches, sizing, and specs"}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setIsProductModalOpen(false);
                    setEditingProduct(null);
                  }}
                  className="h-10 px-4 border border-[#D8D5CD] dark:border-[#262629] bg-white dark:bg-[#141416] text-xs font-bold uppercase tracking-[0.1em] text-[#66625B] dark:text-[#A7A299] hover:text-[#0B0B0C] dark:hover:text-[#F3F1EC] transition-colors cursor-pointer"
                >
                  Discard
                </button>
                <button
                  type="button"
                  onClick={() => {
                    draftSubmitRef.current = true;
                    setProductForm((p) => ({ ...p, isDraft: true }));
                    productFormSubmitRef.current?.click();
                  }}
                  className="h-10 px-4 border border-[#0B0B0C] dark:border-[#FFCF00] text-[#0B0B0C] dark:text-[#FFCF00] bg-transparent text-xs font-bold uppercase tracking-[0.12em] inline-flex items-center gap-1.5 hover:bg-[#0B0B0C]/6 dark:hover:bg-[#FFCF00]/10 transition-colors cursor-pointer"
                >
                  <span>Save as Draft</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    draftSubmitRef.current = false;
                    setProductForm((p) => ({ ...p, isDraft: false }));
                    productFormSubmitRef.current?.click();
                  }}
                  className="h-10 px-5 bg-[#0B0B0C] dark:bg-[#F3F1EC] text-[#F3F2EE] dark:text-[#0B0B0C] text-xs font-bold uppercase tracking-[0.12em] inline-flex items-center gap-2 hover:opacity-95 shadow-sm transition-opacity cursor-pointer"
                >
                  <Check className="w-4 h-4 text-[#FFCF00] dark:text-[#0B0B0C]" />
                  <span>{editingProduct ? "Publish Update" : "Publish Live"}</span>
                </button>
              </div>
            </div>

            {/* Hidden Submit Button triggered by top & bottom bars */}
            <form onSubmit={handleSaveProduct} className="space-y-8">
              <button ref={productFormSubmitRef} type="submit" className="hidden" aria-hidden="true" />
              
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* LEFT 2 COLS: Core Identity, Gallery, Colorways, Sizing & Story */}
                <div className="lg:col-span-2 space-y-8">
                  {/* CARD 1: Identity & Pricing */}
                  <div className="bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] p-6 space-y-5">
                    <div className="flex items-center justify-between border-b border-[#D8D5CD] dark:border-[#262629] pb-3">
                      <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#0B0B0C] dark:text-[#FFCF00] font-semibold">
                        01. Garment Identity &amp; Pricing
                      </span>
                      <span className="text-[10px] font-mono text-[#66625B]">Storefront Display Info</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] font-mono uppercase text-[#66625B] dark:text-[#A7A299] mb-1.5 font-bold">
                          Garment Piece Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={productForm.name}
                          onChange={(e) => setProductForm((p) => ({ ...p, name: e.target.value }))}
                          placeholder="e.g. Purple Brooklyn Heavyweight Fleece Hoodie"
                          className="w-full h-11 px-3.5 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] text-sm text-[#0B0B0C] dark:text-[#F3F1EC] font-semibold outline-none focus:border-[#0B0B0C] dark:focus:border-[#F3F1EC] transition-colors"
                        />
                      </div>

                      <div>
                        <CustomDropdown
                          label="Collection / Category *"
                          value={productForm.category}
                          onChange={(val) => setProductForm((p) => ({ ...p, category: val }))}
                          options={PRODUCT_CATEGORIES}
                          buttonClassName="h-11 font-semibold"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-mono uppercase text-[#66625B] dark:text-[#A7A299] mb-1.5 font-bold">
                          Stock Units Available *
                        </label>
                        <input
                          type="number"
                          value={productForm.stock}
                          onChange={(e) => setProductForm((p) => ({ ...p, stock: e.target.value }))}
                          placeholder="45"
                          className="w-full h-11 px-3.5 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] font-mono text-sm text-[#0B0B0C] dark:text-[#F3F1EC] outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-mono uppercase text-[#66625B] dark:text-[#A7A299] mb-1.5 font-bold">
                          Retail Price (₦ Naira) *
                        </label>
                        <input
                          type="number"
                          required
                          min={0}
                          value={productForm.price}
                          onChange={(e) => setProductForm((p) => ({ ...p, price: e.target.value }))}
                          placeholder="135000"
                          className="w-full h-11 px-3.5 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] font-mono text-sm font-bold text-[#0B0B0C] dark:text-[#F3F1EC] outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-mono uppercase text-[#66625B] dark:text-[#A7A299] mb-1.5 font-bold">
                          Discount Off (% Optional)
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            min={0}
                            max={95}
                            step={1}
                            value={productForm.discountPercent}
                            onChange={(e) => {
                              const raw = e.target.value;
                              if (raw === "") {
                                setProductForm((p) => ({ ...p, discountPercent: "", originalPrice: "" }));
                                return;
                              }
                              const pct = Math.max(0, Math.min(95, Number(raw) || 0));
                              setProductForm((p) => ({
                                ...p,
                                discountPercent: pct === 0 ? "" : String(pct),
                              }));
                            }}
                            placeholder="e.g. 20"
                            className="w-full h-11 pl-3.5 pr-10 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] font-mono text-sm font-bold text-[#0B0B0C] dark:text-[#F3F1EC] outline-none"
                          />
                          <span className="absolute right-3.5 top-1/2 -translate-y-1/2 font-mono text-xs font-bold text-[#66625B] dark:text-[#A7A299] pointer-events-none">
                            %
                          </span>
                        </div>
                      </div>

                      {/* Quick Discount Pills + Instant Live Slash Price Preview */}
                      <div className="sm:col-span-2 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {[0, 10, 15, 20, 25, 30, 50].map((pct) => {
                            const active = (Number(productForm.discountPercent) || 0) === pct;
                            return (
                              <button
                                key={pct}
                                type="button"
                                onClick={() =>
                                  setProductForm((p) => ({
                                    ...p,
                                    discountPercent: pct === 0 ? "" : String(pct),
                                  }))
                                }
                                className={`h-8 px-3 rounded-full font-mono text-[10.5px] uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                                  active
                                    ? "bg-[#0B0B0C] text-[#F3F2EE] dark:bg-[#F3F2EE] dark:text-[#0B0B0C] font-bold"
                                    : "bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] text-[#66625B] dark:text-[#A7A299] hover:border-[#0B0B0C] dark:hover:border-white"
                                }`}
                              >
                                {pct === 0 ? "No Discount" : `${pct}% Off`}
                              </button>
                            );
                          })}
                        </div>

                        {(() => {
                          const base = Math.max(0, Number(productForm.price) || 0);
                          const pct = Math.max(0, Math.min(95, Number(productForm.discountPercent) || 0));
                          if (!base) return null;
                          const sale = pct > 0 ? Math.max(100, Math.round(base * (1 - pct / 100))) : base;
                          const savings = Math.max(0, base - sale);
                          return (
                            <div className="p-3.5 rounded-xl bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-baseline gap-2.5">
                                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#66625B] dark:text-[#A7A299]">
                                  STOREFRONT PRICE:
                                </span>
                                <span className="font-mono text-base font-bold text-[#0B0B0C] dark:text-[#F3F2EE]">
                                  {formatNaira(sale)}
                                </span>
                                {pct > 0 && (
                                  <span className="font-mono text-xs line-through text-[#7A7872]">
                                    {formatNaira(base)}
                                  </span>
                                )}
                              </div>
                              {pct > 0 ? (
                                <span className="px-2.5 py-1 rounded-full bg-[#0B0B0C] text-[#FFCF00] dark:bg-[#FFCF00] dark:text-[#0B0B0C] font-mono text-[10px] font-bold uppercase tracking-[0.08em]">
                                  {pct}% OFF · SAVE {formatNaira(savings)}
                                </span>
                              ) : (
                                <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#66625B] dark:text-[#A7A299]">
                                  FULL RETAIL PRICE
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[10px] font-mono uppercase text-[#66625B] dark:text-[#A7A299] mb-1.5 font-bold">
                          Editorial Tag / Badge (Optional)
                        </label>
                        <input
                          type="text"
                          value={productForm.badge}
                          onChange={(e) => setProductForm((p) => ({ ...p, badge: e.target.value }))}
                          placeholder="e.g. NEW RELEASE, EXCLUSIVE, BESTSELLER, 20% OFF"
                          className="w-full h-11 px-3.5 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] text-xs text-[#0B0B0C] dark:text-[#F3F1EC] font-semibold outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* CARD 2: Studio Gallery & Photography */}
                  <div className="bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] p-6 space-y-5">
                    <div className="flex items-center justify-between border-b border-[#D8D5CD] dark:border-[#262629] pb-3">
                      <div className="flex items-center gap-2">
                        <ImageIcon className="w-4 h-4 text-[#0B0B0C] dark:text-[#FFCF00]" />
                        <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#0B0B0C] dark:text-[#FFCF00] font-semibold">
                          02. Studio Gallery &amp; Imagery ({productForm.images.length})
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-[#66625B]">High-Resolution Multiple Angles</span>
                    </div>

                    <input
                      ref={productFileInputRef}
                      type="file"
                      multiple
                      accept="image/*"
                      onChange={handleProductImageFiles}
                      className="hidden"
                    />

                    <div className="flex flex-col sm:flex-row gap-3">
                      <button
                        type="button"
                        onClick={() => productFileInputRef.current?.click()}
                        className="h-11 px-5 bg-[#0B0B0C] dark:bg-[#F3F1EC] text-[#F3F2EE] dark:text-[#0B0B0C] text-xs font-mono uppercase tracking-[0.12em] inline-flex items-center justify-center gap-2 cursor-pointer hover:opacity-90 shrink-0 font-bold"
                      >
                        <Upload className="w-4 h-4" />
                        <span>Upload Photos</span>
                      </button>

                      <div className="flex flex-1 gap-2">
                        <input
                          type="text"
                          placeholder="Or paste external image URL (https://...)"
                          value={productForm.customImageUrl}
                          onChange={(e) => setProductForm((p) => ({ ...p, customImageUrl: e.target.value }))}
                          className="flex-1 h-11 px-3.5 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] text-xs font-mono text-[#0B0B0C] dark:text-[#F3F1EC] outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleAddImageUrl}
                          className="h-11 px-4 border border-[#D8D5CD] dark:border-[#262629] bg-white dark:bg-[#141416] text-[10px] font-mono uppercase font-bold text-[#0B0B0C] dark:text-[#F3F1EC] cursor-pointer hover:border-[#0B0B0C] dark:hover:border-[#F3F1EC] shrink-0"
                        >
                          Add URL
                        </button>
                      </div>
                    </div>

                    {productForm.images.length === 0 ? (
                      <div className="p-8 border border-dashed border-[#D8D5CD] dark:border-[#262629] text-center space-y-1">
                        <p className="text-xs text-[#66625B] dark:text-[#A7A299] font-medium">
                          No images uploaded yet. Upload high-res lookbook photos or add image links.
                        </p>
                        <p className="text-[10px] font-mono text-[#8C877D]">
                          Supports JPEG, PNG, WEBP with instantaneous compression.
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3 pt-2">
                        {productForm.images.map((img, idx) => {
                          const isMain = productForm.image === img || (idx === 0 && !productForm.image);
                          return (
                            <div
                              key={idx}
                              className={`relative aspect-[3/4] bg-[#EFEBE3] dark:bg-[#2A2824] border overflow-hidden rounded-xs group flex flex-col justify-between p-1.5 ${
                                isMain
                                  ? "border-[#0B0B0C] ring-2 ring-[#0B0B0C]"
                                  : "border-[#D8D5CD] dark:border-[#262629]"
                              }`}
                            >
                              <img src={img} alt={`Upload ${idx + 1}`} className="w-full h-full object-cover" />
                              <div className="absolute top-2 left-2">
                                {isMain ? (
                                  <span className="px-2 py-0.5 bg-[#0B0B0C] text-white text-[9px] font-mono font-bold tracking-wider uppercase rounded-xs">
                                    Primary
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleSetMainImage(idx)}
                                    className="px-2 py-0.5 bg-black/80 hover:bg-black text-white text-[9px] font-mono uppercase rounded-xs opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer font-bold"
                                  >
                                    Set Primary
                                  </button>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRemoveImage(idx)}
                                className="absolute top-2 right-2 w-7 h-7 bg-black/80 hover:bg-red-600 text-white flex items-center justify-center rounded-xs opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                                title="Remove image"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* CARD 3: Colorway Architecture & Live Swatches */}
                  <div className="bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] p-6 space-y-5">
                    <div className="flex items-center justify-between border-b border-[#D8D5CD] dark:border-[#262629] pb-3">
                      <div className="flex items-center gap-2">
                        <Palette className="w-4 h-4 text-[#0B0B0C] dark:text-[#FFCF00]" />
                        <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#0B0B0C] dark:text-[#FFCF00] font-semibold">
                          03. Available Colorways ({productForm.colors.length} Active)
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-[#66625B]">Synchronized Swatches</span>
                    </div>

                    <div className="flex flex-wrap gap-2.5">
                      {productForm.colors.map((c) => (
                        <span
                          key={c}
                          className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#0B0B0C] dark:border-[#F3F1EC] rounded-xs text-xs font-semibold text-[#0B0B0C] dark:text-[#F3F1EC]"
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-black/20 dark:border-white/30 shrink-0"
                            style={{ backgroundColor: getSwatchHex(c) }}
                          />
                          <span>{c}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveColor(c)}
                            className="text-[#66625B] hover:text-[#0B0B0C] dark:hover:text-[#F3F1EC] ml-1 cursor-pointer"
                            title="Remove colorway"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      ))}
                    </div>

                    <div>
                      <label className="block text-[10px] font-mono uppercase text-[#66625B] dark:text-[#A7A299] mb-2 font-bold">
                        Quick-Add Luxury Preset Palettes
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {PRESET_COLORS.map((preset) => {
                          const isActive = productForm.colors.includes(preset);
                          return (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => handleToggleColor(preset)}
                              className={`px-3 py-1.5 text-xs font-medium border rounded-xs flex items-center gap-2 cursor-pointer transition-colors ${
                                isActive
                                  ? "bg-[#0B0B0C] dark:bg-[#F3F1EC] text-[#F3F2EE] dark:text-[#0B0B0C] border-[#0B0B0C] dark:border-[#F3F1EC]"
                                  : "bg-white dark:bg-[#141416] border-[#D8D5CD] dark:border-[#262629] text-[#66625B] dark:text-[#A7A299] hover:border-[#0B0B0C]"
                              }`}
                            >
                              <span
                                className="w-3 h-3 rounded-full border border-black/20 dark:border-white/20 shrink-0"
                                style={{ backgroundColor: getSwatchHex(preset) }}
                              />
                              <span>{preset}</span>
                              {isActive && <Check className="w-3 h-3 ml-0.5" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#D8D5CD] dark:border-[#262629]">
                      <label className="block text-[10px] font-mono uppercase text-[#66625B] dark:text-[#A7A299] mb-1.5 font-bold">
                        Add Bespoke / Custom Colorway Name
                      </label>
                      <div className="flex gap-2.5">
                        <input
                          type="text"
                          placeholder="e.g. Cognac Tan, Terracotta, Slate Blue, Bone"
                          value={productForm.customColorInput}
                          onChange={(e) => setProductForm((p) => ({ ...p, customColorInput: e.target.value }))}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleAddCustomColor();
                            }
                          }}
                          className="flex-1 h-10 px-3.5 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] text-xs outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleAddCustomColor}
                          className="h-10 px-5 bg-[#0B0B0C] dark:bg-[#F3F1EC] text-[#F3F2EE] dark:text-[#0B0B0C] text-xs font-mono uppercase font-bold cursor-pointer"
                        >
                          Add Custom Shade
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* CARD 4: Sizing & Garment Story */}
                  <div className="bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] p-6 space-y-5">
                    <div className="flex items-center justify-between border-b border-[#D8D5CD] dark:border-[#262629] pb-3">
                      <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#0B0B0C] dark:text-[#FFCF00] font-semibold">
                        04. Sizing Matrix &amp; Editorial Story
                      </span>
                      <span className="text-[10px] font-mono text-[#66625B]">Customer Sizing Specs</span>
                    </div>

                    <div>
                      <label className="block text-[10px] font-mono uppercase text-[#66625B] dark:text-[#A7A299] mb-2 font-bold">
                        Available Garment Sizes ({productForm.sizes.length} Selected)
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {SIZES_LIST.map((sz) => {
                          const active = productForm.sizes.includes(sz);
                          return (
                            <button
                              key={sz}
                              type="button"
                              onClick={() =>
                                setProductForm((prev) => ({
                                  ...prev,
                                  sizes: active ? prev.sizes.filter((s) => s !== sz) : [...prev.sizes, sz],
                                }))
                              }
                              className={`w-11 h-11 font-mono text-xs font-bold border rounded-xs cursor-pointer transition-all ${
                                active
                                  ? "bg-[#0B0B0C] dark:bg-[#F3F1EC] text-[#F3F2EE] dark:text-[#0B0B0C] border-[#0B0B0C]"
                                  : "bg-[#F3F2EE] dark:bg-[#0B0B0C] border-[#D8D5CD] dark:border-[#262629] text-[#66625B] hover:border-[#0B0B0C]"
                              }`}
                            >
                              {sz}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-mono uppercase text-[#66625B] dark:text-[#A7A299] mb-1.5 font-bold">
                        Product Overview &amp; Editorial Description
                      </label>
                      <textarea
                        rows={3}
                        value={productForm.description}
                        onChange={(e) => setProductForm((p) => ({ ...p, description: e.target.value }))}
                        placeholder="Crafted from heavyweight organic cotton with relaxed everyday tailoring..."
                        className="w-full p-3.5 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] text-xs text-[#0B0B0C] dark:text-[#F3F1EC] outline-none resize-none leading-relaxed"
                      />
                    </div>
                  </div>
                </div>

                {/* RIGHT 1 COL: Fabric, Logistics, Shipping & Hero Pinning */}
                <div className="space-y-8">
                  {/* CARD 5: Luxury Fabric, Silhouette & Care Specs */}
                  <div className="bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] p-6 space-y-4">
                    <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#0B0B0C] dark:text-[#FFCF00] font-semibold block border-b border-[#D8D5CD] dark:border-[#262629] pb-3">
                      05. Fabric &amp; Garment Care
                    </span>

                    <div>
                      <label className="block text-[10px] font-mono uppercase text-[#66625B] dark:text-[#A7A299] mb-1.5 font-bold">
                        Fabric &amp; Material Breakdown
                      </label>
                      <textarea
                        rows={3}
                        placeholder="e.g. Brushed wool-blend check overshirt with a cropped boxy fit, horn buttons, and dual chest pockets."
                        value={productForm.fabricAndCare}
                        onChange={(e) => setProductForm((p) => ({ ...p, fabricAndCare: e.target.value }))}
                        className="w-full p-3 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] outline-none text-xs text-[#0B0B0C] dark:text-[#F3F1EC]"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-mono uppercase text-[#66625B] dark:text-[#A7A299] mb-1.5 font-bold">
                        Fit &amp; Washing Instructions
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Relaxed, structured fit. Machine wash cold inside out."
                        value={productForm.fitDetails}
                        onChange={(e) => setProductForm((p) => ({ ...p, fitDetails: e.target.value }))}
                        className="w-full h-10 px-3 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] outline-none text-xs text-[#0B0B0C] dark:text-[#F3F1EC]"
                      />
                    </div>
                  </div>

                  {/* CARD 6: Delivery, Packaging & Return Policy */}
                  <div className="bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] p-6 space-y-4">
                    <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#0B0B0C] dark:text-[#FFCF00] font-semibold block border-b border-[#D8D5CD] dark:border-[#262629] pb-3">
                      06. Delivery, Packaging &amp; Returns
                    </span>

                    <div>
                      <label className="block text-[10px] font-mono uppercase text-[#66625B] dark:text-[#A7A299] mb-1.5 font-bold">
                        Delivery Timeline
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. 2–4 Business Days"
                        value={productForm.deliveryTimeline}
                        onChange={(e) => setProductForm((p) => ({ ...p, deliveryTimeline: e.target.value }))}
                        className="w-full h-10 px-3 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] outline-none text-xs text-[#0B0B0C] dark:text-[#F3F1EC]"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-mono uppercase text-[#66625B] dark:text-[#A7A299] mb-1.5 font-bold">
                        Packaging Spec
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Cotton Garment Box"
                        value={productForm.packagingType}
                        onChange={(e) => setProductForm((p) => ({ ...p, packagingType: e.target.value }))}
                        className="w-full h-10 px-3 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] outline-none text-xs text-[#0B0B0C] dark:text-[#F3F1EC]"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-mono uppercase text-[#66625B] dark:text-[#A7A299] mb-1.5 font-bold">
                        Return Policy
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. 14-Day Free Exchanges"
                        value={productForm.returnPolicy}
                        onChange={(e) => setProductForm((p) => ({ ...p, returnPolicy: e.target.value }))}
                        className="w-full h-10 px-3 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] outline-none text-xs text-[#0B0B0C] dark:text-[#F3F1EC]"
                      />
                    </div>

                    <div className="pt-3 border-t border-[#D8D5CD] dark:border-[#262629] space-y-3">
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={productForm.isFreeShipping}
                          onChange={(e) => setProductForm((p) => ({ ...p, isFreeShipping: e.target.checked }))}
                          className="w-4 h-4 accent-[#0B0B0C] dark:accent-[#F3F1EC]"
                        />
                        <span className="text-xs font-semibold text-[#0B0B0C] dark:text-[#F3F1EC]">
                          Qualifies for Free Nationwide Shipping
                        </span>
                      </label>

                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono uppercase text-[#66625B]">
                          Custom Shipping Fee (₦):
                        </span>
                        <input
                          type="number"
                          placeholder="Standard"
                          disabled={productForm.isFreeShipping}
                          value={productForm.shippingFee}
                          onChange={(e) => setProductForm((p) => ({ ...p, shippingFee: e.target.value }))}
                          className="w-28 h-8 px-2 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] font-mono text-xs outline-none disabled:opacity-40"
                        />
                      </div>
                    </div>
                  </div>

                  {/* CARD 7: Hero Lookbook Pinning */}
                  <div className="bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] p-6 space-y-4">
                    <div className="flex items-center justify-between border-b border-[#D8D5CD] dark:border-[#262629] pb-3">
                      <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#0B0B0C] dark:text-[#FFCF00] font-semibold">
                        07. Storefront Hero Pinning
                      </span>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={productForm.isPinnedHero}
                          onChange={(e) => setProductForm((p) => ({ ...p, isPinnedHero: e.target.checked }))}
                          className="w-4 h-4 accent-[#0B0B0C]"
                        />
                        <span className="text-xs font-bold text-[#0B0B0C] dark:text-[#FFCF00]">
                          Pin to Hero
                        </span>
                      </label>
                    </div>

                    {productForm.isPinnedHero && (
                      <div className="space-y-3 pt-1">
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[10px] font-mono uppercase text-[#66625B] mb-1 font-bold">
                              Look Label
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. Look 01"
                              value={productForm.heroLookNumber}
                              onChange={(e) => setProductForm((p) => ({ ...p, heroLookNumber: e.target.value }))}
                              className="w-full h-9 px-3 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] outline-none text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-mono uppercase text-[#66625B] mb-1 font-bold">
                              Slide Order
                            </label>
                            <input
                              type="number"
                              min="1"
                              max="20"
                              value={productForm.heroOrder}
                              onChange={(e) => setProductForm((p) => ({ ...p, heroOrder: e.target.value }))}
                              className="w-full h-9 px-3 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] font-mono outline-none text-xs"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] font-mono uppercase text-[#66625B] mb-1 font-bold">
                            Hero Headline (Optional)
                          </label>
                          <input
                            type="text"
                            placeholder="Defaults to garment name"
                            value={productForm.heroHeadline}
                            onChange={(e) => setProductForm((p) => ({ ...p, heroHeadline: e.target.value }))}
                            className="w-full h-9 px-3 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] outline-none text-xs"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-mono uppercase text-[#66625B] mb-1 font-bold">
                            Hero Banner Image (URL or Upload)
                          </label>
                          <input
                            ref={heroFileInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleHeroImageFile}
                            className="hidden"
                          />
                          <div className="flex gap-2">
                            <input
                              type="text"
                              placeholder="Leave blank to use primary photo"
                              value={productForm.heroImage}
                              onChange={(e) => setProductForm((p) => ({ ...p, heroImage: e.target.value }))}
                              className="flex-1 h-9 px-3 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] font-mono text-xs outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => heroFileInputRef.current?.click()}
                              className="h-9 px-3 border border-[#D8D5CD] dark:border-[#262629] text-[10px] font-mono uppercase font-bold cursor-pointer"
                            >
                              Upload
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Bottom Persistent Bar */}
              <div className="border-t border-[#D8D5CD] dark:border-[#262629] pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setIsProductModalOpen(false);
                    setEditingProduct(null);
                  }}
                  className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.14em] text-[#66625B] dark:text-[#A7A299] hover:text-[#0B0B0C] dark:hover:text-[#F3F1EC] transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Return to Catalog &amp; Stock</span>
                </button>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setIsProductModalOpen(false);
                      setEditingProduct(null);
                    }}
                    className="h-11 px-5 border border-[#D8D5CD] dark:border-[#262629] bg-white dark:bg-[#141416] text-xs font-bold uppercase tracking-[0.12em] text-[#66625B] dark:text-[#A7A299] hover:text-[#0B0B0C] dark:hover:text-[#F3F1EC] transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="h-11 px-7 bg-[#0B0B0C] dark:bg-[#F3F1EC] text-[#F3F2EE] dark:text-[#0B0B0C] text-xs font-bold uppercase tracking-[0.14em] inline-flex items-center gap-2 hover:opacity-95 shadow-sm transition-opacity cursor-pointer"
                  >
                    <Check className="w-4 h-4 text-[#0B0B0C] dark:text-[#0B0B0C]" />
                    <span>{editingProduct ? "Save & Update Piece" : "Publish Garment Piece"}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        ) : (
          <>
        {/* MODULE 1: OVERVIEW */}
        {activeTab === "overview" && (
          <div className="space-y-8">
            <div className="border-b border-[#D8D5CD] dark:border-[#262629] pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#0B0B0C] dark:text-[#FFCF00] block mb-1">
                  BTNX STORE · Operations &amp; Analytics
                </span>
                <h1 className="font-display text-3xl sm:text-4xl font-medium">
                  Atelier Executive Overview
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("products");
                    openAddProductModal();
                  }}
                  className="h-9 px-4 bg-[#0B0B0C] dark:bg-[#F3F1EC] text-[#F3F2EE] dark:text-[#0B0B0C] text-[11px] font-medium uppercase tracking-[0.14em] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Garment</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("support")}
                  className="h-9 px-4 border border-[#D8D5CD] dark:border-[#262629] bg-white dark:bg-[#141416] text-[11px] font-medium uppercase tracking-[0.14em] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Headphones className="w-3.5 h-3.5 text-[#0B0B0C]" />
                  <span>Live Support ({tickets.length})</span>
                </button>
              </div>
            </div>

            {/* 4-Column KPI Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <div className="p-5 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] space-y-2">
                <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#66625B] dark:text-[#A7A299]">
                  Total Store Revenue
                </span>
                <p className="font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-[#0B0B0C] dark:text-[#F3F1EC]">
                  {formatNaira(totalRevenue)}
                </p>
                <p className="text-xs text-[#66625B] dark:text-[#A7A299]">
                  Across {allOrders.length} recorded orders
                </p>
              </div>

              <div className="p-5 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] space-y-2">
                <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#66625B] dark:text-[#A7A299]">
                  Dispatch Queue
                </span>
                <p className="font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-[#0B0B0C] dark:text-[#F3F1EC]">
                  {allOrders.length} Orders
                </p>
                <p className="text-xs text-[#0B0B0C] dark:text-[#FFCF00]">
                  {pendingDispatchCount} awaiting BTNX hub dispatch
                </p>
              </div>

              <div className="p-5 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] space-y-2">
                <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#66625B] dark:text-[#A7A299]">
                  Catalog Inventory
                </span>
                <p className="font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-[#0B0B0C] dark:text-[#F3F1EC]">
                  {allProducts.length} Pieces
                </p>
                <p className="text-xs text-[#66625B] dark:text-[#A7A299]">
                  {lowStockCount} low-stock items (&le;10 units)
                </p>
              </div>

              <div className="p-5 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] space-y-2">
                <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#66625B] dark:text-[#A7A299]">
                  Client Care Desk
                </span>
                <p className="font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-[#0B0B0C] dark:text-[#F3F1EC]">
                  {tickets.length} Threads
                </p>
                <p className="text-xs text-[#0B0B0C] dark:text-[#FFCF00]">
                  {humanQueueCount} active Human Care conversations
                </p>
              </div>
            </div>

            {/* Recent Orders & Active Support Split */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629]">
                <div className="px-5 py-4 border-b border-[#D8D5CD] dark:border-[#262629] flex items-center justify-between">
                  <h2 className="font-display text-xl font-medium">
                    Recent Store Orders
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab("orders")}
                    className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#0B0B0C] dark:text-[#FFCF00] hover:underline cursor-pointer"
                  >
                    Manage All Orders →
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs whitespace-nowrap">
                    <thead className="bg-[#F3F2EE] dark:bg-[#0B0B0C] border-b border-[#D8D5CD] dark:border-[#262629] text-[10px] font-mono uppercase tracking-[0.14em] text-[#66625B] dark:text-[#A7A299]">
                      <tr>
                        <th className="px-5 py-3.5">Order ID</th>
                        <th className="px-5 py-3.5">Client</th>
                        <th className="px-5 py-3.5">Total (₦)</th>
                        <th className="px-5 py-3.5">Dispatch Status</th>
                        <th className="px-5 py-3.5 text-right">Invoice</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D8D5CD] dark:divide-[#262629]">
                      {allOrders.slice(0, 6).map((ord) => (
                        <tr key={ord.id} className="hover:bg-[#F3F2EE]/60 dark:hover:bg-[#1A1A1D]/50">
                          <td className="px-5 py-3.5 font-mono font-semibold">
                            #{ord.id}
                          </td>
                          <td className="px-5 py-3.5 text-[#66625B] dark:text-[#A7A299] max-w-[200px] truncate">
                            <span className="block font-medium text-[#0B0B0C] dark:text-[#F3F1EC] truncate">
                              {ord.customerName || ord.customerEmail || ord.userId || "Walk-in / Guest"}
                            </span>
                            {ord.customerPhone && (
                              <span className="block font-mono text-[10px] text-[#66625B] dark:text-[#A7A299]">
                                {ord.customerPhone}
                              </span>
                            )}
                          </td>
                          <td className="px-5 py-3.5 font-mono font-medium tabular-nums">
                            {formatNaira(ord.total)}
                          </td>
                          <td className="px-5 py-3.5">
                            <CustomDropdown
                              value={ord.status || "Confirmed"}
                              onChange={(val) => handleOrderStatusUpdate(ord.id, val)}
                              options={ORDER_STATUSES}
                              buttonClassName="h-8 text-[11px] font-mono px-2"
                              menuClassName="w-40"
                            />
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <button
                              type="button"
                              onClick={() => setInspectedOrder(ord)}
                              className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#0B0B0C] dark:text-[#F3F1EC] hover:text-[#0B0B0C] cursor-pointer"
                            >
                              Inspect
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="lg:col-span-4 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] flex flex-col justify-between">
                <div>
                  <div className="px-5 py-4 border-b border-[#D8D5CD] dark:border-[#262629] flex items-center justify-between">
                    <h2 className="font-display text-xl font-medium">
                      Live Customer Care Queue
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab("support")}
                      className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#0B0B0C] dark:text-[#FFCF00] hover:underline cursor-pointer"
                    >
                      Open Desk →
                    </button>
                  </div>

                  <div className="divide-y divide-[#D8D5CD] dark:divide-[#262629]">
                    {tickets.slice(0, 4).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setSelectedTicketId(t.id);
                          setActiveTab("support");
                        }}
                        className="w-full p-4 text-left hover:bg-[#F3F2EE] dark:hover:bg-[#1A1A1D] transition-colors cursor-pointer space-y-1"
                      >
                        <div className="flex items-center justify-between text-[10px] font-mono text-[#66625B] dark:text-[#A7A299]">
                          <span className="font-semibold text-[#0B0B0C] dark:text-[#F3F1EC]">
                            #{t.id} · {t.userName}
                          </span>
                          <span
                            className={
                              t.mode === "human"
                                ? "text-[#0B0B0C] dark:text-[#FFCF00]"
                                : ""
                            }
                          >
                            {t.mode === "human" ? "Human Care" : "Bot Mode"}
                          </span>
                        </div>
                        <p className="text-xs font-medium truncate">{t.subject}</p>
                        <p className="text-[11px] text-[#66625B] dark:text-[#A7A299] truncate">
                          {t.messages[t.messages.length - 1]?.text}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-4 border-t border-[#D8D5CD] dark:border-[#262629] bg-[#F3F2EE] dark:bg-[#0B0B0C]">
                  <button
                    type="button"
                    onClick={() => setActiveTab("support")}
                    className="w-full h-9 bg-[#0B0B0C] dark:bg-[#F3F1EC] text-[#F3F2EE] dark:text-[#0B0B0C] text-[11px] font-medium uppercase tracking-[0.14em] cursor-pointer"
                  >
                    Launch Support Console
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MODULE 2: CUSTOMER SERVICE DESK (LIVE HUMAN AGENT CONSOLE) */}
        {activeTab === "support" && (
          <div className="space-y-6">
            <div className="border-b border-[#D8D5CD] dark:border-[#262629] pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#0B0B0C] dark:text-[#FFCF00] block mb-1">
                  Live Support
                </span>
                <h1 className="font-display text-3xl sm:text-4xl font-medium">
                  Support Chats
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-[#66625B] dark:text-[#A7A299]">
                  Replying as:
                </span>
                <input
                  type="text"
                  value={agentName}
                  onChange={(e) => setAgentName(e.target.value)}
                  className="h-9 px-3 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] text-xs font-mono text-[#0B0B0C] dark:text-[#F3F1EC] outline-none"
                />
              </div>
            </div>

            {/* Live CSAT & Quality Metrics Banner */}
            {(() => {
              const ratedList = tickets.filter((t) => t.rating != null);
              const avgScore = ratedList.length > 0
                ? (ratedList.reduce((acc, t) => acc + (t.rating || 5), 0) / ratedList.length).toFixed(1)
                : "5.0";
              const positiveReviews = ratedList.filter((t) => (t.rating || 5) >= 4).length;
              const positivePct = ratedList.length > 0
                ? Math.round((positiveReviews / ratedList.length) * 100)
                : 100;

              return (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-4 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] space-y-1">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#66625B] dark:text-[#A7A299]">
                      Average CSAT Rating
                    </span>
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-0.5 text-[#0B0B0C] dark:text-[#FFCF00]">
                        <Star className="w-4 h-4 fill-current" />
                      </div>
                      <span className="font-mono text-xl font-bold">{avgScore} / 5.0</span>
                    </div>
                  </div>

                  <div className="p-4 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] space-y-1">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#66625B] dark:text-[#A7A299]">
                      Client Satisfaction Rate
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xl font-bold text-[#1D7A46] dark:text-[#67E28E]">{positivePct}%</span>
                      <span className="text-xs text-[#66625B] dark:text-[#A7A299]">Positive Ratings</span>
                    </div>
                  </div>

                  <div className="p-4 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] space-y-1">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#66625B] dark:text-[#A7A299]">
                      Reviews Logged
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xl font-bold">{ratedList.length}</span>
                      <span className="text-xs text-[#66625B] dark:text-[#A7A299]">Total Client Reviews</span>
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start lg:h-[760px] xl:h-[800px]">
              {/* Left Thread Inbox (4 cols) */}
              <div
                className={`${
                  mobileSupportView === "list" ? "block" : "hidden lg:flex"
                } lg:col-span-4 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] overflow-hidden flex flex-col h-full`}
              >
                <div className="grid grid-cols-4 border-b border-[#D8D5CD] dark:border-[#262629] bg-[#F3F2EE] dark:bg-[#0B0B0C] shrink-0">
                  {(
                    [
                      { id: "all", label: "All" },
                      { id: "human", label: "Human" },
                      { id: "bot", label: "Bot" },
                      { id: "resolved", label: "Resolved" },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setTicketFilter(f.id)}
                      className={`py-3 text-[10px] font-medium uppercase tracking-[0.12em] border-b-2 cursor-pointer ${
                        ticketFilter === f.id
                          ? "border-[#0B0B0C] dark:border-[#F3F1EC] text-[#0B0B0C] dark:text-[#F3F1EC] bg-white dark:bg-[#141416]"
                          : "border-transparent text-[#66625B] dark:text-[#A7A299]"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="divide-y divide-[#D8D5CD] dark:divide-[#262629] flex-1 overflow-y-auto">
                  {filteredTickets.length === 0 ? (
                    <div className="p-8 text-center text-xs text-[#66625B] dark:text-[#A7A299]">
                      No support threads in this filter.
                    </div>
                  ) : (
                    filteredTickets.map((t) => {
                      const active = selectedTicket?.id === t.id;
                      const lastMsg = t.messages[t.messages.length - 1];
                      return (
                        <div
                          key={t.id}
                          onClick={() => {
                            setSelectedTicketId(t.id);
                            setMobileSupportView("chat");
                          }}
                          className={`p-4 cursor-pointer transition-colors space-y-1.5 ${
                            active
                              ? "bg-[#F3F2EE] dark:bg-[#1A1A1D]"
                              : "bg-white dark:bg-[#141416] hover:bg-[#F3F2EE]/60 dark:hover:bg-[#1A1A1D]/50"
                          }`}
                        >
                          <div className="flex items-center justify-between text-[10px] font-mono text-[#66625B] dark:text-[#A7A299]">
                            <span className="font-semibold text-[#0B0B0C] dark:text-[#F3F1EC]">
                              #{t.id}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {t.rating && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-[#FAF3EA] dark:bg-[#2C2318] text-[#0B0B0C] dark:text-[#FFCF00] rounded-xs font-semibold">
                                  <Star className="w-2.5 h-2.5 fill-current" />
                                  <span>{t.rating}.0</span>
                                </span>
                              )}
                              <span
                                className={
                                  t.mode === "human"
                                    ? "text-[#0B0B0C] dark:text-[#FFCF00] font-semibold"
                                    : ""
                                }
                              >
                                {t.status === "resolved"
                                  ? "Resolved"
                                  : t.mode === "human"
                                  ? "Support Team"
                                  : "Auto Reply"}
                              </span>
                            </div>
                          </div>

                          <p className="text-xs font-semibold text-[#0B0B0C] dark:text-[#F3F1EC] truncate">
                            {t.userName} ({t.userEmail})
                          </p>
                          <p className="text-xs text-[#0B0B0C] dark:text-[#F3F1EC] truncate">
                            {t.subject}
                          </p>
                          {lastMsg && (
                            <p className="text-[11px] text-[#66625B] dark:text-[#A7A299] line-clamp-1">
                              {lastMsg.text}
                            </p>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Right Live Chat Console (8 cols) */}
              <div
                className={`${
                  mobileSupportView === "chat" ? "flex" : "hidden lg:flex"
                } lg:col-span-8 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] flex-col h-full overflow-hidden`}
              >
                {selectedTicket ? (
                  <>
                    {/* Ticket Header */}
                    <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[#D8D5CD] dark:border-[#262629] bg-[#F3F2EE] dark:bg-[#0B0B0C] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => setMobileSupportView("list")}
                          className="lg:hidden h-8 px-2.5 border border-[#D8D5CD] dark:border-[#262629] text-[10px] font-mono uppercase inline-flex items-center gap-1 text-[#0B0B0C] dark:text-[#F3F1EC] shrink-0"
                          title="Back to Tickets"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          <span>Threads</span>
                        </button>
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-1.5 text-[10px] font-mono text-[#66625B] dark:text-[#A7A299] truncate">
                            <span className="font-semibold text-[#0B0B0C] dark:text-[#F3F1EC] whitespace-nowrap">
                              #{selectedTicket.id}
                            </span>
                            <span className="text-[#8C877D] select-none shrink-0">·</span>
                            <span className="truncate whitespace-nowrap">{selectedTicket.userName}</span>
                          </div>
                          <h2 className="font-display text-lg sm:text-xl font-medium truncate">
                            {selectedTicket.subject}
                          </h2>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {selectedTicket.mode === "bot" && (
                          <button
                            type="button"
                            onClick={() => handleAdminTakeOverTicket(selectedTicket)}
                            className="h-8 sm:h-9 px-3 sm:px-4 bg-[#0B0B0C] dark:bg-[#FFCF00] text-white dark:text-[#0B0B0C] text-[10px] sm:text-[11px] font-medium uppercase tracking-[0.14em] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Join as Human</span>
                          </button>
                        )}

                        {selectedTicket.status !== "resolved" && (
                          <button
                            type="button"
                            onClick={async () => {
                              const nowIso = new Date().toISOString();
                              await persistTicket({
                                ...selectedTicket,
                                status: "resolved",
                                updatedAt: nowIso,
                                messages: [
                                  ...selectedTicket.messages,
                                  {
                                    id: `msg-${Date.now()}-res`,
                                    sender: "system",
                                    senderName: "System",
                                    text: `Ticket resolved by ${agentName}.`,
                                    createdAt: nowIso,
                                  },
                                ],
                              });
                              showToast(`Resolved Ticket #${selectedTicket.id}.`);
                            }}
                            className="h-8 sm:h-9 px-3 border border-[#0B0B0C] dark:border-[#F3F1EC] text-[10px] sm:text-[11px] font-medium uppercase tracking-[0.12em] cursor-pointer whitespace-nowrap"
                          >
                            Mark Resolved
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.confirm(`Delete thread #${selectedTicket.id}?`)) return;
                            await removeTicket(selectedTicket.id);
                            try {
                              await fetch(`/api/admin/support/${encodeURIComponent(selectedTicket.id)}`, { method: "DELETE" });
                            } catch {}
                            showToast(`Deleted Ticket #${selectedTicket.id}.`);
                            setSelectedTicketId("");
                            setMobileSupportView("list");
                          }}
                          className="h-8 sm:h-9 px-2.5 border border-[#D8D5CD] dark:border-[#262629] text-[#66625B] hover:text-[#D93025] dark:hover:text-[#FF6B6B] cursor-pointer"
                          title="Delete Thread"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Client Review Bar if Rated */}
                    {selectedTicket.rating && (
                      <div className="px-5 py-2.5 bg-[#FAF3EA] dark:bg-[#2C2318] border-b border-[#E6D4BE] dark:border-[#4A3925] flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-mono uppercase tracking-wider text-[#0B0B0C] dark:text-[#FFCF00] font-semibold">
                            Client Review:
                          </span>
                          <div className="flex items-center gap-0.5 text-[#0B0B0C] dark:text-[#FFCF00]">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <Star
                                key={star}
                                className={`w-3.5 h-3.5 ${
                                  star <= (selectedTicket.rating || 5)
                                    ? "fill-current"
                                    : "text-[#D1CBC1] dark:text-[#4A3925]"
                                }`}
                              />
                            ))}
                          </div>
                          <span className="font-mono font-medium text-[#0B0B0C] dark:text-[#F3F1EC]">
                            {selectedTicket.rating}.0 / 5
                          </span>
                          {selectedTicket.feedbackComment && (
                            <span className="italic text-[#66625B] dark:text-[#A7A299]">
                              "{selectedTicket.feedbackComment}"
                            </span>
                          )}
                        </div>
                        {selectedTicket.feedbackSubmittedAt && (
                          <span className="text-[10px] font-mono text-[#8C877D]">
                            Submitted on {new Date(selectedTicket.feedbackSubmittedAt).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Message Stream */}
                    <div className="flex-1 p-4 sm:p-5 space-y-4 overflow-y-auto">
                      {selectedTicket.messages.map((msg) => {
                        if (msg.sender === "system") {
                          return (
                            <div
                              key={msg.id}
                              className="py-2 px-4 border-y border-[#D8D5CD] dark:border-[#262629] bg-[#F3F2EE] dark:bg-[#0B0B0C] text-center text-[11px] font-mono text-[#0B0B0C] dark:text-[#FFCF00]"
                            >
                              {msg.text}
                            </div>
                          );
                        }

                        const isAgentOrBot =
                          msg.sender === "agent" || msg.sender === "bot";

                        return (
                          <div
                            key={msg.id}
                            className={`flex flex-col ${
                              isAgentOrBot ? "items-end" : "items-start"
                            } space-y-1.5`}
                          >
                            <div className="flex items-center justify-between w-full max-w-sm text-[10px] font-mono text-[#66625B] dark:text-[#A7A299] px-0.5 gap-2">
                              <div className="flex items-center gap-1.5 min-w-0 truncate">
                                <span className="font-semibold text-[#0B0B0C] dark:text-[#F3F1EC] uppercase whitespace-nowrap">
                                  {msg.senderName}
                                </span>
                                <span className="text-[#8C877D] select-none shrink-0">·</span>
                                <span className="whitespace-nowrap truncate text-[9px]">
                                  {msg.sender === "customer"
                                    ? "Customer"
                                    : msg.sender === "bot"
                                    ? "Auto Reply"
                                    : "Support Team"}
                                </span>
                              </div>
                              <span className="tabular-nums whitespace-nowrap shrink-0 text-[#8C877D] text-[9px]">
                                {new Date(msg.createdAt).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </span>
                            </div>

                            <div
                              className={`max-w-xl w-full sm:w-auto p-4 border space-y-3 ${
                                msg.sender === "agent"
                                  ? "bg-[#0B0B0C] dark:bg-[#F3F1EC] text-[#F3F2EE] dark:text-[#0B0B0C] border-[#0B0B0C] dark:border-[#F3F1EC]"
                                  : msg.sender === "bot"
                                  ? "bg-[#F3F2EE] dark:bg-[#1A1A1D] text-[#0B0B0C] dark:text-[#F3F1EC] border-[#D8D5CD] dark:border-[#262629]"
                                  : "bg-white dark:bg-[#0B0B0C] text-[#0B0B0C] dark:text-[#F3F1EC] border-[#0B0B0C]/60 dark:border-[#FFCF00]/60"
                              }`}
                            >
                              {msg.attachedOrder && (
                                <div className="p-3 border border-current/20 bg-[#F3F2EE]/10 flex items-center justify-between gap-3">
                                  <div>
                                    <span className="text-[10px] font-mono uppercase text-[#0B0B0C] dark:text-[#FFCF00] block">
                                      Order #{msg.attachedOrder.id}
                                    </span>
                                    <p className="text-xs font-medium">
                                      {msg.attachedOrder.firstItemName} ·{" "}
                                      {formatNaira(msg.attachedOrder.total)}
                                    </p>
                                    <p className="font-mono text-[11px] opacity-80">
                                      Status: {msg.attachedOrder.status}
                                    </p>
                                  </div>
                                  <div className="w-36 shrink-0">
                                    <CustomDropdown
                                      value={msg.attachedOrder.status}
                                      onChange={(val) =>
                                        handleOrderStatusUpdate(
                                          msg.attachedOrder!.id,
                                          val
                                        )
                                      }
                                      options={ORDER_STATUSES}
                                      buttonClassName="h-8 px-2 text-[10px] font-mono"
                                    />
                                  </div>
                                </div>
                              )}

                              {msg.attachedProduct && (
                                <div className="p-3 border border-current/20 flex items-center gap-3">
                                  <div className="w-10 h-12 bg-[#EFEBE3] overflow-hidden shrink-0">
                                    <GalleryImage
                                      src={msg.attachedProduct.image}
                                      alt={msg.attachedProduct.name}
                                      className="w-full h-full object-cover"
                                    />
                                  </div>
                                  <div>
                                    <p className="text-xs font-medium">
                                      {msg.attachedProduct.name}
                                    </p>
                                    <p className="font-mono text-[11px] opacity-80">
                                      {msg.attachedProduct.category} ·{" "}
                                      {formatNaira(msg.attachedProduct.price)}
                                    </p>
                                  </div>
                                </div>
                              )}

                              {msg.attachedAction && (
                                <div className="p-3 border border-current/25 space-y-2">
                                  <div className="flex items-center justify-between gap-3">
                                    <span className="text-[10px] font-mono uppercase text-[#0B0B0C] dark:text-[#FFCF00] font-semibold">
                                      {msg.attachedAction.title}
                                    </span>
                                    {msg.attachedAction.status !== "approved" ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleApproveCustomerAction(
                                            selectedTicket,
                                            msg.id
                                          )
                                        }
                                        className="px-2.5 py-1 bg-[#0B0B0C] text-white text-[10px] font-mono uppercase cursor-pointer"
                                      >
                                        Approve Request
                                      </button>
                                    ) : (
                                      <span className="text-[10px] font-mono uppercase text-[#0B0B0C]">
                                        ✓ Approved
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-xs space-y-1">
                                    {Object.entries(
                                      msg.attachedAction.details
                                    ).map(([k, v]) => (
                                      <p key={k}>
                                        <span className="opacity-70 capitalize">
                                          {k}:{" "}
                                        </span>
                                        <span className="font-mono">{v}</span>
                                      </p>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {msg.images && msg.images.length > 0 && (
                                <div className="grid grid-cols-2 gap-2 max-w-sm">
                                  {msg.images.map((imgUrl, i) => (
                                    <button
                                      key={i}
                                      type="button"
                                      onClick={() => setLightboxImage(imgUrl)}
                                      className="aspect-[4/3] overflow-hidden border border-current/20 cursor-pointer"
                                    >
                                      <img
                                        src={imgUrl}
                                        alt="Support attachment"
                                        className="w-full h-full object-cover"
                                      />
                                    </button>
                                  ))}
                                </div>
                              )}

                              <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap">
                                {msg.text}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Canned Specialist Quick Replies */}
                    <div className="px-4 py-2.5 border-t border-[#D8D5CD] dark:border-[#262629] bg-[#F3F2EE] dark:bg-[#0B0B0C] flex items-center gap-2 overflow-x-auto no-scrollbar">
                      <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#66625B] shrink-0">
                        Quick Replies:
                      </span>
                      {CANNED_AGENT_REPLIES.map((cr) => (
                        <button
                          key={cr.label}
                          type="button"
                          onClick={() => handleAdminSendReply(cr.text)}
                          className="px-2.5 py-1 border border-[#D8D5CD] dark:border-[#262629] bg-white dark:bg-[#141416] hover:border-[#0B0B0C] dark:hover:border-[#F3F1EC] text-[11px] whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {cr.label}
                        </button>
                      ))}
                    </div>

                    {/* Admin Attachment Drawers */}
                    {agentAttachmentDrawer === "order" && (
                      <div className="p-3.5 border-t border-[#D8D5CD] dark:border-[#262629] bg-[#F3F2EE] dark:bg-[#0B0B0C] flex flex-wrap gap-2">
                        {allOrders.slice(0, 6).map((o) => (
                          <button
                            key={o.id}
                            type="button"
                            onClick={() => {
                              setAgentStagedOrder(orderToSupportAttachment(o));
                              setAgentAttachmentDrawer("none");
                            }}
                            className="px-3 py-1.5 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] text-xs font-mono cursor-pointer"
                          >
                            #{o.id} ({o.status} · {formatNaira(o.total)})
                          </button>
                        ))}
                      </div>
                    )}

                    {agentAttachmentDrawer === "product" && (
                      <div className="p-3.5 border-t border-[#D8D5CD] dark:border-[#262629] bg-[#F3F2EE] dark:bg-[#0B0B0C] flex flex-wrap gap-2">
                        {allProducts.slice(0, 6).map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setAgentStagedProduct(productToSupportAttachment(p));
                              setAgentAttachmentDrawer("none");
                            }}
                            className="px-3 py-1.5 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] text-xs cursor-pointer"
                          >
                            {p.name} ({formatNaira(p.price)})
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Staged Admin Attachments */}
                    {(agentStagedOrder ||
                      agentStagedProduct ||
                      agentStagedImages.length > 0) && (
                      <div className="px-4 py-2 border-t border-[#D8D5CD] dark:border-[#262629] bg-[#F3F2EE] dark:bg-[#0B0B0C] flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono text-[10px] uppercase text-[#0B0B0C]">
                          Attached:
                        </span>
                        {agentStagedOrder && (
                          <span className="px-2 py-0.5 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] font-mono">
                            Order #{agentStagedOrder.id}
                          </span>
                        )}
                        {agentStagedProduct && (
                          <span className="px-2 py-0.5 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629]">
                            {agentStagedProduct.name}
                          </span>
                        )}
                        {agentStagedImages.length > 0 && (
                          <span className="px-2 py-0.5 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629]">
                            {agentStagedImages.length} Photo(s)
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setAgentStagedOrder(undefined);
                            setAgentStagedProduct(undefined);
                            setAgentStagedImages([]);
                          }}
                          className="text-[11px] underline cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    )}

                    {/* Admin Reply Composer */}
                    <div className="p-4 border-t border-[#D8D5CD] dark:border-[#262629] space-y-2.5">
                      <input
                        ref={agentFileInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={handleAgentImageUpload}
                        className="hidden"
                      />
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setAgentAttachmentDrawer(
                              agentAttachmentDrawer === "order" ? "none" : "order"
                            )
                          }
                          className="h-8 px-3 border border-[#D8D5CD] dark:border-[#262629] text-[10px] font-medium uppercase tracking-[0.12em] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Package className="w-3.5 h-3.5" />
                          <span>Send Order Card</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setAgentAttachmentDrawer(
                              agentAttachmentDrawer === "product"
                                ? "none"
                                : "product"
                            )
                          }
                          className="h-8 px-3 border border-[#D8D5CD] dark:border-[#262629] text-[10px] font-medium uppercase tracking-[0.12em] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <ShoppingBag className="w-3.5 h-3.5" />
                          <span>Send Garment</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => agentFileInputRef.current?.click()}
                          className="h-8 px-3 border border-[#D8D5CD] dark:border-[#262629] text-[10px] font-medium uppercase tracking-[0.12em] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>Attach Image(s)</span>
                        </button>
                      </div>

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleAdminSendReply();
                        }}
                        className="flex gap-2"
                      >
                        <input
                          type="text"
                          value={agentReplyText}
                          onChange={(e) => setAgentReplyText(e.target.value)}
                          placeholder={`Reply to ${selectedTicket.userName} as Human Customer Care...`}
                          className="flex-1 h-10 px-3.5 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] text-xs sm:text-sm outline-none"
                        />
                        <button
                          type="submit"
                          className="h-10 px-5 bg-[#0B0B0C] dark:bg-[#F3F1EC] text-[#F3F2EE] dark:text-[#0B0B0C] text-[11px] font-medium uppercase tracking-[0.14em] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Send Reply</span>
                        </button>
                      </form>
                    </div>
                  </>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-xs text-[#66625B] dark:text-[#A7A299] space-y-2">
                    <Headphones className="w-8 h-8 text-[#0B0B0C] dark:text-[#FFCF00]" />
                    <p className="font-semibold text-sm text-[#0B0B0C] dark:text-[#F3F1EC]">
                      Select a conversation thread
                    </p>
                    <p className="max-w-xs text-[11px]">
                      Choose any client care ticket from the inbox on the left to start live resolution.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* MODULE 3: ORDERS & DISPATCH */}
        {activeTab === "orders" && (
          <div className="space-y-6">
            <div className="border-b border-[#D8D5CD] dark:border-[#262629] pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#0B0B0C] dark:text-[#FFCF00] block mb-1">
                  BTNX Hub &amp; Nationwide Logistics
                </span>
                <h1 className="font-display text-3xl sm:text-4xl font-medium">
                  Orders &amp; Dispatch Manifest
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#66625B] absolute left-3 top-3" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search Order ID or Client..."
                    className="h-9 pl-8 pr-3 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] text-xs outline-none"
                  />
                </div>
                <div className="w-44">
                  <CustomSelect
                    size="sm"
                    value={orderStatusFilter}
                    onChange={setOrderStatusFilter}
                    options={[
                      { value: "All", label: "All Statuses" },
                      ...ORDER_STATUSES.map((st) => ({ value: st, label: st })),
                    ]}
                    ariaLabel="Filter orders by status"
                  />
                </div>
              </div>
            </div>

            {/* Mobile Order Cards (Responsive Phone UX) */}
            <div className="lg:hidden space-y-3">
              {filteredOrdersList.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#66625B] dark:text-[#A7A299] bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629]">
                  No orders match this filter.
                </div>
              ) : (
                filteredOrdersList.map((ord) => {
                  const count =
                    ord.items?.reduce((s, i) => s + (i.quantity || 1), 0) || 1;
                  return (
                    <div
                      key={ord.id}
                      className="p-4 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] space-y-3"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-bold text-sm text-[#0B0B0C] dark:text-[#F3F1EC]">
                          #{ord.id}
                        </span>
                        <span className="font-mono text-[11px] text-[#66625B] dark:text-[#A7A299]">
                          {ord.date || "Recent"}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-xs">
                        <div className="min-w-0 max-w-[200px]">
                          <span className="font-medium text-[#0B0B0C] dark:text-[#F3F1EC] truncate block">
                            {ord.customerName || ord.customerEmail || ord.userId || "Guest Checkout"}
                          </span>
                          {ord.customerPhone && (
                            <span className="font-mono text-[10px] text-[#66625B] dark:text-[#A7A299] truncate block">
                              {ord.customerPhone}
                            </span>
                          )}
                        </div>
                        <div className="text-right">
                          <span className="font-mono font-bold text-[#0B0B0C] dark:text-[#F3F1EC] block tabular-nums">
                            {formatNaira(ord.total)}
                          </span>
                          <span className="font-mono text-[10px] text-[#66625B] dark:text-[#A7A299]">
                            {count} {count === 1 ? "piece" : "pieces"}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#D8D5CD] dark:border-[#262629]">
                        <div className="flex-1 min-w-0">
                          <CustomSelect
                            size="sm"
                            value={ord.status || "Confirmed"}
                            onChange={(val) => handleOrderStatusUpdate(ord.id, val)}
                            options={ORDER_STATUSES.map((st) => ({ value: st, label: st }))}
                            ariaLabel={`Update status for order ${ord.id}`}
                          />
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setInspectedOrder(ord)}
                            className="h-8 px-2.5 border border-[#D8D5CD] dark:border-[#262629] text-[10px] font-mono uppercase text-[#0B0B0C] dark:text-[#F3F1EC] cursor-pointer"
                          >
                            Invoice
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              downloadOrderInvoice(ord, {
                                email: ord.userId || "client@btnx.store",
                              });
                              showToast(`Downloaded Invoice-${ord.id}.html`);
                            }}
                            className="h-8 w-8 inline-flex items-center justify-center border border-[#D8D5CD] dark:border-[#262629] text-[#66625B] hover:text-[#0B0B0C] cursor-pointer"
                            title="Download HTML Invoice"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteOrder(ord.id)}
                            className="h-8 w-8 inline-flex items-center justify-center border border-[#D8D5CD] dark:border-[#262629] text-[#66625B] hover:text-[#D93025] hover:border-[#D93025] cursor-pointer"
                            title="Delete Order"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Desktop Table */}
            <div className="hidden lg:block bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] overflow-x-auto">
              <table className="w-full text-left text-xs whitespace-nowrap">
                <thead className="bg-[#F3F2EE] dark:bg-[#0B0B0C] border-b border-[#D8D5CD] dark:border-[#262629] text-[10px] font-mono uppercase tracking-[0.14em] text-[#66625B] dark:text-[#A7A299]">
                  <tr>
                    <th className="px-5 py-3.5">Order ID</th>
                    <th className="px-5 py-3.5">Date</th>
                    <th className="px-5 py-3.5">Client</th>
                    <th className="px-5 py-3.5">Pieces</th>
                    <th className="px-5 py-3.5">Amount (₦)</th>
                    <th className="px-5 py-3.5">Dispatch Stage</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D8D5CD] dark:divide-[#262629]">
                  {filteredOrdersList.map((ord) => {
                    const count =
                      ord.items?.reduce((s, i) => s + (i.quantity || 1), 0) || 1;
                    return (
                      <tr
                        key={ord.id}
                        className="hover:bg-[#F3F2EE]/60 dark:hover:bg-[#1A1A1D]/50"
                      >
                        <td className="px-5 py-4 font-mono font-semibold">
                          #{ord.id}
                        </td>
                        <td className="px-5 py-4 font-mono text-[#66625B] dark:text-[#A7A299]">
                          {ord.date || "Recent"}
                        </td>
                        <td className="px-5 py-4 max-w-[220px] truncate">
                          <span className="block font-medium text-[#0B0B0C] dark:text-[#F3F1EC] truncate">
                            {ord.customerName || ord.customerEmail || ord.userId || "Guest Checkout"}
                          </span>
                          {ord.customerPhone && (
                            <span className="block font-mono text-[10px] text-[#66625B] dark:text-[#A7A299]">
                              {ord.customerPhone}
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-4 font-mono">
                          {count} {count === 1 ? "piece" : "pieces"}
                        </td>
                        <td className="px-5 py-4 font-mono font-semibold tabular-nums">
                          {formatNaira(ord.total)}
                        </td>
                        <td className="px-5 py-4 min-w-[170px]">
                          <CustomSelect
                            size="sm"
                            value={ord.status || "Confirmed"}
                            onChange={(val) => handleOrderStatusUpdate(ord.id, val)}
                            options={ORDER_STATUSES.map((st) => ({ value: st, label: st }))}
                            ariaLabel={`Update status for order ${ord.id}`}
                          />
                        </td>
                        <td className="px-5 py-4 text-right space-x-2">
                          <button
                            type="button"
                            onClick={() => setInspectedOrder(ord)}
                            className="px-3 py-1.5 border border-[#D8D5CD] dark:border-[#262629] text-[10px] font-mono uppercase hover:border-[#0B0B0C] dark:hover:border-[#F3F1EC] cursor-pointer"
                          >
                            Invoice
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              downloadOrderInvoice(ord, {
                                email: ord.userId || "client@btnx.store",
                              });
                              showToast(`Downloaded Invoice-${ord.id}.html`);
                            }}
                            className="px-2.5 py-1.5 border border-[#D8D5CD] dark:border-[#262629] text-[10px] font-mono uppercase hover:border-[#0B0B0C] cursor-pointer"
                            title="Download HTML Invoice"
                          >
                            <Download className="w-3.5 h-3.5 inline" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteOrder(ord.id)}
                            className="p-1.5 border border-[#D8D5CD] dark:border-[#262629] text-[#66625B] hover:text-[#D93025] hover:border-[#D93025] cursor-pointer"
                            title="Delete Order"
                          >
                            <Trash2 className="w-3.5 h-3.5 inline" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* MODULE 4: CATALOG & INVENTORY */}
        {activeTab === "products" && (
          <div className="space-y-6">
            <div className="border-b border-[#D8D5CD] dark:border-[#262629] pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#0B0B0C] dark:text-[#FFCF00] block mb-1">
                  Garment Archive &amp; Stock Control
                </span>
                <h1 className="font-display text-3xl sm:text-4xl font-medium">
                  Catalog &amp; Inventory ({allProducts.length})
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSeedCatalogToCloud}
                  className="h-9 px-3.5 border border-[#D8D5CD] dark:border-[#262629] bg-white dark:bg-[#141416] text-[11px] font-medium uppercase tracking-[0.12em] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Sync Default Catalog</span>
                </button>
                <button
                  type="button"
                  onClick={openAddProductModal}
                  className="h-9 px-4 bg-[#0B0B0C] dark:bg-[#F3F1EC] text-[#F3F2EE] dark:text-[#0B0B0C] text-[11px] font-medium uppercase tracking-[0.14em] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add New Piece</span>
                </button>
              </div>
            </div>

            {/* Status & Category Filter Bar */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "all", label: `All (${allProducts.length})` },
                    { id: "live", label: `Live (${allProducts.length - draftProductsCount})` },
                    { id: "draft", label: `Drafts (${draftProductsCount})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setProductStatusFilter(tab.id)}
                    className={`h-8 px-3.5 rounded-full text-[10.5px] font-mono font-bold uppercase tracking-[0.1em] border cursor-pointer transition-colors ${
                      productStatusFilter === tab.id
                        ? "bg-[#0B0B0C] text-[#FFCF00] border-[#0B0B0C] dark:bg-[#FFCF00] dark:text-[#0B0B0C] dark:border-[#FFCF00]"
                        : "bg-white dark:bg-[#141416] text-[#66625B] dark:text-[#A7A299] border-[#D8D5CD] dark:border-[#262629]"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {["All", ...PRODUCT_CATEGORIES].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setProductCategoryFilter(cat)}
                      className={`h-8 px-3 text-[11px] font-medium uppercase tracking-[0.12em] border cursor-pointer ${
                        productCategoryFilter === cat
                          ? "bg-[#0B0B0C] dark:bg-[#F3F1EC] text-[#F3F2EE] dark:text-[#0B0B0C] border-[#0B0B0C] dark:border-[#F3F1EC]"
                          : "bg-white dark:bg-[#141416] text-[#66625B] dark:text-[#A7A299] border-[#D8D5CD] dark:border-[#262629]"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-[#66625B] absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Filter catalog..."
                    className="w-full h-8 pl-8 pr-3 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] text-xs outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Mobile Garment Cards (Phone UX) */}
            <div className="lg:hidden space-y-3">
              {filteredProductsList.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#66625B] dark:text-[#A7A299] bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629]">
                  No garments match your filters.
                </div>
              ) : (
                filteredProductsList.map((prod) => (
                  <div
                    key={prod.id}
                    className={`p-3.5 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] flex gap-3.5 items-center ${
                      prod.isDraft ? "opacity-85" : ""
                    }`}
                  >
                    <div className="relative w-16 h-20 bg-[#EFEBE3] dark:bg-[#2A2824] shrink-0 overflow-hidden">
                      <GalleryImage
                        src={prod.image}
                        alt={prod.name}
                        className="w-full h-full object-cover"
                      />
                      {prod.isDraft && (
                        <span className="absolute inset-x-0 bottom-0 bg-[#0B0B0C]/85 text-[#FFCF00] text-[9px] font-mono font-bold uppercase text-center py-0.5">
                          DRAFT
                        </span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono uppercase text-[#0B0B0C] dark:text-[#FFCF00] truncate">
                          {prod.category}
                        </span>
                        <span className="text-[10px] font-mono text-[#66625B] dark:text-[#A7A299] tabular-nums shrink-0">
                          {prod.stock ?? 45} units
                        </span>
                      </div>
                      <p className="text-xs font-semibold truncate text-[#0B0B0C] dark:text-[#F3F1EC]">
                        {prod.name}
                      </p>
                      <div className="flex items-baseline gap-2">
                        <span className="text-xs font-mono font-bold text-[#0B0B0C] dark:text-[#F3F1EC] tabular-nums">
                          {formatNaira(prod.price)}
                        </span>
                        {prod.originalPrice && (
                          <span className="text-[10px] text-[#66625B] line-through tabular-nums">
                            {formatNaira(prod.originalPrice)}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => openEditProductModal(prod)}
                          className="h-7 px-2.5 border border-[#D8D5CD] dark:border-[#262629] text-[10px] font-mono uppercase text-[#0B0B0C] dark:text-[#F3F1EC] cursor-pointer"
                        >
                          Edit Spec
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleProductDraft(prod)}
                          className={`h-7 px-2.5 border text-[10px] font-mono uppercase cursor-pointer ${
                            prod.isDraft
                              ? "bg-[#0B0B0C] text-[#FFCF00] border-[#0B0B0C] dark:bg-[#FFCF00] dark:text-[#0B0B0C]"
                              : "border-[#D8D5CD] dark:border-[#262629] text-[#66625B] dark:text-[#A7A299]"
                          }`}
                        >
                          {prod.isDraft ? "Publish" : "Draft"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(prod.id, prod.name)}
                          className="h-7 w-7 inline-flex items-center justify-center border border-[#D8D5CD] dark:border-[#262629] text-[#66625B] hover:text-[#D93025] hover:border-[#D93025] cursor-pointer"
                          title="Delete Piece"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Catalog Table */}
            <div className="hidden lg:block bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] overflow-x-auto">
              <table className="w-full text-left text-xs whitespace-nowrap">
                <thead className="bg-[#F3F2EE] dark:bg-[#0B0B0C] border-b border-[#D8D5CD] dark:border-[#262629] text-[10px] font-mono uppercase tracking-[0.14em] text-[#66625B] dark:text-[#A7A299]">
                  <tr>
                    <th className="px-5 py-3.5">Garment Piece</th>
                    <th className="px-5 py-3.5">Category</th>
                    <th className="px-5 py-3.5">Price (₦)</th>
                    <th className="px-5 py-3.5">Stock</th>
                    <th className="px-5 py-3.5">Sizes</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D8D5CD] dark:divide-[#262629]">
                  {filteredProductsList.map((prod) => (
                    <tr
                      key={prod.id}
                      className="hover:bg-[#F3F2EE]/60 dark:hover:bg-[#1A1A1D]/50"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3.5">
                          <div className="w-11 h-14 bg-[#EFEBE3] dark:bg-[#2A2824] overflow-hidden shrink-0">
                            <GalleryImage
                              src={prod.image}
                              alt={prod.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="font-medium text-[#0B0B0C] dark:text-[#F3F1EC]">
                                {prod.name}
                              </p>
                              {prod.isDraft && (
                                <span className="px-2 py-0.5 rounded-full bg-[#0B0B0C] text-[#FFCF00] dark:bg-[#FFCF00] dark:text-[#0B0B0C] font-mono text-[9px] font-bold uppercase tracking-[0.08em]">
                                  DRAFT
                                </span>
                              )}
                            </div>
                            <p className="font-mono text-[10px] text-[#66625B] dark:text-[#A7A299]">
                              ID: {prod.id}
                              {prod.badge ? ` · ${prod.badge}` : ""}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 uppercase tracking-[0.1em] text-[11px] text-[#66625B] dark:text-[#A7A299]">
                        {prod.category}
                      </td>
                      <td className="px-5 py-3.5 font-mono tabular-nums">
                        <span className="font-semibold">
                          {formatNaira(prod.price)}
                        </span>
                        {prod.originalPrice && (
                          <span className="block text-[10px] text-[#66625B] line-through">
                            {formatNaira(prod.originalPrice)}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 font-mono tabular-nums">
                        <span
                          className={
                            (prod.stock ?? 45) <= 10
                              ? "text-[#0B0B0C] dark:text-[#FFCF00] font-semibold"
                              : ""
                          }
                        >
                          {prod.stock ?? 45} units
                        </span>
                      </td>
                      <td className="px-5 py-3.5 font-mono text-[11px] text-[#66625B] dark:text-[#A7A299]">
                        {(prod.sizes || ["S", "M", "L", "XL"]).join(" · ")}
                      </td>
                      <td className="px-5 py-3.5 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => void handleToggleProductDraft(prod)}
                          className={`px-3 py-1.5 border text-[10px] font-mono uppercase cursor-pointer ${
                            prod.isDraft
                              ? "bg-[#0B0B0C] text-[#FFCF00] border-[#0B0B0C] dark:bg-[#FFCF00] dark:text-[#0B0B0C] font-bold"
                              : "border-[#D8D5CD] dark:border-[#262629] text-[#66625B] dark:text-[#A7A299] hover:border-[#0B0B0C] dark:hover:border-[#F3F1EC]"
                          }`}
                        >
                          {prod.isDraft ? "Publish" : "Draft"}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditProductModal(prod)}
                          className="px-3 py-1.5 border border-[#D8D5CD] dark:border-[#262629] text-[10px] font-mono uppercase hover:border-[#0B0B0C] dark:hover:border-[#F3F1EC] cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(prod.id, prod.name)}
                          className="p-1.5 border border-[#D8D5CD] dark:border-[#262629] text-[#66625B] hover:text-[#0B0B0C] cursor-pointer"
                          title="Delete Piece"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* MODULE 5: PROMOS & VOUCHERS */}
        {activeTab === "promos" && (
          <div className="space-y-8">
            <div className="border-b border-[#D8D5CD] dark:border-[#262629] pb-5">
              <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#0B0B0C] dark:text-[#FFCF00] block mb-1">
                Seasonal Discounts &amp; Invitation Codes
              </span>
              <h1 className="font-display text-3xl sm:text-4xl font-medium">
                Promos &amp; Voucher Generator
              </h1>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Create Single + Bulk Forms (5 cols) */}
              <div className="lg:col-span-5 space-y-6">
                <form
                  onSubmit={handleCreatePromo}
                  className="p-6 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] space-y-4"
                >
                  <h2 className="font-display text-xl font-medium">
                    Create Individual Voucher
                  </h2>
                  <div>
                    <label className="block text-[10px] font-mono uppercase tracking-[0.12em] text-[#66625B] mb-1">
                      Voucher Code
                    </label>
                    <input
                      type="text"
                      required
                      value={newPromoCode}
                      onChange={(e) => setNewPromoCode(e.target.value.toUpperCase())}
                      placeholder="e.g. BTNX30"
                      className="w-full h-10 px-3 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] text-xs font-mono uppercase outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-mono uppercase tracking-[0.12em] text-[#66625B] mb-1">
                        Discount (%)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={newPromoPct}
                        onChange={(e) => setNewPromoPct(e.target.value)}
                        className="w-full h-10 px-3 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] text-xs font-mono outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono uppercase tracking-[0.12em] text-[#66625B] mb-1">
                        Expires On
                      </label>
                      <input
                        type="date"
                        value={newPromoExpiry}
                        onChange={(e) => setNewPromoExpiry(e.target.value)}
                        className="w-full h-10 px-3 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] text-xs font-mono outline-none"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="w-full h-10 bg-[#0B0B0C] dark:bg-[#F3F1EC] text-[#F3F2EE] dark:text-[#0B0B0C] text-[11px] font-medium uppercase tracking-[0.14em] cursor-pointer"
                  >
                    Publish Voucher Code
                  </button>
                </form>

                <form
                  onSubmit={handleBulkGeneratePromos}
                  className="p-6 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] space-y-4"
                >
                  <h2 className="font-display text-xl font-medium">
                    Bulk Invitation Code Generator
                  </h2>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-mono uppercase text-[#66625B] mb-1">
                        Prefix
                      </label>
                      <input
                        type="text"
                        value={bulkPrefix}
                        onChange={(e) => setBulkPrefix(e.target.value.toUpperCase())}
                        className="w-full h-9 px-2.5 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] text-xs font-mono outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono uppercase text-[#66625B] mb-1">
                        Discount %
                      </label>
                      <input
                        type="number"
                        value={bulkPct}
                        onChange={(e) => setBulkPct(e.target.value)}
                        className="w-full h-9 px-2.5 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] text-xs font-mono outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono uppercase text-[#66625B] mb-1">
                        Batch Size
                      </label>
                      <CustomSelect
                        size="sm"
                        value={bulkQty}
                        onChange={setBulkQty}
                        options={[
                          { value: "5", label: "5 Codes" },
                          { value: "10", label: "10 Codes" },
                          { value: "25", label: "25 Codes" },
                        ]}
                        ariaLabel="Batch size for promo codes"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="w-full h-10 border border-[#0B0B0C] dark:border-[#F3F1EC] text-[11px] font-medium uppercase tracking-[0.14em] cursor-pointer"
                  >
                    Generate Batch Codes
                  </button>
                </form>
              </div>

              {/* Mobile Promos Cards */}
              <div className="lg:hidden space-y-3">
                {promos.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#66625B] dark:text-[#A7A299] bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629]">
                    No active promo codes.
                  </div>
                ) : (
                  promos.map((p) => (
                    <div
                      key={p.id}
                      className="p-4 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-sm tracking-wider text-[#0B0B0C] dark:text-[#F3F1EC]">
                          {p.code}
                        </span>
                        <span className="font-mono text-xs px-2 py-0.5 bg-[#FAF3EA] dark:bg-[#2C2318] text-[#0B0B0C] dark:text-[#FFCF00]">
                          {p.discountPercentage}% OFF
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-[#66625B] dark:text-[#A7A299]">
                        <span>Expires {new Date(p.expiresAt).toLocaleDateString()}</span>
                        <button
                          type="button"
                          onClick={async () => {
                            const nextActive = p.isActive === false ? true : false;
                            const next = promos.map((item) =>
                              item.id === p.id
                                ? { ...item, isActive: nextActive }
                                : item
                            );
                            setPromos(next);
                            localStorage.setItem("klamby_promo_codes", JSON.stringify(next));
                            try {
                              await setDoc(doc(db, "promoCodes", p.id), { ...p, isActive: nextActive }, { merge: true });
                            } catch {}
                          }}
                          className="font-mono uppercase underline text-[11px]"
                        >
                          {p.isActive !== false ? "Active" : "Paused"}
                        </button>
                      </div>
                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#D8D5CD] dark:border-[#262629]">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(p.code);
                            setCopiedCode(p.code);
                            setTimeout(() => setCopiedCode(null), 1500);
                          }}
                          className="h-7 px-2.5 border border-[#D8D5CD] dark:border-[#262629] text-[10px] font-mono uppercase inline-flex items-center gap-1 cursor-pointer"
                        >
                          {copiedCode === p.code ? (
                            <Check className="w-3 h-3 text-[#0B0B0C]" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedCode === p.code ? "Copied" : "Copy"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePromo(p.id, p.code)}
                          className="h-7 w-7 inline-flex items-center justify-center border border-[#D8D5CD] dark:border-[#262629] text-[#66625B] hover:text-[#D93025] hover:border-[#D93025] cursor-pointer"
                          title="Delete Promo"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Active Promos List (7 cols Desktop) */}
              <div className="hidden lg:block lg:col-span-7 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] overflow-x-auto">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead className="bg-[#F3F2EE] dark:bg-[#0B0B0C] border-b border-[#D8D5CD] dark:border-[#262629] text-[10px] font-mono uppercase tracking-[0.14em] text-[#66625B] dark:text-[#A7A299]">
                    <tr>
                      <th className="px-5 py-3.5">Code</th>
                      <th className="px-5 py-3.5">Discount</th>
                      <th className="px-5 py-3.5">Expires</th>
                      <th className="px-5 py-3.5">Status</th>
                      <th className="px-5 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D8D5CD] dark:divide-[#262629]">
                    {promos.map((p) => (
                      <tr key={p.id}>
                        <td className="px-5 py-3.5 font-mono font-semibold">
                          <div className="flex items-center gap-2">
                            <span>{p.code}</span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(p.code);
                                setCopiedCode(p.code);
                                setTimeout(() => setCopiedCode(null), 1500);
                              }}
                              className="text-[#66625B] hover:text-[#0B0B0C] cursor-pointer"
                            >
                              {copiedCode === p.code ? (
                                <Check className="w-3.5 h-3.5 text-[#0B0B0C]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 font-mono">
                          {p.discountPercentage}% OFF
                        </td>
                        <td className="px-5 py-3.5 font-mono text-[#66625B]">
                          {new Date(p.expiresAt).toLocaleDateString()}
                        </td>
                        <td className="px-5 py-3.5">
                          <button
                            type="button"
                            onClick={async () => {
                              const nextActive = p.isActive === false ? true : false;
                              const next = promos.map((item) =>
                                item.id === p.id
                                  ? {
                                      ...item,
                                      isActive: nextActive,
                                    }
                                  : item
                              );
                              setPromos(next);
                              localStorage.setItem(
                                "klamby_promo_codes",
                                JSON.stringify(next)
                              );
                              try {
                                await setDoc(doc(db, "promoCodes", p.id), { ...p, isActive: nextActive }, { merge: true });
                              } catch {}
                            }}
                            className="font-mono text-[11px] uppercase underline cursor-pointer"
                          >
                            {p.isActive !== false ? "Active" : "Paused"}
                          </button>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeletePromo(p.id, p.code)}
                            className="text-[#66625B] hover:text-[#D93025] cursor-pointer"
                            title="Delete Promo"
                          >
                            <Trash2 className="w-3.5 h-3.5 inline" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* MODULE 6: CAMPAIGNS & STOREFRONT SECTIONS CMS */}
        {activeTab === "campaigns" && (
          <div className="space-y-8">
            <div className="border-b border-[#D8D5CD] dark:border-[#262629] pb-5">
              <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#0B0B0C] dark:text-[#FFCF00] block mb-1">
                Storefront Visual CMS &amp; Client Alerts
              </span>
              <h1 className="font-display text-3xl sm:text-4xl font-medium">
                Storefront Sections &amp; Campaigns
              </h1>
            </div>

            <AdminStorefrontEditor onToast={showToast} />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Announcement Bar Editor (6 cols) */}
              <div className="lg:col-span-6 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] p-6 space-y-5">
                <div>
                  <h2 className="font-display text-2xl font-medium">
                    Storefront Announcement Slides
                  </h2>
                  <p className="text-xs text-[#66625B] dark:text-[#A7A299] mt-1">
                    Rotates at the top of the BTNX header across all pages.
                  </p>
                </div>

                <div className="divide-y divide-[#D8D5CD] dark:divide-[#262629] border border-[#D8D5CD] dark:border-[#262629]">
                  {announcements.map((slide, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 flex items-center justify-between gap-3 text-xs font-mono"
                    >
                      <span className="truncate">
                        0{idx + 1}. {slide}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveBanner(idx)}
                        className="text-[#66625B] hover:text-[#0B0B0C] shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleAddBanner} className="flex gap-2">
                  <input
                    type="text"
                    value={newBannerText}
                    onChange={(e) => setNewBannerText(e.target.value)}
                    placeholder="Add new announcement slide..."
                    className="flex-1 h-10 px-3 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] text-xs font-mono uppercase outline-none"
                  />
                  <button
                    type="submit"
                    className="h-10 px-5 bg-[#0B0B0C] dark:bg-[#F3F1EC] text-[#F3F2EE] dark:text-[#0B0B0C] text-[11px] font-medium uppercase tracking-[0.14em] cursor-pointer"
                  >
                    Add Slide
                  </button>
                </form>
              </div>

              {/* Storewide Notification Broadcast (6 cols) */}
              <form
                onSubmit={handleSendBroadcast}
                className="lg:col-span-6 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] p-6 space-y-4"
              >
                <div>
                  <h2 className="font-display text-2xl font-medium">
                    Dispatch Storewide Notification
                  </h2>
                  <p className="text-xs text-[#66625B] dark:text-[#A7A299] mt-1">
                    Sends an instant alert to all client notification bells.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-mono uppercase text-[#66625B] mb-1">
                      Alert Title
                    </label>
                    <input
                      type="text"
                      required
                      value={broadcastTitle}
                      onChange={(e) => setBroadcastTitle(e.target.value)}
                      placeholder="e.g. New BTNX Drop"
                      className="w-full h-10 px-3 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] text-xs outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono uppercase text-[#66625B] mb-1">
                      Category
                    </label>
                    <CustomSelect
                      size="sm"
                      value={broadcastType}
                      onChange={(val) => setBroadcastType(val as any)}
                      options={[
                        { value: "promo", label: "Promotional Offer" },
                        { value: "new_arrival", label: "New Arrival Drop" },
                        { value: "system", label: "Store Announcement" },
                      ]}
                      ariaLabel="Broadcast category"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase text-[#66625B] mb-1">
                    Message
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={broadcastMessage}
                    onChange={(e) => setBroadcastMessage(e.target.value)}
                    placeholder="Write the notification message..."
                    className="w-full p-3 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] text-xs outline-none resize-none"
                  />
                </div>

                <button
                  type="submit"
                  className="h-10 px-6 bg-[#0B0B0C] dark:bg-[#F3F1EC] text-[#F3F2EE] dark:text-[#0B0B0C] text-[11px] font-medium uppercase tracking-[0.14em] inline-flex items-center gap-2 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Transmit Broadcast</span>
                </button>
              </form>

              {notificationsList.length > 0 && (
                <div className="pt-5 border-t border-[#D8D5CD] dark:border-[#262629] space-y-2.5">
                  <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#66625B] dark:text-[#A7A299] block">
                    Broadcast Dispatch History ({notificationsList.length})
                  </span>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto">
                    {notificationsList.map((nt) => (
                      <div
                        key={nt.id}
                        className="p-2.5 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] flex items-center justify-between text-xs"
                      >
                        <div className="min-w-0 pr-3">
                          <p className="font-medium text-[#0B0B0C] dark:text-[#F3F1EC] truncate">
                            {nt.title}
                          </p>
                          <p className="text-[11px] text-[#66625B] dark:text-[#A7A299] truncate">
                            {nt.message}
                          </p>
                        </div>
                        <span className="text-[9px] font-mono uppercase px-2 py-0.5 bg-black/5 dark:bg-white/5 rounded-xs shrink-0">
                          {nt.type}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* MODULE 7: CLIENTS & SUBSCRIBERS */}
        {activeTab === "clients" && (
          <div className="space-y-6">
            <div className="border-b border-[#D8D5CD] dark:border-[#262629] pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#0B0B0C] dark:text-[#FFCF00] block mb-1">
                  Accounts &amp; Dispatch Mailing List
                </span>
                <h1 className="font-display text-3xl sm:text-4xl font-medium">
                  Client Directory &amp; Subscribers
                </h1>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setClientSubTab("users")}
                  className={`h-9 px-4 text-[11px] font-medium uppercase tracking-[0.12em] border cursor-pointer ${
                    clientSubTab === "users"
                      ? "bg-[#0B0B0C] dark:bg-[#F3F1EC] text-[#F3F2EE] dark:text-[#0B0B0C] border-[#0B0B0C]"
                      : "bg-white dark:bg-[#141416] border-[#D8D5CD] dark:border-[#262629]"
                  }`}
                >
                  Registered Clients ({usersList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setClientSubTab("newsletters")}
                  className={`h-9 px-4 text-[11px] font-medium uppercase tracking-[0.12em] border cursor-pointer ${
                    clientSubTab === "newsletters"
                      ? "bg-[#0B0B0C] dark:bg-[#F3F1EC] text-[#F3F2EE] dark:text-[#0B0B0C] border-[#0B0B0C]"
                      : "bg-white dark:bg-[#141416] border-[#D8D5CD] dark:border-[#262629]"
                  }`}
                >
                  Newsletter Subscribers ({newslettersList.length})
                </button>
              </div>
            </div>

            {clientSubTab === "users" ? (
              (() => {
                const q = clientSearch.trim().toLowerCase();
                const filteredClients = usersList.filter((u) => {
                  if (!q) return true;
                  return (
                    String(u.name || "").toLowerCase().includes(q) ||
                    String(u.email || "").toLowerCase().includes(q) ||
                    String(u.shippingCity || "").toLowerCase().includes(q) ||
                    String(u.role || "").toLowerCase().includes(q)
                  );
                });

                const getClientOrderCount = (u: any) => {
                  const emailLower = String(u.email || "").trim().toLowerCase();
                  return orders.filter(
                    (o: any) =>
                      (o.userId && o.userId === u.id) ||
                      (emailLower &&
                        String(o.userEmail || o.customerEmail || "")
                          .trim()
                          .toLowerCase() === emailLower)
                  ).length;
                };

                const handleToggleClientRole = async (u: any) => {
                  const nextRole = u.role === "admin" ? "customer" : "admin";
                  const prevRole = u.role || "customer";
                  setUsersList((prev) =>
                    prev.map((item) =>
                      item.id === u.id ? { ...item, role: nextRole } : item
                    )
                  );
                  try {
                    await updateDoc(doc(db, "users", u.id), { role: nextRole });
                    showToast(`Updated ${u.email} role to ${nextRole}.`);
                  } catch (err: any) {
                    setUsersList((prev) =>
                      prev.map((item) =>
                        item.id === u.id ? { ...item, role: prevRole } : item
                      )
                    );
                    showToast(
                      err?.message || "Could not update role in Firestore."
                    );
                  }
                };

                const handleDeleteClient = async (u: any) => {
                  if (firebaseUser && u.id === firebaseUser.uid) {
                    showToast("You cannot remove your own currently signed-in admin account.");
                    return;
                  }
                  if (!window.confirm(`Remove ${u.name || u.email} from Registered Clients?`)) {
                    return;
                  }
                  const snapshot = usersList;
                  setUsersList((prev) => prev.filter((item) => item.id !== u.id));
                  try {
                    await deleteDoc(doc(db, "users", u.id));
                    showToast(`Removed ${u.email} from Registered Clients.`);
                  } catch (err: any) {
                    setUsersList(snapshot);
                    showToast(
                      err?.message || "Could not remove client from Firestore."
                    );
                  }
                };

                return (
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="relative w-full sm:max-w-sm">
                        <Search className="w-3.5 h-3.5 text-[#66625B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={clientSearch}
                          onChange={(e) => setClientSearch(e.target.value)}
                          placeholder="Search by name, email, or city..."
                          className="w-full h-10 pl-9 pr-3.5 rounded-xl bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] text-xs font-mono outline-none focus:border-[#0B0B0C] dark:focus:border-[#FFCF00]"
                        />
                      </div>
                      <p className="text-[11px] font-mono text-[#66625B] dark:text-white/55">
                        Showing {filteredClients.length} of {usersList.length} registered client{usersList.length === 1 ? "" : "s"}
                      </p>
                    </div>

                    {filteredClients.length === 0 ? (
                      <div className="bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] rounded-2xl px-5 py-10 text-center text-xs text-[#66625B]">
                        {clientSearch.trim()
                          ? "No registered clients match your search."
                          : "Registered client accounts will appear here automatically when customers sign up on btnx.store."}
                      </div>
                    ) : (
                      <>
                        {/* Mobile stacked cards */}
                        <div className="md:hidden space-y-3">
                          {filteredClients.map((u) => {
                            const orderCount = getClientOrderCount(u);
                            const isSelf = Boolean(firebaseUser && u.id === firebaseUser.uid);
                            return (
                              <div
                                key={u.id}
                                className="bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] rounded-2xl p-4 space-y-3"
                              >
                                <div className="flex items-start justify-between gap-2 min-w-0">
                                  <div className="min-w-0">
                                    <p className="font-medium text-sm text-[#0B0B0C] dark:text-[#F3F2EE] truncate">
                                      {u.name || "BTNX Client"}
                                    </p>
                                    <p className="font-mono text-[11px] text-[#66625B] dark:text-white/65 break-all mt-0.5">
                                      {u.email}
                                    </p>
                                  </div>
                                  <span
                                    className={`shrink-0 px-2 py-0.5 rounded-full font-mono text-[9.5px] uppercase tracking-[0.1em] ${
                                      u.role === "admin"
                                        ? "bg-[#0B0B0C] text-[#FFCF00] dark:bg-[#FFCF00] dark:text-[#0B0B0C]"
                                        : "bg-[#F3F2EE] text-[#0B0B0C] dark:bg-white/10 dark:text-white/80"
                                    }`}
                                  >
                                    {u.role || "customer"}
                                  </span>
                                </div>

                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-[#66625B] dark:text-white/55">
                                  <span>City: {u.shippingCity || "Nationwide"}</span>
                                  <span>Orders: {orderCount}</span>
                                  {u.createdAt && (
                                    <span>Joined: {String(u.createdAt).split("T")[0]}</span>
                                  )}
                                </div>

                                <div className="flex items-center gap-2 pt-2 border-t border-[#D8D5CD]/70 dark:border-white/10">
                                  <button
                                    type="button"
                                    onClick={() => handleToggleClientRole(u)}
                                    className="flex-1 h-8 px-3 rounded-lg border border-[#D8D5CD] dark:border-[#262629] text-[10px] font-mono uppercase tracking-[0.06em] cursor-pointer hover:bg-[#F3F2EE] dark:hover:bg-white/10 transition-colors"
                                  >
                                    {u.role === "admin" ? "Set as Customer" : "Promote to Admin"}
                                  </button>
                                  {!isSelf && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteClient(u)}
                                      className="h-8 px-3 rounded-lg border border-red-300 dark:border-red-500/40 text-red-600 dark:text-red-400 text-[10px] font-mono uppercase tracking-[0.06em] cursor-pointer hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
                                    >
                                      Remove
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Desktop table */}
                        <div className="hidden md:block bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] rounded-2xl overflow-x-auto">
                          <table className="w-full text-left text-xs whitespace-nowrap">
                            <thead className="bg-[#F3F2EE] dark:bg-[#0B0B0C] border-b border-[#D8D5CD] dark:border-[#262629] text-[10px] font-mono uppercase tracking-[0.14em] text-[#66625B]">
                              <tr>
                                <th className="px-5 py-3.5">Client Name</th>
                                <th className="px-5 py-3.5">Email</th>
                                <th className="px-5 py-3.5">City</th>
                                <th className="px-5 py-3.5">Orders</th>
                                <th className="px-5 py-3.5">Role</th>
                                <th className="px-5 py-3.5 text-right">Actions</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#D8D5CD] dark:divide-[#262629]">
                              {filteredClients.map((u) => {
                                const orderCount = getClientOrderCount(u);
                                const isSelf = Boolean(firebaseUser && u.id === firebaseUser.uid);
                                return (
                                  <tr key={u.id}>
                                    <td className="px-5 py-3.5 font-medium">
                                      {u.name || "BTNX Client"}
                                    </td>
                                    <td className="px-5 py-3.5 font-mono">{u.email}</td>
                                    <td className="px-5 py-3.5 text-[#66625B]">
                                      {u.shippingCity || "Nationwide"}
                                    </td>
                                    <td className="px-5 py-3.5 font-mono">{orderCount}</td>
                                    <td className="px-5 py-3.5">
                                      <span
                                        className={`inline-block px-2 py-0.5 rounded-full font-mono text-[10px] uppercase ${
                                          u.role === "admin"
                                            ? "bg-[#0B0B0C] text-[#FFCF00] dark:bg-[#FFCF00] dark:text-[#0B0B0C]"
                                            : "bg-[#F3F2EE] text-[#0B0B0C] dark:bg-white/10 dark:text-white/80"
                                        }`}
                                      >
                                        {u.role || "customer"}
                                      </span>
                                    </td>
                                    <td className="px-5 py-3.5 text-right">
                                      <div className="inline-flex items-center gap-2">
                                        <button
                                          type="button"
                                          onClick={() => handleToggleClientRole(u)}
                                          className="px-3 py-1 rounded-lg border border-[#D8D5CD] dark:border-[#262629] text-[10px] font-mono uppercase cursor-pointer hover:bg-[#F3F2EE] dark:hover:bg-white/10 transition-colors"
                                        >
                                          {u.role === "admin"
                                            ? "Set as Customer"
                                            : "Promote to Admin"}
                                        </button>
                                        {!isSelf && (
                                          <button
                                            type="button"
                                            onClick={() => handleDeleteClient(u)}
                                            className="px-3 py-1 rounded-lg border border-red-300 dark:border-red-500/40 text-red-600 dark:text-red-400 text-[10px] font-mono uppercase cursor-pointer hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
                                          >
                                            Remove
                                          </button>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}
                  </div>
                );
              })()
            ) : (
              <div className="bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] overflow-x-auto">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead className="bg-[#F3F2EE] dark:bg-[#0B0B0C] border-b border-[#D8D5CD] dark:border-[#262629] text-[10px] font-mono uppercase tracking-[0.14em] text-[#66625B]">
                    <tr>
                      <th className="px-5 py-3.5">Subscriber Email</th>
                      <th className="px-5 py-3.5">Subscribed Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D8D5CD] dark:divide-[#262629]">
                    {newslettersList.length === 0 ? (
                      <tr>
                        <td
                          colSpan={2}
                          className="px-5 py-8 text-center text-[#66625B]"
                        >
                          No newsletter dispatches recorded yet.
                        </td>
                      </tr>
                    ) : (
                      newslettersList.map((n) => (
                        <tr key={n.id}>
                          <td className="px-5 py-3.5 font-mono">{n.email}</td>
                          <td className="px-5 py-3.5 font-mono text-[#66625B]">
                            {n.createdAt
                              ? new Date(n.createdAt).toLocaleDateString()
                              : "Recent"}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* MODULE: HERO SHOWCASE (ADMIN-PINNED PRODUCTS) */}
        {activeTab === "hero" && (
          <div className="space-y-6">
            <div className="border-b border-[#D8D5CD] dark:border-[#262629] pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#0B0B0C] dark:text-[#FFCF00] block mb-1">
                  Storefront Banner · Dynamic Slider Engine
                </span>
                <h1 className="font-display text-2xl sm:text-3xl font-medium tracking-tight">
                  Hero Carousel Showcase
                </h1>
                <p className="text-xs text-[#66625B] dark:text-[#A7A299] mt-1 max-w-2xl">
                  Only the pieces you pin below will be featured on the main homepage Hero carousel. Customers clicking a slide will immediately open the garment modal.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setActiveTab("products");
                  openAddProductModal();
                }}
                className="h-9 px-4 bg-[#0B0B0C] dark:bg-[#F3F1EC] text-[#F3F2EE] dark:text-[#0B0B0C] text-[11px] font-medium uppercase tracking-[0.14em] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add &amp; Pin Piece</span>
              </button>
            </div>

            {/* Currently Pinned Hero Slides Table */}
            <div className="bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] overflow-hidden">
              <div className="p-4 border-b border-[#D8D5CD] dark:border-[#262629] flex items-center justify-between">
                <span className="font-mono text-xs uppercase tracking-[0.12em] font-medium text-[#0B0B0C] dark:text-[#F3F1EC]">
                  Active Pinned Hero Slides ({allProducts.filter((p) => p.isPinnedHero).length})
                </span>
                <span className="text-[10px] font-mono text-[#0B0B0C] dark:text-[#FFCF00]">
                  Ordered by Slide Priority
                </span>
              </div>

              {allProducts.filter((p) => p.isPinnedHero).length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <Star className="w-8 h-8 text-[#0B0B0C] mx-auto opacity-70" />
                  <p className="text-sm font-medium text-[#0B0B0C] dark:text-[#F3F1EC]">
                    No pieces are currently pinned to the hero slider.
                  </p>
                  <p className="text-xs text-[#66625B] dark:text-[#A7A299] max-w-md mx-auto">
                    The storefront is currently showing default lookbook slides. Pin products from the table below to feature your custom drops on the home banner.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs whitespace-nowrap">
                    <thead className="bg-[#F3F2EE] dark:bg-[#0B0B0C] border-b border-[#D8D5CD] dark:border-[#262629] text-[10px] font-mono uppercase tracking-[0.14em] text-[#66625B]">
                      <tr>
                        <th className="px-5 py-3.5">Priority</th>
                        <th className="px-5 py-3.5">Look #</th>
                        <th className="px-5 py-3.5">Piece</th>
                        <th className="px-5 py-3.5">Hero Headline &amp; Subtitle</th>
                        <th className="px-5 py-3.5">Price</th>
                        <th className="px-5 py-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D8D5CD] dark:divide-[#262629]">
                      {allProducts
                        .filter((p) => p.isPinnedHero)
                        .sort((a, b) => (a.heroOrder ?? 1) - (b.heroOrder ?? 1))
                        .map((prod) => (
                          <tr key={prod.id} className="hover:bg-[#F3F2EE] dark:hover:bg-[#201F1D] transition-colors">
                            <td className="px-5 py-3.5 font-mono text-xs font-semibold text-[#0B0B0C] dark:text-[#FFCF00]">
                              #{prod.heroOrder ?? 1}
                            </td>
                            <td className="px-5 py-3.5 font-mono text-xs">
                              {prod.heroLookNumber || "Look 01"}
                            </td>
                            <td className="px-5 py-3.5">
                              <div className="flex items-center gap-3">
                                <img
                                  src={prod.heroImage || prod.image}
                                  alt={prod.name}
                                  className="w-10 h-12 object-cover border border-[#D8D5CD] dark:border-[#262629] shrink-0"
                                />
                                <div>
                                  <span className="font-medium text-[#0B0B0C] dark:text-[#F3F1EC] block">
                                    {prod.name}
                                  </span>
                                  <span className="text-[10px] text-[#66625B] uppercase font-mono">
                                    {prod.category}
                                  </span>
                                </div>
                              </div>
                            </td>
                            <td className="px-5 py-3.5">
                              <span className="block font-medium text-[#0B0B0C] dark:text-[#F3F1EC]">
                                {prod.heroHeadline || prod.name}
                              </span>
                              <span className="block text-[11px] text-[#66625B]">
                                {prod.heroSubheadline || `${prod.category} · Featured Look`}
                              </span>
                            </td>
                            <td className="px-5 py-3.5 font-mono text-xs">
                              {formatNaira(prod.price)}
                            </td>
                            <td className="px-5 py-3.5 text-right space-x-2">
                              <button
                                type="button"
                                onClick={() => openEditProductModal(prod)}
                                className="px-3 py-1.5 border border-[#D8D5CD] dark:border-[#262629] text-[10px] font-mono uppercase hover:border-[#0B0B0C] dark:hover:border-[#F3F1EC] cursor-pointer"
                              >
                                Edit Slide
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  const updated = { ...prod, isPinnedHero: false };
                                  setCloudProducts((prev) =>
                                    prev.map((p) => (p.id === prod.id ? updated : p))
                                  );
                                  try {
                                    await updateDoc(doc(db, "products", prod.id), {
                                      isPinnedHero: false,
                                    });
                                  } catch {}
                                  showToast(`Unpinned "${prod.name}" from Hero.`);
                                }}
                                className="px-3 py-1.5 border border-[#D8D5CD] dark:border-[#262629] text-[10px] font-mono uppercase text-[#A83232] hover:bg-[#FDF2F2] dark:hover:bg-[#2A1414] cursor-pointer"
                              >
                                Unpin
                              </button>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Quick Pin Other Products from Catalog */}
            <div className="bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-medium">
                    Quick-Pin Other Products to Hero Slider
                  </h3>
                  <p className="text-xs text-[#66625B]">
                    Click "Pin to Hero" on any piece below to instantly add it to your home carousel.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {allProducts
                  .filter((p) => !p.isPinnedHero)
                  .slice(0, 6)
                  .map((prod) => (
                    <div
                      key={prod.id}
                      className="p-3 border border-[#D8D5CD] dark:border-[#262629] flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={prod.image}
                          alt={prod.name}
                          className="w-9 h-11 object-cover shrink-0 border border-[#D8D5CD] dark:border-[#262629]"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-medium truncate text-[#0B0B0C] dark:text-[#F3F1EC]">
                            {prod.name}
                          </p>
                          <p className="font-mono text-[10px] text-[#0B0B0C]">
                            {formatNaira(prod.price)}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const currentPinnedCount = allProducts.filter((p) => p.isPinnedHero).length;
                          const updated: Product = {
                            ...prod,
                            isPinnedHero: true,
                            heroOrder: currentPinnedCount + 1,
                            heroLookNumber: `Look 0${currentPinnedCount + 1}`,
                          };
                          setCloudProducts((prev) =>
                            prev.map((p) => (p.id === prod.id ? updated : p))
                          );
                          try {
                            await updateDoc(doc(db, "products", prod.id), {
                              isPinnedHero: true,
                              heroOrder: currentPinnedCount + 1,
                              heroLookNumber: `Look 0${currentPinnedCount + 1}`,
                            });
                          } catch {}
                          showToast(`Pinned "${prod.name}" to Hero Carousel.`);
                        }}
                        className="h-8 px-3 bg-[#0B0B0C] dark:bg-[#F3F1EC] text-[#F3F2EE] dark:text-[#0B0B0C] text-[10px] font-mono uppercase tracking-wider shrink-0 cursor-pointer"
                      >
                        Pin to Hero
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}

        {/* MODULE: GLOBAL SHIPPING & LOGISTICS ENGINE */}
        {activeTab === "shipping" && (
          <div className="space-y-6">
            <div className="border-b border-[#D8D5CD] dark:border-[#262629] pb-5">
              <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#0B0B0C] dark:text-[#FFCF00] block mb-1">
                Storefront Logistics · Real-Time Calculation Engine
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-medium tracking-tight">
                Shipping, Packaging &amp; Return Policies
              </h1>
              <p className="text-xs text-[#66625B] dark:text-[#A7A299] mt-1 max-w-2xl">
                Set baseline nationwide shipping fees, free shipping cart limits, delivery duration, and packaging descriptions. Changes sync across all checkout carts and product drawers instantly.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Form Column */}
              <div className="lg:col-span-8 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] p-6 space-y-6">
                <form onSubmit={handleSaveShippingSettings} className="space-y-5 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[10px] font-mono uppercase text-[#66625B] mb-1.5">
                        Standard Nationwide Delivery Fee (₦)
                      </label>
                      <input
                        type="number"
                        required
                        value={shippingSettings.defaultShippingFee}
                        onChange={(e) =>
                          setShippingSettings((prev) => ({
                            ...prev,
                            defaultShippingFee: Number(e.target.value) || 0,
                          }))
                        }
                        className="w-full h-10 px-3.5 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] font-mono text-sm outline-none"
                      />
                      <span className="block text-[10px] text-[#8C877D] mt-1">
                        Applied to carts below the free shipping threshold.
                      </span>
                    </div>

                    <div>
                      <label className="block text-[10px] font-mono uppercase text-[#66625B] mb-1.5">
                        Free Shipping Cart Minimum (₦)
                      </label>
                      <input
                        type="number"
                        required
                        value={shippingSettings.freeShippingThreshold}
                        onChange={(e) =>
                          setShippingSettings((prev) => ({
                            ...prev,
                            freeShippingThreshold: Number(e.target.value) || 0,
                          }))
                        }
                        className="w-full h-10 px-3.5 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] font-mono text-sm outline-none"
                      />
                      <span className="block text-[10px] text-[#8C877D] mt-1">
                        Orders at or above this amount automatically unlock complimentary delivery.
                      </span>
                    </div>
                  </div>

                  <div className="p-4 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] flex items-center justify-between">
                    <div>
                      <span className="block text-xs font-medium text-[#0B0B0C] dark:text-[#F3F1EC]">
                        Global Site-Wide Free Shipping
                      </span>
                      <span className="block text-[11px] text-[#66625B] mt-0.5">
                        When enabled, all orders receive free delivery regardless of cart subtotal.
                      </span>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={shippingSettings.isFreeShippingGlobal}
                        onChange={(e) =>
                          setShippingSettings((prev) => ({
                            ...prev,
                            isFreeShippingGlobal: e.target.checked,
                          }))
                        }
                        className="w-5 h-5 accent-[#0B0B0C]"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-[10px] font-mono uppercase text-[#66625B] mb-1.5">
                        Estimated Delivery Duration
                      </label>
                      <input
                        type="text"
                        required
                        value={shippingSettings.defaultDeliveryTimeline}
                        onChange={(e) =>
                          setShippingSettings((prev) => ({
                            ...prev,
                            defaultDeliveryTimeline: e.target.value,
                          }))
                        }
                        placeholder="e.g. 2–4 Business Days"
                        className="w-full h-10 px-3 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-mono uppercase text-[#66625B] mb-1.5">
                        Luxury Packaging Type
                      </label>
                      <input
                        type="text"
                        required
                        value={shippingSettings.defaultPackagingType}
                        onChange={(e) =>
                          setShippingSettings((prev) => ({
                            ...prev,
                            defaultPackagingType: e.target.value,
                          }))
                        }
                        placeholder="e.g. Cotton Garment Box"
                        className="w-full h-10 px-3 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-mono uppercase text-[#66625B] mb-1.5">
                        Return &amp; Exchange Window
                      </label>
                      <input
                        type="text"
                        required
                        value={shippingSettings.defaultReturnPolicy}
                        onChange={(e) =>
                          setShippingSettings((prev) => ({
                            ...prev,
                            defaultReturnPolicy: e.target.value,
                          }))
                        }
                        placeholder="e.g. 14-Day Free Exchanges"
                        className="w-full h-10 px-3 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] outline-none"
                      />
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#D8D5CD] dark:border-[#262629] flex justify-end">
                    <button
                      type="submit"
                      disabled={isSavingShipping}
                      className="h-10 px-6 bg-[#0B0B0C] dark:bg-[#F3F1EC] text-[#F3F2EE] dark:text-[#0B0B0C] text-xs font-medium uppercase tracking-[0.14em] cursor-pointer"
                    >
                      {isSavingShipping ? "Updating Database..." : "Save Shipping Policies"}
                    </button>
                  </div>
                </form>
              </div>

              {/* Live Preview Card */}
              <div className="lg:col-span-4 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629] p-5 space-y-4">
                <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#0B0B0C] dark:text-[#FFCF00] block">
                  Storefront Client Preview
                </span>

                <div className="bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] p-4 rounded-xs space-y-3">
                  <div className="flex items-center gap-2">
                    <Truck className="w-4 h-4 text-[#0B0B0C]" />
                    <span className="text-xs font-medium uppercase tracking-wider">
                      Delivery &amp; Packaging Specs
                    </span>
                  </div>

                  <div className="space-y-2 text-xs divide-y divide-[#D8D5CD] dark:divide-[#262629]">
                    <div className="pt-2 flex justify-between">
                      <span className="text-[#66625B]">Standard Rate:</span>
                      <span className="font-mono font-medium">
                        {formatNaira(shippingSettings.defaultShippingFee)}
                      </span>
                    </div>
                    <div className="pt-2 flex justify-between">
                      <span className="text-[#66625B]">Free Delivery Over:</span>
                      <span className="font-mono font-medium text-[#1D7A46] dark:text-[#67E28E]">
                        {shippingSettings.isFreeShippingGlobal
                          ? "Site-Wide Free"
                          : formatNaira(shippingSettings.freeShippingThreshold)}
                      </span>
                    </div>
                    <div className="pt-2 flex justify-between">
                      <span className="text-[#66625B]">Timeline:</span>
                      <span>{shippingSettings.defaultDeliveryTimeline}</span>
                    </div>
                    <div className="pt-2 flex justify-between">
                      <span className="text-[#66625B]">Box Type:</span>
                      <span>{shippingSettings.defaultPackagingType}</span>
                    </div>
                    <div className="pt-2 flex justify-between">
                      <span className="text-[#66625B]">Exchanges:</span>
                      <span>{shippingSettings.defaultReturnPolicy}</span>
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-[#66625B] leading-relaxed">
                  These settings govern calculations in the customer Bag, invoice generation, checkout authorization, and product detail accordions.
                </p>
              </div>
            </div>
          </div>
        )}
          </>
        )}
      </main>

      {/* ORDER INVOICE INSPECTION MODAL */}
      {inspectedOrder && (
        <div
          onClick={() => setInspectedOrder(null)}
          className="fixed inset-0 z-[80] bg-black/75 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] max-w-xl w-full p-6 space-y-5 my-8 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-[#D8D5CD] dark:border-[#262629] pb-3">
              <div>
                <span className="text-[10px] font-mono uppercase text-[#0B0B0C] block">
                  Official Order Dossier &middot; {inspectedOrder.paymentMethod || "WhatsApp Concierge"}
                </span>
                <h3 className="font-display text-2xl font-medium">
                  Order #{inspectedOrder.id}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectedOrder(null)}
                className="p-1 text-[#66625B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-[#262629]">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#66625B] dark:text-[#A7A299] block mb-1">
                    Client Details
                  </span>
                  <p className="font-semibold text-[#0B0B0C] dark:text-[#F3F1EC]">
                    {inspectedOrder.customerName || "Valued Client"}
                  </p>
                  {inspectedOrder.customerPhone && (
                    <p className="font-mono text-[11px] text-[#0B0B0C] dark:text-[#FFCF00] mt-0.5">
                      {inspectedOrder.customerPhone}
                    </p>
                  )}
                  {(inspectedOrder.customerEmail || inspectedOrder.userId) && (
                    <p className="font-mono text-[11px] text-[#66625B] dark:text-[#A7A299] break-all mt-0.5">
                      {inspectedOrder.customerEmail || inspectedOrder.userId}
                    </p>
                  )}
                </div>
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#66625B] dark:text-[#A7A299] block mb-1">
                    Delivery Destination
                  </span>
                  <p className="text-[#0B0B0C] dark:text-[#F3F1EC] leading-relaxed">
                    {inspectedOrder.shippingAddress ||
                      [
                        inspectedOrder.shippingStreet,
                        inspectedOrder.shippingCity,
                        inspectedOrder.shippingState,
                        inspectedOrder.shippingCountry || "Nigeria",
                      ]
                        .filter(Boolean)
                        .join(", ") ||
                      "Address pending confirmation via WhatsApp"}
                  </p>
                  {inspectedOrder.deliveryNotes && (
                    <p className="text-[11px] text-[#66625B] dark:text-[#A7A299] italic mt-1">
                      Note: &ldquo;{inspectedOrder.deliveryNotes}&rdquo;
                    </p>
                  )}
                </div>
              </div>

              <div className="flex justify-between items-center py-1.5 border-b border-[#D8D5CD] dark:border-[#262629]">
                <span className="text-[#66625B]">Dispatch Stage</span>
                <span className="font-mono font-semibold text-[#0B0B0C]">
                  {inspectedOrder.status}
                </span>
              </div>

              <div className="space-y-2 pt-2">
                {inspectedOrder.items?.map((item, idx) => {
                  const prodId = item.product?.id || (item as any).productId;
                  return (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-3 py-2 border-b border-[#D8D5CD] dark:border-[#262629]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="font-medium truncate">
                            {item.product?.name || (item as any).productName || "BTNX Piece"}
                          </p>
                          {prodId && (
                            <a
                              href={`/product/${encodeURIComponent(prodId)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-0.5 text-[10px] font-mono text-[#0B0B0C] dark:text-[#FFCF00] hover:underline shrink-0"
                              title="Open product preview link"
                            >
                              <span>Link</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                        </div>
                        <p className="font-mono text-[10px] text-[#66625B]">
                          Qty {item.quantity} · Size {item.size} · {item.color}
                        </p>
                      </div>
                      <span className="font-mono tabular-nums shrink-0">
                        {formatNaira(
                          ((item.product?.price ?? (item as any).price) || 0) *
                            (item.quantity || 1)
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>

              {typeof inspectedOrder.shippingFee === "number" && (
                <div className="flex justify-between text-[11px] text-[#66625B] pt-1">
                  <span>Shipping Fee</span>
                  <span className="font-mono">
                    {inspectedOrder.shippingFee > 0
                      ? formatNaira(inspectedOrder.shippingFee)
                      : "FREE"}
                  </span>
                </div>
              )}

              {inspectedOrder.discountAmount && inspectedOrder.discountAmount > 0 ? (
                <div className="flex justify-between text-[11px] text-[#15803d] pt-0.5">
                  <span>
                    Discount {inspectedOrder.promoCode ? `(${inspectedOrder.promoCode})` : ""}
                  </span>
                  <span className="font-mono">
                    -{formatNaira(inspectedOrder.discountAmount)}
                  </span>
                </div>
              ) : null}

              <div className="flex justify-between items-baseline pt-3 text-sm font-semibold">
                <span>Order Total</span>
                <span className="font-mono text-base tabular-nums">
                  {formatNaira(inspectedOrder.total)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-[#D8D5CD] dark:border-[#262629]">
              {inspectedOrder.customerPhone && (
                <a
                  href={`https://wa.me/${inspectedOrder.customerPhone.replace(/[^0-9]/g, "").replace(/^0/, "234")}?text=${encodeURIComponent(
                    `Hello ${inspectedOrder.customerName || "there"}, this is BTNX BTNX Atelier regarding your Order #${inspectedOrder.id} (${formatNaira(inspectedOrder.total)}).`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3.5 bg-[#25D366] text-[#0B141A] text-[11px] font-semibold uppercase inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Message Client</span>
                </a>
              )}
              <button
                type="button"
                onClick={() =>
                  downloadOrderInvoice(inspectedOrder, {
                    name: inspectedOrder.customerName,
                    email:
                      inspectedOrder.customerEmail ||
                      inspectedOrder.userId ||
                      "client@btnx.store",
                    phone: inspectedOrder.customerPhone,
                  })
                }
                className="h-9 px-4 border border-[#D8D5CD] dark:border-[#262629] text-[11px] font-medium uppercase inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Invoice</span>
              </button>
              <button
                type="button"
                onClick={() => setInspectedOrder(null)}
                className="h-9 px-5 bg-[#0B0B0C] dark:bg-[#F3F1EC] text-[#F3F2EE] dark:text-[#0B0B0C] text-[11px] font-medium uppercase cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Lightbox for Support Images */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-[95] bg-black/85 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-[#262629] p-3 max-w-3xl w-full"
          >
            <div className="flex justify-between items-center pb-2 mb-2 border-b border-[#D8D5CD] dark:border-[#262629]">
              <span className="font-mono text-xs uppercase text-[#66625B]">
                Client Image Attachment
              </span>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={lightboxImage}
              alt="Inspection"
              className="w-full max-h-[75vh] object-contain mx-auto"
            />
          </div>
        </div>
      )}
    </div>
  );
}
