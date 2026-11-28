import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, Plus, Check, ShoppingBag } from "lucide-react";
import { Product } from "../types";
import { LOCAL_PRODUCT_IMAGES } from "../data";
import { formatNaira } from "../utils/currency";
import { getSwatchHex } from "../utils/colors";
import GalleryImage from "./GalleryImage";

export interface RunwayLook {
  id: string;
  title: string;
  image: string;
  pieces: Product[];
  hotspots: { top: string; left: string }[];
}

interface RunwaySectionProps {
  looks: RunwayLook[];
  onOpenProduct: (product: Product) => void;
  onAddToBag: (product: Product, size?: string, color?: string) => void;
  onOpenCart: () => void;
}

const TAU = Math.PI * 2;
const STIFFNESS = 120;
const DAMPING = 2 * Math.sqrt(STIFFNESS);
const STANDARD_SIZES = ["XS", "S", "M", "L", "XL", "2XL"];

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export default function RunwaySection({
  looks,
  onOpenProduct,
  onAddToBag,
  onOpenCart,
}: RunwaySectionProps) {
  const lookCount = looks.length;
  const ringSlotsCount = lookCount > 0 ? lookCount * Math.max(3, Math.ceil(8 / lookCount)) : 0;

  const [activeIdx, setActiveIdx] = useState(0);
  const [isStill, setIsStill] = useState(true);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isHovered, setIsHovered] = useState(false);
  const [isVisible, setIsVisible] = useState(true);
  const [hotIdx, setHotIdx] = useState<number | null>(null);

  // Inline + -> X size/color picker per piece inside "IN THIS LOOK"
  const [pickingPieceId, setPickingPieceId] = useState<string | null>(null);
  const [selectedSizes, setSelectedSizes] = useState<Record<string, string>>({});
  const [selectedColors, setSelectedColors] = useState<Record<string, string>>({});
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({});

  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const slotRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Mutable orbital ring spring state (updated strictly inside rAF — zero React re-renders per frame)
  const simRef = useRef({
    cur: 0,
    target: 0,
    vel: 0,
    lastTime: 0,
    rafId: null as number | null,
    dragging: false,
    dragStartX: 0,
    dragLastX: 0,
    dragBaseTarget: 0,
    dragVel: 0,
    dragMoved: false,
    W: 720,
    H: 520,
    unit: 220,
    mobile: false,
    reduceMotion: false,
    blurTiers: [] as number[],
  });

  const activeIdxRef = useRef(0);
  const isVisibleRef = useRef(true);
  const isStillRef = useRef(true);

  const placeRing = useCallback(() => {
    const sim = simRef.current;
    const N = ringSlotsCount;
    if (N === 0) return;

    const { W, H, mobile, cur } = sim;
    const cx = W * 0.5;
    const R = W * (mobile ? 0.72 : 0.62);
    const P = W * (mobile ? 1.9 : 1.65);
    const floorY = H - 34;
    const horizonY = H * 0.36;
    const stepRad = TAU / N;
    const fs = 1.08;

    for (let a = 0; a < N; a++) {
      const el = slotRefs.current[a];
      if (!el) continue;

      let phi = ((a - cur) * stepRad) % TAU;
      if (phi > Math.PI) phi -= TAU;
      if (phi < -Math.PI) phi += TAU;

      const z = R * (1 - Math.cos(phi));
      const sl = Math.abs(phi) / stepRad;
      const persp = P / (P + z);
      const scale = persp * (1 + (fs - 1) * clamp(1 - sl, 0, 1));
      const x = cx + R * Math.sin(phi) * persp;
      const feetY = horizonY + (floorY - horizonY) * persp;
      const bottomOffset = H - feetY;
      const opacity = clamp((Math.cos(phi) + 0.55) / 0.3, 0, 1);
      const zIndex = Math.round(persp * 1000);

      el.style.transform = `translate3d(${x.toFixed(1)}px, ${(-bottomOffset).toFixed(1)}px, 0) translateX(-50%) scale(${scale.toFixed(4)})`;
      el.style.opacity = opacity.toFixed(3);
      el.style.zIndex = String(zIndex);
      el.style.visibility = opacity < 0.01 ? "hidden" : "visible";
      el.style.pointerEvents = opacity < 0.45 ? "none" : "auto";

      // Quantized 3-tier depth bokeh blur (prevents per-pixel shader thrashing on mobile GPUs)
      const tier = sl < 0.38 ? 0 : sl < 1.38 ? 1 : 2;
      if (sim.blurTiers[a] !== tier) {
        sim.blurTiers[a] = tier;
        el.setAttribute("data-blur", String(tier));
      }
    }
  }, [ringSlotsCount]);

  const kickSpring = useCallback(() => {
    const sim = simRef.current;
    if (sim.rafId !== null || !isVisibleRef.current) return;
    sim.lastTime = 0;

    const tick = (now: number) => {
      const dt = sim.lastTime ? Math.min(0.034, (now - sim.lastTime) / 1000) : 1 / 60;
      sim.lastTime = now;

      let busy = false;
      if (sim.reduceMotion) {
        sim.cur = sim.target;
        sim.vel = 0;
      } else if (!sim.dragging) {
        const sub = dt / 3;
        for (let i = 0; i < 3; i++) {
          sim.vel += (-STIFFNESS * (sim.cur - sim.target) - DAMPING * sim.vel) * sub;
          sim.cur += sim.vel * sub;
        }
        if (Math.abs(sim.cur - sim.target) > 0.0005 || Math.abs(sim.vel) > 0.0005) {
          busy = true;
        } else {
          sim.cur = sim.target;
          sim.vel = 0;
        }
      }

      placeRing();

      const moving = busy || sim.dragging;
      if (moving && isStillRef.current) {
        isStillRef.current = false;
        setIsStill(false);
      }

      if (moving && isVisibleRef.current && !document.hidden) {
        sim.rafId = window.requestAnimationFrame(tick);
      } else {
        sim.rafId = null;
        if (!moving && !isStillRef.current) {
          isStillRef.current = true;
          setIsStill(true);
        }
      }
    };

    sim.rafId = window.requestAnimationFrame(tick);
  }, [placeRing]);

  const moveToTarget = useCallback(
    (nextTarget: number) => {
      if (lookCount === 0) return;
      const sim = simRef.current;
      sim.target = nextTarget;
      const rounded = Math.round(nextTarget);
      const modIdx = ((rounded % lookCount) + lookCount) % lookCount;
      if (modIdx !== activeIdxRef.current) {
        activeIdxRef.current = modIdx;
        setActiveIdx(modIdx);
        setHotIdx(null);
        setPickingPieceId(null);
      }
      if (isStillRef.current) {
        isStillRef.current = false;
        setIsStill(false);
      }
      kickSpring();
    },
    [lookCount, kickSpring]
  );

  const stepLook = useCallback(
    (delta: number) => {
      moveToTarget(Math.round(simRef.current.target) + delta);
    },
    [moveToTarget]
  );

  const goToLook = useCallback(
    (targetModIdx: number) => {
      if (lookCount === 0) return;
      let diff = ((targetModIdx - activeIdxRef.current) % lookCount + lookCount) % lookCount;
      if (diff > lookCount / 2) diff -= lookCount;
      if (diff === 0) return;
      moveToTarget(Math.round(simRef.current.target) + diff);
    },
    [lookCount, moveToTarget]
  );

  // Measure orbital stage & observe visibility (useLayoutEffect ensures zero initial-paint flash)
  useLayoutEffect(() => {
    const stageEl = stageRef.current;
    const sectionEl = sectionRef.current;
    if (!stageEl || !sectionEl) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    simRef.current.reduceMotion = motionQuery.matches;

    const measure = () => {
      const rect = stageEl.getBoundingClientRect();
      const mobile = window.matchMedia("(max-width: 749px)").matches;
      simRef.current.W = rect.width || 680;
      simRef.current.H = rect.height || 480;
      simRef.current.mobile = mobile;
      simRef.current.unit = Math.max(mobile ? 90 : 120, rect.width * 0.3);
      placeRing();
    };

    measure();

    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries[0]?.isIntersecting ?? true;
        isVisibleRef.current = visible;
        setIsVisible(visible);
        if (visible) kickSpring();
      },
      { threshold: 0.08 }
    );
    io.observe(sectionEl);

    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(stageEl);
    window.addEventListener("resize", measure, { passive: true });

    const onVisibility = () => {
      if (!document.hidden && isVisibleRef.current) kickSpring();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      if (simRef.current.rafId !== null) window.cancelAnimationFrame(simRef.current.rafId);
      io.disconnect();
      ro?.disconnect();
      window.removeEventListener("resize", measure);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [placeRing, kickSpring]);

  // Auto-advance looks every 4.6s when visible, unhovered, and user isn't picking an item
  useEffect(() => {
    if (!isPlaying || isHovered || !isVisible || pickingPieceId !== null || lookCount <= 1) {
      return;
    }
    const timer = window.setInterval(() => {
      if (document.hidden || simRef.current.dragging) return;
      stepLook(1);
    }, 4600);
    return () => window.clearInterval(timer);
  }, [isPlaying, isHovered, isVisible, pickingPieceId, lookCount, stepLook]);

  // Interactive pointer drag on orbital stage
  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      if ((e.target as HTMLElement).closest("[data-rw-pin]")) return;

      const sim = simRef.current;
      sim.dragging = true;
      sim.dragMoved = false;
      sim.dragStartX = e.clientX;
      sim.dragLastX = e.clientX;
      sim.dragBaseTarget = sim.cur;
      sim.dragVel = 0;
      if (isStillRef.current) {
        isStillRef.current = false;
        setIsStill(false);
      }
      stageEl.setPointerCapture?.(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      const sim = simRef.current;
      if (!sim.dragging) return;
      const totalDx = e.clientX - sim.dragStartX;
      if (!sim.dragMoved && Math.abs(totalDx) > 8) {
        sim.dragMoved = true;
      }
      if (!sim.dragMoved) return;

      const stepDx = e.clientX - sim.dragLastX;
      sim.dragLastX = e.clientX;
      sim.dragVel = -stepDx / sim.unit;
      sim.cur = sim.dragBaseTarget - totalDx / sim.unit;
      sim.target = sim.cur;
      placeRing();
    };

    const finishDrag = (e: PointerEvent) => {
      const sim = simRef.current;
      if (!sim.dragging) return;
      sim.dragging = false;
      stageEl.releasePointerCapture?.(e.pointerId);

      if (sim.dragMoved) {
        const snap = Math.round(sim.cur + clamp(sim.dragVel * 2.4, -0.8, 0.8));
        moveToTarget(snap);
      } else {
        kickSpring();
      }
    };

    stageEl.addEventListener("pointerdown", onPointerDown);
    stageEl.addEventListener("pointermove", onPointerMove);
    stageEl.addEventListener("pointerup", finishDrag);
    stageEl.addEventListener("pointercancel", finishDrag);
    return () => {
      stageEl.removeEventListener("pointerdown", onPointerDown);
      stageEl.removeEventListener("pointermove", onPointerMove);
      stageEl.removeEventListener("pointerup", finishDrag);
      stageEl.removeEventListener("pointercancel", finishDrag);
    };
  }, [placeRing, moveToTarget, kickSpring]);

  if (lookCount === 0) return null;
  const currentLook = looks[activeIdx] || looks[0];
  if (!currentLook || currentLook.pieces.length === 0) return null;

  const handleTogglePicker = (piece: Product) => {
    setPickingPieceId((prev) => {
      if (prev === piece.id) return null;
      if (!selectedSizes[piece.id]) {
        setSelectedSizes((s) => ({ ...s, [piece.id]: piece.sizes?.[0] || "M" }));
      }
      if (!selectedColors[piece.id]) {
        setSelectedColors((c) => ({ ...c, [piece.id]: piece.colors?.[0] || "Default" }));
      }
      return piece.id;
    });
  };

  const handleConfirmPieceAdd = (piece: Product) => {
    if (piece.stock === 0) return;
    const sz = selectedSizes[piece.id] || piece.sizes?.[0] || "M";
    const cl = selectedColors[piece.id] || piece.colors?.[0] || "Default";
    onAddToBag(piece, sz, cl);
    setPickingPieceId(null);
    setAddedIds((prev) => ({ ...prev, [piece.id]: true }));
    window.setTimeout(() => {
      setAddedIds((prev) => ({ ...prev, [piece.id]: false }));
    }, 1800);
    onOpenCart();
  };

  const handleAddFullLook = () => {
    currentLook.pieces.forEach((p) => {
      if (p && p.stock !== 0) {
        onAddToBag(p, selectedSizes[p.id] || p.sizes?.[0] || "M", selectedColors[p.id] || p.colors?.[0] || "Default");
      }
    });
    onOpenCart();
  };

  return (
    <section
      ref={sectionRef}
      className="rw-section w-full border-b border-[#D8D5CD] dark:border-white/12 bg-[#F3F2EE] dark:bg-[#0B0B0C]"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className="w-full max-w-[1720px] mx-auto grid grid-cols-1 lg:grid-cols-12">
        {/* Left: ZTTW Orbital Blur-Slide Stage */}
        <div className="lg:col-span-7 px-4 sm:px-6 lg:px-10 pt-12 sm:pt-16 pb-6 lg:border-r border-[#D8D5CD] dark:border-white/12 flex flex-col justify-between overflow-hidden relative">
          <div className="relative z-10 flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#62605B] dark:text-white/55">
                THE LOOKS
              </p>
              <h2 className="font-display text-3xl sm:text-5xl font-bold uppercase tracking-[-0.035em]">
                TRY THE LOOK
              </h2>
              <p className="text-xs sm:text-sm text-[#62605B] dark:text-white/65 max-w-sm">
                Styled head to toe. Swipe or tap a look, then click + to choose your size.
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => stepLook(-1)}
                aria-label="Previous look"
                className="w-10 h-10 rounded-full border border-[#0B0B0C]/25 dark:border-white/25 flex items-center justify-center hover:bg-[#0B0B0C]/8 dark:hover:bg-white/10 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => stepLook(1)}
                aria-label="Next look"
                className="w-10 h-10 rounded-full border border-[#0B0B0C]/25 dark:border-white/25 flex items-center justify-center hover:bg-[#0B0B0C]/8 dark:hover:bg-white/10 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 3D Circular Depth Stage */}
          <div
            ref={stageRef}
            tabIndex={0}
            role="region"
            aria-roledescription="carousel"
            aria-label="Try the look orbital showcase"
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") stepLook(1);
              else if (e.key === "ArrowLeft") stepLook(-1);
            }}
            className="relative w-full h-[380px] sm:h-[470px] lg:h-[520px] mt-2 overflow-hidden select-none cursor-grab active:cursor-grabbing touch-pan-y outline-none"
          >
            <div className="rw-floor" aria-hidden="true" />

            {Array.from({ length: ringSlotsCount }).map((_, slotIdx) => {
              const lookMod = slotIdx % lookCount;
              const lk = looks[lookMod];
              const isFront = isStill && lookMod === activeIdx && Math.abs(Math.round(simRef.current.cur) - slotIdx) % ringSlotsCount === 0;

              return (
                <div
                  key={`${lk.id}-slot-${slotIdx}`}
                  ref={(el) => {
                    slotRefs.current[slotIdx] = el;
                  }}
                  data-blur={lookMod === activeIdx ? "0" : "1"}
                  onClick={() => {
                    if (simRef.current.dragMoved) return;
                    if (lookMod !== activeIdx) goToLook(lookMod);
                  }}
                  className="rw-model w-[225px] sm:w-[270px] lg:w-[310px]"
                >
                  <span className="rw-shadow" aria-hidden="true" />
                  <div className="relative aspect-[3/4] w-full rounded-[6px] overflow-hidden bg-[#EFEBE3] dark:bg-[#1A1A1D]">
                    <GalleryImage
                      src={lk.image}
                      alt={lk.title}
                      className="w-full h-full object-cover object-top pointer-events-none select-none"
                    />

                    {/* Hotspot Dots appear cleanly once front look settles */}
                    {lookMod === activeIdx &&
                      lk.pieces.map((piece, pIdx) => {
                        const pos = lk.hotspots[pIdx] || { top: "50%", left: "50%" };
                        return (
                          <button
                            key={piece.id}
                            type="button"
                            data-rw-pin={pIdx + 1}
                            onMouseEnter={() => setHotIdx(pIdx)}
                            onMouseLeave={() => setHotIdx(null)}
                            onClick={(e) => {
                              e.stopPropagation();
                              setHotIdx(pIdx);
                              handleTogglePicker(piece);
                            }}
                            style={{
                              top: pos.top,
                              left: pos.left,
                              opacity: isFront ? 1 : 0,
                              pointerEvents: isFront ? "auto" : "none",
                            }}
                            aria-label={`Inspect ${piece.name}`}
                            className={`rw-pin absolute -translate-x-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center transition-opacity duration-200 cursor-pointer ${
                              hotIdx === pIdx ? "is-hot" : ""
                            }`}
                          >
                            <span className="rw-pin-dot">{pIdx + 1}</span>
                          </button>
                        );
                      })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* ZTTW Expanding Scrubber Ticks + Play/Pause */}
          <div className="relative z-10 pt-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 flex-1 max-w-md">
              {looks.map((lk, idx) => {
                const active = idx === activeIdx;
                return (
                  <button
                    key={lk.id}
                    type="button"
                    onClick={() => goToLook(idx)}
                    aria-label={`Select ${lk.title}`}
                    aria-current={active ? "true" : "false"}
                    className={`py-2 flex flex-col gap-1.5 text-left transition-[flex-basis] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer ${
                      active ? "flex-[1.6] min-w-[110px]" : "flex-1 min-w-[36px]"
                    }`}
                  >
                    <span className="block w-full h-[2px] rounded-full bg-[#0B0B0C]/20 dark:bg-white/22 overflow-hidden">
                      <span
                        key={active && isPlaying && pickingPieceId === null ? `run-${activeIdx}` : "idle"}
                        className={`block h-full bg-[#0B0B0C] dark:bg-[#F3F2EE] rw-tick-fill ${
                          active && isPlaying && !isHovered && isVisible && pickingPieceId === null
                            ? "is-run"
                            : active
                            ? "!scale-x-100"
                            : ""
                        }`}
                      />
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#62605B] dark:text-white/60 truncate">
                      0{idx + 1}
                      {active ? ` · ${lk.title}` : ""}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              aria-label={isPlaying ? "Pause look carousel" : "Play look carousel"}
              className="w-9 h-9 rounded-full flex items-center justify-center text-[#0B0B0C]/75 dark:text-white/75 hover:bg-[#0B0B0C]/8 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            </button>
          </div>
        </div>

        {/* Right: "IN THIS LOOK" Garment Stack with + -> X Inline Picker */}
        <div className="lg:col-span-5 px-4 sm:px-6 lg:px-10 py-10 sm:py-16 flex flex-col justify-between bg-[#F3F2EE] dark:bg-[#0B0B0C]">
          <div>
            <div className="flex items-baseline justify-between pb-4 border-b border-[#D8D5CD] dark:border-white/14">
              <h3 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-[-0.03em]">
                IN THIS LOOK
              </h3>
              <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#62605B] dark:text-white/60">
                {currentLook.pieces.length} PIECES
              </span>
            </div>

            <div className="divide-y divide-[#D8D5CD] dark:divide-white/14">
              {currentLook.pieces.map((piece, idx) => {
                const isPicking = pickingPieceId === piece.id;
                const isAdded = Boolean(addedIds[piece.id]);
                const isHot = hotIdx === idx;
                const availableSizes =
                  piece.sizes && piece.sizes.length > 0 ? piece.sizes : ["S", "M", "L", "XL"];
                const displaySizes = Array.from(new Set([...STANDARD_SIZES, ...availableSizes])).filter((sz) =>
                  sz === "XS" ? availableSizes.includes("XS") : true
                );
                const chosenSize = selectedSizes[piece.id] || piece.sizes?.[0] || "M";
                const chosenColor = selectedColors[piece.id] || piece.colors?.[0] || "Default";
                const isSoldOut = piece.stock === 0;

                return (
                  <div
                    key={piece.id}
                    onMouseEnter={() => setHotIdx(idx)}
                    onMouseLeave={() => setHotIdx(null)}
                    className={`rw-item-accent py-5 ${isHot ? "is-hot" : ""}`}
                  >
                    <div className="flex items-center justify-between gap-4">
                      <button
                        type="button"
                        onClick={() => onOpenProduct(piece)}
                        className="flex items-center gap-4 text-left group min-w-0 cursor-pointer"
                      >
                        <div className="relative w-20 h-20 bg-[#EFEBE3] dark:bg-[#1A1A1D] rounded-[4px] overflow-hidden shrink-0">
                          <GalleryImage
                            src={piece.image}
                            fallbackSrc={LOCAL_PRODUCT_IMAGES[piece.id]}
                            alt={piece.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-white text-[#0B0B0C] font-mono text-[10px] font-bold flex items-center justify-center">
                            {idx + 1}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-display text-xs sm:text-sm font-bold uppercase group-hover:underline truncate">
                            {piece.name}
                          </h4>
                          <div className="flex items-baseline gap-2 font-mono text-xs tabular-nums mt-1">
                            <span>{formatNaira(piece.price)}</span>
                            {piece.originalPrice && piece.originalPrice > piece.price && (
                              <span className="text-[#7A7872] line-through text-[11px]">
                                {formatNaira(piece.originalPrice)}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>

                      {/* ZTTW + Button (rotates 45deg -> X with spring when opened; turns Check when added) */}
                      <button
                        type="button"
                        disabled={isSoldOut}
                        onClick={() => handleTogglePicker(piece)}
                        aria-expanded={isPicking}
                        aria-label={isPicking ? `Close options for ${piece.name}` : `Choose options for ${piece.name}`}
                        className={`rw-add-btn shrink-0 ${isPicking ? "is-picking" : ""} ${
                          isAdded && !isPicking ? "is-added" : ""
                        } ${isSoldOut ? "opacity-45 cursor-not-allowed" : ""}`}
                      >
                        {isAdded && !isPicking ? (
                          <Check className="w-4 h-4 stroke-[2.2]" />
                        ) : (
                          <Plus className="rw-add-plus w-4 h-4 stroke-[1.9]" />
                        )}
                      </button>
                    </div>

                    {/* Inline ZTTW Size / Color Quick Picker */}
                    {isPicking && (
                      <div className="rw-picker-enter pt-4 mt-4 border-t border-[#D8D5CD]/70 dark:border-white/10 space-y-3.5">
                        <div className="space-y-2">
                          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#62605B] dark:text-white/60 block">
                            SIZE : <strong className="text-[#0B0B0C] dark:text-[#F3F2EE]">{chosenSize}</strong>
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {displaySizes.map((sz) => {
                              const available = availableSizes.includes(sz) && !isSoldOut;
                              const active = chosenSize === sz && available;
                              return (
                                <button
                                  key={sz}
                                  type="button"
                                  disabled={!available}
                                  onClick={() =>
                                    available && setSelectedSizes((s) => ({ ...s, [piece.id]: sz }))
                                  }
                                  className={`min-w-[44px] h-10 px-2.5 rounded-[6px] font-mono text-xs uppercase transition-colors ${
                                    active
                                      ? "bg-[#0B0B0C] text-[#F3F2EE] dark:bg-[#F3F2EE] dark:text-[#0B0B0C] font-bold border border-current cursor-pointer"
                                      : available
                                      ? "border border-[#0B0B0C]/35 dark:border-white/35 text-[#0B0B0C] dark:text-[#F3F2EE] hover:border-current cursor-pointer"
                                      : "border border-dashed border-[#0B0B0C]/20 dark:border-white/20 text-[#62605B]/45 dark:text-white/30 cc-size-soldout cursor-not-allowed"
                                  }`}
                                >
                                  {sz}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {piece.colors && piece.colors.length > 1 && (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#62605B] dark:text-white/60 mr-1">
                              {chosenColor.toUpperCase()}
                            </span>
                            {piece.colors.map((color) => {
                              const active = chosenColor === color;
                              return (
                                <button
                                  key={color}
                                  type="button"
                                  onClick={() => setSelectedColors((c) => ({ ...c, [piece.id]: color }))}
                                  aria-label={`Select color ${color}`}
                                  className={`w-7 h-7 rounded-full p-0.5 cursor-pointer ${
                                    active
                                      ? "ring-2 ring-[#0B0B0C] dark:ring-[#F3F2EE]"
                                      : "ring-1 ring-[#0B0B0C]/25 dark:ring-white/25"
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
                        )}

                        <button
                          type="button"
                          onClick={() => handleConfirmPieceAdd(piece)}
                          className="w-full cc-btn-solid"
                        >
                          <span>ADD {chosenSize} TO CART · {formatNaira(piece.price)}</span>
                          <span className="cc-coin">
                            <ShoppingBag className="w-3.5 h-3.5" />
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-6 border-t border-[#D8D5CD] dark:border-white/14 space-y-4">
            <div className="flex items-baseline justify-between">
              <div>
                <p className="font-display text-xs font-bold uppercase">COMPLETE THE LOOK</p>
                <p className="text-xs text-[#62605B] dark:text-white/60">Styled head to toe</p>
              </div>
              <span className="font-mono text-sm font-semibold tabular-nums">
                {formatNaira(currentLook.pieces.reduce((s, p) => s + p.price, 0))}
              </span>
            </div>

            <button
              type="button"
              onClick={handleAddFullLook}
              className="w-full cc-btn-solid"
            >
              <span>ADD FULL LOOK TO CART</span>
              <span className="cc-coin">
                <ShoppingBag className="w-3.5 h-3.5" />
              </span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
