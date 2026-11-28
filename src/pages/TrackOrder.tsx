import React, { useState, useEffect, useMemo } from "react";
import { useSearchParams, Link } from "react-router-dom";
import {
  Search,
  Check,
  Copy,
  FileText,
  Download,
  RefreshCw,
  ArrowLeft,
  ArrowRight,
  X,
  Headphones,
} from "lucide-react";
import { Order, Product } from "../types";
import { formatNaira } from "../utils/currency";
import { LOCAL_PRODUCT_IMAGES } from "../data";
import GalleryImage from "../components/GalleryImage";
import { db } from "../lib/firebase";
import { doc, getDoc } from "firebase/firestore";

interface TrackOrderProps {
  orders: Order[];
  currentUser: any | null;
  clientAddress?: string;
  onViewInvoice: (order: Order) => void;
  onDownloadInvoice: (order: Order) => void;
  onAddToBag: (product: Product, size?: string, color?: string) => void;
  onOpenCart: () => void;
  onOpenProduct: (product: Product) => void;
  onAddToast: (message: string, type: "success" | "error" | "info") => void;
  onOpenSupport?: (orderId?: string) => void;
}

interface TrackingStage {
  index: number;
  key: string;
  title: string;
  shortTitle: string;
  location: string;
  description: string;
  timestamp: string;
  state: "completed" | "current" | "upcoming";
}

function normalizeOrderQuery(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/^#/, "");
  if (cleaned.startsWith("TRK-")) {
    return cleaned.replace(/^TRK-/, "");
  }
  return cleaned;
}

export function getOrderActiveStageIndex(status: Order["status"]): number {
  const s = (status || "").toLowerCase();
  if (s === "cancelled") return -1;
  if (s === "pending" || s === "awaiting payment" || s === "awaiting_payment") return 0;
  if (s === "confirmed" || s === "processing") return 1;
  if (s === "shipped" || s === "in transit") return 2;
  if (s === "delivered") return 3;
  return 0;
}

function buildTrackingStages(order: Order, destinationLabel: string): TrackingStage[] {
  const activeIdx = getOrderActiveStageIndex(order.status);
  const baseDate = (() => {
    if (order.createdAt?.toDate) return order.createdAt.toDate() as Date;
    const parsed = new Date(order.createdAt || order.date);
    return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  })();

  const formatStepDate = (offsetHours: number) => {
    const d = new Date(baseDate.getTime() + offsetHours * 3600 * 1000);
    return d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
    });
  };

  const rawStages = [
    {
      key: "confirmed",
      title: "Order Locked In",
      shortTitle: "Confirmed",
      location: "BTNX Store",
      description: "Order verified and queued for prep.",
      timestamp: `${formatStepDate(0)}, 09:15`,
    },
    {
      key: "packed",
      title: "Checked & Boxed",
      shortTitle: "Packed",
      location: "BTNX Fulfillment Hub",
      description: "Pieces inspected, steamed, and sealed for express pickup.",
      timestamp: `${formatStepDate(6)}, 15:20`,
    },
    {
      key: "transit",
      title: "Out With Courier",
      shortTitle: "In Transit",
      location: "Nationwide Express Linehaul",
      description: "Moving fast via priority nationwide courier.",
      timestamp: `${formatStepDate(22)}, 08:40`,
    },
    {
      key: "delivered",
      title: "Delivered",
      shortTitle: "Delivered",
      location: destinationLabel,
      description: "Dropped off and signed at your address.",
      timestamp: `${formatStepDate(48)}, 13:10`,
    },
  ];

  return rawStages.map((stage, index) => {
    let state: "completed" | "current" | "upcoming" = "upcoming";
    if (activeIdx === 3) {
      state = "completed";
    } else if (index < activeIdx) {
      state = "completed";
    } else if (index === activeIdx) {
      state = "current";
    }
    return {
      index,
      ...stage,
      state,
    };
  });
}

function getEstimatedDeliveryWindow(order: Order): string {
  const s = (order.status || "").toLowerCase();
  if (s === "delivered") return "Completed";
  if (s === "cancelled") return "Cancelled";

  const baseDate = (() => {
    if (order.createdAt?.toDate) return order.createdAt.toDate() as Date;
    const parsed = new Date(order.createdAt || order.date);
    return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  })();

  const minDate = new Date(baseDate.getTime() + 2 * 24 * 3600 * 1000);
  const maxDate = new Date(baseDate.getTime() + 4 * 24 * 3600 * 1000);
  const fmt = (d: Date) =>
    d.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
    });
  return `${fmt(minDate)} – ${fmt(maxDate)}`;
}

type StatusTab = "all" | "active" | "delivered";

export default function TrackOrder({
  orders,
  currentUser,
  clientAddress,
  onViewInvoice,
  onDownloadInvoice,
  onAddToBag,
  onOpenCart,
  onOpenProduct,
  onAddToast,
  onOpenSupport,
}: TrackOrderProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedOrderParam = searchParams.get("order") || "";

  const [searchInput, setSearchInput] = useState("");
  const [statusTab, setStatusTab] = useState<StatusTab>("all");
  const [remoteOrder, setRemoteOrder] = useState<Order | null>(null);
  const [isSearchingRemote, setIsSearchingRemote] = useState(false);
  const [copiedTracking, setCopiedTracking] = useState<string | null>(null);

  const trackableOrders = useMemo(() => orders, [orders]);
  const allKnownOrders = useMemo(() => orders, [orders]);

  const selectedOrder = useMemo(() => {
    if (!selectedOrderParam.trim()) return null;
    const norm = normalizeOrderQuery(selectedOrderParam);
    const localMatch = allKnownOrders.find((o) => {
      const idUpper = o.id.toUpperCase();
      const stripped = idUpper.replace(/^(BX-|KB-)/, "");
      return (
        idUpper === norm ||
        stripped === norm ||
        `TRK-${stripped}` === selectedOrderParam.trim().toUpperCase()
      );
    });
    if (localMatch) return localMatch;
    if (remoteOrder) {
      const idUpper = remoteOrder.id.toUpperCase();
      const stripped = idUpper.replace(/^(BX-|KB-)/, "");
      if (idUpper === norm || stripped === norm) return remoteOrder;
    }
    return null;
  }, [selectedOrderParam, allKnownOrders, remoteOrder]);

  useEffect(() => {
    const norm = normalizeOrderQuery(selectedOrderParam);
    if (!norm || selectedOrder || !currentUser) return;

    let cancelled = false;
    const fetchOrderFromFirestore = async () => {
      setIsSearchingRemote(true);
      try {
        const candidates =
          norm.startsWith("BX-") || norm.startsWith("KB-")
            ? [norm]
            : [`BX-${norm}`, `KB-${norm}`, norm];
        for (const candidateId of candidates) {
          const snap = await getDoc(doc(db, "orders", candidateId));
          if (snap.exists() && !cancelled) {
            setRemoteOrder({ id: snap.id, ...(snap.data() as any) } as Order);
            break;
          }
        }
      } catch {
        // Ignore lookup misses
      } finally {
        if (!cancelled) setIsSearchingRemote(false);
      }
    };

    fetchOrderFromFirestore();
    return () => {
      cancelled = true;
    };
  }, [selectedOrderParam, selectedOrder, currentUser]);

  const filteredOrders = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    return trackableOrders.filter((order) => {
      const s = (order.status || "").toLowerCase();
      if (statusTab === "active" && (s === "delivered" || s === "cancelled")) return false;
      if (statusTab === "delivered" && s !== "delivered") return false;

      if (!q) return true;
      const trackingCode = `trk-${order.id.replace(/^(kb-|bx-)/i, "").toLowerCase()}`;
      const matchesId = order.id.toLowerCase().includes(q) || trackingCode.includes(q);
      const matchesStatus = s.includes(q);
      const matchesItem = order.items.some((item) =>
        item.product?.name?.toLowerCase().includes(q)
      );
      return matchesId || matchesStatus || matchesItem;
    });
  }, [trackableOrders, searchInput, statusTab]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchInput.trim();
    if (!trimmed) return;

    const norm = normalizeOrderQuery(trimmed);
    const exactMatch = allKnownOrders.find((o) => {
      const idUpper = o.id.toUpperCase();
      const stripped = idUpper.replace(/^(BX-|KB-)/, "");
      return (
        idUpper === norm ||
        stripped === norm ||
        `TRK-${stripped}` === trimmed.toUpperCase()
      );
    });

    if (exactMatch) {
      setSearchParams({ order: exactMatch.id });
    } else if (filteredOrders.length === 1) {
      setSearchParams({ order: filteredOrders[0].id });
    } else if (
      trimmed.toUpperCase().startsWith("BX-") ||
      trimmed.toUpperCase().startsWith("KB-") ||
      trimmed.toUpperCase().startsWith("TRK-")
    ) {
      setSearchParams({ order: trimmed.toUpperCase() });
    }
  };

  const handleOpenOrderTracking = (orderId: string) => {
    setSearchParams({ order: orderId });
  };

  const handleBackToList = () => {
    setSearchParams({});
  };

  const handleCopyTracking = (trackingNum: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    navigator.clipboard?.writeText(trackingNum).catch(() => {});
    setCopiedTracking(trackingNum);
    onAddToast(`Copied ${trackingNum}`, "success");
    setTimeout(() => setCopiedTracking(null), 1800);
  };

  const handleReorder = (order: Order, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    order.items.forEach((item) => {
      if (item.product) {
        onAddToBag(item.product, item.size, item.color);
      }
    });
    onAddToast(`Added Order ${order.id} items to bag.`, "success");
    onOpenCart();
  };

  const destinationLabel = clientAddress?.trim()
    ? clientAddress
    : "Nationwide Delivery · Nigeria";

  const stages = useMemo(
    () => (selectedOrder ? buildTrackingStages(selectedOrder, destinationLabel) : []),
    [selectedOrder, destinationLabel]
  );

  const activeStageIdx = selectedOrder ? getOrderActiveStageIndex(selectedOrder.status) : 0;
  const isCancelled =
    selectedOrder && (selectedOrder.status || "").toLowerCase() === "cancelled";
  const selectedTrackingNumber = selectedOrder
    ? `TRK-${selectedOrder.id.replace(/^(KB-|BX-)/i, "")}`
    : "";

  const progressPercentage = isCancelled
    ? 0
    : activeStageIdx === 3
    ? 100
    : activeStageIdx === 2
    ? 75
    : activeStageIdx === 1
    ? 50
    : 25;

  return (
    <div className="min-h-screen bg-[#F3F2EE] dark:bg-[#0B0B0C] text-[#0B0B0C] dark:text-[#F3F2EE] pb-20 lg:pb-16">
      {/* ZTTW Header & Pill Search Bar */}
      <div className="border-b border-[#D8D5CD] dark:border-white/12">
        <div className="w-full max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-8 sm:pt-10 sm:pb-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#62605B] dark:text-white/60">
                BTNX TO THE WORLD · LIVE SHIPMENT TRACKER
              </p>
              <h1 className="font-display text-4xl sm:text-6xl font-bold uppercase tracking-[-0.035em] leading-none">
                {selectedOrder ? `ORDER #${selectedOrder.id}` : "WHERE'S MY DROP"}
              </h1>
            </div>

            <div className="w-full lg:w-auto lg:min-w-[440px]">
              <form
                onSubmit={handleSearchSubmit}
                className="flex items-center rounded-full bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/18 focus-within:border-[#0B0B0C] dark:focus-within:border-white pl-4 pr-1.5 py-1.5 gap-2"
                id="order-tracking-lookup-form"
              >
                <Search className="w-4 h-4 opacity-55 shrink-0" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => {
                    setSearchInput(e.target.value);
                    if (selectedOrderParam) {
                      setSearchParams({}, { replace: true });
                    }
                  }}
                  placeholder="ENTER ORDER ID (BX-...) OR PIECE NAME"
                  aria-label="Search orders by ID, tracking code, or item"
                  className="w-full bg-transparent font-mono text-xs uppercase placeholder:opacity-55 outline-none py-1.5"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={() => setSearchInput("")}
                    className="p-1 text-[#62605B] dark:text-white/60 hover:text-[#0B0B0C] dark:hover:text-white cursor-pointer"
                    aria-label="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="submit"
                  className="h-9 px-5 rounded-full bg-[#0B0B0C] dark:bg-[#F3F2EE] text-[#F3F2EE] dark:text-[#0B0B0C] font-display text-xs font-bold uppercase tracking-[0.06em] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                >
                  TRACK
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <section className="w-full max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10 space-y-8">
        {selectedOrderParam ? (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={handleBackToList}
                className="h-9 px-3.5 rounded-full border border-[#D8D5CD] dark:border-white/18 hover:border-[#0B0B0C] dark:hover:border-white inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.08em] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>ALL ORDERS ({trackableOrders.length})</span>
              </button>

              <span className="font-mono text-[11px] uppercase text-[#62605B] dark:text-white/60">
                BTNX EXPRESS · NATIONWIDE
              </span>
            </div>

            {isSearchingRemote ? (
              <div className="py-20 text-center space-y-3 rounded-[20px] border border-[#D8D5CD] dark:border-white/12 bg-white dark:bg-[#141416]">
                <div className="w-6 h-6 border-2 border-[#D8D5CD] dark:border-white/15 border-t-[#0B0B0C] dark:border-t-[#F3F2EE] rounded-full animate-spin mx-auto" />
                <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#62605B] dark:text-white/60">
                  PULLING LIVE SHIPMENT STATUS...
                </p>
              </div>
            ) : selectedOrder ? (
              <div className="rounded-[22px] bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/12 overflow-hidden">
                {/* Row 1: 4-Column Telemetry Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 sm:divide-x divide-[#D8D5CD] dark:divide-white/10 border-b border-[#D8D5CD] dark:border-white/10">
                  <div className="p-4 sm:p-6 space-y-1">
                    <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#62605B] dark:text-white/55 block">
                      ORDER REF
                    </span>
                    <p className="font-mono text-xs sm:text-sm font-bold tabular-nums">
                      #{selectedOrder.id} ·{" "}
                      <span className="font-normal text-[#62605B] dark:text-white/60">
                        {selectedOrder.date}
                      </span>
                    </p>
                  </div>

                  <div className="p-4 sm:p-6 space-y-1">
                    <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#62605B] dark:text-white/55 block">
                      TRACKING ID
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs sm:text-sm font-bold tabular-nums">
                        {selectedTrackingNumber}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => handleCopyTracking(selectedTrackingNumber, e)}
                        className="text-[#62605B] dark:text-white/60 hover:text-[#0B0B0C] dark:hover:text-white cursor-pointer inline-flex items-center"
                        title="Copy tracking code"
                      >
                        {copiedTracking === selectedTrackingNumber ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="p-4 sm:p-6 space-y-1">
                    <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#62605B] dark:text-white/55 block">
                      STATUS
                    </span>
                    <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#0B0B0C] text-[#FFCF00] font-mono text-[10.5px] font-bold uppercase">
                      {isCancelled
                        ? "CANCELLED"
                        : activeStageIdx === 3
                        ? "DELIVERED"
                        : activeStageIdx === 2
                        ? "IN TRANSIT"
                        : "PACKING DROP"}
                    </span>
                  </div>

                  <div className="p-4 sm:p-6 space-y-1">
                    <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#62605B] dark:text-white/55 block">
                      ETA WINDOW
                    </span>
                    <p className="font-mono text-xs sm:text-sm font-bold tabular-nums">
                      {getEstimatedDeliveryWindow(selectedOrder)}
                    </p>
                  </div>
                </div>

                {/* Row 2: 4-Stage Progress Bar */}
                {!isCancelled && (
                  <div className="px-5 sm:px-8 py-6 sm:py-7 border-b border-[#D8D5CD] dark:border-white/10 bg-[#F3F2EE]/65 dark:bg-[#0B0B0C]/65 space-y-4">
                    <div className="flex items-center justify-between gap-4 font-mono text-[11px]">
                      <span>
                        STEP 0{Math.min(activeStageIdx + 1, 4)} / 04 ·{" "}
                        <strong>{stages[Math.min(activeStageIdx, 3)]?.title}</strong>
                      </span>
                      <span className="font-bold tabular-nums">{progressPercentage}%</span>
                    </div>

                    <div className="w-full h-1.5 rounded-full bg-[#D8D5CD] dark:bg-white/12 overflow-hidden">
                      <div
                        className="h-full bg-[#0B0B0C] dark:bg-[#FFCF00] transition-all duration-300"
                        style={{ width: `${progressPercentage}%` }}
                      />
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-1">
                      {stages.map((stage, idx) => {
                        const isReached =
                          stage.state === "completed" || stage.state === "current";
                        return (
                          <div
                            key={stage.key}
                            className={`space-y-1 ${isReached ? "opacity-100" : "opacity-45"}`}
                          >
                            <p className="font-display text-xs font-bold uppercase truncate">
                              0{idx + 1} · {stage.title}
                            </p>
                            <p className="font-mono text-[11px] text-[#62605B] dark:text-white/55 tabular-nums">
                              {stage.state === "upcoming" ? "Pending" : stage.timestamp}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Row 3: Two-Column Split */}
                <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#D8D5CD] dark:divide-white/10">
                  <div className="lg:col-span-7 p-5 sm:p-8 flex flex-col justify-between gap-8">
                    <div className="space-y-5">
                      <div className="flex items-baseline justify-between">
                        <h2 className="font-display text-base font-bold uppercase">
                          COURIER TIMELINE
                        </h2>
                        <span className="font-mono text-[11px] text-[#62605B] dark:text-white/55">
                          WAT (UTC+1)
                        </span>
                      </div>

                      <div className="relative pl-5 border-l-2 border-[#D8D5CD] dark:border-white/15 space-y-6">
                        {stages.map((stage) => {
                          const isCurrent = stage.state === "current";
                          const isDone = stage.state === "completed";
                          return (
                            <div
                              key={stage.key}
                              className={`relative ${
                                stage.state === "upcoming" ? "opacity-45" : "opacity-100"
                              }`}
                            >
                              <span
                                className={`-left-[25px] top-1 w-2.5 h-2.5 rounded-full ${
                                  isCurrent
                                    ? "bg-[#FFCF00] ring-4 ring-[#FFCF00]/25"
                                    : isDone
                                    ? "bg-[#0B0B0C] dark:bg-[#F3F2EE]"
                                    : "bg-[#D8D5CD] dark:bg-white/25"
                                } absolute`}
                              />

                              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-0.5">
                                <h3 className="font-display text-sm font-bold uppercase">
                                  {stage.title}
                                </h3>
                                <span className="font-mono text-[11px] text-[#62605B] dark:text-white/55 tabular-nums shrink-0">
                                  {stage.state === "upcoming" ? "Scheduled" : stage.timestamp}
                                </span>
                              </div>

                              <p className="text-xs text-[#62605B] dark:text-white/70 mt-0.5">
                                {stage.description}
                              </p>
                              <p className="font-mono text-[11px] text-[#62605B] dark:text-white/55 mt-1">
                                {stage.location}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-5 border-t border-[#D8D5CD] dark:border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                      <div>
                        <span className="font-mono text-[10px] uppercase text-[#62605B] dark:text-white/55 block">
                          DISPATCH HUB
                        </span>
                        <p className="font-display font-bold uppercase mt-1">BTNX STORE</p>
                      </div>
                      <div>
                        <span className="font-mono text-[10px] uppercase text-[#62605B] dark:text-white/55 block">
                          DESTINATION
                        </span>
                        <p className="font-medium mt-1 truncate">{destinationLabel}</p>
                      </div>
                      <div>
                        <span className="font-mono text-[10px] uppercase text-[#62605B] dark:text-white/55 block">
                          COURIER
                        </span>
                        <p className="font-display font-bold uppercase mt-1">
                          BTNX NATIONWIDE EXPRESS
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Manifest */}
                  <div className="lg:col-span-5 p-5 sm:p-8 flex flex-col justify-between gap-6">
                    <div className="space-y-4">
                      <div className="flex items-baseline justify-between">
                        <h2 className="font-display text-base font-bold uppercase">
                          IN THIS PARCEL
                        </h2>
                        <span className="font-mono text-[11px] text-[#62605B] dark:text-white/60 tabular-nums">
                          {selectedOrder.items.reduce((s, i) => s + i.quantity, 0)} PCS
                        </span>
                      </div>

                      <div className="divide-y divide-[#D8D5CD] dark:divide-white/10 border-t border-b border-[#D8D5CD] dark:border-white/10">
                        {selectedOrder.items.map((item, idx) => (
                          <div
                            key={`${item.product?.id || idx}-${idx}`}
                            onClick={() => item.product && onOpenProduct(item.product)}
                            className="py-3.5 flex items-center gap-3.5 group cursor-pointer"
                          >
                            <div className="w-14 h-14 bg-[#EFEBE3] dark:bg-[#1A1A1D] rounded-[4px] shrink-0 overflow-hidden">
                              <GalleryImage
                                src={item.product?.image || ""}
                                fallbackSrc={
                                  item.product?.id ? LOCAL_PRODUCT_IMAGES[item.product.id] : undefined
                                }
                                alt={item.product?.name || "Piece"}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="font-display text-xs sm:text-sm font-bold uppercase truncate group-hover:underline">
                                {item.product?.name}
                              </p>
                              <p className="font-mono text-[11px] text-[#62605B] dark:text-white/60 mt-0.5">
                                SIZE {item.size} · {item.color} · QTY {item.quantity}
                              </p>
                            </div>
                            <div className="text-right font-mono text-xs font-bold tabular-nums shrink-0">
                              {formatNaira((item.product?.price || 0) * item.quantity)}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-5">
                      <div className="space-y-1.5 text-xs">
                        <div className="flex justify-between text-[#62605B] dark:text-white/60">
                          <span>Express Delivery</span>
                          <span className="font-mono">Included</span>
                        </div>
                        <div className="flex justify-between text-sm font-bold pt-2 border-t border-[#D8D5CD] dark:border-white/10">
                          <span className="font-display uppercase">TOTAL</span>
                          <span className="font-mono tabular-nums">
                            {formatNaira(selectedOrder.total)}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onViewInvoice(selectedOrder)}
                          className="h-9 px-4 rounded-full border border-[#D8D5CD] dark:border-white/20 hover:border-[#0B0B0C] dark:hover:border-white font-display text-[11px] font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <FileText className="w-3 h-3" />
                          <span>RECEIPT</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onDownloadInvoice(selectedOrder)}
                          className="h-9 px-4 rounded-full border border-[#D8D5CD] dark:border-white/20 hover:border-[#0B0B0C] dark:hover:border-white font-display text-[11px] font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Download className="w-3 h-3" />
                          <span>DOWNLOAD</span>
                        </button>

                        {onOpenSupport && (
                          <button
                            type="button"
                            onClick={() => onOpenSupport(selectedOrder.id)}
                            className="h-9 px-4 rounded-full border border-[#D8D5CD] dark:border-white/20 hover:border-[#0B0B0C] dark:hover:border-white font-display text-[11px] font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Headphones className="w-3 h-3" />
                            <span>HELP</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleReorder(selectedOrder)}
                          className="h-9 px-4 rounded-full bg-[#0B0B0C] dark:bg-[#F3F2EE] text-[#F3F2EE] dark:text-[#0B0B0C] font-display text-[11px] font-bold uppercase inline-flex items-center gap-1.5 hover:opacity-90 cursor-pointer ml-auto"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>COP AGAIN</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-16 px-6 text-center rounded-[20px] border border-[#D8D5CD] dark:border-white/12 bg-white dark:bg-[#141416] space-y-4">
                <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase">
                  NO PARCEL FOUND FOR &ldquo;{selectedOrderParam}&rdquo;
                </h2>
                <p className="text-xs text-[#62605B] dark:text-white/60 max-w-md mx-auto">
                  Double-check the BX- reference on your receipt or view all orders below.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleBackToList}
                    className="h-10 px-6 rounded-full bg-[#0B0B0C] dark:bg-[#F3F2EE] text-[#F3F2EE] dark:text-[#0B0B0C] font-display text-xs font-bold uppercase cursor-pointer"
                  >
                    VIEW ALL ORDERS
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            {/* ZTTW Pill Filter Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="inline-flex items-center p-1 rounded-full bg-[#E6E3DC] dark:bg-white/[0.06] gap-1 w-fit">
                {(
                  [
                    { key: "all", label: "ALL SHIPMENTS" },
                    { key: "active", label: "ON THE WAY" },
                    { key: "delivered", label: "DELIVERED" },
                  ] as const
                ).map((tab) => {
                  const isActive = statusTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setStatusTab(tab.key)}
                      className={`h-9 px-4 rounded-full font-display text-[11px] font-bold uppercase tracking-[0.05em] transition-all cursor-pointer whitespace-nowrap ${
                        isActive
                          ? "bg-[#0B0B0C] text-[#F3F2EE] dark:bg-[#F3F2EE] dark:text-[#0B0B0C]"
                          : "text-[#62605B] dark:text-white/65 hover:text-[#0B0B0C] dark:hover:text-white"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <p className="font-mono text-xs text-[#62605B] dark:text-white/60 tabular-nums">
                SHOWING <strong className="text-[#0B0B0C] dark:text-white">{filteredOrders.length}</strong>{" "}
                {filteredOrders.length === 1 ? "SHIPMENT" : "SHIPMENTS"}
              </p>
            </div>

            {filteredOrders.length > 0 ? (
              <div className="space-y-3">
                {filteredOrders.map((order) => {
                  const trkCode = `TRK-${order.id.replace(/^(KB-|BX-)/i, "")}`;
                  const stageIdx = getOrderActiveStageIndex(order.status);
                  const stepLabels = ["Confirmed", "Packed", "In Transit", "Delivered"];
                  const rowPercent =
                    stageIdx === 3 ? 100 : stageIdx === 2 ? 75 : stageIdx === 1 ? 50 : 25;
                  const totalQty = order.items.reduce((s, i) => s + i.quantity, 0);
                  const primaryItem = order.items[0]?.product?.name || "BTNX Piece";
                  const extraCount = Math.max(0, order.items.length - 1);

                  return (
                    <div
                      key={order.id}
                      onClick={() => handleOpenOrderTracking(order.id)}
                      className="p-4 sm:p-6 rounded-[20px] bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/12 hover:border-[#0B0B0C] dark:hover:border-white/40 transition-colors cursor-pointer group"
                    >
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-center">
                        <div className="lg:col-span-4 flex items-center gap-3.5 min-w-0">
                          <div className="flex -space-x-2 shrink-0">
                            {order.items.slice(0, 2).map((item, idx) => (
                              <div
                                key={`${item.product?.id || idx}-${idx}`}
                                className="w-14 h-14 bg-[#EFEBE3] dark:bg-[#1A1A1D] border border-[#D8D5CD] dark:border-white/12 rounded-[4px] overflow-hidden shrink-0"
                              >
                                <GalleryImage
                                  src={item.product?.image || ""}
                                  fallbackSrc={
                                    item.product?.id ? LOCAL_PRODUCT_IMAGES[item.product.id] : undefined
                                  }
                                  alt={item.product?.name || "Piece"}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            ))}
                          </div>

                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center gap-2 font-mono text-xs">
                              <span className="font-bold">#{order.id}</span>
                              <span className="opacity-50">·</span>
                              <span className="text-[#62605B] dark:text-white/60">{order.date}</span>
                            </div>

                            <p className="font-display text-sm font-bold uppercase truncate">
                              {primaryItem}
                              {extraCount > 0 && (
                                <span className="text-[#62605B] dark:text-white/60 font-normal">
                                  {" "}
                                  +{extraCount} MORE
                                </span>
                              )}
                            </p>

                            <p className="font-mono text-[11px] text-[#62605B] dark:text-white/60 tabular-nums">
                              {trkCode} · {totalQty} PCS · {formatNaira(order.total)}
                            </p>
                          </div>
                        </div>

                        <div className="lg:col-span-5 space-y-2">
                          <div className="flex items-center justify-between font-mono text-[11px]">
                            <span className="font-bold uppercase">{order.status}</span>
                            <span className="text-[#62605B] dark:text-white/60 tabular-nums">
                              ETA {getEstimatedDeliveryWindow(order)}
                            </span>
                          </div>

                          <div className="w-full h-1 rounded-full bg-[#D8D5CD] dark:bg-white/12 overflow-hidden">
                            <div
                              className="h-full bg-[#0B0B0C] dark:bg-[#FFCF00]"
                              style={{ width: `${rowPercent}%` }}
                            />
                          </div>

                          <div className="grid grid-cols-4 gap-1.5">
                            {stepLabels.map((label, idx) => {
                              const reached = idx <= stageIdx;
                              return (
                                <p
                                  key={label}
                                  className={`font-mono text-[10px] truncate ${
                                    reached
                                      ? "font-bold"
                                      : "text-[#62605B] dark:text-white/45"
                                  }`}
                                >
                                  0{idx + 1} · {label}
                                </p>
                              );
                            })}
                          </div>
                        </div>

                        <div className="lg:col-span-3 flex items-center justify-between lg:justify-end gap-3 pt-2 lg:pt-0 border-t lg:border-t-0 border-[#D8D5CD] dark:border-white/10">
                          <button
                            type="button"
                            onClick={(e) => handleCopyTracking(trkCode, e)}
                            className="h-8 px-3 rounded-full border border-[#D8D5CD] dark:border-white/18 hover:border-[#0B0B0C] dark:hover:border-white text-[10px] font-mono uppercase inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            {copiedTracking === trkCode ? (
                              <>
                                <Check className="w-3 h-3" />
                                <span>COPIED</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>COPY ID</span>
                              </>
                            )}
                          </button>

                          <span className="inline-flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-[0.05em]">
                            <span>TRACK</span>
                            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-16 px-6 text-center rounded-[20px] border border-[#D8D5CD] dark:border-white/12 bg-white dark:bg-[#141416] space-y-4">
                <h2 className="font-display text-2xl font-bold uppercase">
                  NO ACTIVE SHIPMENTS YET
                </h2>
                <p className="text-xs text-[#62605B] dark:text-white/60 max-w-md mx-auto">
                  Cop a piece from the latest drop or paste a BX- order reference above to track it live.
                </p>
                <div className="pt-1 flex items-center justify-center gap-3">
                  <Link to="/shop" className="cc-btn-dark dark:bg-[#F3F2EE] dark:text-[#0B0B0C]">
                    <span>SHOP THE DROP</span>
                    <span className="cc-coin dark:!bg-[#0B0B0C] dark:!text-[#F3F2EE]">
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ZTTW Dark Support Banner */}
        <div className="rounded-[22px] bg-[#0B0B0C] text-[#F3F2EE] border border-white/12 p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#FFCF00] block">
              BTNX SUPPORT · NATIONWIDE DESK
            </span>
            <h3 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-[-0.03em]">
              NEED TO SWAP SIZES OR UPDATE YOUR ADDRESS?
            </h3>
            <p className="text-xs sm:text-sm text-white/70 max-w-xl leading-relaxed">
              Tap in with our support team anytime before dispatch to update your drop-off address or set up a free 14-day size swap.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {onOpenSupport && (
              <button
                type="button"
                onClick={() => onOpenSupport(selectedOrder?.id)}
                className="cc-btn-light"
              >
                <span>CHAT WITH US</span>
                <span className="cc-coin">
                  <Headphones className="w-3.5 h-3.5" />
                </span>
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
