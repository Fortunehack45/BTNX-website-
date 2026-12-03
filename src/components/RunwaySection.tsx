import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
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
import { CartItem, Product } from "../types";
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
  cart?: CartItem[];
  onOpenProduct: (product: Product) => void;
  onAddToBag: (product: Product, size?: string, color?: string) => void;
  onOpenCart: () => void;
}

const TAU = Math.PI * 2;
const STIFFNESS = 95;
const DAMPING = 2 * Math.sqrt(STIFFNESS);
const AUTOPLAY_MS = 5000;
const MODEL_AR = 0.8;
const FRONT_SCALE = 1.08;
const STANDARD_SIZES = ["XS", "S", "M", "L", "XL", "2XL"];

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

interface DragSample {
  x: number;
  t: number;
}

export default function RunwaySection({
  looks,
  cart = [],
  onOpenProduct,
  onAddToBag,
  onOpenCart,
}: RunwaySectionProps) {
  const lookCount = looks.length;
  const ringSlotsCount = lookCount > 0 ? lookCount * Math.max(2, Math.ceil(8 / lookCount)) : 0;

  const [activeIdx, setActiveIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isPanelHovered, setIsPanelHovered] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [isRevealed, setIsRevealed] = useState(false);
  const [isZoomOpen, setIsZoomOpen] = useState(false);
  const [hotIdx, setHotIdx] = useState<number | null>(null);
  const [supportsCustomCursor, setSupportsCustomCursor] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  // Desktop supports multiple open inline pickers simultaneously (exact zttw.store); mobile uses 1 bottom sheet
  const [openPickerIds, setOpenPickerIds] = useState<string[]>([]);
  const [selectedSizes, setSelectedSizes] = useState<Record<string, string>>({});
  const [selectedColors, setSelectedColors] = useState<Record<string, string>>({});
  // Tracks which pieces the user has explicitly confirmed/touched options for
  const [touchedIds, setTouchedIds] = useState<Record<string, boolean>>({});
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({});
  const [bundleMsg, setBundleMsg] = useState<string | null>(null);

  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const slotRefs = useRef<(HTMLDivElement | null)[]>([]);
  const hitRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const heroFigureRefs = useRef<(HTMLDivElement | null)[]>([]);
  const lbModelRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Mutable orbital ring spring & drag state (zero React re-renders during drag/animation)
  const simRef = useRef({
    cur: -1.15,
    target: 0,
    vel: 0,
    lastTime: 0,
    rafId: null as number | null,
    pointerDown: false,
    dragging: false,
    dragStartX: 0,
    dragStartY: 0,
    dragBaseTarget: 0,
    samples: [] as DragSample[],
    suppressClickUntil: 0,
    W: 760,
    H: 480,
    unit: 228,
    mobile: false,
    reduceMotion: false,
    still: false,
    engaged: false,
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

  const engageUser = useCallback(() => {
    if (!simRef.current.engaged) {
      simRef.current.engaged = true;
      setIsPlaying(false);
    }
  }, []);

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

    const { W, H, mobile, cur, still, reduceMotion } = sim;
    const cx = W * 0.5;
    const R = W * (mobile ? 0.72 : 0.62);
    const P = W * (mobile ? 1.9 : 1.65);
    const floorY = H - 34;
    const horizonY = H * 0.36;
    const stepRad = TAU / N;
    const fs = FRONT_SCALE;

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
      // Offscreen culling
      const half = (el.offsetWidth || 260) * scale * 0.5;
      if (x + half < -4 || x - half > W + 4) {
        opacity = 0;
      }
      // Hide center actor when still so crisp un-transformed .rw-hero.is-on takes over
      if (still && sl < 0.02) {
        opacity = 0;
      }

      const zIndex = Math.round(persp * 1000);
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${(-bottomOffset).toFixed(1)}px, 0) translateX(-50%) scale(${scale.toFixed(4)})`;
      el.style.opacity = opacity.toFixed(3);
      el.style.zIndex = String(zIndex);
      el.style.visibility = opacity < 0.01 ? "hidden" : "visible";
      el.style.pointerEvents = opacity < 0.5 ? "none" : "auto";

      // Exact zttw.store progressive depth blur on desktop
      if (!reduceMotion && !mobile && opacity >= 0.05 && sl > 0.08) {
        const blurPx = sl <= 1 ? 1.8 * sl : Math.min(1.8 + (sl - 1) * 2, 6.5);
        el.style.filter = `blur(${blurPx.toFixed(2)}px)`;
      } else {
        el.style.filter = "";
      }

      // Only immediate flanking neighbors (|rank| === 1) are clickable/tabbable
      const hitBtn = hitRefs.current[a];
      if (hitBtn) {
        const rank = Math.round(phi / stepRad);
        const isImmediateFlank = Math.abs(rank) === 1 && opacity >= 0.5;
        hitBtn.tabIndex = isImmediateFlank ? 0 : -1;
        hitBtn.style.pointerEvents = isImmediateFlank ? "auto" : "none";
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
    (nextTarget: number, isManual = false) => {
      if (lookCount === 0) return;
      if (isManual) engageUser();
      const sim = simRef.current;
      sim.target = nextTarget;
      const rounded = Math.round(nextTarget);
      const modIdx = ((rounded % lookCount) + lookCount) % lookCount;
      if (modIdx !== activeIdxRef.current) {
        activeIdxRef.current = modIdx;
        setActiveIdx(modIdx);
        setHotIdx(null);
        setOpenPickerIds([]);
        setBundleMsg(null);
        setIsZoomOpen(false);
        isZoomOpenRef.current = false;
        sectionRef.current?.classList.remove("rw--zoom");
      }
      setStillDom(false);
      placeRing();
      kickSpring();
    },
    [lookCount, engageUser, kickSpring, setStillDom, placeRing]
  );

  const stepLook = useCallback(
    (delta: number, isManual = false) => {
      moveToTarget(Math.round(simRef.current.target) + delta, isManual);
    },
    [moveToTarget]
  );

  const goToLook = useCallback(
    (targetModIdx: number, isManual = true) => {
      if (lookCount === 0) return;
      if (isManual) engageUser();
      let diff = ((targetModIdx - activeIdxRef.current) % lookCount + lookCount) % lookCount;
      if (diff > lookCount / 2) diff -= lookCount;
      if (diff === 0) return;
      moveToTarget(Math.round(simRef.current.target) + diff, isManual);
    },
    [lookCount, engageUser, moveToTarget]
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
      const mobile = window.matchMedia("(max-width: 749px)").matches;
      setIsMobile(mobile);
      if (!mobile) {
        const vh = clamp(window.innerHeight || 760, 620, 960);
        sectionEl.style.setProperty("--rw-frame-h", `${vh}px`);
      } else {
        sectionEl.style.removeProperty("--rw-frame-h");
      }

      const rect = stageEl.getBoundingClientRect();
      const W = rect.width || (mobile ? 390 : 760);
      const H = rect.height || (mobile ? 320 : 460);
      const fs = FRONT_SCALE;
      const modelH = Math.max(
        200,
        Math.round(Math.min((H - 52) / fs, (W * 0.72) / (MODEL_AR * fs)))
      );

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

  const shouldAutoplay =
    isPlaying &&
    !isPanelHovered &&
    isVisible &&
    !isMobile &&
    openPickerIds.length === 0 &&
    !isZoomOpen &&
    lookCount > 1;

  // Auto-advance looks (exact 5000ms cadence, desktop only, pauses on hover/zoom/picker/manual engagement)
  useEffect(() => {
    if (!shouldAutoplay) return;
    const timer = window.setInterval(() => {
      if (document.hidden || simRef.current.dragging) return;
      stepLook(1, false);
    }, AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [shouldAutoplay, stepLook]);

  // Forward FLIP Zoom Lightbox animation (exact zttw.store flip())
  const openZoom = useCallback(() => {
    if (isZoomOpenRef.current) return;
    engageUser();
    const srcFig = heroFigureRefs.current[activeIdxRef.current];
    const srcRect = srcFig?.getBoundingClientRect();

    setIsZoomOpen(true);
    isZoomOpenRef.current = true;
    sectionRef.current?.classList.add("rw--zoom");
    cursorRef.current?.classList.remove("is-on", "is-view", "is-link", "is-dragging");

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
  }, [engageUser]);

  // Reverse FLIP Close Zoom animation (exact zttw.store reverse morph back to stage hero)
  const closeZoom = useCallback(() => {
    if (!isZoomOpenRef.current) return;
    const lbModel = lbModelRef.current;
    const srcFig = heroFigureRefs.current[activeIdxRef.current];

    if (!simRef.current.reduceMotion && lbModel && srcFig) {
      const dstRect = srcFig.getBoundingClientRect();
      const curRect = lbModel.getBoundingClientRect();
      if (dstRect.height > 0 && curRect.height > 0) {
        const dx = dstRect.left - curRect.left;
        const dy = dstRect.bottom - curRect.bottom;
        const scale = dstRect.height / curRect.height;
        lbModel.style.transformOrigin = "0 100%";
        lbModel.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
        window.setTimeout(() => {
          if (lbModelRef.current && !isZoomOpenRef.current) {
            lbModelRef.current.style.transform = "";
          }
        }, 950);
      }
    }

    setIsZoomOpen(false);
    isZoomOpenRef.current = false;
    setHotIdx(null);
    sectionRef.current?.classList.remove("rw--zoom");
  }, []);

  // Escape closes zoom lightbox or mobile picker cleanly
  useEffect(() => {
    if (!isZoomOpen && openPickerIds.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (isZoomOpen) closeZoom();
        else if (openPickerIds.length > 0) setOpenPickerIds([]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isZoomOpen, openPickerIds.length, closeZoom]);

  // Trailing frosted glass custom cursor (DRAG / VIEW) + 6-sample momentum pointer drag + horizontal wheel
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
      if (e.pointerType !== "mouse" || !supportsCustomCursor || isZoomOpenRef.current) return;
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
      const isFlankOrPin = Boolean(targetEl.closest("[data-rw-pin], [data-rw-hit]"));
      const isOverFrontLook = Boolean(
        !simRef.current.dragging && !isFlankOrPin && targetEl.closest("[data-rw-zoom]")
      );

      curEl.classList.toggle("is-dragging", simRef.current.dragging);
      curEl.classList.toggle("is-link", !simRef.current.dragging && isFlankOrPin);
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
      if (isZoomOpenRef.current) return;

      const sim = simRef.current;
      sim.pointerDown = true;
      sim.dragging = false;
      sim.dragStartX = e.clientX;
      sim.dragStartY = e.clientY;
      sim.dragBaseTarget = sim.cur;
      sim.samples = [{ x: e.clientX, t: performance.now() }];
    };

    const onPointerMove = (e: PointerEvent) => {
      syncCursorTarget(e);
      const sim = simRef.current;
      if (!sim.pointerDown) return;

      const totalDx = e.clientX - sim.dragStartX;
      const totalDy = e.clientY - sim.dragStartY;

      if (!sim.dragging) {
        // Exact zttw.store horizontal drag activation guard (never hijacks vertical touch scrolling)
        if (Math.abs(totalDx) > 8 && Math.abs(totalDx) > Math.abs(totalDy) * 1.2) {
          sim.dragging = true;
          engageUser();
          setStillDom(false);
          sectionRef.current?.classList.add("is-dragging");
          cursorRef.current?.classList.add("is-dragging");
          try {
            stageEl.setPointerCapture(e.pointerId);
          } catch {}
        } else {
          return;
        }
      }

      const now = performance.now();
      sim.samples.push({ x: e.clientX, t: now });
      if (sim.samples.length > 6) sim.samples.shift();

      sim.cur = sim.dragBaseTarget - totalDx / sim.unit;
      sim.target = sim.cur;
      placeRing();
    };

    const finishDrag = (e: PointerEvent) => {
      const sim = simRef.current;
      if (!sim.pointerDown) return;
      sim.pointerDown = false;

      if (!sim.dragging) return;
      sim.dragging = false;
      sim.suppressClickUntil = performance.now() + 60;
      sectionRef.current?.classList.remove("is-dragging");
      cursorRef.current?.classList.remove("is-dragging");
      try {
        stageEl.releasePointerCapture(e.pointerId);
      } catch {}

      const totalDx = e.clientX - sim.dragStartX;
      const first = sim.samples[0];
      const last = sim.samples[sim.samples.length - 1];
      const dt = last && first ? Math.max(1, last.t - first.t) : 1;
      // Release velocity in px/ms
      const vx = last && first ? (last.x - first.x) / dt : 0;

      const baseRounded = Math.round(sim.dragBaseTarget);
      let nextTarget: number;

      if (sim.mobile) {
        if (Math.abs(totalDx) > 30 || Math.abs(vx) > 0.3) {
          const dir = totalDx !== 0 ? (totalDx < 0 ? 1 : -1) : vx < 0 ? 1 : -1;
          nextTarget = baseRounded + dir;
        } else {
          nextTarget = baseRounded;
        }
      } else {
        const projected = Math.round(sim.cur - (vx * 160) / sim.unit);
        nextTarget = clamp(projected, baseRounded - 2, baseRounded + 2);
      }

      moveToTarget(nextTarget, true);
    };

    const onWheel = (e: WheelEvent) => {
      if (isZoomOpenRef.current) return;
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      const now = performance.now();
      if (now < wheelCooldownRef.current) return;
      wheelAccRef.current += e.deltaX;
      if (Math.abs(wheelAccRef.current) > 45) {
        stepLook(wheelAccRef.current > 0 ? 1 : -1, true);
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
  }, [supportsCustomCursor, placeRing, moveToTarget, stepLook, setStillDom, engageUser]);

  if (lookCount === 0) return null;
  const currentLook = looks[activeIdx] || looks[0];
  if (!currentLook || currentLook.pieces.length === 0) return null;

  const isPieceInCartOrAdded = (pieceId: string) =>
    Boolean(addedIds[pieceId]) || cart.some((c) => c.product.id === pieceId);

  const pieceNeedsOptionChoice = (piece: Product) => {
    const hasMultipleSizes = (piece.sizes?.length ?? 0) > 1;
    const hasMultipleColors = (piece.colors?.length ?? 0) > 1;
    return hasMultipleSizes || hasMultipleColors;
  };

  const handleTogglePicker = (piece: Product, scrollIdx?: number) => {
    engageUser();
    setBundleMsg(null);
    if (typeof scrollIdx === "number") {
      itemRefs.current[scrollIdx]?.scrollIntoView({
        behavior: simRef.current.reduceMotion ? "auto" : "smooth",
        block: "nearest",
        inline: "center",
      });
    }

    setOpenPickerIds((prev) => {
      const exists = prev.includes(piece.id);
      if (exists) {
        return prev.filter((id) => id !== piece.id);
      }
      if (!selectedSizes[piece.id]) {
        setSelectedSizes((s) => ({ ...s, [piece.id]: piece.sizes?.[0] || "M" }));
      }
      if (!selectedColors[piece.id]) {
        setSelectedColors((c) => ({ ...c, [piece.id]: piece.colors?.[0] || "Default" }));
      }
      return isMobile ? [piece.id] : [...prev, piece.id];
    });
  };

  const handleSelectSize = (pieceId: string, size: string) => {
    engageUser();
    setSelectedSizes((s) => ({ ...s, [pieceId]: size }));
    setTouchedIds((t) => ({ ...t, [pieceId]: true }));
    setBundleMsg(null);
  };

  const handleSelectColor = (pieceId: string, color: string) => {
    engageUser();
    setSelectedColors((c) => ({ ...c, [pieceId]: color }));
    setTouchedIds((t) => ({ ...t, [pieceId]: true }));
    setBundleMsg(null);
  };

  const handleConfirmPieceAdd = (piece: Product) => {
    if (piece.stock === 0) return;
    engageUser();
    const sz = selectedSizes[piece.id] || piece.sizes?.[0] || "M";
    const cl = selectedColors[piece.id] || piece.colors?.[0] || "Default";
    onAddToBag(piece, sz, cl);
    setTouchedIds((t) => ({ ...t, [piece.id]: true }));
    setAddedIds((prev) => ({ ...prev, [piece.id]: true }));
    setOpenPickerIds((prev) => prev.filter((id) => id !== piece.id));
    setBundleMsg(null);
    onOpenCart();
  };

  const availablePieces = currentLook.pieces.filter((p) => p && p.stock !== 0);
  const isFullLookComplete =
    availablePieces.length > 0 && availablePieces.every((p) => isPieceInCartOrAdded(p.id));

  const handleAddFullLook = () => {
    engageUser();
    if (isFullLookComplete) {
      onOpenCart();
      return;
    }

    // Check for any non-soldout, non-added pieces that still need explicit option confirmation
    const pendingPieces = availablePieces.filter(
      (p) => !isPieceInCartOrAdded(p.id) && pieceNeedsOptionChoice(p) && !touchedIds[p.id]
    );

    if (pendingPieces.length > 0) {
      const toOpen = isMobile ? pendingPieces.slice(0, 1) : pendingPieces;
      toOpen.forEach((p) => {
        if (!selectedSizes[p.id]) {
          setSelectedSizes((s) => ({ ...s, [p.id]: p.sizes?.[0] || "M" }));
        }
        if (!selectedColors[p.id]) {
          setSelectedColors((c) => ({ ...c, [p.id]: p.colors?.[0] || "Default" }));
        }
      });
      setOpenPickerIds((prev) =>
        isMobile ? toOpen.map((p) => p.id) : Array.from(new Set([...prev, ...toOpen.map((p) => p.id)]))
      );
      setBundleMsg(`Choose your options for: ${pendingPieces.map((p) => p.name).join(", ")}`);

      const firstPendingIdx = currentLook.pieces.findIndex((p) => p.id === pendingPieces[0].id);
      if (firstPendingIdx >= 0) {
        itemRefs.current[firstPendingIdx]?.scrollIntoView({
          behavior: simRef.current.reduceMotion ? "auto" : "smooth",
          block: "nearest",
          inline: "center",
        });
      }
      return;
    }

    // All options confirmed — add remaining pieces
    availablePieces.forEach((p) => {
      if (!isPieceInCartOrAdded(p.id)) {
        onAddToBag(
          p,
          selectedSizes[p.id] || p.sizes?.[0] || "M",
          selectedColors[p.id] || p.colors?.[0] || "Default"
        );
        setAddedIds((prev) => ({ ...prev, [p.id]: true }));
      }
    });
    setOpenPickerIds([]);
    setBundleMsg(null);
    onOpenCart();
  };

  const pickingMobilePiece = isMobile
    ? currentLook.pieces.find((p) => openPickerIds.includes(p.id)) || null
    : null;

  const lookTotal = currentLook.pieces.reduce((sum, p) => sum + p.price, 0);

  return (
    <section
      ref={sectionRef}
      className={`rw-section border-b border-[#D8D5CD] dark:border-white/12 ${
        isRevealed ? "is-revealed" : ""
      } ${shouldAutoplay ? "is-playing" : ""}`}
      aria-label="Try the look"
    >
      <div className="rw-sticky">
        <div className="rw-grid">
          {/* LEFT COLUMN: Header + 3D Orbital Stage + Bottom Ticks + FLIP Lightbox */}
          <div className="rw-left">
            <div className="rw-head">
              <div className="rw-intro">
                <h2 className="rw-title">TRY THE LOOK</h2>
                <p className="rw-sub">
                  Styled head to toe. Open a look and tap a dot to see the piece.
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
                  stepLook(1, true);
                } else if (e.key === "ArrowLeft") {
                  e.preventDefault();
                  stepLook(-1, true);
                }
              }}
              className={`rw-stage ${
                supportsCustomCursor && !isZoomOpen
                  ? "rw-stage--cursor"
                  : "cursor-grab active:cursor-grabbing"
              }`}
            >
              <div className="rw-floor" aria-hidden="true" />

              {/* Orbiting 3D Ring Actors */}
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
                        <div className="w-full h-full overflow-hidden bg-[#E2DDD2] dark:bg-[#1A1A1D]">
                          <GalleryImage
                            src={lk.image}
                            alt={lk.title}
                            className="w-full h-full object-cover object-top pointer-events-none select-none"
                          />
                        </div>
                        <button
                          ref={(el) => {
                            hitRefs.current[slotIdx] = el;
                          }}
                          type="button"
                          data-rw-hit
                          aria-label={`Select ${lk.title}`}
                          onClick={() => {
                            if (performance.now() < simRef.current.suppressClickUntil) return;
                            const delta = slotIdx - Math.round(simRef.current.target);
                            const shortest =
                              Math.abs(delta) <= ringSlotsCount / 2
                                ? delta
                                : delta > 0
                                ? delta - ringSlotsCount
                                : delta + ringSlotsCount;
                            if (shortest !== 0) {
                              moveToTarget(Math.round(simRef.current.target) + shortest, true);
                            }
                          }}
                          className="absolute inset-0 z-[1] bg-transparent border-0 cursor-pointer"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Crisp Un-transformed Front Hero (active when ring is still; pins live in Lightbox just like zttw.store) */}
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
                          <div className="w-full h-full overflow-hidden bg-[#E2DDD2] dark:bg-[#1A1A1D]">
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
                              if (performance.now() < simRef.current.suppressClickUntil) return;
                              openZoom();
                            }}
                            aria-label={`Open look: ${lk.title}`}
                            className="absolute inset-0 z-[1] bg-transparent border-0 cursor-zoom-in"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Trailing Frosted-Glass Stage Cursor (DRAG / VIEW / Link Dot) */}
              {supportsCustomCursor && (
                <div ref={cursorRef} className="rw-cursor" aria-hidden="true">
                  <div className="rw-cursor-in">
                    <span className="rw-cursor-label rw-cursor-drag">DRAG</span>
                    <span className="rw-cursor-label rw-cursor-view">VIEW</span>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Controls Bar: Prev | Expanding Look Ticks | Play/Pause | Next */}
            <div className="rw-controls">
              <button
                type="button"
                onClick={() => stepLook(-1, true)}
                aria-label="Previous look"
                className="rw-ctrl-btn"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="rw-ticks">
                {looks.map((lk, idx) => {
                  const active = idx === activeIdx;
                  const past = idx < activeIdx;
                  return (
                    <button
                      key={lk.id}
                      type="button"
                      onClick={() => goToLook(idx, true)}
                      aria-label={`Look 0${idx + 1}: ${lk.title}`}
                      aria-current={active ? "true" : "false"}
                      className="rw-tick"
                    >
                      <span className="rw-tick-bar">
                        <span
                          key={active && shouldAutoplay ? `run-${activeIdx}` : `idle-${idx}`}
                          className={`rw-tick-fill ${
                            active && shouldAutoplay
                              ? "is-run"
                              : active
                              ? "is-full"
                              : past
                              ? "is-past"
                              : ""
                          }`}
                        />
                      </span>
                      <span className="rw-tick-label">
                        <span>0{idx + 1}</span>
                        {active && <span className="truncate">{lk.title}</span>}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  simRef.current.engaged = isPlaying;
                  setIsPlaying((p) => !p);
                }}
                aria-label={isPlaying ? "Pause look autoplay" : "Play look autoplay"}
                className="rw-ctrl-btn rw-auto-btn"
              >
                {isPlaying ? (
                  <Pause className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current" />
                )}
              </button>

              <button
                type="button"
                onClick={() => stepLook(1, true)}
                aria-label="Next look"
                className="rw-ctrl-btn"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Lightbox Zoom Overlay with Forward & Reverse FLIP + Interactive Garment Pins */}
            <div
              onClick={closeZoom}
              aria-hidden={!isZoomOpen}
              className="rw-lb p-5 sm:p-8 flex flex-col justify-between"
            >
              <div onClick={(e) => e.stopPropagation()} className="rw-lb-top">
                <div>
                  <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#62605B] dark:text-white/60 block">
                    LOOK 0{activeIdx + 1}
                  </span>
                  <h3 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-[-0.03em] mt-0.5">
                    {currentLook.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={closeZoom}
                  aria-label="Close look view"
                  className="w-11 h-11 rounded-full cc-glass-drawer flex items-center justify-center text-[#F3F2EE] cursor-pointer hover:scale-105 transition-transform"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="rw-lb-stage">
                <div
                  ref={lbModelRef}
                  onClick={(e) => e.stopPropagation()}
                  className="rw-lb-model"
                >
                  <span className="rw-shadow" aria-hidden="true" />
                  <div className="relative w-full h-full">
                    <div className="w-full h-full overflow-hidden bg-[#E2DDD2] dark:bg-[#1A1A1D]">
                      <GalleryImage
                        src={currentLook.image}
                        alt={currentLook.title}
                        className="w-full h-full object-cover object-top"
                      />
                    </div>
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
                            aria-label={`Shop ${piece.name}`}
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

              <p className="rw-lb-hint">TAP A DOT TO SHOP THE PIECE</p>
            </div>
          </div>

          {/* RIGHT COLUMN: "IN THIS LOOK" Panel (400px desktop, 340px tablet, overlapping snap carousel mobile) */}
          <aside
            className="rw-panel"
            onMouseEnter={() => setIsPanelHovered(true)}
            onMouseLeave={() => setIsPanelHovered(false)}
          >
            {/* Mobile Compact Header */}
            <div className="rw-mhead">
              <span className="font-display text-sm font-bold uppercase tracking-[-0.02em] truncate">
                {currentLook.title}
              </span>
              <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#62605B] dark:text-white/60 shrink-0">
                {currentLook.pieces.length} PIECES
              </span>
            </div>

            {/* Desktop Header */}
            <div className="rw-panel-head">
              <h3 className="font-display text-xl sm:text-2xl font-bold uppercase tracking-[-0.025em]">
                IN THIS LOOK
              </h3>
              <span
                key={`count-${activeIdx}`}
                className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#62605B] dark:text-white/60 rw-picker-enter"
              >
                {currentLook.pieces.length} PIECES
              </span>
            </div>

            {/* Scrollable Items List (vertical on desktop, horizontal snap carousel on mobile) */}
            <div key={`panel-${activeIdx}`} className="rw-items">
              {currentLook.pieces.map((piece, idx) => {
                const isPicking = !isMobile && openPickerIds.includes(piece.id);
                const isAdded = isPieceInCartOrAdded(piece.id);
                const isHot = hotIdx === idx;
                const availableSizes =
                  piece.sizes && piece.sizes.length > 0 ? piece.sizes : ["S", "M", "L", "XL"];
                const displaySizes = Array.from(
                  new Set([...STANDARD_SIZES, ...availableSizes])
                ).filter((sz) => (sz === "XS" ? availableSizes.includes("XS") : true));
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
                    data-rw-card={idx + 1}
                    style={{ animationDelay: `${idx * 80 + 60}ms` }}
                    onMouseEnter={() => setHotIdx(idx)}
                    onMouseLeave={() => setHotIdx(null)}
                    className={`rw-item-accent rw-item-in ${isHot ? "is-hot" : ""}`}
                  >
                    <div className="rw-item-row">
                      <button
                        type="button"
                        onClick={() => onOpenProduct(piece)}
                        aria-label={`View ${piece.name}`}
                        className="rw-thumb-wrap group cursor-pointer block border-0 p-0 text-left"
                      >
                        <GalleryImage
                          src={thumbImage}
                          fallbackSrc={LOCAL_PRODUCT_IMAGES[piece.id]}
                          alt={piece.name}
                          className="w-full h-full object-cover group-hover:scale-[1.06] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
                        />
                        <span className="rw-num">{idx + 1}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenProduct(piece)}
                        className="min-w-0 text-left group cursor-pointer bg-transparent border-0 p-0"
                      >
                        <h4 className="font-display text-xs sm:text-[13px] font-bold uppercase leading-snug group-hover:underline line-clamp-2">
                          {piece.name}
                        </h4>
                        <div className="flex items-baseline gap-2 font-mono text-xs tabular-nums mt-1.5 text-[#0B0B0C]/85 dark:text-[#F3F2EE]/85">
                          <span>{formatNaira(piece.price)}</span>
                          {piece.originalPrice && piece.originalPrice > piece.price && (
                            <span className="text-[#7A7872] line-through text-[11px]">
                              {formatNaira(piece.originalPrice)}
                            </span>
                          )}
                        </div>
                      </button>

                      {/* ZTTW Circular + / X / Check Button */}
                      <button
                        type="button"
                        disabled={isSoldOut}
                        onClick={() => handleTogglePicker(piece)}
                        aria-expanded={openPickerIds.includes(piece.id)}
                        aria-label={
                          openPickerIds.includes(piece.id)
                            ? `Close options for ${piece.name}`
                            : `Choose options for ${piece.name}`
                        }
                        className={`rw-add-btn shrink-0 ${
                          openPickerIds.includes(piece.id) ? "is-picking" : ""
                        } ${isAdded ? "is-added" : ""} ${
                          isSoldOut ? "opacity-45 cursor-not-allowed" : ""
                        }`}
                      >
                        {isAdded && !openPickerIds.includes(piece.id) ? (
                          <Check className="w-4 h-4 stroke-[2.2]" />
                        ) : (
                          <Plus className="rw-add-plus w-4 h-4 stroke-[1.8]" />
                        )}
                      </button>
                    </div>

                    {/* Desktop Inline Variant Picker (exact zttw.store) */}
                    {isPicking && (
                      <div className="rw-picker-enter pt-4 mt-3 space-y-3.5">
                        <div className="space-y-2">
                          <span className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[#62605B] dark:text-white/60 block">
                            SIZE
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
                                  onClick={() => available && handleSelectSize(piece.id, sz)}
                                  className={`min-w-[46px] min-h-[44px] px-2.5 rounded-[6px] font-mono text-xs uppercase transition-colors ${
                                    active
                                      ? "bg-[#0B0B0C] text-[#F3F2EE] dark:bg-[#F3F2EE] dark:text-[#0B0B0C] font-bold border border-current cursor-pointer"
                                      : available
                                      ? "border border-[#0B0B0C]/35 dark:border-white/35 text-[#0B0B0C] dark:text-[#F3F2EE] hover:border-current cursor-pointer"
                                      : "border border-dashed border-[#0B0B0C]/25 dark:border-white/25 text-[#62605B]/45 dark:text-white/30 cc-size-soldout cursor-not-allowed"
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
                            <span className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[#62605B] dark:text-white/60 block">
                              COLOR :{" "}
                              <strong className="text-[#0B0B0C] dark:text-[#F3F2EE]">
                                {chosenColor.toUpperCase()}
                              </strong>
                            </span>
                            <div className="flex flex-wrap items-center gap-2">
                              {piece.colors.map((color) => {
                                const active = chosenColor === color;
                                return (
                                  <button
                                    key={color}
                                    type="button"
                                    onClick={() => handleSelectColor(piece.id, color)}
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
                          className="w-full h-11 rounded-full bg-[#0B0B0C] text-[#F3F2EE] dark:bg-[#F3F2EE] dark:text-[#0B0B0C] font-mono text-[11px] font-semibold uppercase tracking-[0.1em] hover:opacity-90 transition-opacity cursor-pointer"
                        >
                          ADD TO CART
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Pinned Bundle Footer (Complete the look + validation message + ADD FULL LOOK TO CART) */}
            <div className="rw-bundle space-y-3">
              {bundleMsg && (
                <p
                  role="status"
                  className="text-xs font-medium leading-snug text-[#0B0B0C] dark:text-[#F3F2EE] rw-picker-enter"
                >
                  {bundleMsg}
                </p>
              )}

              <div className="flex items-baseline justify-between gap-3">
                <div>
                  <p className="font-display text-xs sm:text-sm font-bold tracking-[-0.01em]">
                    Complete the look
                  </p>
                  <p className="text-xs text-[#62605B] dark:text-white/60">
                    Styled head to toe
                  </p>
                </div>
                <span className="font-mono text-sm font-semibold tabular-nums">
                  {formatNaira(lookTotal)}
                </span>
              </div>

              <button
                type="button"
                onClick={handleAddFullLook}
                className="w-full cc-btn-solid"
              >
                <span>
                  {isFullLookComplete ? "FULL LOOK IN YOUR CART" : "ADD FULL LOOK TO CART"}
                </span>
                <span className="cc-coin">
                  {isFullLookComplete ? (
                    <Check className="w-3.5 h-3.5 stroke-[2.4]" />
                  ) : (
                    <ShoppingBag className="w-3.5 h-3.5" />
                  )}
                </span>
              </button>
            </div>
          </aside>
        </div>
      </div>

      {/* Exact zttw.store Dark Mobile Bottom Sheet for Picking Options (portaled above chat widget) */}
      {pickingMobilePiece &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Choose options for ${pickingMobilePiece.name}`}
            className="fixed inset-0 z-[9999] flex items-end justify-center sm:hidden"
          >
            <div
              onClick={() => setOpenPickerIds([])}
              className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
            />
            <div className="relative w-full max-h-[82dvh] overflow-y-auto rounded-t-[20px] bg-[#0B0B0C] text-[#F3F2EE] p-5 pb-7 space-y-4">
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
                  onClick={() => setOpenPickerIds([])}
                  aria-label="Close options"
                  className="w-10 h-10 rounded-full flex items-center justify-center text-white/80 hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-white/60 block">
                  SIZE :{" "}
                  <strong className="text-white">
                    {selectedSizes[pickingMobilePiece.id] || pickingMobilePiece.sizes?.[0] || "M"}
                  </strong>
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {Array.from(
                    new Set([
                      ...STANDARD_SIZES,
                      ...(pickingMobilePiece.sizes?.length
                        ? pickingMobilePiece.sizes
                        : ["S", "M", "L", "XL"]),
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
                        (selectedSizes[pickingMobilePiece.id] ||
                          pickingMobilePiece.sizes?.[0] ||
                          "M") === sz && available;
                      return (
                        <button
                          key={sz}
                          type="button"
                          disabled={!available}
                          onClick={() => available && handleSelectSize(pickingMobilePiece.id, sz)}
                          className={`min-w-[46px] min-h-[44px] px-3 rounded-[6px] font-mono text-xs uppercase ${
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
                        (selectedColors[pickingMobilePiece.id] ||
                          pickingMobilePiece.colors?.[0]) === color;
                      return (
                        <button
                          key={color}
                          type="button"
                          onClick={() => handleSelectColor(pickingMobilePiece.id, color)}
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
                className="w-full h-12 rounded-full bg-white text-[#0B0B0C] font-mono text-xs font-bold uppercase tracking-[0.1em] flex items-center justify-center gap-2"
              >
                <span>ADD TO CART</span>
              </button>
            </div>
          </div>,
          document.body
        )}
    </section>
  );
}
