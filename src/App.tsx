import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { AnimatePresence, MotionConfig } from "motion/react";
import { Routes, Route, Navigate, useNavigate, useLocation, useSearchParams } from "react-router-dom";
import Header from "./components/Header";
import Hero from "./components/Hero";
import NewArrivals from "./components/NewArrivals";
import BigSale from "./components/BigSale";
import NewYearCollection from "./components/NewYearCollection";
import Newsletter from "./components/Newsletter";
import Footer from "./components/Footer";
import ProductModal from "./components/ProductModal";
import Shop from "./pages/Shop";
import Promos from "./pages/Promos";
import Saved from "./pages/Saved";
import Bag from "./pages/Bag";
import Notifications from "./pages/Notifications";
import TrackOrder from "./pages/TrackOrder";
import UserProfileModal from "./components/UserProfileModal";
import AuthModal from "./components/AuthModal";
import InvoiceModal from "./components/InvoiceModal";
import Support from "./pages/Support";
import AdminPortal from "./pages/AdminPortal";
import Notification, { Toast } from "./components/Notification";
import MobileBottomNav from "./components/MobileBottomNav";
import { AppBootSkeleton } from "./components/StoreSkeleton";
import SeoManager from "./components/SeoManager";
import { Product, CartItem, Order } from "./types";
import { LOCAL_PRODUCT_IMAGES } from "./data";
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

export default function App() {
  const { currentUser, userData, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  // The chat page (/support?chat=...) should not show the main nav bar or bottom nav,
  // but the customer service hub screen (/support) MUST show them.
  const isChatPage =
    location.pathname.startsWith("/support") &&
    Boolean(searchParams.get("chat"));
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
  const isApplyingRemoteCartRef = useRef(false);
  const cartLoadedFromCloudRef = useRef<string | null>(null);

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
          const ordEmail = String(ord.customerEmail || ord.userEmail || "").trim().toLowerCase();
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

  // Persist current route so reloads (including preview container reloads) stay on the active page
  useEffect(() => {
    try {
      const fullRoute = `${location.pathname}${location.search}`;
      sessionStorage.setItem("btnx_last_route", fullRoute);
      localStorage.setItem("btnx_last_route", fullRoute);
    } catch {
      // ignore storage errors
    }
  }, [location.pathname, location.search]);

  // Dynamic store products synchronized directly with Firestore database
  const [products, setProducts] = useState<Product[]>(() => {
    try {
      const cached = localStorage.getItem("btnx_cloud_products");
      const delCached = localStorage.getItem("btnx_deleted_product_ids");
      const deletedIds: string[] = delCached ? JSON.parse(delCached) : [];
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.filter((p: Product) => !deletedIds.includes(p.id));
        }
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [isProductsLoading, setIsProductsLoading] = useState<boolean>(() => {
    try {
      const cached = localStorage.getItem("btnx_cloud_products");
      return !cached;
    } catch {
      return true;
    }
  });

  // Listen to instantaneous product updates from Admin Portal or storage
  useEffect(() => {
    const syncProducts = () => {
      try {
        const cached = localStorage.getItem("btnx_cloud_products");
        const delCached = localStorage.getItem("btnx_deleted_product_ids");
        const deletedIds: string[] = delCached ? JSON.parse(delCached) : [];
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) {
            setProducts(parsed.filter((p: Product) => !deletedIds.includes(p.id)));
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
                const resolvedImg = (data.image && !data.image.includes("/og/"))
                  ? data.image
                  : (localFallback || data.image || "");
                return {
                  id: d.id,
                  ...data,
                  image: resolvedImg,
                } as Product;
              })
              .filter((p) => !deletedIds.includes(p.id));

            setProducts(fetched);
            try {
              localStorage.setItem("btnx_cloud_products", JSON.stringify(fetched));
            } catch {}
          } else {
            setProducts([]);
            try {
              localStorage.setItem("btnx_cloud_products", JSON.stringify([]));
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

  // Derive activeProduct and account modal state from URL query params so reload preserves them
  const urlProductId = searchParams.get("product");
  const activeProduct: Product | null = urlProductId
    ? products.find((p) => p.id === urlProductId) || null
    : null;

  const accountParam = searchParams.get("account") as "profile" | "orders" | "favorites" | null;
  const isProfileOpen = Boolean(accountParam);
  const activeProfileTab: "profile" | "orders" | "favorites" =
    accountParam === "orders" || accountParam === "favorites" ? accountParam : "profile";

  // Synchronously position at the top of the new route/product view (or target section) before paint so the previous page never visibly scrolls up
  useLayoutEffect(() => {
    const navState = location.state as { scrollToSection?: string } | null;
    if (location.pathname === "/" && navState?.scrollToSection && !activeProduct) {
      const targetEl = document.getElementById(navState.scrollToSection);
      if (targetEl) {
        const headerHeight = window.innerWidth >= 1024 ? 68 : 56;
        const targetTop = Math.max(0, targetEl.getBoundingClientRect().top + window.scrollY - headerHeight);
        window.scrollTo(0, targetTop);
        return;
      }
    }
    window.scrollTo(0, 0);
  }, [location.pathname, location.state, activeProduct?.id]);

  const setActiveProduct = (product: Product | null) => {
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
          // Initial cloud bootstrap: push existing local bag items to Firestore so MCP can see them immediately
          if (cartLoadedFromCloudRef.current !== uid) {
            cartLoadedFromCloudRef.current = uid;
            if (cart.length > 0) {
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
        cartLoadedFromCloudRef.current = uid;

        // Apply remote updates originating from MCP (or initial load when local bag is empty)
        if (data.source === "mcp-agent" || data.source === "mcp-server" || snap.metadata.hasPendingWrites === false) {
          const remoteItemsRaw = Array.isArray(data.items) ? data.items : [];
          const mappedRemoteCart: CartItem[] = remoteItemsRaw
            .filter((it: any) => it && (it.product || it.productId))
            .map((it: any) => {
              const pid = it.product?.id || it.productId;
              const liveMatch = products.find((p) => p.id === pid);
              const prodObj: Product = liveMatch || {
                ...(it.product || {}),
                id: pid,
                name: it.product?.name || it.productName || "BTNX Piece",
                category: it.product?.category || "Atelier Collection",
                price: Number(it.product?.price ?? it.price ?? 75000),
                image: LOCAL_PRODUCT_IMAGES[pid] || it.product?.image || `/og/${encodeURIComponent(pid)}.jpg`,
                description: it.product?.description || "",
              };
              return {
                product: prodObj,
                quantity: Math.max(1, Number(it.quantity) || 1),
                selectedSize: it.selectedSize || it.size || "M",
                selectedColor: it.selectedColor || it.color || "Default",
              };
            });

          const localSig = JSON.stringify(
            latestCartRef.current.map((c) => `${c.product.id}:${c.selectedSize}:${c.selectedColor}:${c.quantity}`)
          );
          const remoteSig = JSON.stringify(
            mappedRemoteCart.map((c) => `${c.product.id}:${c.selectedSize}:${c.selectedColor}:${c.quantity}`)
          );

          const codeChanged = typeof data.appliedCode === "string" && data.appliedCode !== latestAppliedCodeRef.current;
          const discountChanged = typeof data.appliedDiscount === "number" && data.appliedDiscount !== latestAppliedDiscountRef.current;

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

  // Push local storefront bag changes to Firestore carts/{uid}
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
    navigate("/bag");
  };

  const handleDownloadInvoice = (order: Order) => {
    downloadOrderInvoice(order, clientInfo);
    handleAddToast(`Downloaded Invoice-${order.id}.html.`, "success");
  };

  const handleApplyVoucher = async (code: string): Promise<boolean> => {
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) return false;

    // Rule: Promo codes do not apply to products that already have a discount (originalPrice > price)
    const hasOnlyDiscountedItems =
      cart.length > 0 &&
      cart.every(
        (item) => Boolean(item.product.originalPrice && item.product.originalPrice > item.product.price)
      );

    if (hasOnlyDiscountedItems) {
      handleAddToast(
        "Promo codes cannot be applied to items that already have a discount.",
        "error"
      );
      return false;
    }

    const someDiscounted = cart.some(
      (item) => Boolean(item.product.originalPrice && item.product.originalPrice > item.product.price)
    );

    if (cleanCode === "KLAMBY50" || cleanCode === "BTNX50") {
      setAppliedDiscount(0.5);
      setAppliedCode(cleanCode);
      handleAddToast(
        someDiscounted
          ? `Promo code '${cleanCode}' applied (50% off on eligible full-price pieces).`
          : `Promo code '${cleanCode}' applied (50% off).`,
        "success"
      );
      return true;
    }

    try {
      const cached = localStorage.getItem("klamby_promo_codes");
      if (cached) {
        const promos = JSON.parse(cached) as Array<{
          code: string;
          discountPercentage: number;
          expiresAt: string;
          isActive?: boolean;
        }>;
        const match = promos.find((p) => p.code.toUpperCase() === cleanCode);
        if (match) {
          if (new Date(match.expiresAt) < new Date()) {
            handleAddToast("This promo code has expired.", "error");
            return false;
          }
          if (match.isActive === false) {
            handleAddToast("This promo code is currently inactive.", "error");
            return false;
          }
          const discountPct = match.discountPercentage || 0;
          setAppliedDiscount(discountPct / 100);
          setAppliedCode(cleanCode);
          handleAddToast(
            someDiscounted
              ? `Voucher '${cleanCode}' applied (${discountPct}% off on eligible full-price pieces).`
              : `Voucher '${cleanCode}' applied (${discountPct}% off).`,
            "success"
          );
          return true;
        }
      }
    } catch (e) {
      console.warn("Failed to check local promos cache", e);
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
      handleAddToast(
        someDiscounted
          ? `Voucher '${cleanCode}' applied (${discountPct}% off on eligible full-price pieces).`
          : `Voucher '${cleanCode}' applied (${discountPct}% off).`,
        "success"
      );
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
      } catch {
        // ignore
      }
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
            message: `Your order #${newOrder.id} (${formatNaira(newOrder.total)}) has been prepared for WhatsApp payment confirmation.`,
            type: "order_status",
            isRead: false,
            createdAt: new Date().toISOString(),
          });
        } catch (notifErr) {
          console.warn("[Order Notification Sync Notice]:", notifErr);
        }
      }
    } catch (err) {
      console.warn(`[Order Cloud Sync Notice] (${orderPath}):`, err);
    }
  };

  const handleToggleWishlist = (product: Product) => {
    setWishlist((prev) => {
      const exists = prev.some((p) => p.id === product.id);
      if (exists) {
        handleAddToast(`Removed "${product.name}" from saved pieces.`, "info");
        return prev.filter((p) => p.id !== product.id);
      } else {
        handleAddToast(`Saved "${product.name}" to your favorites.`, "success");
        return [product, ...prev];
      }
    });
  };

  const handleAddToBag = (product: Product, size?: string, color?: string) => {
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

    handleAddToast(`Added "${product.name}" (${chosenSize} · ${chosenColor}) to bag.`, "success");
  };

  const handleUpdateQuantity = (productId: string, size: string, color: string, quantity: number) => {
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

    if (itemToRemove && currentUser) {
      const productPath = `products/${itemToRemove.product.id}`;
      void (async () => {
        try {
          const prodRef = doc(db, "products", itemToRemove.product.id);
          const snap = await getDoc(prodRef);
          if (snap.exists()) {
            await updateDoc(prodRef, { cartCount: increment(-1) });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, productPath);
        }
      })();
    }
    if (itemToRemove) {
      handleAddToast(`Removed "${itemToRemove.product.name}" from your bag.`, "info");
    }
  };

  const handleClearCart = () => {
    setCart([]);
  };

  const handleAddToast = (message: string, type: "success" | "error" | "info" = "success") => {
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
      onClose={() => {
        setActiveProduct(null);
      }}
      onAddToBag={handleAddToBag}
      onUpdateQuantity={handleUpdateQuantity}
      onOpenCart={handleOpenCart}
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
      className="min-h-screen bg-[#FAF9F7] dark:bg-[#111110] font-sans text-[#111110] dark:text-[#F3F1EC] antialiased flex flex-col justify-between selection:bg-[#111110] selection:text-[#FAF9F7] dark:selection:bg-[#F3F1EC] dark:selection:text-[#111110] transition-colors duration-200"
      id="main-layout"
    >
      <Notification toasts={toasts} onClose={handleRemoveToast} />

      {!isChatPage && !isSupportStaff && !isAdmin && (
        <Header
          cart={cart}
          onOpenCart={handleOpenCart}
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
        {loading ? (
          <AppBootSkeleton />
        ) : (
        <Routes>
          <Route
            path="/"
            element={
              activeProduct ? (
                renderProductDetail(activeProduct)
              ) : (
                <>
                  <Hero onOpenProduct={setActiveProduct} products={products} />
                  <NewArrivals onCategoryFilter={setCategoryFilter} />
                  <NewYearCollection
                    cart={cart}
                    categoryFilter={categoryFilter}
                    onCategoryFilter={setCategoryFilter}
                    onResetFilter={() => {
                      setCategoryFilter("");
                      setSearchQuery("");
                    }}
                    onOpenProduct={setActiveProduct}
                    onAddToBag={handleAddToBag}
                    onUpdateQuantity={handleUpdateQuantity}
                    onOpenCart={handleOpenCart}
                    onAddToast={handleAddToast}
                    searchQuery={searchQuery}
                    wishlist={wishlist}
                    onToggleWishlist={handleToggleWishlist}
                    products={products}
                  />
                  <BigSale onCategoryFilter={setCategoryFilter} />
                  <Newsletter onAddToast={handleAddToast} />
                </>
              )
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
                  isLoading={isNotificationsLoading}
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
                    [userData?.shippingStreet, userData?.shippingCity, userData?.shippingCountry]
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
        )}
      </main>

      {!isChatPage &&
        !isSupportStaff &&
        !isAdmin && (
          <Footer
            onAddToast={handleAddToast}
            onNavigateHome={() => {
              setCategoryFilter("");
              setSearchQuery("");
            }}
            onOpenSupport={() => handleOpenSupport()}
          />
        )}

      <AnimatePresence>
        {isAuthOpen && <AuthModal key="auth-modal" isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} />}
      </AnimatePresence>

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
            onOpenProduct={(product) => {
              setActiveProduct(product);
            }}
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

      {!isAuthOpen &&
        !invoiceOrder &&
        !isChatPage &&
        !isSupportStaff &&
        !isAdmin && (
          <MobileBottomNav
            cartCount={cart.reduce((sum, item) => sum + item.quantity, 0)}
            wishlistCount={wishlist.length}
            isOverlayProfileOpen={isProfileOpen}
            onNavigatePage={() => {}}
            onResetHome={() => {
              setCategoryFilter("");
              setSearchQuery("");
            }}
          />
        )}
    </div>
    </MotionConfig>
  );
}
