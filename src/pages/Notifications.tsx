import { useState, useEffect, useMemo } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import {
  Bell,
  Truck,
  Percent,
  Tag,
  CheckCheck,
  ArrowLeft,
  ArrowRight,
  FileText,
  Download,
  Copy,
  Check,
  ShoppingBag,
  Lock,
  Clock,
  ShieldCheck,
  Radio,
} from "lucide-react";
import { AppNotification, isNotificationUnread } from "../hooks/useNotifications";
import { Order } from "../types";
import { formatNaira } from "../utils/currency";
import { LOCAL_PRODUCT_IMAGES } from "../data";
import GalleryImage from "../components/GalleryImage";
import { NotificationRowSkeleton, SkeletonBlock } from "../components/StoreSkeleton";

interface NotificationsProps {
  notifications: AppNotification[];
  unreadCount: number;
  isLoading?: boolean;
  currentUser: any | null;
  orders: Order[];
  onMarkAsRead: (notif: AppNotification) => void;
  onMarkAllAsRead: () => void;
  onOpenAuth: () => void;
  onViewInvoice: (order: Order) => void;
  onDownloadInvoice: (order: Order) => void;
  onOpenOrders: () => void;
  onApplyPromoToBag: (code: string) => void;
  onAddToast: (message: string, type: "success" | "error" | "info") => void;
}

type FilterKey = "all" | "unread" | "order_status" | "promo" | "new_arrival";

const FILTER_TABS: { key: FilterKey; label: string; mobileLabel: string }[] = [
  { key: "all", label: "ALL", mobileLabel: "ALL" },
  { key: "unread", label: "UNREAD", mobileLabel: "NEW" },
  { key: "order_status", label: "ORDERS", mobileLabel: "ORDERS" },
  { key: "promo", label: "CODES", mobileLabel: "CODES" },
  { key: "new_arrival", label: "DROPS", mobileLabel: "DROPS" },
];

export default function Notifications({
  notifications,
  unreadCount,
  isLoading = false,
  currentUser,
  orders,
  onMarkAsRead,
  onMarkAllAsRead,
  onOpenAuth,
  onViewInvoice,
  onDownloadInvoice,
  onOpenOrders,
  onApplyPromoToBag,
  onAddToast,
}: NotificationsProps) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryId = searchParams.get("id");

  const [activeFilter, setActiveFilter] = useState<FilterKey>("all");
  const [selectedId, setSelectedId] = useState<string | null>(queryId);
  const [mobileDetailOpen, setMobileDetailOpen] = useState<boolean>(!!queryId);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (queryId) {
      setSelectedId(queryId);
      setMobileDetailOpen(true);
    }
  }, [queryId]);

  const filteredNotifications = useMemo(() => {
    return notifications.filter((n) => {
      if (activeFilter === "unread") return isNotificationUnread(n, currentUser?.uid);
      if (activeFilter === "order_status") return n.type === "order_status";
      if (activeFilter === "promo") return n.type === "promo";
      if (activeFilter === "new_arrival") return n.type === "new_arrival";
      return true;
    });
  }, [notifications, activeFilter, currentUser?.uid]);

  const selectedNotification = useMemo(() => {
    if (selectedId) {
      const exact = notifications.find((n) => n.id === selectedId);
      if (exact) return exact;
    }
    return filteredNotifications[0] || notifications[0] || null;
  }, [selectedId, notifications, filteredNotifications]);

  useEffect(() => {
    if (
      selectedNotification &&
      currentUser &&
      isNotificationUnread(selectedNotification, currentUser.uid)
    ) {
      onMarkAsRead(selectedNotification);
    }
  }, [selectedNotification, currentUser, onMarkAsRead]);

  const handleSelectNotification = (notif: AppNotification) => {
    setSelectedId(notif.id);
    setMobileDetailOpen(true);
    setSearchParams({ id: notif.id }, { replace: true });
    if (isNotificationUnread(notif, currentUser?.uid)) {
      onMarkAsRead(notif);
    }
  };

  const getTypeMeta = (type: string) => {
    switch (type) {
      case "order_status":
        return { label: "ORDER UPDATE", icon: <Truck className="w-4 h-4" /> };
      case "promo":
        return { label: "PROMO CODE", icon: <Percent className="w-4 h-4" /> };
      case "new_arrival":
        return { label: "NEW DROP", icon: <Tag className="w-4 h-4" /> };
      default:
        return { label: "BTNX ALERT", icon: <Bell className="w-4 h-4" /> };
    }
  };

  const formatRelativeTime = (dateString: string) => {
    try {
      const now = new Date();
      const date = new Date(dateString);
      const diffMs = now.getTime() - date.getTime();
      if (Number.isNaN(diffMs)) return "Recent";
      const diffMins = Math.floor(diffMs / 60000);
      const diffHours = Math.floor(diffMins / 60);
      const diffDays = Math.floor(diffHours / 24);
      if (diffMins < 1) return "Just now";
      if (diffMins < 60) return `${diffMins}m ago`;
      if (diffHours < 24) return `${diffHours}h ago`;
      return `${diffDays}d ago`;
    } catch {
      return "Recent";
    }
  };

  const formatFullDateTime = (dateString: string) => {
    try {
      const date = new Date(dateString);
      if (Number.isNaN(date.getTime())) return "Recent";
      return date.toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "Recent";
    }
  };

  const extractOrderRef = (notif: AppNotification): string | null => {
    const combined = `${notif.title} ${notif.message}`;
    const match = combined.match(/#?((?:BX|KB)-\d{4,10})/i);
    return match ? match[1].toUpperCase() : null;
  };

  const extractPromoCode = (notif: AppNotification): string | null => {
    if (notif.type !== "promo") return null;
    const combined = `${notif.title} ${notif.message}`;
    const match = combined.match(/\b([A-Z]{3,10}\d{1,3})\b/);
    return match ? match[1] : "BTNX50";
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(code);
    onAddToast(`Code ${code} copied to clipboard.`, "success");
    setTimeout(() => setCopiedCode(null), 2200);
  };

  const renderDetailInspector = (notif: AppNotification) => {
    const meta = getTypeMeta(notif.type);
    const isUnread = isNotificationUnread(notif, currentUser?.uid);
    const orderRef = extractOrderRef(notif);
    const matchedOrder = orderRef
      ? orders.find((o) => o.id.toUpperCase() === orderRef)
      : undefined;
    const promoCode = extractPromoCode(notif);

    return (
      <div className="bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/12 rounded-[22px] overflow-hidden">
        <div className="p-5 sm:p-7 border-b border-[#D8D5CD] dark:border-white/10 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[#EFEBE3] dark:bg-white/10 flex items-center justify-center">
                {meta.icon}
              </div>
              <div>
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#62605B] dark:text-white/60 block">
                  {meta.label}
                </span>
                <span className="font-mono text-[11px] text-[#62605B] dark:text-white/50">
                  {formatRelativeTime(notif.createdAt)}
                </span>
              </div>
            </div>

            <span
              className={`px-3 py-1 rounded-full font-mono text-[10px] font-bold uppercase ${
                isUnread
                  ? "bg-[#FFCF00] text-[#0B0B0C]"
                  : "bg-[#EFEBE3] dark:bg-white/10 text-[#62605B] dark:text-white/60"
              }`}
            >
              {isUnread ? "UNREAD" : "READ"}
            </span>
          </div>

          <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-[-0.03em] leading-tight">
            {notif.title}
          </h2>
        </div>

        <div className="p-5 sm:p-7 space-y-6">
          <div className="p-5 bg-[#F3F2EE] dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-white/10 rounded-2xl">
            <p className="text-sm sm:text-[15px] leading-relaxed">{notif.message}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded-2xl border border-[#D8D5CD] dark:border-white/10 bg-[#F3F2EE]/50 dark:bg-white/[0.03] space-y-1">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase text-[#62605B] dark:text-white/55">
                <Clock className="w-3 h-3" />
                RECEIVED
              </span>
              <p className="font-mono text-[11px]">{formatFullDateTime(notif.createdAt)}</p>
            </div>

            <div className="p-3.5 rounded-2xl border border-[#D8D5CD] dark:border-white/10 bg-[#F3F2EE]/50 dark:bg-white/[0.03] space-y-1">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase text-[#62605B] dark:text-white/55">
                <Radio className="w-3 h-3" />
                CHANNEL
              </span>
              <p className="font-display text-xs font-bold uppercase">
                {notif.userId === "broadcast" ? "DROP BROADCAST" : "ACCOUNT ALERT"}
              </p>
            </div>

            <div className="p-3.5 rounded-2xl border border-[#D8D5CD] dark:border-white/10 bg-[#F3F2EE]/50 dark:bg-white/[0.03] space-y-1">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase text-[#62605B] dark:text-white/55">
                <ShieldCheck className="w-3 h-3" />
                NOTICE ID
              </span>
              <p className="font-mono text-[11px] truncate">{notif.id}</p>
            </div>
          </div>

          {matchedOrder ? (
            <div className="border border-[#D8D5CD] dark:border-white/12 rounded-2xl p-5 space-y-4 bg-[#F3F2EE]/60 dark:bg-[#0B0B0C]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D8D5CD] dark:border-white/10 pb-3.5">
                <div>
                  <span className="font-mono text-[10px] uppercase text-[#62605B] dark:text-white/55 block">
                    LINKED ORDER
                  </span>
                  <p className="font-mono text-sm font-bold mt-0.5">
                    #{matchedOrder.id} · {matchedOrder.status}
                  </p>
                </div>
                <span className="font-mono text-sm font-bold tabular-nums">
                  {formatNaira(matchedOrder.total)}
                </span>
              </div>

              <div className="space-y-3">
                {matchedOrder.items.map((item, idx) => (
                  <div key={`${item.product?.id || idx}-${idx}`} className="flex items-center gap-3.5">
                    <div className="w-14 h-14 bg-[#EFEBE3] dark:bg-[#1A1A1D] rounded-[4px] overflow-hidden shrink-0">
                      <GalleryImage
                        src={item.product?.image || ""}
                        fallbackSrc={
                          item.product?.id ? LOCAL_PRODUCT_IMAGES[item.product.id] : undefined
                        }
                        alt={item.product?.name || "Piece"}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-display text-xs font-bold uppercase truncate">
                        {item.product?.name}
                      </p>
                      <p className="font-mono text-[11px] text-[#62605B] dark:text-white/60 mt-0.5">
                        SIZE {item.size} · {item.color} · QTY {item.quantity}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-bold tabular-nums shrink-0">
                      {formatNaira((item.product?.price || 0) * item.quantity)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-[#D8D5CD] dark:border-white/10 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => navigate(`/track?order=${encodeURIComponent(matchedOrder.id)}`)}
                  className="h-10 px-4 rounded-full bg-[#0B0B0C] dark:bg-[#F3F2EE] text-[#F3F2EE] dark:text-[#0B0B0C] font-display text-[11px] font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Truck className="w-3.5 h-3.5" />
                  <span>TRACK PARCEL</span>
                </button>
                <button
                  type="button"
                  onClick={() => onViewInvoice(matchedOrder)}
                  className="h-10 px-4 rounded-full border border-[#D8D5CD] dark:border-white/20 hover:border-[#0B0B0C] dark:hover:border-white font-display text-[11px] font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>RECEIPT</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDownloadInvoice(matchedOrder)}
                  className="h-10 px-4 rounded-full border border-[#D8D5CD] dark:border-white/20 hover:border-[#0B0B0C] dark:hover:border-white font-display text-[11px] font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>DOWNLOAD</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenOrders}
                  className="h-10 px-4 rounded-full border border-[#D8D5CD] dark:border-white/20 hover:border-[#0B0B0C] dark:hover:border-white font-display text-[11px] font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>ALL ORDERS</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : orderRef ? (
            <div className="border border-[#D8D5CD] dark:border-white/12 rounded-2xl p-4 bg-[#F3F2EE] dark:bg-[#0B0B0C] flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="font-mono text-[10px] uppercase text-[#62605B] dark:text-white/55 block">
                  ORDER REF
                </span>
                <span className="font-mono text-xs font-bold">
                  #{orderRef} · TRK-{orderRef.replace(/^(KB-|BX-)/, "")}
                </span>
              </div>
              <button
                type="button"
                onClick={() => navigate(`/track?order=${encodeURIComponent(orderRef)}`)}
                className="h-9 px-4 rounded-full bg-[#0B0B0C] dark:bg-[#F3F2EE] text-[#F3F2EE] dark:text-[#0B0B0C] font-display text-[11px] font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Truck className="w-3.5 h-3.5" />
                <span>TRACK</span>
              </button>
            </div>
          ) : null}

          {promoCode && (
            <div className="rounded-2xl p-5 bg-[#0B0B0C] text-[#F3F2EE] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="font-mono text-[10px] uppercase text-[#FFCF00] block">
                  ACTIVE VOUCHER CODE
                </span>
                <p className="font-mono text-lg font-bold tracking-[0.12em] mt-1">{promoCode}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyCode(promoCode)}
                  className="h-10 px-4 rounded-full border border-white/25 hover:border-white font-display text-[11px] font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedCode === promoCode ? (
                    <Check className="w-3.5 h-3.5 text-[#FFCF00]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedCode === promoCode ? "COPIED" : "COPY"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onApplyPromoToBag(promoCode)}
                  className="h-10 px-4 rounded-full bg-[#FFCF00] text-[#0B0B0C] font-display text-[11px] font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>APPLY TO BAG</span>
                </button>
              </div>
            </div>
          )}

          {notif.type === "new_arrival" && (
            <div className="pt-1">
              <Link to="/shop" className="cc-btn-dark dark:bg-[#F3F2EE] dark:text-[#0B0B0C]">
                <span>CHECK OUT THE DROP</span>
                <span className="cc-coin dark:!bg-[#0B0B0C] dark:!text-[#F3F2EE]">
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </Link>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#F3F2EE] dark:bg-[#0B0B0C] text-[#0B0B0C] dark:text-[#F3F2EE] pb-20 lg:pb-16">
      <div className="border-b border-[#D8D5CD] dark:border-white/12">
        <div className="w-full max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-8 sm:pt-10 sm:pb-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5">
            <div className="space-y-2">
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#62605B] dark:text-white/60 block">
                BTNX INBOX · LIVE ALERTS
              </span>
              <h1 className="font-display text-4xl sm:text-6xl font-bold uppercase tracking-[-0.035em] leading-none">
                DROP ALERTS &amp; UPDATES
              </h1>
              <p className="text-sm text-[#62605B] dark:text-white/65 max-w-lg leading-relaxed">
                Live order updates, tracking pings, and early-access promo codes in one feed.
              </p>
            </div>

            {currentUser && (
              <div className="flex items-center gap-3 shrink-0">
                <span className="font-mono text-xs text-[#62605B] dark:text-white/60 tabular-nums">
                  <strong className="text-[#0B0B0C] dark:text-white">{unreadCount}</strong> UNREAD
                </span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllAsRead}
                    className="h-10 px-4 rounded-full border border-[#D8D5CD] dark:border-white/20 hover:border-[#0B0B0C] dark:hover:border-white font-display text-xs font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>MARK ALL READ</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <section className="w-full max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {isLoading && notifications.length === 0 ? (
          <div className="space-y-6" aria-busy="true" aria-label="Loading notifications">
            <SkeletonBlock className="h-[44px] w-full sm:w-96 rounded-full" />
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
              <div className="lg:col-span-5 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/12 rounded-[20px] divide-y divide-[#D8D5CD] dark:divide-white/10">
                {[0, 1, 2, 3].map((row) => (
                  <NotificationRowSkeleton key={row} />
                ))}
              </div>
              <div className="hidden lg:block lg:col-span-7 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/12 rounded-[20px] p-8 space-y-5">
                <SkeletonBlock className="h-3 w-24" />
                <SkeletonBlock className="h-8 w-3/4" />
                <div className="space-y-2 pt-2">
                  <SkeletonBlock className="h-3.5 w-full" />
                  <SkeletonBlock className="h-3.5 w-11/12" />
                </div>
              </div>
            </div>
          </div>
        ) : !currentUser ? (
          <div className="py-20 px-6 text-center bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/12 rounded-[22px] max-w-xl mx-auto space-y-4">
            <Lock className="w-7 h-7 text-[#62605B] dark:text-white/50 mx-auto stroke-[1.5]" />
            <h2 className="font-display text-3xl font-bold uppercase">SIGN IN TO TAP IN</h2>
            <p className="text-sm text-[#62605B] dark:text-white/65 leading-relaxed">
              Log in to see your order updates, tracking pings, and member-only drop codes.
            </p>
            <div>
              <button
                type="button"
                onClick={onOpenAuth}
                className="cc-btn-dark dark:bg-[#F3F2EE] dark:text-[#0B0B0C]"
              >
                <span>SIGN IN</span>
                <span className="cc-coin dark:!bg-[#0B0B0C] dark:!text-[#F3F2EE]">
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>
            </div>
          </div>
        ) : notifications.length === 0 ? (
          <div className="py-20 px-6 text-center bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/12 rounded-[22px] space-y-4">
            <Bell className="w-8 h-8 text-[#62605B] dark:text-white/50 mx-auto stroke-[1.5]" />
            <h2 className="font-display text-3xl font-bold uppercase">ALL CAUGHT UP</h2>
            <p className="text-sm text-[#62605B] dark:text-white/65 max-w-md mx-auto">
              Order updates, courier scans, and new drop alerts will land right here.
            </p>
            <div>
              <button
                type="button"
                onClick={() => navigate("/shop")}
                className="cc-btn-dark dark:bg-[#F3F2EE] dark:text-[#0B0B0C]"
              >
                <span>SHOP THE DROP</span>
                <span className="cc-coin dark:!bg-[#0B0B0C] dark:!text-[#F3F2EE]">
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-5 sm:inline-flex sm:items-center gap-1 p-1 bg-[#E6E3DC] dark:bg-white/[0.06] rounded-full w-full sm:w-auto">
              {FILTER_TABS.map((tab) => {
                const isActive = activeFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => {
                      setActiveFilter(tab.key);
                      setMobileDetailOpen(false);
                    }}
                    className={`h-9 px-2 sm:px-4 font-display text-[11px] font-bold uppercase tracking-[0.05em] rounded-full whitespace-nowrap flex items-center justify-center transition-all cursor-pointer ${
                      isActive
                        ? "bg-[#0B0B0C] text-[#F3F2EE] dark:bg-[#F3F2EE] dark:text-[#0B0B0C]"
                        : "text-[#62605B] dark:text-white/65 hover:text-[#0B0B0C] dark:hover:text-white"
                    }`}
                  >
                    <span className="sm:hidden">{tab.mobileLabel}</span>
                    <span className="hidden sm:inline">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
              <div
                className={`lg:col-span-5 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/12 rounded-[22px] divide-y divide-[#D8D5CD] dark:divide-white/10 overflow-hidden ${
                  mobileDetailOpen && selectedNotification ? "hidden lg:block" : "block"
                }`}
              >
                {filteredNotifications.length > 0 ? (
                  filteredNotifications.map((notif) => {
                    const isUnread = isNotificationUnread(notif, currentUser?.uid);
                    const isSelected = selectedNotification?.id === notif.id;
                    const meta = getTypeMeta(notif.type);

                    return (
                      <button
                        key={notif.id}
                        type="button"
                        onClick={() => handleSelectNotification(notif)}
                        className={`w-full text-left p-4 sm:p-5 flex items-start gap-3.5 transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-[#EFEBE3] dark:bg-white/[0.08]"
                            : "hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                        }`}
                      >
                        <div className="w-9 h-9 rounded-full bg-[#F3F2EE] dark:bg-white/10 flex items-center justify-center shrink-0 mt-0.5">
                          {meta.icon}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-baseline justify-between gap-2 mb-1">
                            <span className="font-display text-xs sm:text-sm font-bold uppercase truncate">
                              {notif.title}
                            </span>
                            <span className="font-mono text-[10px] text-[#62605B] dark:text-white/55 tabular-nums shrink-0">
                              {formatRelativeTime(notif.createdAt)}
                            </span>
                          </div>
                          <p className="text-xs text-[#62605B] dark:text-white/65 leading-relaxed line-clamp-2">
                            {notif.message}
                          </p>
                        </div>

                        {isUnread && (
                          <span
                            className="w-2.5 h-2.5 rounded-full bg-[#FFCF00] ring-2 ring-[#0B0B0C]/10 shrink-0 mt-2"
                            aria-label="Unread"
                          />
                        )}
                      </button>
                    );
                  })
                ) : (
                  <div className="p-10 text-center space-y-2">
                    <p className="font-display text-base font-bold uppercase">
                      NO ALERTS IN THIS TAB
                    </p>
                    <p className="text-xs text-[#62605B] dark:text-white/60">
                      Switch tabs above to view all updates.
                    </p>
                  </div>
                )}
              </div>

              <div
                className={`lg:col-span-7 lg:sticky lg:top-24 space-y-4 ${
                  mobileDetailOpen && selectedNotification ? "block" : "hidden lg:block"
                }`}
              >
                {mobileDetailOpen && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileDetailOpen(false);
                      setSearchParams({}, { replace: true });
                    }}
                    className="lg:hidden h-9 px-3.5 rounded-full border border-[#D8D5CD] dark:border-white/20 inline-flex items-center gap-2 font-mono text-[11px] uppercase cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>ALL ALERTS</span>
                  </button>
                )}

                {selectedNotification ? (
                  renderDetailInspector(selectedNotification)
                ) : (
                  <div className="p-12 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/12 rounded-[22px] text-center">
                    <p className="text-sm text-[#62605B] dark:text-white/60">
                      Tap any alert on the left to inspect full details.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
