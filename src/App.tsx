import { useState, useEffect, useLayoutEffect, useRef, lazy, Suspense } from "react";
import { AnimatePresence, MotionConfig } from "motion/react";
import {
  Routes,
  Route,
  Navigate,
  useNavigate,
  useLocation,
  useSearchParams,
  useParams,
} from "react-router-dom";
import Header from "./components/Header";
import Hero from "./components/Hero";
import ZttwHomeSections from "./components/ZttwHomeSections";
import Footer from "./components/Footer";
import FloatingConciergeWidget from "./components/FloatingConciergeWidget";
import Notification, { Toast } from "./components/Notification";
import SeoManager from "./components/SeoManager";

const ProductModal = lazy(() => import("./components/ProductModal"));
const QuickAddDrawer = lazy(() => import("./components/QuickAddDrawer"));
const CartDrawer = lazy(() => import("./components/CartDrawer"));
const Shop = lazy(() => import("./pages/Shop"));
const Promos = lazy(() => import("./pages/Promos"));
const Saved = lazy(() => import("./pages/Saved"));
const Bag = lazy(() => import("./pages/Bag"));
const Gallery = lazy(() => import("./pages/Gallery"));
const About = lazy(() => import("./pages/About"));
const Notifications = lazy(() => import("./pages/Notifications"));
const TrackOrder = lazy(() => import("./pages/TrackOrder"));
const UserProfileModal = lazy(() => import("./components/UserProfileModal"));
const AuthModal = lazy(() => import("./components/AuthModal"));
const InvoiceModal = lazy(() => import("./components/InvoiceModal"));
const Support = lazy(() => import("./pages/Support"));
const AdminPortal = lazy(() => import("./pages/AdminPortal"));
import { Product, CartItem, Order } from "./types";
import { LOCAL_PRODUCT_IMAGES, NEW_YEAR_PRODUCTS } from "./data";
import { useAuth } from "./context/AuthContext";
import { useNotifications } from "./hooks/useNotifications";
import { db, handleFirestoreError, OperationType } from "./lib/firebase";
import { formatNaira } from "./utils/currency";
import { downloadOrderInvoice } from "./utils/invoice";
import {
  doc,
  getDoc,
  getDocs,
  increment,
  updateDoc,
  collection,
  query,
  where,
  limit,
  onSnapshot,
  setDoc,
  addDoc,
} from "firebase/firestore";

function DirectProductRoute({
  products,
  renderProductDetail,
}: {
  products: Product[];
  renderProductDetail: (product: Product) => React.ReactNode;
}) {
  const { productId } = useParams();
  const match =
    products.find((p) => p.id === productId) ||
    NEW_YEAR_PRODUCTS.find((p) => p.id === productId) ||
    null;
  if (!match) return <Navigate to="/shop" replace />;
  return <>{renderProductDetail(match)}</>;
}

export default function App() {
  const { currentUser, userData, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const isChatPage =
    location.pathname.startsWith("/support") && Boolean(searchParams.get("chat"));
  const isSupportStaff = location.pathname.startsWith("/support-staff");
  const isAdmin = location.pathname.startsWith("/admin");

  const {
    notifications,
    unreadCount,
    isLoading: isNotificationsLoading,
    markAsRead,
    markAllAsRead,
  } = useNotifications(currentUser?.uid);

  const [cart, setCart] = useState<CartItem[]>(() => {
    const savedCart = localStorage.getItem("btnx_cart") || localStorage.getItem("klamby_cart");
    return savedCart ? JSON.parse(savedCart) : [];
  });

  const [wishlist, setWishlist] = useState<Product[]>(() => {
    try {
      const saved = localStorage.getItem("btnx_wishlist");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [orders, setOrders] = useState<Order[]>([]);
  const [isCartDrawerOpen, setIsCartDrawerOpen] = useState(false);
  const [hasLoadedCartDrawer, setHasLoadedCartDrawer] = useState(false);
  const [quickAddProduct, setQuickAddProduct] = useState<Product | null>(null);
  const [hasLoadedQuickAdd, setHasLoadedQuickAdd] = useState(false);

  useEffect(() => {
    if (isCartDrawerOpen) setHasLoadedCartDrawer(true);
  }, [isCartDrawerOpen]);

  useEffect(() => {
    if (quickAddProduct) setHasLoadedQuickAdd(true);
  }, [quickAddProduct]);

  const isApplyingRemoteCartRef = useRef(false);
  const cartLoadedFromCloudRef = useRef<string | null>(null);
  const modifiedDuringAuthBootRef = useRef(false);

  useEffect(() => {
    if (!currentUser) {
      const saved = localStorage.getItem("btnx_orders") || localStorage.getItem("klamby_orders");
      setOrders(saved ? JSON.parse(saved) : []);
      return;
    }

    const uid = currentUser.uid;
    const lowerEmail = (currentUser.email || "").trim().toLowerCase();
    const bucketBySource = new Map<string, Order[]>();

    const recomputeUnifiedOrders = () => {
      let deletedOrdIds: string[] = [];
      try {
        const rawDel = localStorage.getItem("btnx_deleted_order_ids");
        if (rawDel) deletedOrdIds = JSON.parse(rawDel);
      } catch {}

      const mergedMap = new Map<string, Order>();
      for (const list of bucketBySource.values()) {
        for (const ord of list) {
          if (!ord?.id || deletedOrdIds.includes(ord.id) || (ord as any).isDeleted) continue;
          const ordUid = String(ord.userId || "").trim();
          const ordEmail = String(ord.customerEmail || ord.userEmail || "")
            .trim()
            .toLowerCase();
          const belongsToUser =
            ordUid === uid ||
            (lowerEmail &&
              ordEmail === lowerEmail &&
              (!ordUid ||
                ordUid.startsWith("guest_") ||
                ordUid.startsWith("cust_") ||
                ordUid === "mcp_customer"));
          if (belongsToUser) {
            mergedMap.set(ord.id, ord);
          }
        }
      }

      const fetchedOrders = Array.from(mergedMap.values());
      fetchedOrders.sort((a: any, b: any) => {
        const timeA = a.createdAt?.toMillis
          ? a.createdAt.toMillis()
          : typeof a.createdAt === "string"
          ? Date.parse(a.createdAt) || 0
          : a.date
          ? new Date(a.date).getTime()
          : 0;
        const timeB = b.createdAt?.toMillis
          ? b.createdAt.toMillis()
          : typeof b.createdAt === "string"
          ? Date.parse(b.createdAt) || 0
          : b.date
          ? new Date(b.date).getTime()
          : 0;
        return timeB - timeA;
      });
      setOrders(fetchedOrders);
    };

    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        query(collection(db, "orders"), where("userId", "==", uid)),
        (snapshot) => {
          bucketBySource.set(
            "uid",
            snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Order))
          );
          recomputeUnifiedOrders();
        },
        (error) => {
          console.warn("[Orders UID Subscription Notice]:", error);
        }
      )
    );

    if (lowerEmail) {
      unsubs.push(
        onSnapshot(
          query(collection(db, "orders"), where("customerEmail", "==", lowerEmail), limit(50)),
          (snapshot) => {
            bucketBySource.set(
              "customerEmail",
              snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Order))
            );
            recomputeUnifiedOrders();
          },
          () => {}
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, "orders"), where("userEmail", "==", lowerEmail), limit(50)),
          (snapshot) => {
            bucketBySource.set(
              "userEmail",
              snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Order))
            );
            recomputeUnifiedOrders();
          },
          () => {}
        )
      );
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [currentUser]);

  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [appliedDiscount, setAppliedDiscount] = useState<number>(0);
  const [appliedCode, setAppliedCode] = useState<string>("");
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    try {
      const fullRoute = `${location.pathname}${location.search}`;
      sessionStorage.setItem("btnx_last_route", fullRoute);
      localStorage.setItem("btnx_last_route", fullRoute);
    } catch {}
  }, [location.pathname, location.search]);

  const [products, setProducts] = useState<Product[]>(() => {
    try {
      const cached = localStorage.getItem("btnx_cloud_products");
      const delCached = localStorage.getItem("btnx_deleted_product_ids");
      const deletedIds: string[] = delCached ? JSON.parse(delCached) : [];
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.filter((p: Product) => !deletedIds.includes(p.id) && !p.isDraft);
        }
      }
    } catch {}
    return NEW_YEAR_PRODUCTS;
  });

  const [, setIsProductsLoading] = useState<boolean>(false);

  useEffect(() => {
    const syncProducts = () => {
      try {
        const cached = localStorage.getItem("btnx_cloud_products");
        const delCached = localStorage.getItem("btnx_deleted_product_ids");
        const deletedIds: string[] = delCached ? JSON.parse(delCached) : [];
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setProducts(parsed.filter((p: Product) => !deletedIds.includes(p.id) && !p.isDraft));
          }
        }
      } catch {}
    };

    window.addEventListener("storage", syncProducts);
    window.addEventListener("btnx_products_updated", syncProducts);
    return () => {
      window.removeEventListener("storage", syncProducts);
      window.removeEventListener("btnx_products_updated", syncProducts);
    };
  }, []);

  useEffect(() => {
    try {
      const unsub = onSnapshot(
        collection(db, "products"),
        (snapshot) => {
          setIsProductsLoading(false);
          if (!snapshot.empty) {
            const delCached = localStorage.getItem("btnx_deleted_product_ids");
            const deletedIds: string[] = delCached ? JSON.parse(delCached) : [];
            const fetched = snapshot.docs
              .map((d) => {
                const data = d.data();
                const localFallback = LOCAL_PRODUCT_IMAGES[d.id];
                const resolvedImg =
                  data.image && !data.image.includes("/og/")
                    ? data.image
                    : localFallback || data.image || "";
                return {
                  id: d.id,
                  ...data,
                  image: resolvedImg,
                } as Product;
              })
              .filter((p) => !deletedIds.includes(p.id) && !p.isDraft);

            setProducts(fetched.length > 0 ? fetched : NEW_YEAR_PRODUCTS);
            try {
              const slimCache = fetched.map((p) => {
                const safeImg =
                  p.image && p.image.startsWith("data:") && p.image.length > 80000
                    ? LOCAL_PRODUCT_IMAGES[p.id] || `/og/${encodeURIComponent(p.id)}.jpg`
                    : p.image;
                const safeImages = Array.isArray(p.images)
                  ? p.images.filter((img) => !(img && img.startsWith("data:") && img.length > 80000))
                  : undefined;
                return { ...p, image: safeImg, images: safeImages };
              });
              localStorage.setItem("btnx_cloud_products", JSON.stringify(slimCache));
            } catch {}
          }
        },
        (err) => {
          setIsProductsLoading(false);
          console.warn("[Firestore] Live product catalog subscription notice:", err);
        }
      );
      return () => unsub();
    } catch {
      setIsProductsLoading(false);
    }
  }, []);

  const urlProductId = searchParams.get("product");
  const activeProduct: Product | null = urlProductId
    ? products.find((p) => p.id === urlProductId) ||
      NEW_YEAR_PRODUCTS.find((p) => p.id === urlProductId) ||
      null
    : null;

  const accountParam = searchParams.get("account") as "profile" | "orders" | "favorites" | null;
  const isProfileOpen = Boolean(accountParam);
  const activeProfileTab: "profile" | "orders" | "favorites" =
    accountParam === "orders" || accountParam === "favorites" ? accountParam : "profile";

  useLayoutEffect(() => {
    const navState = location.state as { scrollToSection?: string } | null;
    if (location.pathname === "/" && navState?.scrollToSection && !activeProduct) {
      const targetEl = document.getElementById(navState.scrollToSection);
      if (targetEl) {
        const headerHeight = 80;
        const targetTop = Math.max(
          0,
          targetEl.getBoundingClientRect().top + window.scrollY - headerHeight
        );
        window.scrollTo(0, targetTop);
        return;
      }
    }
    window.scrollTo(0, 0);
  }, [location.pathname, location.state, activeProduct?.id]);

  const setActiveProduct = (product: Product | null) => {
    if (!product && location.pathname.startsWith("/product/")) {
      navigate("/shop");
      return;
    }
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (product) {
          next.set("product", product.id);
          next.delete("account");
        } else {
          next.delete("product");
        }
        return next;
      },
      { replace: false }
    );
  };

  const handleOpenProfileModal = (tab: "profile" | "orders" | "favorites" = "profile") => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("product");
        next.set("account", tab);
        return next;
      },
      { replace: false }
    );
  };

  const handleCloseProfileModal = () => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("account");
        return next;
      },
      { replace: false }
    );
  };

  useEffect(() => {
    localStorage.setItem("btnx_cart", JSON.stringify(cart));
  }, [cart]);

  const latestCartRef = useRef(cart);
  latestCartRef.current = cart;
  const latestAppliedCodeRef = useRef(appliedCode);
  latestAppliedCodeRef.current = appliedCode;
  const latestAppliedDiscountRef = useRef(appliedDiscount);
  latestAppliedDiscountRef.current = appliedDiscount;

  // Real-time bi-directional Cloud Shopping Bag sync (Storefront <-> MCP)
  useEffect(() => {
    if (!currentUser?.uid) {
      cartLoadedFromCloudRef.current = null;
      return;
    }

    const uid = currentUser.uid;
    const cartRef = doc(db, "carts", uid);

    const unsub = onSnapshot(
      cartRef,
      (snap) => {
        if (!snap.exists()) {
          if (cartLoadedFromCloudRef.current !== uid) {
            cartLoadedFromCloudRef.current = uid;
            if (cart.length > 0) {
              const sanitizedItems = cart.slice(0, 50).map((it) => {
                const { images: _imgs, heroImage: _hero, ...restProd } = it.product;
                const safeImg =
                  restProd.image &&
                  restProd.image.startsWith("data:") &&
                  restProd.image.length > 150000
                    ? `/og/${encodeURIComponent(restProd.id)}.jpg`
                    : restProd.image;
                return {
                  productId: restProd.id,
                  quantity: it.quantity,
                  selectedSize: it.selectedSize || "M",
                  selectedColor: it.selectedColor || "Default",
                  product: { ...restProd, image: safeImg },
                };
              });
              void setDoc(
                cartRef,
                JSON.parse(
                  JSON.stringify({
                    id: uid,
                    userId: uid,
                    userEmail: (currentUser.email || "").toLowerCase(),
                    items: sanitizedItems,
                    appliedCode: appliedCode || "",
                    appliedDiscount: appliedDiscount || 0,
                    source: "storefront",
                    updatedAt: new Date().toISOString(),
                  })
                )
              ).catch(() => {});
            }
          }
          return;
        }

        const data = snap.data();
        const isFirstCloudSyncForUid = cartLoadedFromCloudRef.current !== uid;
        cartLoadedFromCloudRef.current = uid;

        if (
          data.source === "mcp-agent" ||
          data.source === "mcp-server" ||
          snap.metadata.hasPendingWrites === false
        ) {
          const remoteItemsRaw = Array.isArray(data.items) ? data.items : [];
          let mappedRemoteCart: CartItem[] = remoteItemsRaw
            .filter((it: any) => it && (it.product || it.productId))
            .map((it: any) => {
              const pid = it.product?.id || it.productId;
              const liveMatch = products.find((p) => p.id === pid);
              const prodObj: Product = liveMatch || {
                ...(it.product || {}),
                id: pid,
                name: it.product?.name || it.productName || "BTNX Piece",
                category: it.product?.category || "BTNX Drop",
                price: Number(it.product?.price ?? it.price ?? 75000),
                image:
                  LOCAL_PRODUCT_IMAGES[pid] ||
                  it.product?.image ||
                  `/og/${encodeURIComponent(pid)}.jpg`,
                description: it.product?.description || "",
              };
              return {
                product: prodObj,
                quantity: Math.max(1, Number(it.quantity) || 1),
                selectedSize: it.selectedSize || it.size || "M",
                selectedColor: it.selectedColor || it.color || "Default",
              };
            });

          // Preserve any items the user added while Firebase Auth was still booting
          if (isFirstCloudSyncForUid && modifiedDuringAuthBootRef.current) {
            modifiedDuringAuthBootRef.current = false;
            const merged = [...mappedRemoteCart];
            for (const loc of latestCartRef.current) {
              const idx = merged.findIndex(
                (m) =>
                  m.product.id === loc.product.id &&
                  m.selectedSize === loc.selectedSize &&
                  m.selectedColor === loc.selectedColor
              );
              if (idx === -1) {
                merged.push(loc);
              }
            }
            mappedRemoteCart = merged;
          }

          const localSig = JSON.stringify(
            latestCartRef.current.map(
              (c) => `${c.product.id}:${c.selectedSize}:${c.selectedColor}:${c.quantity}`
            )
          );
          const remoteSig = JSON.stringify(
            mappedRemoteCart.map(
              (c) => `${c.product.id}:${c.selectedSize}:${c.selectedColor}:${c.quantity}`
            )
          );

          const codeChanged =
            typeof data.appliedCode === "string" &&
            data.appliedCode !== latestAppliedCodeRef.current;
          const discountChanged =
            typeof data.appliedDiscount === "number" &&
            data.appliedDiscount !== latestAppliedDiscountRef.current;

          if (localSig !== remoteSig || codeChanged || discountChanged) {
            isApplyingRemoteCartRef.current = true;
            if (localSig !== remoteSig) setCart(mappedRemoteCart);
            if (codeChanged) setAppliedCode(data.appliedCode);
            if (discountChanged) setAppliedDiscount(data.appliedDiscount);
          }
        }
      },
      () => {}
    );

    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.uid, products.length]);

  useEffect(() => {
    if (!currentUser?.uid || cartLoadedFromCloudRef.current !== currentUser.uid) return;
    if (isApplyingRemoteCartRef.current) {
      isApplyingRemoteCartRef.current = false;
      return;
    }

    const uid = currentUser.uid;
    const sanitizedItems = cart.slice(0, 50).map((it) => {
      const { images: _imgs, heroImage: _hero, ...restProd } = it.product;
      const safeImg =
        restProd.image && restProd.image.startsWith("data:") && restProd.image.length > 150000
          ? `/og/${encodeURIComponent(restProd.id)}.jpg`
          : restProd.image;
      return {
        productId: restProd.id,
        quantity: it.quantity,
        selectedSize: it.selectedSize || "M",
        selectedColor: it.selectedColor || "Default",
        product: { ...restProd, image: safeImg },
      };
    });

    const payload = JSON.parse(
      JSON.stringify({
        id: uid,
        userId: uid,
        userEmail: (currentUser.email || "").toLowerCase(),
        items: sanitizedItems,
        appliedCode: appliedCode || "",
        appliedDiscount: appliedDiscount || 0,
        source: "storefront",
        updatedAt: new Date().toISOString(),
      })
    );

    void setDoc(doc(db, "carts", uid), payload).catch(() => {});
  }, [cart, appliedCode, appliedDiscount, currentUser?.uid, currentUser?.email]);

  useEffect(() => {
    localStorage.setItem("btnx_wishlist", JSON.stringify(wishlist));
  }, [wishlist]);

  useEffect(() => {
    if (!currentUser) {
      localStorage.setItem("btnx_orders", JSON.stringify(orders));
    }
  }, [orders, currentUser]);

  const clientInfo = {
    name: userData?.name,
    email: currentUser?.email || "",
    phone: userData?.phone,
    shippingStreet: userData?.shippingStreet,
    shippingCity: userData?.shippingCity,
    shippingZip: userData?.shippingZip,
    shippingCountry: userData?.shippingCountry,
  };

  const handleOpenCart = () => {
    if (location.pathname === "/bag") return;
    setIsCartDrawerOpen(true);
  };

  const handleDownloadInvoice = (order: Order) => {
    downloadOrderInvoice(order, clientInfo);
    handleAddToast(`Downloaded Invoice-${order.id}.html.`, "success");
  };

  const handleApplyVoucher = async (code: string): Promise<boolean> => {
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) return false;

    const hasOnlyDiscountedItems =
      cart.length > 0 &&
      cart.every((item) =>
        Boolean(item.product.originalPrice && item.product.originalPrice > item.product.price)
      );

    if (hasOnlyDiscountedItems) {
      handleAddToast(
        "Promo codes cannot be applied to items that already have a discount.",
        "error"
      );
      return false;
    }

    const someDiscounted = cart.some((item) =>
      Boolean(item.product.originalPrice && item.product.originalPrice > item.product.price)
    );

    if (cleanCode === "KLAMBY50" || cleanCode === "BTNX50") {
      setAppliedDiscount(0.5);
      setAppliedCode(cleanCode);
      handleAddToast(
        someDiscounted
          ? `Code '${cleanCode}' applied (50% off eligible full-price pieces).`
          : `Code '${cleanCode}' applied (50% off).`,
        "success"
      );
      return true;
    }

    try {
      const q = query(collection(db, "promoCodes"), where("code", "==", cleanCode));
      const querySnapshot = await getDocs(q);

      if (querySnapshot.empty) {
        handleAddToast("Invalid voucher code.", "error");
        return false;
      }

      const promoData = querySnapshot.docs[0].data();
      if (promoData.expiresAt && new Date(promoData.expiresAt) < new Date()) {
        handleAddToast("This promo code has expired.", "error");
        return false;
      }
      if (promoData.isActive === false) {
        handleAddToast("This promo code is currently inactive.", "error");
        return false;
      }

      const discountPct = promoData.discountPercentage || 0;
      setAppliedDiscount(discountPct / 100);
      setAppliedCode(cleanCode);
      handleAddToast(`Voucher '${cleanCode}' applied (${discountPct}% off).`, "success");
      return true;
    } catch (err) {
      handleAddToast("Unable to validate voucher code right now.", "error");
      handleFirestoreError(err, OperationType.LIST, "promoCodes");
      return false;
    }
  };

  const handleRemoveVoucher = () => {
    setAppliedDiscount(0);
    setAppliedCode("");
  };

  const handlePlaceOrder = async (newOrder: Order) => {
    const orderPath = `orders/${newOrder.id}`;
    setOrders((prev) => {
      const next = [newOrder, ...prev.filter((o) => o.id !== newOrder.id)];
      try {
        localStorage.setItem("btnx_orders", JSON.stringify(next));
      } catch {}
      return next;
    });

    try {
      const fallbackGuestId =
        newOrder.userId && newOrder.userId.startsWith("guest_")
          ? newOrder.userId
          : `guest_${Date.now()}`;
      const cleanPayload = JSON.parse(
        JSON.stringify({
          ...newOrder,
          userId: currentUser?.uid || fallbackGuestId,
          userEmail: currentUser?.email || newOrder.customerEmail || newOrder.userEmail || "",
          source: newOrder.source || "whatsapp-checkout",
          createdAt: newOrder.createdAt || new Date().toISOString(),
        })
      );
      await setDoc(doc(db, "orders", newOrder.id), cleanPayload);

      if (currentUser?.uid) {
        try {
          await addDoc(collection(db, "notifications"), {
            userId: currentUser.uid,
            title: `Order #${newOrder.id} Submitted`,
            message: `Your order #${newOrder.id} (${formatNaira(
              newOrder.total
            )}) has been prepared for WhatsApp payment confirmation.`,
            type: "order_status",
            isRead: false,
            createdAt: new Date().toISOString(),
          });
        } catch {}
      }
    } catch (err) {
      console.warn(`[Order Cloud Sync Notice] (${orderPath}):`, err);
    }
  };

  const handleToggleWishlist = (product: Product) => {
    setWishlist((prev) => {
      const exists = prev.some((p) => p.id === product.id);
      if (exists) {
        handleAddToast(`Removed "${product.name}" from saved.`, "info");
        return prev.filter((p) => p.id !== product.id);
      } else {
        handleAddToast(`Saved "${product.name}".`, "success");
        return [product, ...prev];
      }
    });
  };

  const handleAddToBag = (product: Product, size?: string, color?: string) => {
    if (!currentUser) modifiedDuringAuthBootRef.current = true;
    const chosenSize = size || product.sizes?.[0] || "M";
    const chosenColor = color || product.colors?.[0] || "Default";

    setCart((prevCart) => {
      const existingIdx = prevCart.findIndex(
        (item) =>
          item.product.id === product.id &&
          item.selectedSize === chosenSize &&
          item.selectedColor === chosenColor
      );

      if (existingIdx > -1) {
        const newCart = [...prevCart];
        newCart[existingIdx] = {
          ...newCart[existingIdx],
          quantity: newCart[existingIdx].quantity + 1,
        };
        return newCart;
      } else {
        return [
          ...prevCart,
          { product, quantity: 1, selectedSize: chosenSize, selectedColor: chosenColor },
        ];
      }
    });

    if (currentUser) {
      const productPath = `products/${product.id}`;
      void (async () => {
        try {
          const prodRef = doc(db, "products", product.id);
          const snap = await getDoc(prodRef);
          if (snap.exists()) {
            await updateDoc(prodRef, { cartCount: increment(1) });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, productPath);
        }
      })();
    }

    handleAddToast(`Added "${product.name}" (${chosenSize}) to cart.`, "success");
  };

  const handleUpdateQuantity = (
    productId: string,
    size: string,
    color: string,
    quantity: number
  ) => {
    if (quantity <= 0) {
      handleRemoveItem(productId, size, color);
      return;
    }

    setCart((prevCart) =>
      prevCart.map((item) =>
        item.product.id === productId &&
        item.selectedSize === size &&
        item.selectedColor === color
          ? { ...item, quantity }
          : item
      )
    );
  };

  const handleRemoveItem = (productId: string, size: string, color: string) => {
    const itemToRemove = cart.find(
      (item) =>
        item.product.id === productId &&
        item.selectedSize === size &&
        item.selectedColor === color
    );

    setCart((prevCart) =>
      prevCart.filter(
        (item) =>
          !(
            item.product.id === productId &&
            item.selectedSize === size &&
            item.selectedColor === color
          )
      )
    );

    if (itemToRemove) {
      handleAddToast(`Removed "${itemToRemove.product.name}" from cart.`, "info");
    }
  };

  const handleClearCart = () => {
    setCart([]);
  };

  const handleAddToast = (
    message: string,
    type: "success" | "error" | "info" = "success"
  ) => {
    const id = Math.random().toString(36).substring(2, 11);
    setToasts((prev) => [...prev, { id, message, type }]);

    setTimeout(() => {
      handleRemoveToast(id);
    }, 3500);
  };

  const handleRemoveToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const renderProductDetail = (product: Product) => (
    <ProductModal
      key={product.id}
      product={product}
      cart={cart}
      onClose={() => setActiveProduct(null)}
      onAddToBag={handleAddToBag}
      onUpdateQuantity={handleUpdateQuantity}
      onOpenCart={handleOpenCart}
      onQuickAdd={setQuickAddProduct}
      onSelectProduct={setActiveProduct}
      isWishlisted={wishlist.some((p) => p.id === product.id)}
      onToggleWishlist={handleToggleWishlist}
      onOpenAuth={() => setIsAuthOpen(true)}
      onAddToast={handleAddToast}
      allProducts={products}
    />
  );

  const handleOpenSupport = (orderId?: string) => {
    handleCloseProfileModal();
    if (orderId) {
      navigate(`/support?order=${encodeURIComponent(orderId)}`);
    } else {
      navigate("/support");
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <SeoManager activeProduct={activeProduct} />
      <div
        className="min-h-screen bg-[#F3F2EE] dark:bg-[#0B0B0C] font-sans text-[#0B0B0C] dark:text-[#F3F2EE] antialiased flex flex-col justify-between selection:bg-[#0B0B0C] selection:text-[#F3F2EE] dark:selection:bg-[#F3F2EE] dark:selection:text-[#0B0B0C]"
        id="main-layout"
      >
        <Notification toasts={toasts} onClose={handleRemoveToast} />

        {!isChatPage && !isSupportStaff && !isAdmin && (
          <Header
            cart={cart}
            onOpenCart={handleOpenCart}
            onOpenFullBag={() => navigate("/bag")}
            onOpenAuth={() => setIsAuthOpen(true)}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onCategoryFilter={setCategoryFilter}
            onOpenProfile={(tab) => {
              if (tab === "favorites") {
                navigate("/saved");
                return;
              }
              handleOpenProfileModal(tab || "profile");
            }}
            onOpenProduct={setActiveProduct}
            notifications={notifications}
            unreadCount={unreadCount}
            isNotificationsLoading={isNotificationsLoading}
            onMarkAsRead={markAsRead}
            onMarkAllAsRead={markAllAsRead}
            onOpenSupport={() => handleOpenSupport()}
            products={products}
          />
        )}

        <main className="flex-grow">
          <Suspense fallback={<div className="min-h-[60vh]" />}>
            <Routes>
              <Route
                path="/"
                element={
                  activeProduct ? (
                    renderProductDetail(activeProduct)
                  ) : (
                    <>
                      <Hero onOpenProduct={setActiveProduct} products={products} />
                      <ZttwHomeSections
                        products={products}
                        cart={cart}
                        wishlist={wishlist}
                        categoryFilter={categoryFilter}
                        searchQuery={searchQuery}
                        onCategoryFilter={setCategoryFilter}
                        onResetFilter={() => {
                          setCategoryFilter("");
                          setSearchQuery("");
                        }}
                        onOpenProduct={setActiveProduct}
                        onQuickAdd={setQuickAddProduct}
                        activeQuickAddId={quickAddProduct?.id || null}
                        onCloseQuickAdd={() => setQuickAddProduct(null)}
                        onAddToBag={handleAddToBag}
                        onOpenCart={handleOpenCart}
                        onToggleWishlist={handleToggleWishlist}
                        onAddToast={handleAddToast}
                      />
                    </>
                  )
                }
              />
              <Route
                path="/product/:productId"
                element={
                  <DirectProductRoute
                    products={products}
                    renderProductDetail={renderProductDetail}
                  />
                }
              />
              <Route
                path="/shop"
                element={
                  activeProduct ? (
                    renderProductDetail(activeProduct)
                  ) : (
                    <Shop
                      cart={cart}
                      onOpenProduct={setActiveProduct}
                      onQuickAdd={setQuickAddProduct}
                      activeQuickAddId={quickAddProduct?.id || null}
                      onCloseQuickAdd={() => setQuickAddProduct(null)}
                      onAddToBag={handleAddToBag}
                      onUpdateQuantity={handleUpdateQuantity}
                      onAddToast={handleAddToast}
                      onOpenCart={handleOpenCart}
                      wishlist={wishlist}
                      onToggleWishlist={handleToggleWishlist}
                      globalSearchQuery={searchQuery}
                      products={products}
                    />
                  )
                }
              />
              <Route
                path="/gallery"
                element={
                  activeProduct ? (
                    renderProductDetail(activeProduct)
                  ) : (
                    <Gallery products={products} onOpenProduct={setActiveProduct} />
                  )
                }
              />
              <Route
                path="/about"
                element={activeProduct ? renderProductDetail(activeProduct) : <About />}
              />
              <Route
                path="/promos"
                element={
                  activeProduct ? (
                    renderProductDetail(activeProduct)
                  ) : (
                    <Promos
                      onApplyPromoToBag={async (code) => {
                        await handleApplyVoucher(code);
                        handleOpenCart();
                      }}
                      onAddToast={handleAddToast}
                      onOpenProduct={setActiveProduct}
                      onQuickAdd={setQuickAddProduct}
                      products={products}
                    />
                  )
                }
              />
              <Route
                path="/saved"
                element={
                  activeProduct ? (
                    renderProductDetail(activeProduct)
                  ) : (
                    <Saved
                      wishlist={wishlist}
                      cart={cart}
                      onToggleWishlist={handleToggleWishlist}
                      onOpenProduct={setActiveProduct}
                      onQuickAdd={setQuickAddProduct}
                      activeQuickAddId={quickAddProduct?.id || null}
                      onCloseQuickAdd={() => setQuickAddProduct(null)}
                      onAddToBag={handleAddToBag}
                      onUpdateQuantity={handleUpdateQuantity}
                      onOpenCart={handleOpenCart}
                    />
                  )
                }
              />
              <Route
                path="/bag"
                element={
                  activeProduct ? (
                    renderProductDetail(activeProduct)
                  ) : (
                    <Bag
                      cart={cart}
                      onUpdateQuantity={handleUpdateQuantity}
                      onRemoveItem={handleRemoveItem}
                      onClearCart={handleClearCart}
                      onAddToast={handleAddToast}
                      onPlaceOrder={handlePlaceOrder}
                      currentUser={currentUser}
                      userData={userData}
                      onOpenAuth={() => setIsAuthOpen(true)}
                      onOpenProduct={setActiveProduct}
                      appliedDiscount={appliedDiscount}
                      appliedCode={appliedCode}
                      onApplyVoucher={handleApplyVoucher}
                      onRemoveVoucher={handleRemoveVoucher}
                      onOpenOrders={() => handleOpenProfileModal("orders")}
                      onViewInvoice={(order) => setInvoiceOrder(order)}
                      onDownloadInvoice={handleDownloadInvoice}
                    />
                  )
                }
              />
              <Route
                path="/notifications"
                element={
                  activeProduct ? (
                    renderProductDetail(activeProduct)
                  ) : (
                    <Notifications
                      notifications={notifications}
                      unreadCount={unreadCount}
                      isLoading={isNotificationsLoading || authLoading}
                      currentUser={currentUser}
                      orders={orders}
                      onMarkAsRead={markAsRead}
                      onMarkAllAsRead={markAllAsRead}
                      onOpenAuth={() => setIsAuthOpen(true)}
                      onViewInvoice={(order) => setInvoiceOrder(order)}
                      onDownloadInvoice={handleDownloadInvoice}
                      onOpenOrders={() => handleOpenProfileModal("orders")}
                      onApplyPromoToBag={async (code) => {
                        await handleApplyVoucher(code);
                        handleOpenCart();
                      }}
                      onAddToast={handleAddToast}
                    />
                  )
                }
              />
              <Route
                path="/track"
                element={
                  activeProduct ? (
                    renderProductDetail(activeProduct)
                  ) : (
                    <TrackOrder
                      orders={orders}
                      currentUser={currentUser}
                      clientAddress={
                        [
                          userData?.shippingStreet,
                          userData?.shippingCity,
                          userData?.shippingCountry,
                        ]
                          .filter(Boolean)
                          .join(", ") || undefined
                      }
                      onViewInvoice={(order) => setInvoiceOrder(order)}
                      onDownloadInvoice={handleDownloadInvoice}
                      onAddToBag={handleAddToBag}
                      onOpenCart={handleOpenCart}
                      onOpenProduct={(product) => setActiveProduct(product)}
                      onAddToast={handleAddToast}
                      onOpenSupport={handleOpenSupport}
                    />
                  )
                }
              />
              <Route
                path="/support"
                element={
                  activeProduct ? (
                    renderProductDetail(activeProduct)
                  ) : (
                    <Support
                      orders={orders}
                      cart={cart}
                      wishlist={wishlist}
                      currentUser={currentUser}
                      userName={userData?.name}
                      userEmail={currentUser?.email || ""}
                      onViewInvoice={(order) => setInvoiceOrder(order)}
                      onOpenProduct={(product) => setActiveProduct(product)}
                      onAddToast={handleAddToast}
                      products={products}
                    />
                  )
                }
              />
              <Route path="/admin/*" element={<AdminPortal />} />
              <Route path="/admin" element={<AdminPortal />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </main>

        {!isChatPage && !isSupportStaff && !isAdmin && (
          <Footer
            onAddToast={handleAddToast}
            onNavigateHome={() => {
              setCategoryFilter("");
              setSearchQuery("");
            }}
            onOpenSupport={() => handleOpenSupport()}
          />
        )}

        {/* ZTTW Floating Quick-Add Glass Drawer (lazy-loaded on first trigger) */}
        {(hasLoadedQuickAdd || quickAddProduct) && (
          <Suspense fallback={null}>
            <QuickAddDrawer
              product={quickAddProduct}
              onClose={() => setQuickAddProduct(null)}
              onAddToBag={handleAddToBag}
              onOpenCartDrawer={() => setIsCartDrawerOpen(true)}
              onOpenFullDetails={(prod) => setActiveProduct(prod)}
            />
          </Suspense>
        )}

        {/* ZTTW Floating Inset Cart Glass Drawer (lazy-loaded on first trigger) */}
        {(hasLoadedCartDrawer || isCartDrawerOpen) && (
          <Suspense fallback={null}>
            <CartDrawer
              isOpen={isCartDrawerOpen}
              onClose={() => setIsCartDrawerOpen(false)}
              cart={cart}
              onUpdateQuantity={handleUpdateQuantity}
              onRemoveItem={handleRemoveItem}
              onClearCart={handleClearCart}
              onAddToast={handleAddToast}
              onPlaceOrder={handlePlaceOrder}
              currentUser={currentUser}
              userData={userData}
              onOpenAuth={() => setIsAuthOpen(true)}
              appliedDiscount={appliedDiscount}
              appliedCode={appliedCode}
              onApplyVoucher={handleApplyVoucher}
              onRemoveVoucher={handleRemoveVoucher}
            />
          </Suspense>
        )}

        {/* ZTTW Bottom-Right Floating "Chat with us" Concierge Widget */}
        {!isChatPage && !isSupportStaff && !isAdmin && !location.pathname.startsWith("/support") && (
          <FloatingConciergeWidget onOpenSupport={() => handleOpenSupport()} />
        )}

        <Suspense fallback={null}>
          <AnimatePresence>
            {isAuthOpen && (
              <AuthModal key="auth-modal" isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} />
            )}
          </AnimatePresence>
        </Suspense>

        <Suspense fallback={null}>
          <AnimatePresence>
            {isProfileOpen && (
              <UserProfileModal
                key="user-profile-modal"
                isOpen={isProfileOpen}
                onClose={handleCloseProfileModal}
                orders={orders}
                products={products}
                wishlist={wishlist}
                onToggleWishlist={handleToggleWishlist}
                onOpenProduct={(product) => setActiveProduct(product)}
                onAddToast={handleAddToast}
                onAddToBag={handleAddToBag}
                onOpenCart={handleOpenCart}
                onViewInvoice={(order) => setInvoiceOrder(order)}
                onTrackOrder={(order) => {
                  handleCloseProfileModal();
                  navigate(`/track?order=${encodeURIComponent(order.id)}`);
                }}
                onOpenSupport={handleOpenSupport}
                initialTab={activeProfileTab}
                onTabChange={(tab) => handleOpenProfileModal(tab)}
              />
            )}
          </AnimatePresence>
        </Suspense>

        <Suspense fallback={null}>
          <AnimatePresence>
            {invoiceOrder && (
              <InvoiceModal
                key={invoiceOrder.id}
                order={invoiceOrder}
                clientInfo={clientInfo}
                onClose={() => setInvoiceOrder(null)}
                onAddToast={handleAddToast}
              />
            )}
          </AnimatePresence>
        </Suspense>
      </div>
    </MotionConfig>
  );
}
