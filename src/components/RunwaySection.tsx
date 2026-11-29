import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Plus,
  Check,
  ShoppingBag,
  X,
} from "lucide-react";
import { Product } from "../types";
import { LOCAL_PRODUCT_IMAGES } from "../data";
import { formatNaira } from "../utils/currency";
import { getSwatchHex, getColorImage } from "../utils/colors";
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
const STIFFNESS = 95;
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
  const [isPlaying, setIsPlaying] = useState(true);
  const [isHovered, setIsHovered] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [isRevealed, setIsRevealed] = useState(false);
  const [isZoomOpen, setIsZoomOpen] = useState(false);
  const [hotIdx, setHotIdx] = useState<number | null>(null);
  const [supportsCustomCursor, setSupportsCustomCursor] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  // Inline + -> X size/color picker per piece inside "IN THIS LOOK"
  const [pickingPieceId, setPickingPieceId] = useState<string | null>(null);
  const [selectedSizes, setSelectedSizes] = useState<Record<string, string>>({});
  const [selectedColors, setSelectedColors] = useState<Record<string, string>>({});
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({});

  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const slotRefs = useRef<(HTMLDivElement | null)[]>([]);
  const heroFigureRefs = useRef<(HTMLDivElement | null)[]>([]);
  const lbStageRef = useRef<HTMLDivElement>(null);
  const lbModelRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Mutable orbital ring spring state (zero React re-renders during drag/animation)
  const simRef = useRef({
    cur: -1.15,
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
    still: false,
    flankCache: [] as boolean[],
  });

  // Trailing custom glass cursor state (DRAG / VIEW)
  const cursorSimRef = useRef({
    x: 0,
    y: 0,
    tx: 0,
    ty: 0,
    on: false,
    rafId: null as number | null,
  });

  const wheelCooldownRef = useRef(0);
  const wheelAccRef = useRef(0);
  const activeIdxRef = useRef(0);
  const isVisibleRef = useRef(false);
  const isZoomOpenRef = useRef(false);

  const setStillDom = useCallback((on: boolean) => {
    const sim = simRef.current;
    if (sim.still === on) return;
    sim.still = on;
    sectionRef.current?.classList.toggle("rw--still", on);
  }, []);

  const placeRing = useCallback(() => {
    const sim = simRef.current;
    const N = ringSlotsCount;
    if (N === 0) return;

    const { W, H, mobile, cur, still } = sim;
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

      let opacity = clamp((Math.cos(phi) + 0.55) / 0.3, 0, 1);
      // Offscreen culling for zero overdraw
      const half = (el.offsetWidth || 240) * scale * 0.5;
      if (x + half < -4 || x - half > W + 4) {
        opacity = 0;
      }
      // When still, hide the center actor so crisp .rw-hero.is-on takes over
      if (still && sl < 0.02) {
        opacity = 0;
      }

      const zIndex = Math.round(persp * 1000);
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${(-bottomOffset).toFixed(1)}px, 0) translateX(-50%) scale(${scale.toFixed(4)})`;
      el.style.opacity = opacity.toFixed(3);
      el.style.zIndex = String(zIndex);
      el.style.visibility = opacity < 0.01 ? "hidden" : "visible";
      el.style.pointerEvents = opacity < 0.45 ? "none" : "auto";

      // Discrete flank bokeh state (CSS applies desktop-only filter without rAF blur thrash)
      const isFlank = !sim.reduceMotion && opacity >= 0.05 && sl > 0.45;
      if (sim.flankCache[a] !== isFlank) {
        sim.flankCache[a] = isFlank;
        el.setAttribute("data-flank", isFlank ? "1" : "0");
      }
    }
  }, [ringSlotsCount]);

  const kickSpring = useCallback(() => {
    const sim = simRef.current;
    if (sim.rafId !== null || !isVisibleRef.current) return;

    if (
      !sim.dragging &&
      Math.abs(sim.cur - sim.target) <= 0.0005 &&
      Math.abs(sim.vel) <= 0.0005
    ) {
      sim.cur = sim.target;
      sim.vel = 0;
      setStillDom(true);
      placeRing();
      return;
    }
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

      const moving = busy || sim.dragging;
      setStillDom(!moving);
      placeRing();

      if (moving && isVisibleRef.current && !document.hidden) {
        sim.rafId = window.requestAnimationFrame(tick);
      } else {
        sim.rafId = null;
        if (!moving) {
          setStillDom(true);
          placeRing();
        }
      }
    };

    sim.rafId = window.requestAnimationFrame(tick);
  }, [placeRing, setStillDom]);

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
        setIsZoomOpen(false);
        isZoomOpenRef.current = false;
        sectionRef.current?.classList.remove("rw--zoom");
      }
      setStillDom(false);
      placeRing();
      kickSpring();
    },
    [lookCount, kickSpring, setStillDom, placeRing]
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

  // Measure orbital stage, detect fine hover pointer, & run initial -1.15 -> 0 entrance on scroll-in
  useLayoutEffect(() => {
    const stageEl = stageRef.current;
    const sectionEl = sectionRef.current;
    if (!stageEl || !sectionEl) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    simRef.current.reduceMotion = motionQuery.matches;
    if (simRef.current.reduceMotion) {
      simRef.current.cur = 0;
      setStillDom(true);
      setIsRevealed(true);
    }

    const hoverQuery = window.matchMedia("(hover: hover) and (pointer: fine)");
    setSupportsCustomCursor(hoverQuery.matches);

    const measure = () => {
      const rect = stageEl.getBoundingClientRect();
      const mobile = window.matchMedia("(max-width: 749px)").matches;
      setIsMobile(mobile);
      const W = rect.width || 680;
      const H = rect.height || 480;
      const fs = 1.08;
      const modelH = Math.max(200, Math.round(Math.min((H - 52) / fs, (W * 0.72) / (0.72 * fs))));

      simRef.current.W = W;
      simRef.current.H = H;
      simRef.current.mobile = mobile;
      simRef.current.unit = Math.max(mobile ? 90 : 120, W * 0.3);

      stageEl.style.setProperty("--rw-model-h", `${modelH}px`);
      stageEl.style.setProperty("--rw-hx", `${(W * 0.5).toFixed(1)}px`);
      stageEl.style.setProperty("--rw-hy", "34px");
      sectionEl.style.setProperty("--rw-fs", String(fs));
      placeRing();
    };

    measure();

    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries[0]?.isIntersecting ?? false;
        isVisibleRef.current = visible;
        setIsVisible(visible);
        if (visible) {
          setIsRevealed(true);
          kickSpring();
        }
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
  }, [placeRing, kickSpring, setStillDom]);

  // Auto-advance looks when visible, not hovered/zoomed/picking (desktop only, like ZTTW)
  useEffect(() => {
    if (
      !isPlaying ||
      isHovered ||
      !isVisible ||
      isMobile ||
      pickingPieceId !== null ||
      isZoomOpen ||
      lookCount <= 1
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      if (document.hidden || simRef.current.dragging) return;
      stepLook(1);
    }, 4800);
    return () => window.clearInterval(timer);
  }, [isPlaying, isHovered, isVisible, isMobile, pickingPieceId, isZoomOpen, lookCount, stepLook]);

  // FLIP Zoom Lightbox animation (exact ZTTW flip())
  const openZoom = useCallback(() => {
    if (isZoomOpenRef.current) return;
    const srcFig = heroFigureRefs.current[activeIdxRef.current];
    const srcRect = srcFig?.getBoundingClientRect();

    setIsZoomOpen(true);
    isZoomOpenRef.current = true;
    sectionRef.current?.classList.add("rw--zoom");
    cursorRef.current?.classList.remove("is-on", "is-view");

    if (!simRef.current.reduceMotion && srcRect && srcRect.height > 0) {
      window.requestAnimationFrame(() => {
        const lbModel = lbModelRef.current;
        if (!lbModel) return;
        const dstRect = lbModel.getBoundingClientRect();
        if (!dstRect.height) return;
        const dx = srcRect.left - dstRect.left;
        const dy = srcRect.bottom - dstRect.bottom;
        const scale = srcRect.height / dstRect.height;

        lbModel.style.transformOrigin = "0 100%";
        lbModel.style.transition = "none";
        lbModel.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
        void lbModel.offsetWidth;
        lbModel.style.transition = "";
        lbModel.style.transform = "";
      });
    }
  }, []);

  const closeZoom = useCallback(() => {
    if (!isZoomOpenRef.current) return;
    setIsZoomOpen(false);
    isZoomOpenRef.current = false;
    sectionRef.current?.classList.remove("rw--zoom");
  }, []);

  // Escape closes zoom lightbox or mobile picker cleanly
  useEffect(() => {
    if (!isZoomOpen && !pickingPieceId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (isZoomOpen) closeZoom();
        else if (pickingPieceId) setPickingPieceId(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isZoomOpen, pickingPieceId, closeZoom]);

  // Trailing frosted glass custom cursor (DRAG / VIEW) + pointer drag + horizontal wheel
  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return;

    const updateCursorLoop = () => {
      const cs = cursorSimRef.current;
      const curEl = cursorRef.current;
      if (!curEl || !cs.on) {
        cs.rafId = null;
        return;
      }
      const k = simRef.current.reduceMotion ? 1 : 0.18;
      cs.x += (cs.tx - cs.x) * k;
      cs.y += (cs.ty - cs.y) * k;
      curEl.style.transform = `translate3d(${cs.x.toFixed(1)}px, ${cs.y.toFixed(1)}px, 0)`;

      if (Math.abs(cs.tx - cs.x) + Math.abs(cs.ty - cs.y) > 0.25) {
        cs.rafId = window.requestAnimationFrame(updateCursorLoop);
      } else {
        cs.rafId = null;
      }
    };

    const syncCursorTarget = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || !supportsCustomCursor) return;
      const curEl = cursorRef.current;
      if (!curEl) return;

      const rect = stageEl.getBoundingClientRect();
      const cs = cursorSimRef.current;
      cs.tx = e.clientX - rect.left;
      cs.ty = e.clientY - rect.top;

      if (!cs.on) {
        cs.x = cs.tx;
        cs.y = cs.ty;
        cs.on = true;
        curEl.classList.add("is-on");
      }

      const targetEl = e.target as HTMLElement;
      const isPinOrButton = Boolean(targetEl.closest("[data-rw-pin], [data-rw-hit]"));
      const isOverFrontLook = Boolean(
        !simRef.current.dragging && !isPinOrButton && targetEl.closest("[data-rw-zoom]")
      );

      curEl.classList.toggle("is-dragging", simRef.current.dragging);
      curEl.classList.toggle("is-link", !simRef.current.dragging && isPinOrButton);
      curEl.classList.toggle("is-view", isOverFrontLook);

      if (cs.rafId === null) {
        cs.rafId = window.requestAnimationFrame(updateCursorLoop);
      }
    };

    const onPointerLeave = () => {
      const cs = cursorSimRef.current;
      cs.on = false;
      if (cs.rafId !== null) {
        window.cancelAnimationFrame(cs.rafId);
        cs.rafId = null;
      }
      cursorRef.current?.classList.remove("is-on", "is-view", "is-link", "is-dragging");
    };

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
      setStillDom(false);
      placeRing();
      cursorRef.current?.classList.add("is-dragging");
      stageEl.setPointerCapture?.(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      syncCursorTarget(e);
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
      cursorRef.current?.classList.remove("is-dragging");
      stageEl.releasePointerCapture?.(e.pointerId);

      if (sim.dragMoved) {
        const snap = Math.round(sim.cur + clamp(sim.dragVel * 2.4, -0.8, 0.8));
        moveToTarget(snap);
      } else {
        kickSpring();
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      const now = performance.now();
      if (now < wheelCooldownRef.current) return;
      wheelAccRef.current += e.deltaX;
      if (Math.abs(wheelAccRef.current) > 45) {
        stepLook(wheelAccRef.current > 0 ? 1 : -1);
        wheelAccRef.current = 0;
        wheelCooldownRef.current = now + 520;
      }
    };

    stageEl.addEventListener("pointerdown", onPointerDown);
    stageEl.addEventListener("pointermove", onPointerMove);
    stageEl.addEventListener("pointerup", finishDrag);
    stageEl.addEventListener("pointercancel", finishDrag);
    stageEl.addEventListener("pointerleave", onPointerLeave);
    stageEl.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      if (cursorSimRef.current.rafId !== null) window.cancelAnimationFrame(cursorSimRef.current.rafId);
      stageEl.removeEventListener("pointerdown", onPointerDown);
      stageEl.removeEventListener("pointermove", onPointerMove);
      stageEl.removeEventListener("pointerup", finishDrag);
      stageEl.removeEventListener("pointercancel", finishDrag);
      stageEl.removeEventListener("pointerleave", onPointerLeave);
      stageEl.removeEventListener("wheel", onWheel);
    };
  }, [supportsCustomCursor, placeRing, moveToTarget, kickSpring, stepLook, setStillDom]);

  if (lookCount === 0) return null;
  const currentLook = looks[activeIdx] || looks[0];
  if (!currentLook || currentLook.pieces.length === 0) return null;

  const handleTogglePicker = (piece: Product, scrollIdx?: number) => {
    if (typeof scrollIdx === "number") {
      itemRefs.current[scrollIdx]?.scrollIntoView({
        behavior: simRef.current.reduceMotion ? "auto" : "smooth",
        block: "nearest",
        inline: "center",
      });
    }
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
        onAddToBag(
          p,
          selectedSizes[p.id] || p.sizes?.[0] || "M",
          selectedColors[p.id] || p.colors?.[0] || "Default"
        );
      }
    });
    onOpenCart();
  };

  const pickingMobilePiece = isMobile
    ? currentLook.pieces.find((p) => p.id === pickingPieceId) || null
    : null;

  return (
    <section
      ref={sectionRef}
      className="rw-section w-full border-b border-[#D8D5CD] dark:border-white/12 bg-[#F3F2EE] dark:bg-[#0B0B0C]"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className="w-full max-w-[1720px] mx-auto grid grid-cols-1 lg:grid-cols-12 relative">
        {/* Left: ZTTW Orbital Blur-Slide Stage & Lightbox Zoom */}
        <div className="lg:col-span-7 px-4 sm:px-6 lg:px-10 pt-10 sm:pt-14 pb-6 lg:border-r border-[#D8D5CD] dark:border-white/12 flex flex-col justify-between overflow-hidden relative">
          <div
            className={`rw-head relative z-10 flex items-start justify-between gap-4 transition-[opacity,transform] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              isRevealed ? "opacity-100 translate-y-0" : "opacity-0 translate-y-5"
            }`}
          >
            <div className="space-y-1.5">
              <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#62605B] dark:text-white/55">
                THE LOOKS
              </p>
              <h2 className="font-display text-3xl sm:text-5xl font-bold uppercase tracking-[-0.035em]">
                TRY THE LOOK
              </h2>
              <p className="text-xs sm:text-sm text-[#62605B] dark:text-white/65 max-w-sm">
                Styled head to toe. Open a look and hover or tap a dot to see the piece.
              </p>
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
              if (e.key === "ArrowRight") {
                e.preventDefault();
                stepLook(1);
              } else if (e.key === "ArrowLeft") {
                e.preventDefault();
                stepLook(-1);
              }
            }}
            className={`relative w-full h-[380px] sm:h-[470px] lg:h-[540px] mt-2 overflow-hidden select-none touch-pan-y outline-none transition-opacity duration-700 ${
              supportsCustomCursor && !isZoomOpen ? "rw-stage--cursor" : "cursor-grab active:cursor-grabbing"
            } ${isRevealed ? "opacity-100" : "opacity-0 pointer-events-none"}`}
          >
            <div className="rw-floor" aria-hidden="true" />

            {/* Orbiting Ring Actors (hidden on center when still so rw-hero takes over cleanly) */}
            <div className="rw-actors">
              {Array.from({ length: ringSlotsCount }).map((_, slotIdx) => {
                const lookMod = slotIdx % lookCount;
                const lk = looks[lookMod];
                return (
                  <div
                    key={`${lk.id}-slot-${slotIdx}`}
                    ref={(el) => {
                      slotRefs.current[slotIdx] = el;
                    }}
                    className="rw-model"
                  >
                    <span className="rw-shadow" aria-hidden="true" />
                    <div className="rw-figure">
                      <div className="w-full h-full rounded-[6px] overflow-hidden bg-[#EFEBE3] dark:bg-[#1A1A1D]">
                        <GalleryImage
                          src={lk.image}
                          alt={lk.title}
                          className="w-full h-full object-cover object-top pointer-events-none select-none"
                        />
                      </div>
                      <button
                        type="button"
                        data-rw-hit
                        aria-label={`Select ${lk.title}`}
                        onClick={() => {
                          if (simRef.current.dragMoved) return;
                          const delta = slotIdx - Math.round(simRef.current.target);
                          const shortest =
                            Math.abs(delta) <= ringSlotsCount / 2
                              ? delta
                              : delta > 0
                              ? delta - ringSlotsCount
                              : delta + ringSlotsCount;
                          if (shortest !== 0) {
                            moveToTarget(Math.round(simRef.current.target) + shortest);
                          }
                        }}
                        className="absolute inset-0 z-[1] bg-transparent border-0 cursor-pointer"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Crisp Non-Scaled Center Hero Layer (Active when ring is still) */}
            <div className="rw-heroes">
              {looks.map((lk, idx) => {
                const isOn = idx === activeIdx;
                return (
                  <div
                    key={`hero-${lk.id}`}
                    className={`rw-hero ${isOn ? "is-on" : ""}`}
                    aria-hidden={!isOn}
                  >
                    <div className="rw-morph">
                      <span className="rw-shadow" aria-hidden="true" />
                      <div
                        ref={(el) => {
                          heroFigureRefs.current[idx] = el;
                        }}
                        className="rw-figure"
                      >
                        <div className="w-full h-full rounded-[6px] overflow-hidden bg-[#EFEBE3] dark:bg-[#1A1A1D]">
                          <GalleryImage
                            src={lk.image}
                            alt={lk.title}
                            className="w-full h-full object-cover object-top pointer-events-none select-none"
                          />
                        </div>
                        <button
                          type="button"
                          data-rw-zoom
                          tabIndex={isOn ? 0 : -1}
                          onClick={() => {
                            if (simRef.current.dragMoved) return;
                            openZoom();
                          }}
                          aria-label={`View look: ${lk.title}`}
                          className="absolute inset-0 z-[1] bg-transparent border-0 cursor-zoom-in"
                        />
                        <div className="rw-pins">
                          {lk.pieces.map((piece, pIdx) => {
                            const pos = lk.hotspots[pIdx] || { top: "50%", left: "50%" };
                            const leftNum = parseFloat(pos.left);
                            const isRightSide = Number.isFinite(leftNum) && leftNum > 54;
                            const isActiveHot = isOn && hotIdx === pIdx;
                            return (
                              <button
                                key={piece.id}
                                type="button"
                                data-rw-pin={pIdx + 1}
                                data-tip={piece.name}
                                tabIndex={isOn ? 0 : -1}
                                onMouseEnter={() => isOn && setHotIdx(pIdx)}
                                onMouseLeave={() => setHotIdx(null)}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setHotIdx(pIdx);
                                  handleTogglePicker(piece, pIdx);
                                }}
                                style={{ top: pos.top, left: pos.left }}
                                aria-label={`Inspect ${piece.name}`}
                                className={`rw-pin ${isRightSide ? "rw-pin--left" : ""} ${
                                  isActiveHot ? "is-hot" : ""
                                }`}
                              >
                                <span className="rw-pin-dot">{pIdx + 1}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Exact ZTTW Trailing Glass Pill Cursor ("DRAG" / "VIEW") */}
            {supportsCustomCursor && (
              <div ref={cursorRef} className="rw-cursor" aria-hidden="true">
                <div className="rw-cursor-in">
                  <span className="rw-cursor-label rw-cursor-drag">DRAG</span>
                  <span className="rw-cursor-label rw-cursor-view">VIEW</span>
                </div>
              </div>
            )}
          </div>

          {/* Exact ZTTW Bottom Controls Bar: < | Expanding Ticks | > | Play/Pause */}
          <div
            className={`relative z-10 pt-3 flex items-center gap-2 sm:gap-3 transition-opacity duration-500 ${
              isZoomOpen ? "opacity-0 pointer-events-none" : "opacity-100"
            }`}
          >
            <button
              type="button"
              onClick={() => stepLook(-1)}
              aria-label="Previous look"
              className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-[#0B0B0C]/10 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 flex-1 min-w-0">
              {looks.map((lk, idx) => {
                const active = idx === activeIdx;
                const past = idx < activeIdx;
                return (
                  <button
                    key={lk.id}
                    type="button"
                    onClick={() => goToLook(idx)}
                    aria-label={`Select ${lk.title}`}
                    aria-current={active ? "true" : "false"}
                    className={`py-2 flex flex-col gap-1.5 text-left transition-[flex-basis] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer ${
                      active ? "flex-[1.8] min-w-[90px] sm:min-w-[140px]" : "flex-1 min-w-[24px]"
                    }`}
                  >
                    <span className="block w-full h-[2px] rounded-full bg-[#0B0B0C]/20 dark:bg-white/22 overflow-hidden">
                      <span
                        key={active && isPlaying && pickingPieceId === null ? `run-${activeIdx}` : "idle"}
                        className={`block h-full bg-[#0B0B0C] dark:bg-[#F3F2EE] rw-tick-fill ${
                          active && isPlaying && !isHovered && isVisible && !isMobile && pickingPieceId === null
                            ? "is-run"
                            : active
                            ? "!scale-x-100"
                            : past
                            ? "!scale-x-100 opacity-40"
                            : ""
                        }`}
                      />
                    </span>
                    <span className="hidden sm:block font-mono text-[10px] uppercase tracking-[0.06em] text-[#62605B] dark:text-white/60 truncate">
                      0{idx + 1}
                      {active ? ` · ${lk.title}` : ""}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => stepLook(1)}
              aria-label="Next look"
              className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-[#0B0B0C]/10 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              aria-label={isPlaying ? "Pause look carousel" : "Play look carousel"}
              className="hidden sm:flex w-10 h-10 rounded-full items-center justify-center text-[#0B0B0C]/75 dark:text-white/75 hover:bg-[#0B0B0C]/10 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            </button>
          </div>

          {/* Exact ZTTW Look Lightbox Zoom Overlay with FLIP Transition */}
          <div
            ref={lbStageRef}
            onClick={closeZoom}
            aria-hidden={!isZoomOpen}
            className="rw-lb p-5 sm:p-8 flex flex-col justify-between"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative z-10 flex items-start justify-between gap-4"
            >
              <div>
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#62605B] dark:text-white/60 block">
                  LOOK 0{activeIdx + 1}
                </span>
                <h3 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-[-0.03em]">
                  {currentLook.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeZoom}
                aria-label="Close look view"
                className="w-10 h-10 rounded-full cc-glass-drawer flex items-center justify-center text-[#F3F2EE] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rw-lb-stage">
              <div
                ref={lbModelRef}
                onClick={(e) => e.stopPropagation()}
                className="rw-lb-model h-[72%] max-h-[460px] aspect-[3/4]"
              >
                <span className="rw-shadow" aria-hidden="true" />
                <div className="relative w-full h-full rounded-[8px] overflow-hidden bg-[#EFEBE3] dark:bg-[#1A1A1D]">
                  <GalleryImage
                    src={currentLook.image}
                    alt={currentLook.title}
                    className="w-full h-full object-cover object-top"
                  />
                  <div className="rw-pins">
                    {currentLook.pieces.map((piece, pIdx) => {
                      const pos = currentLook.hotspots[pIdx] || { top: "50%", left: "50%" };
                      const leftNum = parseFloat(pos.left);
                      const isRightSide = Number.isFinite(leftNum) && leftNum > 54;
                      return (
                        <button
                          key={`lb-pin-${piece.id}`}
                          type="button"
                          data-rw-pin={pIdx + 1}
                          data-tip={piece.name}
                          onMouseEnter={() => setHotIdx(pIdx)}
                          onMouseLeave={() => setHotIdx(null)}
                          onClick={() => {
                            setHotIdx(pIdx);
                            handleTogglePicker(piece, pIdx);
                          }}
                          style={{ top: pos.top, left: pos.left, "--pi": pIdx + 1 } as React.CSSProperties}
                          aria-label={`Inspect ${piece.name}`}
                          className={`rw-pin ${isRightSide ? "rw-pin--left" : ""} ${
                            hotIdx === pIdx ? "is-hot" : ""
                          }`}
                        >
                          <span className="rw-pin-dot">{pIdx + 1}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <p className="relative z-10 mx-auto px-4 py-1.5 rounded-full bg-[#0B0B0C]/85 text-[#F3F2EE] font-mono text-[10px] uppercase tracking-[0.12em]">
              Tap a pin to choose your size & color
            </p>
          </div>
        </div>

        {/* Right: "IN THIS LOOK" Garment Stack (Horizontal Snap Carousel on Mobile, Vertical on Desktop) */}
        <div
          className={`lg:col-span-5 -mt-5 lg:mt-0 rounded-t-[20px] lg:rounded-none relative z-20 px-4 sm:px-6 lg:px-10 py-6 sm:py-10 lg:py-14 flex flex-col justify-between bg-[#F3F2EE] dark:bg-[#0B0B0C] transition-opacity duration-700 ${
            isRevealed ? "opacity-100" : "opacity-0"
          }`}
        >
          <div>
            {/* Mobile Compact Header */}
            <div className="flex lg:hidden items-baseline justify-between pb-3">
              <span className="font-mono text-[11px] font-bold uppercase tracking-[0.06em] truncate">
                0{activeIdx + 1} · {currentLook.title}
              </span>
              <span className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[#62605B] dark:text-white/60 shrink-0">
                {currentLook.pieces.length} PIECES
              </span>
            </div>

            {/* Desktop Header */}
            <div className="hidden lg:flex items-baseline justify-between pb-4 border-b border-[#D8D5CD] dark:border-white/14">
              <h3 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-[-0.03em]">
                IN THIS LOOK
              </h3>
              <span
                key={`count-${activeIdx}`}
                className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#62605B] dark:text-white/60 rw-picker-enter"
              >
                {currentLook.pieces.length} PIECES
              </span>
            </div>

            <div
              key={`panel-${activeIdx}`}
              className="flex lg:block overflow-x-auto lg:overflow-visible snap-x lg:snap-none snap-mandatory gap-3 lg:gap-0 pb-2 lg:pb-0 lg:divide-y divide-[#D8D5CD] dark:divide-white/14 no-scrollbar"
            >
              {currentLook.pieces.map((piece, idx) => {
                const isPicking = !isMobile && pickingPieceId === piece.id;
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
                const thumbImage = getColorImage(piece, selectedColors[piece.id]);

                return (
                  <div
                    key={piece.id}
                    ref={(el) => {
                      itemRefs.current[idx] = el;
                    }}
                    style={{ animationDelay: `${idx * 85 + 80}ms` }}
                    onMouseEnter={() => setHotIdx(idx)}
                    onMouseLeave={() => setHotIdx(null)}
                    className={`rw-item-accent rw-item-in flex-none w-[calc(100%-44px)] lg:w-auto snap-start pr-3 lg:pr-0 border-r lg:border-r-0 last:border-r-0 border-[#D8D5CD] dark:border-white/14 py-2 lg:py-5 ${
                      isHot ? "is-hot" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 sm:gap-4">
                      <button
                        type="button"
                        onClick={() => onOpenProduct(piece)}
                        className="flex items-center gap-3.5 sm:gap-4 text-left group min-w-0 cursor-pointer"
                      >
                        <div className="relative w-16 h-20 sm:w-20 sm:h-24 bg-[#EFEBE3] dark:bg-[#1A1A1D] rounded-[4px] overflow-hidden shrink-0">
                          <GalleryImage
                            src={thumbImage}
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
                          {piece.colors && piece.colors.length > 0 && (
                            <div className="flex items-center gap-1.5 mt-1.5">
                              {piece.colors.slice(0, 4).map((c) => (
                                <span
                                  key={c}
                                  title={c}
                                  className={`w-3 h-3 rounded-full border border-black/20 ${
                                    chosenColor === c ? "ring-1 ring-offset-1 ring-[#0B0B0C] dark:ring-[#F3F2EE]" : ""
                                  }`}
                                  style={{ backgroundColor: getSwatchHex(c) }}
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      </button>

                      {/* ZTTW + Button (rotates 45deg -> X with spring when opened; turns Check when added) */}
                      <button
                        type="button"
                        disabled={isSoldOut}
                        onClick={() => handleTogglePicker(piece)}
                        aria-expanded={pickingPieceId === piece.id}
                        aria-label={
                          pickingPieceId === piece.id
                            ? `Close options for ${piece.name}`
                            : `Choose options for ${piece.name}`
                        }
                        className={`rw-add-btn shrink-0 ${pickingPieceId === piece.id ? "is-picking" : ""} ${
                          isAdded && pickingPieceId !== piece.id ? "is-added" : ""
                        } ${isSoldOut ? "opacity-45 cursor-not-allowed" : ""}`}
                      >
                        {isAdded && pickingPieceId !== piece.id ? (
                          <Check className="w-4 h-4 stroke-[2.2]" />
                        ) : (
                          <Plus className="rw-add-plus w-4 h-4 stroke-[1.9]" />
                        )}
                      </button>
                    </div>

                    {/* Desktop Inline ZTTW Size / Color Quick Picker */}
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

                        {piece.colors && piece.colors.length > 0 && (
                          <div className="space-y-1.5">
                            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#62605B] dark:text-white/60 block">
                              COLOR : <strong className="text-[#0B0B0C] dark:text-[#F3F2EE]">{chosenColor.toUpperCase()}</strong>
                            </span>
                            <div className="flex flex-wrap items-center gap-2">
                              {piece.colors.map((color) => {
                                const active = chosenColor === color;
                                return (
                                  <button
                                    key={color}
                                    type="button"
                                    onClick={() => setSelectedColors((c) => ({ ...c, [piece.id]: color }))}
                                    title={color}
                                    aria-label={`Select color ${color}`}
                                    className={`w-7 h-7 rounded-full p-0.5 cursor-pointer transition-transform hover:scale-110 ${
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

          <div className="pt-4 lg:pt-6 lg:border-t border-[#D8D5CD] dark:border-white/14 space-y-3 sm:space-y-4">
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

      {/* Exact ZTTW Mobile Bottom Sheet for Picking Options */}
      {pickingMobilePiece && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center lg:hidden">
          <div
            onClick={() => setPickingPieceId(null)}
            className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
          />
          <div className="relative w-full max-h-[82dvh] overflow-y-auto rounded-t-[20px] bg-[#0B0B0C] text-[#F3F2EE] p-5 pb-7 space-y-4 animate-in slide-in-from-bottom duration-250">
            <div className="grid grid-cols-[52px_1fr_40px] items-center gap-3 pb-3 border-b border-white/15">
              <div className="aspect-[4/5] rounded-[6px] overflow-hidden bg-[#1A1A1D]">
                <GalleryImage
                  src={getColorImage(pickingMobilePiece, selectedColors[pickingMobilePiece.id])}
                  fallbackSrc={LOCAL_PRODUCT_IMAGES[pickingMobilePiece.id]}
                  alt={pickingMobilePiece.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <h4 className="font-display text-sm font-bold uppercase truncate">
                  {pickingMobilePiece.name}
                </h4>
                <p className="font-mono text-xs text-white/75 mt-0.5">
                  {formatNaira(pickingMobilePiece.price)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickingPieceId(null)}
                aria-label="Close options"
                className="w-10 h-10 rounded-full flex items-center justify-center text-white/80 hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-white/60 block">
                SIZE : <strong className="text-white">{selectedSizes[pickingMobilePiece.id] || pickingMobilePiece.sizes?.[0] || "M"}</strong>
              </span>
              <div className="flex flex-wrap gap-1.5">
                {Array.from(
                  new Set([
                    ...STANDARD_SIZES,
                    ...(pickingMobilePiece.sizes?.length ? pickingMobilePiece.sizes : ["S", "M", "L", "XL"]),
                  ])
                )
                  .filter((sz) =>
                    sz === "XS" ? pickingMobilePiece.sizes?.includes("XS") : true
                  )
                  .map((sz) => {
                    const available =
                      (pickingMobilePiece.sizes?.length
                        ? pickingMobilePiece.sizes
                        : ["S", "M", "L", "XL"]
                      ).includes(sz) && pickingMobilePiece.stock !== 0;
                    const chosen =
                      (selectedSizes[pickingMobilePiece.id] || pickingMobilePiece.sizes?.[0] || "M") === sz &&
                      available;
                    return (
                      <button
                        key={sz}
                        type="button"
                        disabled={!available}
                        onClick={() =>
                          available &&
                          setSelectedSizes((s) => ({ ...s, [pickingMobilePiece.id]: sz }))
                        }
                        className={`min-w-[46px] h-11 px-3 rounded-[6px] font-mono text-xs uppercase ${
                          chosen
                            ? "bg-white text-[#0B0B0C] font-bold"
                            : available
                            ? "border border-white/40 text-white"
                            : "border border-dashed border-white/20 text-white/30 cc-size-soldout"
                        }`}
                      >
                        {sz}
                      </button>
                    );
                  })}
              </div>
            </div>

            {pickingMobilePiece.colors && pickingMobilePiece.colors.length > 0 && (
              <div className="space-y-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-white/60 block">
                  COLOR :{" "}
                  <strong className="text-white">
                    {(
                      selectedColors[pickingMobilePiece.id] ||
                      pickingMobilePiece.colors[0] ||
                      "Default"
                    ).toUpperCase()}
                  </strong>
                </span>
                <div className="flex flex-wrap items-center gap-2.5">
                  {pickingMobilePiece.colors.map((color) => {
                    const active =
                      (selectedColors[pickingMobilePiece.id] || pickingMobilePiece.colors?.[0]) === color;
                    return (
                      <button
                        key={color}
                        type="button"
                        onClick={() =>
                          setSelectedColors((c) => ({ ...c, [pickingMobilePiece.id]: color }))
                        }
                        aria-label={`Select color ${color}`}
                        className={`w-8 h-8 rounded-full p-0.5 ${
                          active ? "ring-2 ring-white" : "ring-1 ring-white/30"
                        }`}
                      >
                        <span
                          className="block w-full h-full rounded-full border border-white/20"
                          style={{ backgroundColor: getSwatchHex(color) }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => handleConfirmPieceAdd(pickingMobilePiece)}
              className="w-full h-12 rounded-full bg-white text-[#0B0B0C] font-mono text-xs font-bold uppercase tracking-[0.08em] flex items-center justify-center gap-2"
            >
              <span>
                ADD {selectedSizes[pickingMobilePiece.id] || pickingMobilePiece.sizes?.[0] || "M"} TO CART ·{" "}
                {formatNaira(pickingMobilePiece.price)}
              </span>
              <ShoppingBag className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
