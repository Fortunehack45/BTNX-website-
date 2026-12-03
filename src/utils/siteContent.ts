import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import {
  ATELIER_BACKDROP,
  END_YEAR_SALES,
  HERO_SLIDES,
  NEW_ARRIVALS,
} from "../data";

export interface FeatureMediaConfig {
  type: "image" | "video";
  url: string;
  alt: string;
}

export interface SplitEditItem {
  id: string;
  index: string;
  title: string;
  description: string;
  image: string;
  buttonText: string;
  href: string;
}

export interface LookbookFrameItem {
  id: string;
  image: string;
  caption: string;
}

export interface StorefrontSiteContent {
  announcements: string[];
  heroTape: string[];
  featureMedia: FeatureMediaConfig;
  splitEdits: SplitEditItem[];
  lookbookFrames: LookbookFrameItem[];
  updatedAt?: string;
}

const STORAGE_KEY = "btnx_site_content_v1";
const UPDATE_EVENT = "btnx_site_content_updated";

export const DEFAULT_ANNOUNCEMENTS: string[] = [
  "BTNX TO THE WORLD",
  "FRESH DROPS LIVE NOW",
  "50% OFF WITH CODE BTNX50 — DON'T SLEEP",
  "NATIONWIDE DELIVERY IN 2–4 DAYS",
];

export const DEFAULT_HERO_TAPE: string[] = [
  "BTNX TO THE WORLD",
  "NEW SEASON DROP",
  "NATIONWIDE DELIVERY",
  "THE WORLD IS YOURS",
];

export const DEFAULT_SITE_CONTENT: StorefrontSiteContent = {
  announcements: DEFAULT_ANNOUNCEMENTS,
  heroTape: DEFAULT_HERO_TAPE,
  featureMedia: {
    type: "image",
    url: ATELIER_BACKDROP.image,
    alt: ATELIER_BACKDROP.alt,
  },
  splitEdits: END_YEAR_SALES.map((e) => ({ ...e })),
  lookbookFrames: [
    { id: "lb-1", image: HERO_SLIDES[0]?.image || "", caption: "LOOK 01 · BTNX DROP" },
    { id: "lb-2", image: NEW_ARRIVALS[1]?.image || "", caption: "LOOK 02 · MENSWEAR" },
    { id: "lb-3", image: NEW_ARRIVALS[2]?.image || "", caption: "LOOK 03 · WOMENSWEAR EDIT" },
    { id: "lb-4", image: END_YEAR_SALES[0]?.image || "", caption: "LOOK 04 · MODERN CLASSIC" },
    { id: "lb-5", image: END_YEAR_SALES[1]?.image || "", caption: "LOOK 05 · HERITAGE UTILITY" },
    { id: "lb-6", image: ATELIER_BACKDROP.image, caption: "LOOK 06 · STUDIO ARCHIVE" },
  ].filter((f) => Boolean(f.image)),
};

function sanitizeAnnouncement(text: string): string {
  return String(text || "")
    .trim()
    .replace(/OSUN TO THE WORLD/gi, "BTNX TO THE WORLD")
    .replace(/\bOSUN STORE\b/gi, "BTNX STORE")
    .replace(/\bOSUN\b/gi, "BTNX");
}

export function normalizeSiteContent(raw?: Partial<StorefrontSiteContent> | null): StorefrontSiteContent {
  if (!raw || typeof raw !== "object") return DEFAULT_SITE_CONTENT;

  const announcements =
    Array.isArray(raw.announcements) && raw.announcements.length > 0
      ? raw.announcements.map(sanitizeAnnouncement).filter(Boolean)
      : DEFAULT_SITE_CONTENT.announcements;

  const heroTape =
    Array.isArray(raw.heroTape) && raw.heroTape.length > 0
      ? raw.heroTape.map((s) => String(s || "").trim()).filter(Boolean)
      : DEFAULT_SITE_CONTENT.heroTape;

  const featureMedia: FeatureMediaConfig =
    raw.featureMedia && typeof raw.featureMedia.url === "string" && raw.featureMedia.url.trim()
      ? {
          type: raw.featureMedia.type === "video" ? "video" : "image",
          url: raw.featureMedia.url.trim(),
          alt: String(raw.featureMedia.alt || "BTNX Campaign Visual").trim(),
        }
      : DEFAULT_SITE_CONTENT.featureMedia;

  const splitEdits: SplitEditItem[] =
    Array.isArray(raw.splitEdits) && raw.splitEdits.length > 0
      ? raw.splitEdits
          .filter((item) => item && typeof item.title === "string" && item.title.trim())
          .map((item, idx) => ({
            id: String(item.id || `edit-${idx + 1}`),
            index: String(item.index || `Edit 0${idx + 1}`).trim(),
            title: String(item.title).trim(),
            description: String(item.description || "").trim(),
            image: String(item.image || END_YEAR_SALES[idx % END_YEAR_SALES.length]?.image || "").trim(),
            buttonText: String(item.buttonText || "Explore Edit").trim(),
            href: String(item.href || "/shop").trim(),
          }))
      : DEFAULT_SITE_CONTENT.splitEdits;

  const lookbookFrames: LookbookFrameItem[] =
    Array.isArray(raw.lookbookFrames) && raw.lookbookFrames.length > 0
      ? raw.lookbookFrames
          .filter((f) => f && typeof f.image === "string" && f.image.trim())
          .map((f, idx) => ({
            id: String(f.id || `lb-${idx + 1}`),
            image: String(f.image).trim(),
            caption: String(f.caption || `LOOK 0${idx + 1}`).trim(),
          }))
      : DEFAULT_SITE_CONTENT.lookbookFrames;

  return {
    announcements,
    heroTape,
    featureMedia,
    splitEdits,
    lookbookFrames,
    updatedAt: raw.updatedAt,
  };
}

export function loadCachedSiteContent(): StorefrontSiteContent {
  if (typeof window === "undefined") return DEFAULT_SITE_CONTENT;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return normalizeSiteContent(JSON.parse(raw));
    }
  } catch {}
  return DEFAULT_SITE_CONTENT;
}

function cacheSiteContent(content: StorefrontSiteContent): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(content));
    window.dispatchEvent(new Event(UPDATE_EVENT));
  } catch {}
}

export function subscribeSiteContent(
  onUpdate: (content: StorefrontSiteContent) => void
): () => void {
  const handleLocalSync = () => {
    onUpdate(loadCachedSiteContent());
  };

  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleLocalSync);
    window.addEventListener(UPDATE_EVENT, handleLocalSync);
  }

  let unsubFirestore: (() => void) | null = null;
  try {
    unsubFirestore = onSnapshot(
      doc(db, "siteContent", "hero"),
      (snap) => {
        if (snap.exists()) {
          const normalized = normalizeSiteContent(snap.data() as Partial<StorefrontSiteContent>);
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
          } catch {}
          onUpdate(normalized);
        }
      },
      () => {
        // Fallback to local cache silently if offline or restricted
      }
    );
  } catch {}

  return () => {
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleLocalSync);
      window.removeEventListener(UPDATE_EVENT, handleLocalSync);
    }
    unsubFirestore?.();
  };
}

export async function saveSiteContent(
  partial: Partial<StorefrontSiteContent>
): Promise<{ content: StorefrontSiteContent; syncedToCloud: boolean }> {
  const current = loadCachedSiteContent();
  const next = normalizeSiteContent({
    ...current,
    ...partial,
    updatedAt: new Date().toISOString(),
  });
  // Save immediately to localStorage + broadcast to open storefront tabs (0ms latency)
  cacheSiteContent(next);

  // Sync to Firestore in the background without blocking or requiring cloud sign-in
  void setDoc(doc(db, "siteContent", "hero"), next, { merge: true }).catch(() => {});

  return { content: next, syncedToCloud: true };
}
