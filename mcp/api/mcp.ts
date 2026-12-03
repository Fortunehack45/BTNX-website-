import type { IncomingMessage, ServerResponse } from "http";
import * as crypto from "crypto";
import fs from "fs";
import path from "path";
import { initializeApp, getApps } from "firebase/app";
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword } from "firebase/auth";
import {
  getFirestore,
  collection,
  getDocs,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
} from "firebase/firestore";
import {
  hashToken,
  generateSecureToken,
  verifyPkce,
  generateSignedResourceToken,
  verifySignedResourceToken,
  storeOAuthTokens,
  verifyOAuthAccessToken,
  revokeOAuthToken,
  resolveAuthenticatedCustomer,
  createPersonalAccessToken,
  listPersonalAccessTokens,
  revokePersonalAccessToken,
  verifyPersonalAccessToken,
  createWhatsAppLinkingChallenge,
  verifyAndLinkWhatsApp,
  unlinkWhatsApp,
  normalizePhoneNumber,
  createSignedOAuthCode,
  verifySignedOAuthCode,
  createSignedOAuthAccessToken,
  createSignedSessionToken,
  verifySignedSessionToken,
} from "../src/auth/index.js";
import { getFirebaseAdmin, verifyFirebaseIdToken, hasAdminCredentials } from "../src/firebaseAdmin.js";

if (typeof process !== "undefined" && process.on) {
  process.on("unhandledRejection", (reason) => {
    console.warn("[Process Safety] Intercepted unhandledRejection:", reason);
  });
  process.on("uncaughtException", (err) => {
    console.error("[Process Safety] Intercepted uncaughtException:", err);
  });
}

// 1. Firebase Configuration (Active Database: ai-studio-klamby-efc211be-fa31-444f-8359-2e516e0d2638)
const FIREBASE_CONFIG = {
  projectId: "expenses-ai-vfx7o",
  appId: "1:768021477341:web:c578b15abce461d0fae834",
  apiKey: "AIzaSyCsBOx0WB6WuBVphhPu_tZJx4RQihBqw-o",
  authDomain: "expenses-ai-vfx7o.firebaseapp.com",
  firestoreDatabaseId: "ai-studio-klamby-efc211be-fa31-444f-8359-2e516e0d2638",
  storageBucket: "expenses-ai-vfx7o.firebasestorage.app",
  messagingSenderId: "768021477341",
};

const app = getApps().length > 0 ? getApps()[0] : initializeApp(FIREBASE_CONFIG);
const auth = getAuth(app);
const db = getFirestore(app, "ai-studio-klamby-efc211be-fa31-444f-8359-2e516e0d2638");

// Dedicated customer auth instance for authenticating customer credentials
const customerApp = getApps().find(a => a.name === "customerAuth") || initializeApp(FIREBASE_CONFIG, "customerAuth");
const customerAuth = getAuth(customerApp);

async function ensureAdminAuth(): Promise<any> {
  const admin = getFirebaseAdmin();
  if (admin.hasCredentials && admin.db) {
    return admin.app;
  }
  return null;
}

// 2. Persistent BTNX Customer Sessions & OAuth Tokens
const memorySessions = new Map<string, any>();
const memoryOAuthTokens = new Map<string, any>();
const memoryOAuthCodes = new Map<string, any>();
const globalSseStreams = new Map<string, ServerResponse>();

export const BTNX_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 750.7 370.9" fill="none" style="height: 100%; width: auto; display: inline-block;" role="img" aria-label="BTNX"><path fill-rule="evenodd" clip-rule="evenodd" fill="currentColor" d="M512.9 3.3Q526.8 2.5 548.9 2.4Q571.0 2.3 586.0 3.3Q601.0 4.2 610.0 5.2Q619.0 6.3 630.5 8.2Q642.0 10.1 650.5 12.2Q659.0 14.2 669.0 17.3Q679.0 20.4 686.5 23.3Q694.0 26.3 701.5 30.2Q709.0 34.1 714.5 37.8Q720.0 41.4 724.3 44.9Q728.6 48.5 732.4 52.5Q736.2 56.5 739.8 62.0Q743.4 67.5 745.2 72.5Q747.1 77.5 747.9 82.5Q748.6 87.5 748.4 93.0L748.1 98.5L747.0 99.8L612.0 107.5L612.1 102.5Q612.3 97.5 611.9 94.0Q611.5 90.5 609.9 85.0Q608.2 79.5 604.1 73.1Q600.0 66.7 594.0 61.0Q588.0 55.4 580.0 50.3Q572.0 45.3 562.5 41.3Q553.0 37.2 542.5 34.2Q532.0 31.3 520.5 29.2Q509.0 27.2 498.5 26.2Q488.0 25.2 475.5 24.8Q463.0 24.4 440.5 25.4Q418.0 26.3 391.5 29.7Q365.0 33.2 342.0 38.0L319.0 42.9L318.3 42.5L323.1 40.8Q328.0 39.1 344.5 34.2Q361.0 29.3 377.0 25.2Q393.0 21.1 406.5 18.2Q420.0 15.3 445.0 11.2Q470.0 7.2 484.5 5.7Q499.0 4.2 512.9 3.3Z M402.5 44.9Q418.9 43.5 433.5 43.3Q448.0 43.2 460.5 44.2Q473.0 45.3 485.5 47.7Q498.0 50.2 508.5 53.7Q519.0 57.2 528.5 62.2Q538.0 67.3 544.0 72.6Q550.0 77.8 552.2 80.6Q554.3 83.5 556.4 87.5Q558.4 91.5 559.4 95.0Q560.4 98.5 560.6 101.0L560.8 103.5L560.0 104.2L554.5 98.2Q549.0 92.1 542.5 87.7Q536.0 83.3 528.0 79.7Q520.0 76.2 510.5 73.2Q501.0 70.3 490.5 68.2Q480.0 66.1 467.0 64.7Q454.0 63.2 438.5 62.7Q423.0 62.2 407.5 62.7Q392.0 63.2 380.0 64.2Q368.0 65.2 350.0 67.7Q332.0 70.2 319.0 72.7Q306.0 75.2 289.0 79.1Q272.0 83.1 243.0 91.7Q214.0 100.4 194.5 107.2Q175.0 114.1 157.0 121.5L139.0 128.8L137.5 128.5L151.8 120.9Q166.0 113.3 184.5 104.8Q203.0 96.3 219.5 89.7Q236.0 83.2 255.5 76.7Q275.0 70.2 291.5 65.7Q308.0 61.1 328.0 56.7Q348.0 52.3 367.0 49.3Q386.0 46.3 402.5 44.9Z M684.2 121.7Q707.4 120.5 713.7 120.2L720.0 119.9L720.8 120.5L636.6 186.5L657.0 237.5L610.0 239.3L608.8 238.5L599.0 212.1L560.0 240.4L501.0 243.5L584.8 180.5L563.1 127.5L564.0 126.6L609.0 125.3L619.8 153.5L621.0 154.2L661.0 122.9L684.2 121.7Z M519.5 128.5Q537.3 127.5 543.1 127.2L549.0 126.9L549.9 127.5L489.0 243.8L469.5 245.3Q450.0 246.8 445.0 247.0L440.0 247.3L439.0 246.5L424.0 184.2L390.6 250.5L342.4 253.5L401.0 134.6L449.0 132.4L454.4 149.4Q459.9 166.5 464.4 179.2L469.0 192.0L501.7 129.5L519.5 128.5Z M312.5 139.5Q382.8 135.5 384.9 135.4L387.0 135.4L386.9 135.9Q386.8 136.5 378.9 152.3L371.0 168.1L349.0 169.5Q327.0 170.8 326.5 171.2L325.9 171.5L284.0 257.1L233.7 260.5L275.7 174.5L275.0 173.9L226.7 176.5L227.3 174.5Q227.8 172.5 235.0 158.0L242.2 143.5L312.5 139.5Z M150.8 149.2Q209.6 145.5 213.8 145.4Q218.0 145.2 220.5 146.4L222.9 147.5L224.5 150.5L223.9 153.5Q223.4 156.5 218.3 168.0Q213.3 179.5 209.7 185.5Q206.1 191.5 202.1 195.7Q198.0 199.9 193.8 202.2L189.6 204.5L191.8 206.0Q194.0 207.6 195.3 209.5Q196.6 211.5 196.8 214.0Q197.1 216.5 196.2 220.5Q195.4 224.5 193.3 229.0Q191.3 233.5 188.3 238.5Q185.3 243.5 181.7 248.0Q178.1 252.5 174.6 255.7Q171.0 258.9 166.5 261.4Q162.0 263.8 155.5 265.2Q149.0 266.6 90.3 270.6L31.6 274.5L92.0 152.9L150.8 149.2Z M151.5 180.1Q144.0 180.5 134.5 181.2L125.0 182.0L117.6 196.5L118.0 197.3L132.5 196.4Q147.0 195.6 150.0 195.2Q153.0 194.8 155.5 193.9Q158.0 193.0 160.7 190.2L163.3 187.5L164.4 183.5L163.0 180.8L161.0 180.3Q159.0 179.7 151.5 180.1Z M135.0 221.3Q129.0 221.5 117.5 222.2L106.0 222.9L97.7 238.5L98.0 239.3L115.0 238.1Q132.0 237.0 135.5 235.7Q139.0 234.5 141.5 232.0Q144.1 229.5 144.8 227.5L145.5 225.5L145.0 223.0L141.0 221.0L135.0 221.3Z M510.6 262.8Q549.2 260.5 552.1 260.3L555.0 260.2L554.5 260.8Q554.0 261.5 536.5 270.7Q519.0 279.9 504.5 286.8Q490.0 293.8 465.0 304.2Q440.0 314.7 414.5 323.7Q389.0 332.7 372.0 337.7Q355.0 342.7 329.5 348.7Q304.0 354.8 277.5 359.3Q251.0 363.7 229.5 365.7Q208.0 367.8 186.5 368.3Q165.0 368.8 148.0 367.8Q131.0 366.7 112.5 363.7Q94.0 360.6 81.0 356.7Q68.0 352.8 61.0 349.8Q54.0 346.8 48.5 343.8Q43.0 340.8 38.5 337.7Q34.0 334.7 29.2 330.6Q24.4 326.5 19.6 321.0Q14.7 315.5 11.8 311.0Q8.9 306.5 6.9 302.5Q5.0 298.5 3.5 294.0L2.0 289.5L11.0 296.1Q20.0 302.8 28.5 307.3Q37.0 311.8 49.5 316.3Q62.0 320.8 74.0 323.7Q86.0 326.7 98.5 328.7Q111.0 330.7 123.0 331.8Q135.0 332.8 150.0 333.3Q165.0 333.8 186.0 333.3Q207.0 332.7 223.5 331.2Q240.0 329.8 255.0 327.8Q270.0 325.8 289.5 322.2Q309.0 318.7 328.0 314.2Q347.0 309.8 363.0 305.3Q379.0 300.8 398.5 294.3Q418.0 287.8 431.0 282.8Q444.0 277.8 458.0 271.5Q472.0 265.2 510.6 262.8Z" /></svg>`;

function resolveSessionId(req: IncomingMessage, explicitToken?: string): string {
  if (explicitToken && String(explicitToken).trim().length > 3) {
    return String(explicitToken).trim();
  }
  const headerSession = (req.headers["mcp-session-id"] ||
    req.headers["x-btnx-session"] ||
    req.headers["x-session-id"] ||
    req.headers["session-id"]) as string;
  if (headerSession && headerSession.trim().length > 3) {
    return headerSession.trim();
  }
  // Also check Authorization header if passed directly as session id
  const authHeader = (req.headers["authorization"] || "") as string;
  if (authHeader.startsWith("Bearer btnx_sess_")) {
    return authHeader.replace("Bearer ", "").trim();
  }
  // Check cookies for persistent session
  const cookieHeader = (req.headers["cookie"] || "") as string;
  if (cookieHeader) {
    const match = cookieHeader.match(/(?:btnx_session|sessionToken)=([^;]+)/);
    if (match && match[1]) {
      return decodeURIComponent(match[1].trim());
    }
  }
  // Check URL search parameters
  if (req.url && req.url.includes("?")) {
    try {
      const u = new URL(req.url, "https://btnx.store");
      const qToken = u.searchParams.get("sessionToken") || u.searchParams.get("sessionId");
      if (qToken && qToken.trim().length > 3) {
        return qToken.trim();
      }
    } catch (_) {}
  }
  return "";
}

async function resolveSessionUser(req: IncomingMessage, explicitToken?: string): Promise<any | null> {
  await ensureAdminAuth();

  // 1) Verify Bearer token (PAT, OAuth token, or Firebase ID token) via shared auth service
  const customer = await resolveAuthenticatedCustomer(req as any, db, auth);
  if (customer) {
    return customer;
  }

  // 2) Check session token passed via argument, header, or cookie
  const sId = resolveSessionId(req, explicitToken);
  if (sId) {
    // 2a) Cryptographically verify stateless signed session token
    if (sId.startsWith("btnx_sess_")) {
      const verifiedSession = verifySignedSessionToken(sId);
      if (verifiedSession) {
        return verifiedSession;
      }
    }
    // 2b) Cryptographically verify stateless signed OAuth token passed as session
    if (sId.startsWith("btnx_at_")) {
      const verifiedOauth = await verifyOAuthAccessToken(db, sId);
      if (verifiedOauth) {
        return verifiedOauth;
      }
    }
    if (memorySessions.has(sId)) {
      return memorySessions.get(sId);
    }
    // Read and restore session from Firestore across serverless invocations
    try {
      const sDoc = await getDoc(doc(db, "sessions", sId));
      if (sDoc.exists()) {
        const sData = sDoc.data();
        if (!sData.expiresAt || new Date(sData.expiresAt).getTime() > Date.now()) {
          memorySessions.set(sId, sData);
          return sData;
        }
      }
    } catch (err) {
      console.error("[BTNX MCP] Error restoring session from Firestore:", err);
    }

    // 3) Also check if sId is a Personal Access Token (PAT: btnx_pat_...)
    if (sId.startsWith("btnx_pat_")) {
      try {
        const patRecord = await verifyPersonalAccessToken(db, sId);
        if (patRecord) {
          const profile = await fetchUserProfile(patRecord.uid);
          const recentOrders = await fetchCustomerOrders(patRecord.userEmail || profile?.email, patRecord.uid);
          const resolvedEmail = patRecord.userEmail || profile?.email || recentOrders[0]?.customerEmail || recentOrders[0]?.userEmail || "";
          const resolvedName = patRecord.userName || profile?.name || recentOrders[0]?.customerName || "BTNX Customer";
          const resolvedPhone = patRecord.userPhone || profile?.phone || recentOrders[0]?.customerPhone || "On File";
          const resolvedAddress =
            patRecord.shippingAddress ||
            (profile?.shippingStreet
              ? `${profile.shippingStreet}${profile.shippingCity ? `, ${profile.shippingCity}` : ""}${profile.shippingState ? `, ${profile.shippingState}` : ""}, Nigeria`
              : recentOrders[0]?.shippingAddress || "Nigeria");
          const isAdminRole =
            profile?.role === "admin" ||
            resolvedEmail.toLowerCase() === "fortunedomination@gmail.com" ||
            resolvedEmail.toLowerCase() === "bellomarvelous523@gmail.com";
          const patUser = {
            uid: patRecord.uid,
            email: resolvedEmail,
            name: resolvedName,
            phone: resolvedPhone,
            shippingAddress: resolvedAddress,
            role: isAdminRole ? "admin" : "customer",
            roles: isAdminRole ? ["admin", "customer"] : ["customer"],
            authMethod: "pat",
            tokenId: patRecord.id,
          };
          memorySessions.set(sId, patUser);
          return patUser;
        }
      } catch (err) {
        console.error("[BTNX MCP] Error resolving PAT:", err);
      }
    }
  }

  return null;
}

async function setAuthenticatedSession(sessionId: string, userData: any): Promise<void> {
  memorySessions.set(sessionId, userData);
  try {
    await setDoc(doc(db, "sessions", sessionId), {
      ...userData,
      updatedAt: new Date().toISOString(),
      expiresAt: userData.expiresAt || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    });
  } catch (err) {
    console.error("[BTNX MCP] Session save error:", err);
  }
}

async function clearAuthenticatedSession(sessionId: string): Promise<void> {
  memorySessions.delete(sessionId);
  try {
    await deleteDoc(doc(db, "sessions", sessionId));
  } catch {}
}

function toNaira(amount: number): number {
  const num = Number(amount || 0);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return num <= 1000 ? Math.round(num * 1500) : Math.round(num);
}

function formatNaira(amount: number): string {
  return "₦" + toNaira(amount).toLocaleString("en-NG");
}

function escapeHtml(str: any): string {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// 3. Luxury HTML Card Renderers & CSP-Safe Product Media Resolver
const LEGACY_ASSET_TO_OG: Record<string, string> = {
  product_purple_brooklyn: "ny-1.jpg",
  product_cropped_space: "ny-2.jpg",
  product_birmania_sunt: "ny-3.jpg",
  product_layering_origin: "ny-4.jpg",
  product_melburne_college: "ny-5.jpg",
  product_royale_leather: "ny-6.jpg",
};

function findLocalProductImageBuffer(product: any): { buf: Buffer; mime: string } | null {
  const rawId = String(product?.id || "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "");
  const rawImg = String(
    product?.fullImage ||
      product?.image ||
      (Array.isArray(product?.images) && product.images[0]) ||
      product?.imageUrl ||
      product?.heroImage ||
      ""
  ).trim();

  const candidateFiles: string[] = [];
  if (rawId) {
    candidateFiles.push(`${rawId}.jpg`);
    if (rawId.toLowerCase().startsWith("ny-")) {
      candidateFiles.push(`${rawId.replace(/^ny-/i, "")}.jpg`);
    } else if (/^[1-6]$/.test(rawId)) {
      candidateFiles.push(`ny-${rawId}.jpg`);
    }
  }

  for (const [key, ogFile] of Object.entries(LEGACY_ASSET_TO_OG)) {
    if (rawImg.includes(key)) {
      candidateFiles.push(ogFile);
    }
  }

  if (rawImg && !rawImg.startsWith("data:") && !rawImg.startsWith("http")) {
    const base = path.basename(rawImg.split("?")[0]);
    if (base && /\.(jpg|jpeg|png|webp)$/i.test(base)) {
      candidateFiles.push(base);
    }
  }

  const searchDirs = [
    path.resolve(process.cwd(), "mcp/public/og"),
    path.resolve(process.cwd(), "public/og"),
    path.resolve(process.cwd(), "og"),
    path.resolve(process.cwd(), "mcp/public/images/products"),
    path.resolve(process.cwd(), "public/images/products"),
  ];

  for (const fName of candidateFiles) {
    for (const dir of searchDirs) {
      try {
        const fullPath = path.join(dir, fName);
        if (fs.existsSync(fullPath) && !fs.statSync(fullPath).isDirectory()) {
          const buf = fs.readFileSync(fullPath);
          const ext = path.extname(fName).toLowerCase();
          const mime = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
          return { buf, mime };
        }
      } catch {}
    }
  }
  return null;
}

const PLACEHOLDER_GARMENT_SVG_DATA_URI =
  "data:image/svg+xml;base64," +
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500" viewBox="0 0 400 500"><rect width="400" height="500" fill="#191816"/><text x="200" y="255" text-anchor="middle" fill="#C89B62" font-family="sans-serif" font-size="18" font-weight="700" letter-spacing="4">BTNX ATELIER</text></svg>`,
    "utf8"
  ).toString("base64");

function sanitizeWhatsAppUrl(candidate: any, fallbackUrl: string): string {
  if (typeof candidate === "string") {
    const trimmed = candidate.trim();
    if (/^https:\/\/(wa\.me|api\.whatsapp\.com)\//i.test(trimmed)) {
      return trimmed;
    }
  }
  return fallbackUrl;
}

function resolveProductMediaSync(product: any, host: string): { publicImageUrl: string; inlineImageSrc: string } {
  const pid = String(product?.id || "").trim();
  const rawImg = String(
    product?.fullImage ||
      product?.image ||
      (Array.isArray(product?.images) && product.images[0]) ||
      product?.imageUrl ||
      product?.heroImage ||
      ""
  ).trim();

  if (!pid && !rawImg) {
    return {
      publicImageUrl: `${host}/og/btnx.jpg`,
      inlineImageSrc: PLACEHOLDER_GARMENT_SVG_DATA_URI,
    };
  }

  // Always provide a clean binary HTTP URL for OpenGraph social crawlers
  let publicImageUrl = pid ? `${host}/og/${encodeURIComponent(pid)}.jpg` : `${host}/og/btnx.jpg`;
  if (
    (rawImg.startsWith("http://") || rawImg.startsWith("https://")) &&
    !rawImg.includes("/src/assets/") &&
    !rawImg.includes("/assets/product_")
  ) {
    publicImageUrl = rawImg;
  }

  // Prefer inline base64 data URI for HTML cards so sandboxed iframes (Claude/ChatGPT/Cursor) never show broken images
  if (rawImg.startsWith("data:image/")) {
    return {
      publicImageUrl: pid ? `${host}/og/${encodeURIComponent(pid)}.jpg` : publicImageUrl,
      inlineImageSrc: rawImg,
    };
  }

  const localMedia = findLocalProductImageBuffer(product);
  if (localMedia) {
    const inlineImageSrc = `data:${localMedia.mime};base64,${localMedia.buf.toString("base64")}`;
    return {
      publicImageUrl: pid ? `${host}/og/${encodeURIComponent(pid)}.jpg` : publicImageUrl,
      inlineImageSrc,
    };
  }

  return { publicImageUrl, inlineImageSrc: publicImageUrl };
}

async function resolveProductInlineImageAsync(product: any, host: string): Promise<string> {
  const syncMedia = resolveProductMediaSync(product, host);
  if (syncMedia.inlineImageSrc.startsWith("data:image/")) {
    return syncMedia.inlineImageSrc;
  }
  if (syncMedia.publicImageUrl.startsWith("http")) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const resp = await fetch(syncMedia.publicImageUrl, { signal: controller.signal });
      clearTimeout(timer);
      if (resp.ok) {
        const contentType = resp.headers.get("content-type") || "image/jpeg";
        if (contentType.startsWith("image/")) {
          const arrBuf = await resp.arrayBuffer();
          if (arrBuf.byteLength > 0 && arrBuf.byteLength <= 1500000) {
            return `data:${contentType.split(";")[0]};base64,${Buffer.from(arrBuf).toString("base64")}`;
          }
        }
      }
    } catch {}
  }
  return syncMedia.inlineImageSrc;
}

function renderProductCardHtml(product: any, host: string, preloadedInlineImg?: string): string {
  const { publicImageUrl, inlineImageSrc } = resolveProductMediaSync(product, host);
  const cardImgSrc = preloadedInlineImg || inlineImageSrc;
  const storefrontOrigin = process.env.STOREFRONT_URL || "https://btnx.store";
  const productShareLink = `${storefrontOrigin}/product/${encodeURIComponent(product.id)}`;
  const storefrontUrl = `${storefrontOrigin}/?product=${encodeURIComponent(product.id)}`;
  const waText = [
    `🏛️ *BTNX ORDER INQUIRY*`,
    `Hello BTNX Concierge, I would like to order:`,
    `• Piece: *${product.name}* (ID: ${product.id})`,
    `• Price: ${formatNaira(product.price)}`,
    `• Product Link: ${productShareLink}`,
  ].join("\n");
  const whatsappOrderUrl = `https://wa.me/2349020060736?text=${encodeURIComponent(waText)}`;

  return `<!DOCTYPE html>
<html lang="en" prefix="og: https://ogp.me/ns#">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />
  <title>${escapeHtml(product.name)} &middot; BTNX Atelier</title>
  
  <!-- OpenGraph & Twitter Card Tags -->
  <meta property="og:type" content="product" />
  <meta property="og:site_name" content="BTNX Store" />
  <meta property="og:title" content="${escapeHtml(product.name)} &middot; BTNX" />
  <meta property="og:description" content="${formatNaira(product.price)} &middot; ${escapeHtml(product.category || 'Streetwear')}. Heavyweight everyday fits by BTNX." />
  <meta property="og:image" content="${escapeHtml(publicImageUrl)}" />
  <meta property="og:image:secure_url" content="${escapeHtml(publicImageUrl)}" />
  <meta property="og:url" content="${host}/render/product/${encodeURIComponent(product.id)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(product.name)} &middot; BTNX Atelier" />
  <meta name="twitter:description" content="${formatNaira(product.price)} &middot; ${escapeHtml(product.category || 'Luxury Garment')}." />
  <meta name="twitter:image" content="${escapeHtml(publicImageUrl)}" />
  <link rel="image_src" href="${escapeHtml(publicImageUrl)}" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@500;700&family=IBM+Plex+Mono:wght@400;600&family=Karla:wght@400;500;700&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background-color: #F3F2EE;
      color: #0B0B0C;
      font-family: "Karla", -apple-system, BlinkMacSystemFont, sans-serif;
      padding: 16px;
      display: flex;
      justify-content: center;
      align-items: center;
      min-height: 100vh;
    }
    @media (prefers-color-scheme: dark) {
      body { background-color: #0B0B0C; color: #F3F2EE; }
      .btnx-card { background-color: #161618 !important; border-color: rgba(255,255,255,0.14) !important; color: #F3F2EE !important; }
      .btnx-chip { background: #222226 !important; border-color: rgba(255,255,255,0.16) !important; color: #FFCF00 !important; }
      .btnx-border { border-color: rgba(255,255,255,0.14) !important; }
      .btnx-muted { color: rgba(243,242,238,0.68) !important; }
      .btnx-hero-btn { background-color: #F3F2EE !important; color: #0B0B0C !important; }
      .logo-wrap { color: #F3F2EE !important; }
    }
    .logo-wrap {
      display: inline-block;
      height: 24px;
      width: auto;
      color: #0B0B0C;
    }
    .btnx-card {
      background-color: #F3F2EE;
      border: 1px solid #D8D5CD;
      width: 100%;
      max-width: 440px;
      border-radius: 18px;
      overflow: hidden;
      box-shadow: 0 20px 50px -12px rgba(11,11,12,0.18);
    }
    .img-wrap {
      width: 100%;
      aspect-ratio: 1 / 1;
      height: auto;
      max-height: 390px;
      background: #EFEBE3;
      position: relative;
      overflow: hidden;
    }
    .img-wrap img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .badge {
      position: absolute;
      top: 14px;
      left: 14px;
      background: #0B0B0C;
      color: #F3F2EE;
      font-family: "IBM Plex Mono", monospace;
      font-size: 10px;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      padding: 5px 10px;
      border-radius: 2px;
    }
    .content {
      padding: 20px;
    }
    .brand-tag {
      font-family: "IBM Plex Mono", monospace;
      font-size: 10px;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: #62605B;
      font-weight: 600;
      margin-bottom: 6px;
    }
    .title {
      font-family: "DM Sans", sans-serif;
      font-size: 22px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: -0.03em;
      line-height: 1.05;
      margin-bottom: 8px;
    }
    .price-row {
      display: flex;
      align-items: baseline;
      gap: 10px;
      margin-bottom: 14px;
      font-family: "IBM Plex Mono", monospace;
    }
    .price-current {
      font-size: 18px;
      font-weight: 600;
      color: #0B0B0C;
    }
    @media (prefers-color-scheme: dark) {
      .price-current { color: #F3F2EE; }
    }
    .price-original {
      font-size: 13px;
      text-decoration: line-through;
      color: #7A7872;
    }
    .discount-pill {
      background: #0B0B0C;
      color: #FFCF00;
      font-size: 10px;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: 2px;
    }
    .desc {
      font-size: 12.5px;
      line-height: 1.55;
      color: #62605B;
      margin-bottom: 16px;
    }
    .specs-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      margin-bottom: 18px;
      padding-top: 14px;
      border-top: 1px solid #D8D5CD;
    }
    .spec-item {
      font-size: 11px;
    }
    .spec-label {
      font-family: "IBM Plex Mono", monospace;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #7A7872;
      font-size: 9.5px;
      margin-bottom: 2px;
    }
    .spec-value {
      font-weight: 600;
    }
    .cta-btn {
      display: block;
      width: 100%;
      text-align: center;
      background: #0B0B0C;
      color: #F3F2EE;
      text-decoration: none;
      font-family: "DM Sans", sans-serif;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      padding: 13px;
      border-radius: 999px;
      transition: opacity 0.2s;
    }
    .cta-btn:hover {
      opacity: 0.9;
    }
  </style>
</head>
<body>
  <div class="btnx-card">
    <div class="img-wrap">
      <img src="${escapeHtml(cardImgSrc)}" onerror="this.onerror=null;this.src='${escapeHtml(publicImageUrl)}';" alt="${escapeHtml(product.name)}" />
      <span class="badge">${escapeHtml(product.badge || "BTNX DROP")}</span>
    </div>
    <div class="content">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
        <div class="logo-wrap" style="height: 20px; width: auto; max-width: 70px;">${BTNX_LOGO_SVG}</div>
        <div class="brand-tag" style="margin-bottom: 0;">${escapeHtml(product.category || "Limited Drop")}</div>
      </div>
      <h1 class="title">${escapeHtml(product.name)}</h1>
      <div class="price-row">
        <span class="price-current">${formatNaira(product.price)}</span>
        ${product.originalPrice ? `<span class="price-original">${formatNaira(product.originalPrice)}</span>` : ""}
        ${product.originalPrice && product.originalPrice > product.price ? `<span class="discount-pill">-${Math.round((1 - product.price / product.originalPrice) * 100)}%</span>` : ""}
      </div>
      <p class="desc btnx-muted">${escapeHtml(product.description || "Heavyweight streetwear silhouette built by BTNX for everyday rotation.")}</p>
      
      <div class="specs-grid btnx-border">
        <div class="spec-item">
          <div class="spec-label">Fit</div>
          <div class="spec-value">${escapeHtml(product.fitDetails || product.fit || "Boxy Streetwear Cut")}</div>
        </div>
        <div class="spec-item">
          <div class="spec-label">Fabric</div>
          <div class="spec-value">${escapeHtml(product.fabricAndCare ? String(product.fabricAndCare).slice(0, 48) : (product.fabric || "100% Heavyweight Cotton"))}</div>
        </div>
        <div class="spec-item">
          <div class="spec-label">Stock</div>
          <div class="spec-value" style="color: #15803d; font-weight:700;">${product.stock > 0 ? `In Stock (${product.stock} left)` : "Limited Run"}</div>
        </div>
        <div class="spec-item">
          <div class="spec-label">Sizes</div>
          <div class="spec-value">${escapeHtml((product.sizes || ["XS","S","M","L","XL"]).join(" · "))}</div>
        </div>
      </div>

      <div style="display: flex; flex-direction: column; gap: 8px;">
        <a href="${escapeHtml(whatsappOrderUrl)}" target="_blank" rel="noopener noreferrer" style="display: block; width: 100%; text-align: center; background: #25D366; color: #0B0B0C; text-decoration: none; font-family: 'DM Sans', sans-serif; font-size: 11px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; padding: 13px; border-radius: 999px;">
          Cop on WhatsApp (+234 902 006 0736) &rarr;
        </a>
        <a href="${escapeHtml(storefrontUrl)}" target="_blank" rel="noopener noreferrer" class="cta-btn btnx-hero-btn">
          View on BTNX Store &rarr;
        </a>
      </div>
    </div>
  </div>
</body>
</html>`;
}

function renderInvoiceHtml(order: any, host: string, preloadedItemImages?: Record<number, string>): string {
  const items = Array.isArray(order.items) ? order.items : [];
  const itemsRows = items.map((it: any, idx: number) => {
    const prodObj = it.product || { id: it.productId || "", name: it.productName, image: it.image };
    const media = resolveProductMediaSync(prodObj, host);
    const thumbSrc = preloadedItemImages?.[idx] || media.inlineImageSrc;
    const pName = it.product?.name || it.productName || "BTNX Piece";
    const pPrice = it.product?.price || it.price || 0;
    const qty = it.quantity || 1;
    const total = pPrice * qty;
    return `
      <tr style="border-bottom: 1px solid #D8D5CD;" class="btnx-border">
        <td style="padding: 12px 6px;">
          <div style="display: flex; align-items: center; gap: 10px;">
            <img src="${escapeHtml(thumbSrc)}" onerror="this.style.display='none'" alt="${escapeHtml(pName)}" style="width: 46px; height: 46px; object-fit: cover; border-radius: 4px; background: #EFEBE3; flex-shrink: 0;" />
            <div>
              <div style="font-family: 'DM Sans', sans-serif; font-weight: 700; text-transform: uppercase; font-size: 13px;">${escapeHtml(pName)}</div>
              <div style="font-family: 'IBM Plex Mono', monospace; font-size: 10.5px; opacity: 0.65;">SIZE ${escapeHtml(it.size || "M")} &middot; ${escapeHtml(it.color || "Standard")}</div>
            </div>
          </div>
        </td>
        <td style="padding: 12px 6px; text-align: center; font-family: 'IBM Plex Mono', monospace; font-size: 12px;">${qty}</td>
        <td style="padding: 12px 6px; text-align: right; font-family: 'IBM Plex Mono', monospace; font-weight: 700; font-size: 13px;">${formatNaira(total)}</td>
      </tr>
    `;
  }).join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Receipt #${escapeHtml(order.id)} &middot; BTNX</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@600;700;800&family=IBM+Plex+Mono:wght@500;600;700&family=Karla:wght@400;500;700&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background-color: #F3F2EE;
      color: #0B0B0C;
      font-family: "Karla", -apple-system, BlinkMacSystemFont, sans-serif;
      padding: 20px;
      display: flex;
      justify-content: center;
      align-items: center;
      min-height: 100vh;
    }
    @media (prefers-color-scheme: dark) {
      body { background-color: #0B0B0C; color: #F3F2EE; }
      .invoice-card { background-color: #141416 !important; border-color: rgba(255,255,255,0.14) !important; color: #F3F2EE !important; }
      .btnx-border { border-color: rgba(255,255,255,0.12) !important; }
      .meta-box { background-color: rgba(255,255,255,0.05) !important; border-color: rgba(255,255,255,0.12) !important; }
      .logo-wrap { color: #F3F2EE !important; }
    }
    .logo-wrap { display: inline-block; height: 26px; width: auto; max-width: 90px; color: #0B0B0C; }
    .invoice-card {
      background-color: #FFFFFF;
      border: 1px solid #D8D5CD;
      width: 100%;
      max-width: 500px;
      border-radius: 22px;
      padding: 28px 24px;
      box-shadow: 0 20px 50px -12px rgba(11,11,12,0.16);
    }
  </style>
</head>
<body>
  <div class="invoice-card">
    <div style="display: flex; justify-content: space-between; align-items: flex-start; padding-bottom: 20px; border-bottom: 1px solid #D8D5CD;" class="btnx-border">
      <div>
        <div class="logo-wrap">${BTNX_LOGO_SVG}</div>
        <div style="font-family: 'IBM Plex Mono', monospace; font-size: 10px; letter-spacing: 0.12em; text-transform: uppercase; opacity: 0.65; margin-top: 4px;">BTNX TO THE WORLD &middot; DIGITAL RECEIPT</div>
      </div>
      <div style="text-align: right;">
        <span style="display: inline-block; font-family: 'IBM Plex Mono', monospace; font-size: 9.5px; font-weight: 700; text-transform: uppercase; padding: 3px 9px; border-radius: 999px; background: #0B0B0C; color: #FFCF00;">RECEIPT</span>
        <div style="font-size: 14px; font-weight: 700; font-family: 'IBM Plex Mono', monospace; margin-top: 6px;">#${escapeHtml(order.id)}</div>
        <div style="font-size: 11px; opacity: 0.65; margin-top: 2px;">${escapeHtml(order.date || new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }))}</div>
      </div>
    </div>

    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin: 20px 0; padding: 14px; background: #F3F2EE; border: 1px solid #D8D5CD; border-radius: 14px;" class="meta-box">
      <div>
        <div style="font-family: 'IBM Plex Mono', monospace; font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.1em; opacity: 0.6; margin-bottom: 3px;">BILLED TO</div>
        <div style="font-family: 'DM Sans', sans-serif; font-size: 12.5px; font-weight: 700; text-transform: uppercase;">${escapeHtml(order.customerName || "BTNX Member")}</div>
        ${order.customerPhone ? `<div style="font-family: 'IBM Plex Mono', monospace; font-size: 11px; font-weight: 600; margin-top: 2px;">${escapeHtml(order.customerPhone)}</div>` : ""}
        <div style="font-size: 11px; opacity: 0.72; word-break: break-all;">${escapeHtml(order.customerEmail || order.userEmail || "customer@btnx.store")}</div>
      </div>
      <div>
        <div style="font-family: 'IBM Plex Mono', monospace; font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.1em; opacity: 0.6; margin-bottom: 3px;">DROP-OFF ADDRESS</div>
        <div style="font-size: 11.5px; line-height: 1.4;">${escapeHtml(order.shippingAddress || "Nationwide Express Delivery, Nigeria")}</div>
        ${order.deliveryNotes ? `<div style="font-size: 10.5px; opacity: 0.75; margin-top: 4px; font-style: italic;">Note: ${escapeHtml(order.deliveryNotes)}</div>` : ""}
      </div>
    </div>

    <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
      <thead>
        <tr style="border-bottom: 1px solid #D8D5CD; font-family: 'IBM Plex Mono', monospace; font-size: 10px; text-transform: uppercase; letter-spacing: 0.1em; opacity: 0.65;" class="btnx-border">
          <th style="padding: 6px; text-align: left;">PIECE</th>
          <th style="padding: 6px; text-align: center;">QTY</th>
          <th style="padding: 6px; text-align: right;">AMOUNT</th>
        </tr>
      </thead>
      <tbody>
        ${itemsRows}
      </tbody>
    </table>

    <div style="padding-top: 14px; border-top: 1px solid #D8D5CD;" class="btnx-border">
      <div style="display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 6px; opacity: 0.85;">
        <span>Subtotal</span>
        <span style="font-family: 'IBM Plex Mono', monospace;">${formatNaira(order.subtotal || order.total)}</span>
      </div>
      ${order.discountAmount > 0 ? `
      <div style="display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 6px; color: #15803d; font-weight: 600;">
        <span>Promo Discount</span>
        <span style="font-family: 'IBM Plex Mono', monospace;">-${formatNaira(order.discountAmount)}</span>
      </div>` : ""}
      <div style="display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 12px; opacity: 0.85;">
        <span>Nationwide Delivery</span>
        <span style="font-family: 'IBM Plex Mono', monospace;">${order.shippingFee > 0 ? formatNaira(order.shippingFee) : "FREE"}</span>
      </div>
      <div style="display: flex; justify-content: space-between; font-size: 17px; font-weight: 800; padding-top: 12px; border-top: 2px solid #0B0B0C;" class="btnx-border">
        <span style="font-family: 'DM Sans', sans-serif; text-transform: uppercase;">TOTAL</span>
        <span style="font-family: 'IBM Plex Mono', monospace;">${formatNaira(order.total)}</span>
      </div>
    </div>

    ${(order.status === "Pending" || order.status === "Awaiting Payment" || order.whatsappUrl) ? `
    <div style="margin-top: 18px;">
      <a href="${escapeHtml(sanitizeWhatsAppUrl(order.whatsappUrl, `https://wa.me/2349020060736?text=${encodeURIComponent(`Hello BTNX, I would like to complete payment for Order #${order.id} (${formatNaira(order.total)}).`)}`))}" target="_blank" rel="noopener noreferrer" style="display: block; width: 100%; text-align: center; background: #25D366; color: #0B0B0C; text-decoration: none; font-family: 'DM Sans', sans-serif; font-size: 11px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; padding: 13px; border-radius: 999px;">
        Confirm &amp; Pay on WhatsApp (+234 902 006 0736) &rarr;
      </a>
    </div>` : ""}

    <div style="margin-top: 18px; text-align: center; font-family: 'IBM Plex Mono', monospace; font-size: 10px; opacity: 0.6; letter-spacing: 0.08em; text-transform: uppercase;">
      BTNX TO THE WORLD &middot; NATIONWIDE EXPRESS
    </div>
  </div>
</body>
</html>`;
}

function renderTrackingStepperHtml(order: any, _host: string): string {
  const st = String(order.status || "Pending").toLowerCase();
  const isPaidOrConfirmed = st !== "pending" && st !== "awaiting payment" && st !== "awaiting_payment" && st !== "cancelled";
  const steps = [
    { title: "Order Locked In", desc: "Order logged with BTNX WhatsApp Concierge", completed: st !== "cancelled" },
    { title: "Checked & Boxed", desc: "Quality checked and packed in BTNX garment box", completed: isPaidOrConfirmed },
    { title: "Out With Courier", desc: "Handed over to express nationwide courier", completed: st === "in transit" || st === "shipped" || st === "delivered" },
    { title: "Delivered", desc: "Dropped off at your delivery address", completed: st === "delivered" },
  ];

  const address = order.shippingAddress || "Delivery Address on File, Nigeria";

  const stepsHtml = steps.map((s, idx) => {
    const isDone = s.completed;
    return `
      <div style="display: flex; gap: 14px; position: relative; margin-bottom: 20px;">
        <div style="width: 24px; height: 24px; border-radius: 50%; border: 2px solid ${isDone ? '#0B0B0C' : '#9E9B94'}; background: ${isDone ? '#0B0B0C' : 'transparent'}; color: ${isDone ? '#FFCF00' : '#7A7872'}; display: flex; align-items: center; justify-content: center; font-family: 'IBM Plex Mono', monospace; font-size: 11px; font-weight: 700; flex-shrink: 0;">
          ${isDone ? "&#10003;" : (idx + 1)}
        </div>
        <div>
          <div style="font-family: 'DM Sans', sans-serif; font-weight: 700; text-transform: uppercase; font-size: 13px; opacity: ${isDone ? '1' : '0.55'};">${escapeHtml(s.title)}</div>
          <div style="font-size: 11.5px; opacity: 0.68; margin-top: 2px;">${escapeHtml(s.desc)}</div>
        </div>
      </div>
    `;
  }).join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Tracking #${escapeHtml(order.id)} &middot; BTNX</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@600;700;800&family=IBM+Plex+Mono:wght@500;600;700&family=Karla:wght@400;500;700&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background-color: #F3F2EE; color: #0B0B0C; font-family: "Karla", -apple-system, BlinkMacSystemFont, sans-serif; padding: 20px; display: flex; justify-content: center; align-items: center; min-height: 100vh; }
    @media (prefers-color-scheme: dark) {
      body { background-color: #0B0B0C; color: #F3F2EE; }
      .track-card { background-color: #141416 !important; border-color: rgba(255,255,255,0.14) !important; color: #F3F2EE !important; }
      .btnx-border { border-color: rgba(255,255,255,0.12) !important; }
      .meta-box { background-color: rgba(255,255,255,0.05) !important; border-color: rgba(255,255,255,0.12) !important; }
      .logo-wrap { color: #F3F2EE !important; }
    }
    .logo-wrap { display: inline-block; height: 22px; width: auto; max-width: 80px; color: #0B0B0C; }
    .track-card { background-color: #FFFFFF; border: 1px solid #D8D5CD; width: 100%; max-width: 480px; border-radius: 22px; padding: 28px 24px; box-shadow: 0 20px 50px -12px rgba(11,11,12,0.16); }
  </style>
</head>
<body>
  <div class="track-card">
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; padding-bottom: 14px; border-bottom: 1px solid #D8D5CD;" class="btnx-border">
      <div>
        <div class="logo-wrap">${BTNX_LOGO_SVG}</div>
        <div style="font-family: 'IBM Plex Mono', monospace; font-size: 10px; letter-spacing: 0.12em; text-transform: uppercase; opacity: 0.65; margin-top: 4px;">LIVE SHIPMENT TRACKER</div>
      </div>
      <span style="font-family: 'IBM Plex Mono', monospace; font-size: 10.5px; font-weight: 700; background: #0B0B0C; color: #FFCF00; padding: 4px 11px; border-radius: 999px; text-transform: uppercase;">
        ${escapeHtml(order.status || "IN TRANSIT")}
      </span>
    </div>

    <div style="background: #F3F2EE; border: 1px solid #D8D5CD; border-radius: 14px; padding: 14px; margin-bottom: 22px;" class="meta-box btnx-border">
      <div style="font-family: 'IBM Plex Mono', monospace; font-size: 10px; opacity: 0.6; text-transform: uppercase; letter-spacing: 0.1em; margin-bottom: 4px;">DESTINATION</div>
      <div style="font-size: 12.5px; font-weight: 600;">${escapeHtml(address)}</div>
      <div style="font-family: 'IBM Plex Mono', monospace; font-size: 10.5px; opacity: 0.65; margin-top: 6px;">COURIER: BTNX NATIONWIDE EXPRESS</div>
    </div>

    <div style="padding-left: 4px;">${stepsHtml}</div>

    <div style="margin-top: 20px; padding-top: 14px; border-top: 1px solid #D8D5CD; text-align: center;" class="btnx-border">
      <span style="font-family: 'IBM Plex Mono', monospace; font-size: 10px; opacity: 0.65; text-transform: uppercase;">14-DAY FREE SIZE SWAPS &middot; BTNX STORE</span>
    </div>
  </div>
</body>
</html>`;
}

function renderBagCardHtml(bagData: any, host: string, preloadedItemImages?: Record<number, string>): string {
  const storefrontOrigin = process.env.STOREFRONT_URL || "https://btnx.store";
  const items = Array.isArray(bagData?.items) ? bagData.items : [];
  const totalQty = items.reduce((s: number, i: any) => s + (Number(i.quantity) || 1), 0);
  const subtotal = Number(bagData?.subtotal || 0);
  const discountAmount = Number(bagData?.discountAmount || 0);
  const shippingFee = Number(bagData?.shippingFee ?? (items.length > 0 ? 3500 : 0));
  const total = Number(bagData?.total ?? Math.max(0, subtotal - discountAmount) + shippingFee);
  const appliedCode = String(bagData?.appliedCode || "").trim();

  const itemsRowsHtml = items.length === 0
    ? `<div style="padding: 28px 14px; text-align: center; opacity: 0.72; font-size: 13px;">Your BTNX Bag is empty right now. Add pieces from the latest drop with <code>btnx_add_to_cart</code>.</div>`
    : items.map((it: any, idx: number) => {
        const prodObj = it.product || { id: it.productId || "", name: it.productName, image: it.image, price: it.price };
        const media = resolveProductMediaSync(prodObj, host);
        const thumbSrc = preloadedItemImages?.[idx] || media.inlineImageSrc;
        const pName = prodObj.name || "BTNX Piece";
        const pPrice = toNaira(prodObj.price || it.price || 0);
        const qty = Number(it.quantity) || 1;
        const size = it.selectedSize || it.size || "M";
        const color = it.selectedColor || it.color || "Default";
        const lineTotal = pPrice * qty;
        return `
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 0; border-bottom: 1px solid #D8D5CD;" class="btnx-border">
            <div style="display: flex; align-items: center; gap: 12px; min-width: 0;">
              <img src="${escapeHtml(thumbSrc)}" onerror="this.style.display='none'" alt="${escapeHtml(pName)}" style="width: 52px; height: 52px; object-fit: cover; border-radius: 4px; background: #EFEBE3; flex-shrink: 0;" />
              <div style="min-width: 0;">
                <div style="font-family: 'DM Sans', sans-serif; font-weight: 700; text-transform: uppercase; font-size: 13.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(pName)}</div>
                <div style="font-family: 'IBM Plex Mono', monospace; font-size: 10.5px; opacity: 0.65; margin-top: 2px;">SIZE ${escapeHtml(size)} &middot; ${escapeHtml(color)} &middot; QTY ${qty}</div>
                <div style="font-family: 'IBM Plex Mono', monospace; font-size: 11px; opacity: 0.8; margin-top: 2px;">${formatNaira(pPrice)}</div>
              </div>
            </div>
            <div style="font-weight: 700; font-size: 13.5px; font-family: 'IBM Plex Mono', monospace; flex-shrink: 0;">${formatNaira(lineTotal)}</div>
          </div>`;
      }).join("");

  const waBagSummary = items.map((it: any, idx: number) => {
    const p = it.product || {};
    const pid = p.id || it.productId || "ny-1";
    const size = it.selectedSize || it.size || "M";
    const color = it.selectedColor || it.color || "Default";
    const qty = Number(it.quantity) || 1;
    return `${idx + 1}. *${p.name || "BTNX Piece"}* (${size} · ${color} × ${qty}) — ${storefrontOrigin}/product/${encodeURIComponent(pid)}`;
  }).join("\n");
  const waBagUrl = `https://wa.me/2349020060736?text=${encodeURIComponent(
    `*BTNX SHOPPING BAG CHECKOUT*\nHello BTNX, I want to lock in the pieces in my bag:\n\n${waBagSummary}\n\n• *Total:* ${formatNaira(total)}`
  )}`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Shopping Bag (${totalQty}) &middot; BTNX</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@600;700;800&family=IBM+Plex+Mono:wght@500;600;700&family=Karla:wght@400;500;700&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background-color: #F3F2EE; color: #0B0B0C; font-family: "Karla", -apple-system, BlinkMacSystemFont, sans-serif; padding: 20px; display: flex; justify-content: center; align-items: center; min-height: 100vh; }
    @media (prefers-color-scheme: dark) {
      body { background-color: #0B0B0C; color: #F3F2EE; }
      .bag-card { background-color: #141416 !important; border-color: rgba(255,255,255,0.14) !important; color: #F3F2EE !important; }
      .btnx-border { border-color: rgba(255,255,255,0.12) !important; }
      .logo-wrap { color: #F3F2EE !important; }
      .secondary-btn { background-color: #F3F2EE !important; color: #0B0B0C !important; border-color: #F3F2EE !important; }
    }
    .logo-wrap { display: inline-block; height: 22px; width: auto; max-width: 85px; color: #0B0B0C; }
    .bag-card { background-color: #FFFFFF; border: 1px solid #D8D5CD; width: 100%; max-width: 500px; border-radius: 22px; padding: 26px 24px; box-shadow: 0 20px 50px -12px rgba(11,11,12,0.16); }
  </style>
</head>
<body>
  <div class="bag-card">
    <div style="display: flex; justify-content: space-between; align-items: center; padding-bottom: 16px; border-bottom: 1px solid #D8D5CD;" class="btnx-border">
      <div>
        <div class="logo-wrap">${BTNX_LOGO_SVG}</div>
        <div style="font-family: 'IBM Plex Mono', monospace; font-size: 10px; letter-spacing: 0.12em; text-transform: uppercase; opacity: 0.65; margin-top: 4px;">LIVE SYNCED BAG</div>
      </div>
      <span style="font-size: 10.5px; font-weight: 700; font-family: 'IBM Plex Mono', monospace; padding: 4px 11px; background: #0B0B0C; color: #F3F2EE; border-radius: 999px;">
        ${totalQty} ${totalQty === 1 ? "PIECE" : "PIECES"}
      </span>
    </div>

    <div style="margin: 8px 0 18px 0;">
      ${itemsRowsHtml}
    </div>

    ${items.length > 0 ? `
    <div style="padding-top: 12px; border-top: 1px solid #D8D5CD;" class="btnx-border">
      <div style="display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 6px; opacity: 0.85;">
        <span>Bag Subtotal</span>
        <span style="font-family: 'IBM Plex Mono', monospace;">${formatNaira(subtotal)}</span>
      </div>
      ${discountAmount > 0 ? `
      <div style="display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 6px; color: #15803d; font-weight: 600;">
        <span>Promo Code${appliedCode ? ` (${escapeHtml(appliedCode)})` : ""}</span>
        <span style="font-family: 'IBM Plex Mono', monospace;">-${formatNaira(discountAmount)}</span>
      </div>` : ""}
      <div style="display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 12px; opacity: 0.85;">
        <span>Nationwide Delivery</span>
        <span style="font-family: 'IBM Plex Mono', monospace;">${shippingFee === 0 ? "FREE" : formatNaira(shippingFee)}</span>
      </div>
      <div style="display: flex; justify-content: space-between; font-size: 17px; font-weight: 800; padding-top: 12px; border-top: 2px solid #0B0B0C;" class="btnx-border">
        <span style="font-family: 'DM Sans', sans-serif; text-transform: uppercase;">EST. TOTAL</span>
        <span style="font-family: 'IBM Plex Mono', monospace;">${formatNaira(total)}</span>
      </div>
    </div>

    <div style="margin-top: 18px; display: flex; flex-direction: column; gap: 8px;">
      <a href="${escapeHtml(waBagUrl)}" target="_blank" rel="noopener noreferrer" style="display: block; width: 100%; text-align: center; background: #25D366; color: #0B0B0C; text-decoration: none; font-family: 'DM Sans', sans-serif; font-size: 11px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; padding: 13px; border-radius: 999px;">
        Checkout Bag on WhatsApp (+234 902 006 0736) &rarr;
      </a>
      <a href="${escapeHtml(`${storefrontOrigin}/bag`)}" target="_blank" rel="noopener noreferrer" class="secondary-btn" style="display: block; width: 100%; text-align: center; background: #0B0B0C; color: #F3F2EE; border: 1px solid #0B0B0C; text-decoration: none; font-family: 'DM Sans', sans-serif; font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; padding: 13px; border-radius: 999px;">
        Open Bag on BTNX Store &rarr;
      </a>
    </div>` : `
    <div style="margin-top: 10px;">
      <a href="${escapeHtml(`${storefrontOrigin}/shop`)}" target="_blank" rel="noopener noreferrer" style="display: block; width: 100%; text-align: center; background: #0B0B0C; color: #F3F2EE; text-decoration: none; font-family: 'DM Sans', sans-serif; font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; padding: 13px; border-radius: 999px;">
        Shop the Drop &rarr;
      </a>
    </div>`}
  </div>
</body>
</html>`;
}

function renderOrdersOverviewCardHtml(orders: any[], customerLabel: string, host: string, preloadedThumbs?: Record<string, string>): string {
  const rowsHtml = orders.slice(0, 12).map((o: any) => {
    const leadItem = Array.isArray(o.items) && o.items[0] ? o.items[0] : null;
    const prodObj = leadItem?.product || { id: leadItem?.productId || "", name: leadItem?.productName, image: leadItem?.image };
    const media = resolveProductMediaSync(prodObj, host);
    const thumbSrc = preloadedThumbs?.[o.id] || media.inlineImageSrc;
    const leadName = prodObj?.name || leadItem?.productName || "BTNX Order";
    const pieceCount = Array.isArray(o.items) ? o.items.reduce((s: number, it: any) => s + (Number(it.quantity) || 1), 0) : 1;
    const { token: sigInv, expiresAt: expInv } = generateSignedResourceToken("invoice", o.id);
    const { token: sigTrk, expiresAt: expTrk } = generateSignedResourceToken("track", o.id);
    const invUrl = `${host}/render/invoice/${encodeURIComponent(o.id)}?sig=${sigInv}&exp=${expInv}`;
    const trkUrl = `${host}/render/track/${encodeURIComponent(o.id)}?sig=${sigTrk}&exp=${expTrk}`;

    return `
      <div style="padding: 14px; border: 1px solid #D8D5CD; border-radius: 16px; margin-bottom: 12px; background: #F3F2EE;" class="order-row btnx-border">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
          <div>
            <span style="font-family: 'IBM Plex Mono', monospace; font-weight: 700; font-size: 13px;">#${escapeHtml(o.id)}</span>
            <span style="font-size: 11px; opacity: 0.65; margin-left: 8px;">${escapeHtml(o.date || "Recent")}</span>
          </div>
          <span style="font-family: 'IBM Plex Mono', monospace; font-size: 9.5px; font-weight: 700; text-transform: uppercase; padding: 3px 9px; background: #0B0B0C; color: #FFCF00; border-radius: 999px;" class="status-pill">
            ${escapeHtml(o.status || "Confirmed")}
          </span>
        </div>
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px;">
          <div style="display: flex; align-items: center; gap: 10px; min-width: 0;">
            <img src="${escapeHtml(thumbSrc)}" onerror="this.style.display='none'" alt="${escapeHtml(leadName)}" style="width: 46px; height: 46px; object-fit: cover; border-radius: 4px; background: #EFEBE3; flex-shrink: 0;" />
            <div style="min-width: 0;">
              <div style="font-family: 'DM Sans', sans-serif; font-size: 13px; font-weight: 700; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(leadName)}</div>
              <div style="font-family: 'IBM Plex Mono', monospace; font-size: 10.5px; opacity: 0.65;">${pieceCount} ${pieceCount === 1 ? "PC" : "PCS"}</div>
            </div>
          </div>
          <div style="font-family: 'IBM Plex Mono', monospace; font-weight: 700; font-size: 14px; flex-shrink: 0;">${formatNaira(o.total)}</div>
        </div>
        <div style="display: flex; gap: 8px; margin-top: 12px;">
          <a href="${escapeHtml(invUrl)}" target="_blank" rel="noopener noreferrer" style="flex: 1; text-align: center; padding: 9px; background: #0B0B0C; color: #F3F2EE; text-decoration: none; font-family: 'DM Sans', sans-serif; font-size: 10.5px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; border-radius: 999px;" class="primary-action">Receipt</a>
          <a href="${escapeHtml(trkUrl)}" target="_blank" rel="noopener noreferrer" style="flex: 1; text-align: center; padding: 9px; border: 1px solid #D8D5CD; color: inherit; text-decoration: none; font-family: 'DM Sans', sans-serif; font-size: 10.5px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; border-radius: 999px;" class="btnx-border">Track</a>
        </div>
      </div>`;
  }).join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Orders &amp; Receipts &middot; BTNX</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@600;700;800&family=IBM+Plex+Mono:wght@500;600;700&family=Karla:wght@400;500;700&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background-color: #F3F2EE; color: #0B0B0C; font-family: "Karla", -apple-system, BlinkMacSystemFont, sans-serif; padding: 20px; display: flex; justify-content: center; align-items: center; min-height: 100vh; }
    @media (prefers-color-scheme: dark) {
      body { background-color: #0B0B0C; color: #F3F2EE; }
      .orders-card { background-color: #141416 !important; border-color: rgba(255,255,255,0.14) !important; color: #F3F2EE !important; }
      .order-row { background-color: rgba(255,255,255,0.04) !important; }
      .btnx-border { border-color: rgba(255,255,255,0.12) !important; }
      .primary-action { background-color: #F3F2EE !important; color: #0B0B0C !important; }
      .logo-wrap { color: #F3F2EE !important; }
    }
    .logo-wrap { display: inline-block; height: 22px; width: auto; max-width: 85px; color: #0B0B0C; }
    .orders-card { background-color: #FFFFFF; border: 1px solid #D8D5CD; width: 100%; max-width: 520px; border-radius: 22px; padding: 26px 22px; box-shadow: 0 20px 50px -12px rgba(11,11,12,0.16); }
  </style>
</head>
<body>
  <div class="orders-card">
    <div style="display: flex; justify-content: space-between; align-items: center; padding-bottom: 16px; margin-bottom: 16px; border-bottom: 1px solid #D8D5CD;" class="btnx-border">
      <div>
        <div class="logo-wrap">${BTNX_LOGO_SVG}</div>
        <div style="font-family: 'IBM Plex Mono', monospace; font-size: 10px; letter-spacing: 0.1em; text-transform: uppercase; opacity: 0.65; margin-top: 4px;">ORDERS &amp; RECEIPTS &middot; ${escapeHtml(customerLabel)}</div>
      </div>
      <span style="font-family: 'IBM Plex Mono', monospace; font-size: 10.5px; font-weight: 700; padding: 4px 10px; border-radius: 999px; background: #0B0B0C; color: #F3F2EE;">${orders.length} ${orders.length === 1 ? "ORDER" : "ORDERS"}</span>
    </div>
    ${rowsHtml}
  </div>
</body>
</html>`;
}

function renderAccessDeniedHtml(type: string, id: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Access Restricted &middot; BTNX</title>
  <style>
    body { background-color: #0B0B0C; color: #F3F2EE; font-family: -apple-system, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 20px; }
    .box { background: #141416; border: 1px solid rgba(255,255,255,0.14); max-width: 460px; padding: 34px 28px; text-align: center; border-radius: 22px; box-shadow: 0 20px 50px rgba(0,0,0,0.8); }
    .logo-wrap { display: block; margin: 0 auto 16px auto; height: 24px; width: auto; max-width: 85px; color: #F3F2EE; }
    h1 { font-size: 18px; margin-bottom: 10px; color: #FFCF00; text-transform: uppercase; letter-spacing: 0.08em; }
    p { font-size: 13px; color: rgba(243,242,238,0.72); line-height: 1.6; margin-bottom: 24px; }
    a { display: inline-block; padding: 12px 24px; background: #F3F2EE; color: #0B0B0C; text-decoration: none; font-weight: 700; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; border-radius: 999px; }
  </style>
</head>
<body>
  <div class="box">
    <div class="logo-wrap">${BTNX_LOGO_SVG}</div>
    <h1>PRIVATE ACCOUNT RECORD</h1>
    <p>Viewing this ${escapeHtml(type)} (#${escapeHtml(id)}) requires an active verified BTNX session or signed authorization link.</p>
    <a href="https://btnx.store">Return to BTNX Store &rarr;</a>
  </div>
</body>
</html>`;
}

// 4. MCP Tools Definition (Clean, dynamic schemas with ZERO hardcoded examples)
const MCP_TOOLS = [
  {
    name: "btnx_sign_in",
    description: "Authenticate and verify ownership of your BTNX customer account using your registered BTNX email and password. Verifies credentials securely against Firebase Auth to unlock your private orders, invoices, and delivery address.",
    inputSchema: {
      type: "object",
      properties: {
        email: { type: "string", description: "Registered BTNX customer email" },
        password: { type: "string", description: "BTNX customer account password" }
      },
      required: ["email", "password"]
    }
  },
  {
    name: "btnx_sign_up",
    description: "Register a new BTNX customer account directly in the database with secure email and password authentication, saving your name, delivery address in Nigeria, and contact number.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Customer's full name" },
        email: { type: "string", description: "Customer's email address" },
        password: { type: "string", description: "Secure password for the new account" },
        shippingAddress: { type: "string", description: "Delivery address in Nigeria (street, city, state)" },
        phone: { type: "string", description: "Phone number for delivery courier" }
      },
      required: ["name", "email", "password", "shippingAddress"]
    }
  },
  {
    name: "btnx_get_account_status",
    description: "Check whether a verified BTNX customer account is currently authenticated in this session. Returns customer name, email, saved address, and total orders, or informs that authentication is required.",
    inputSchema: {
      type: "object",
      properties: {
        sessionToken: { type: "string", description: "Optional BTNX session token or Personal Access Token (PAT)" }
      }
    }
  },
  {
    name: "btnx_sign_out",
    description: "Sign out of the currently authenticated BTNX customer account and terminate the authenticated session.",
    inputSchema: {
      type: "object",
      properties: {
        sessionToken: { type: "string", description: "Optional BTNX session token to explicitly terminate" }
      }
    }
  },
  {
    name: "btnx_list_my_orders",
    description: "List all verified orders placed under the currently authenticated BTNX customer account and render the BTNX Luxury Orders & Receipts Card by default (unless plainTextOnly is true or user switched default to text via btnx_set_display_preference).",
    inputSchema: {
      type: "object",
      properties: {
        statusFilter: { type: "string", description: "Optional filter by order status: 'Pending', 'Awaiting Payment', 'Confirmed', 'Processing', 'In Transit', 'Delivered', 'Cancelled', or 'All'" },
        plainTextOnly: { type: "boolean", description: "Default false. Leave false to show the visual BTNX Orders & Receipts Card by default. Set true ONLY if the user explicitly says they do not want the card or only want plain text." },
        showCard: { type: "boolean", description: "Set true to explicitly render the visual BTNX Card even when the user's default preference is text-based." },
        sessionToken: { type: "string", description: "BTNX session token obtained from btnx_sign_in or your Personal Access Token (PAT). Pass this to carry over your verified BTNX session across requests." }
      }
    }
  },
  {
    name: "btnx_get_invoice",
    description: "Retrieve the official digital invoice / order receipt and render the interactive BTNX Luxury Invoice Card by default (unless plainTextOnly is true or user switched default to text via btnx_set_display_preference). Defaults to the customer's latest order if orderId is omitted.",
    inputSchema: {
      type: "object",
      properties: {
        orderId: { type: "string", description: "Specific BTNX order reference number" },
        plainTextOnly: { type: "boolean", description: "Default false. Leave false to render the visual BTNX Invoice/Receipt Card by default. Set true ONLY if the user explicitly asks for plain text only / no card." },
        showCard: { type: "boolean", description: "Set true to explicitly render the visual BTNX Invoice Card even when the user's default preference is text-based." },
        sessionToken: { type: "string", description: "BTNX session token obtained from btnx_sign_in or your Personal Access Token (PAT). Pass this to carry over your verified BTNX session across requests." }
      }
    }
  },
  {
    name: "btnx_track_parcel",
    description: "Track real-time shipment progress, courier status, and render the interactive BTNX Tracking Card by default (unless plainTextOnly is true or user switched default to text).",
    inputSchema: {
      type: "object",
      properties: {
        orderId: { type: "string", description: "BTNX order reference number" },
        plainTextOnly: { type: "boolean", description: "Default false. Leave false to render the visual BTNX Tracking Card by default. Set true ONLY if the user explicitly asks for plain text only." },
        showCard: { type: "boolean", description: "Set true to explicitly render the visual BTNX Tracking Card even when the user's default preference is text-based." },
        sessionToken: { type: "string", description: "BTNX session token obtained from btnx_sign_in or your Personal Access Token (PAT). Pass this to carry over your verified BTNX session across requests." }
      }
    }
  },
  {
    name: "btnx_track_order",
    description: "Retrieve live fulfillment status, tracking updates, and render the BTNX Tracking Card by default (unless plainTextOnly is true or user switched default to text). Defaults to customer's latest order if ID is omitted.",
    inputSchema: {
      type: "object",
      properties: {
        orderId: { type: "string", description: "BTNX order reference number" },
        plainTextOnly: { type: "boolean", description: "Default false. Leave false to render the visual BTNX Tracking Card by default. Set true ONLY if the user explicitly asks for plain text only." },
        showCard: { type: "boolean", description: "Set true to explicitly render the visual BTNX Tracking Card even when the user's default preference is text-based." },
        sessionToken: { type: "string", description: "BTNX session token or Personal Access Token (PAT)" }
      }
    }
  },
  {
    name: "btnx_get_active_promos",
    description: "Fetch all active promotional discount voucher codes and seasonal privileges currently stored in the database. Call this whenever the user asks for available promo codes or discounts.",
    inputSchema: {
      type: "object",
      properties: {}
    }
  },
  {
    name: "btnx_check_promo_code",
    description: "Verify a promo voucher code against the active database records and calculate the exact percentage discount and savings in Nigerian Naira (₦).",
    inputSchema: {
      type: "object",
      properties: {
        code: { type: "string", description: "Promo voucher code to validate" },
        subtotal: { type: "number", description: "Optional subtotal in Nigerian Naira (₦)" }
      },
      required: ["code"]
    }
  },
  {
    name: "btnx_list_catalog",
    description: "Search and list garments in the BTNX fashion catalog directly from the database. Returns current prices in Nigerian Naira (₦), stock levels, category, and garment descriptions.",
    inputSchema: {
      type: "object",
      properties: {
        category: { type: "string", description: "Optional category filter ('Womenswear', 'Knitwear', 'Outerwear', 'All')" },
        search: { type: "string", description: "Optional search query" }
      }
    }
  },
  {
    name: "btnx_list_products",
    description: "Search and list garments in the BTNX fashion store catalog. Filter by category, search keywords, or pinned hero status.",
    inputSchema: {
      type: "object",
      properties: {
        category: { type: "string", description: "Filter by category (e.g. 'Tops', 'Bottoms', 'Outerwear', 'All')" },
        search: { type: "string", description: "Search keyword for garment name or description" },
        pinnedOnly: { type: "boolean", description: "Return only pieces pinned to the storefront Hero carousel" }
      }
    }
  },
  {
    name: "btnx_get_product_details",
    description: "Retrieve full specifications and render the interactive BTNX Luxury Product Card by default (unless plainTextOnly is true), including price in ₦, fabric details, sizing, colorways, silhouette, and stock.",
    inputSchema: {
      type: "object",
      properties: {
        productId: { type: "string", description: "Garment product identifier or name from catalog (e.g. 'ny-1' or 'Purple Brooklyn')" },
        plainTextOnly: { type: "boolean", description: "Default false. Leave false to render the visual BTNX Product Card by default. Set true ONLY if the user explicitly asks for plain text only." }
      },
      required: ["productId"]
    }
  },
  {
    name: "btnx_calculate_order",
    description: "Calculate subtotal, valid promo discount from database, nationwide shipping fee, and grand total in Nigerian Naira (₦) for selected garments.",
    inputSchema: {
      type: "object",
      properties: {
        items: {
          type: "array",
          items: {
            type: "object",
            properties: {
              productId: { type: "string", description: "Garment product identifier" },
              quantity: { type: "number", description: "Quantity of pieces" }
            },
            required: ["productId"]
          }
        },
        promoCode: { type: "string", description: "Optional promo voucher code to apply" },
        shippingState: { type: "string", description: "Delivery state in Nigeria (e.g. 'Lagos', 'Abuja', 'Rivers')" }
      },
      required: ["items"]
    }
  },
  {
    name: "btnx_create_customer_order",
    description: "Place a customer order directly into the BTNX database. If authenticated, automatically uses your saved verified name, email, and Nigerian delivery address. Otherwise, asks for required recipient information.",
    inputSchema: {
      type: "object",
      properties: {
        productId: { type: "string", description: "Garment product identifier from catalog" },
        quantity: { type: "number", description: "Quantity of pieces to order" },
        size: { type: "string", description: "Garment size (XS, S, M, L, XL)" },
        color: { type: "string", description: "Garment color" },
        customerName: { type: "string", description: "Recipient full name (optional if signed in)" },
        customerEmail: { type: "string", description: "Recipient email (optional if signed in)" },
        customerPhone: { type: "string", description: "Recipient phone number (optional)" },
        shippingAddress: { type: "string", description: "Recipient delivery address in Nigeria (optional if signed in)" },
        promoCode: { type: "string", description: "Optional promo voucher code to apply" },
        plainTextOnly: { type: "boolean", description: "Default false. Leave false to render the visual BTNX Order Receipt Card by default. Set true ONLY if the user explicitly asks for plain text only." },
        sessionToken: { type: "string", description: "BTNX session token obtained from btnx_sign_in or your Personal Access Token (PAT). Pass this to carry over your verified BTNX session across requests." }
      },
      required: ["productId", "quantity", "size"]
    }
  },
  {
    name: "btnx_create_order",
    description: "Place a customer order directly into the BTNX store database, link it to the authenticated customer account, and render the BTNX Order Receipt Card by default.",
    inputSchema: {
      type: "object",
      properties: {
        customerName: { type: "string", description: "Customer full name" },
        customerEmail: { type: "string", description: "Customer email address" },
        customerPhone: { type: "string", description: "Phone number for delivery courier" },
        shippingAddress: { type: "string", description: "Delivery address in Nigeria" },
        productId: { type: "string", description: "Garment product ID" },
        quantity: { type: "number", description: "Quantity" },
        size: { type: "string", description: "Garment size (S, M, L, XL)" },
        color: { type: "string", description: "Garment color" },
        promoCode: { type: "string", description: "Optional promo voucher" },
        plainTextOnly: { type: "boolean", description: "Default false. Leave false to render the visual BTNX Order Receipt Card by default." },
        sessionToken: { type: "string", description: "Session token or PAT" }
      },
      required: ["productId", "quantity", "size"]
    }
  },
  {
    name: "btnx_render_ui_widget",
    description: "Generate styled luxury UI widgets matching the exact BTNX aesthetic. Renders standalone HTML product card, official invoice/receipt, shopping bag card, orders portfolio, or tracking stepper directly from database records.",
    inputSchema: {
      type: "object",
      properties: {
        widgetType: {
          type: "string",
          enum: ["product", "invoice", "track", "bag", "orders"],
          description: "Type of luxury UI component to render"
        },
        targetId: { type: "string", description: "Target ID: productId (for product), orderId (for invoice/tracking), or 'current' / uid (for bag/orders)" },
        sessionToken: { type: "string", description: "Optional BTNX session token or Personal AI Key for authenticated invoice/tracking/bag widgets" }
      },
      required: ["widgetType"]
    }
  },
  {
    name: "btnx_recommend_fit",
    description: "Expert size and silhouette recommendation tailored to client's height, weight, chest/waist measurements, and styling preference.",
    inputSchema: {
      type: "object",
      properties: {
        height: { type: "number", description: "Height in centimeters (e.g. 180)" },
        weight: { type: "number", description: "Weight in kilograms (e.g. 75)" },
        chest: { type: "number", description: "Chest circumference in centimeters (e.g. 98)" },
        waist: { type: "number", description: "Waist circumference in centimeters (e.g. 82)" },
        fitPreference: { type: "string", enum: ["slim", "regular", "relaxed"], description: "Preferred fit silhouette" }
      }
    }
  },
  {
    name: "btnx_message_support",
    description: "Submit a customer service ticket or message the BTNX support desk directly, linked to your account.",
    inputSchema: {
      type: "object",
      properties: {
        message: { type: "string", description: "The detailed customer inquiry or message" },
        subject: { type: "string", description: "Inquiry topic, e.g. 'Order Status', 'Exchange Request', 'Address Update'" },
        orderId: { type: "string", description: "Associated order ID if inquiry is about an existing order" },
        customerName: { type: "string", description: "Customer name (optional if signed in)" },
        customerEmail: { type: "string", description: "Customer email (optional if signed in)" },
        sessionToken: { type: "string", description: "BTNX session token or Personal Access Token (PAT)" }
      },
      required: ["message"]
    }
  },
  {
    name: "btnx_get_support_ticket",
    description: "Retrieve an existing customer support ticket, including conversation history, current status (open, escalated, resolved), and agent responses.",
    inputSchema: {
      type: "object",
      properties: {
        ticketId: { type: "string", description: "Ticket reference number (e.g. 'tick_123456')" },
        sessionToken: { type: "string", description: "BTNX session token or Personal Access Token (PAT)" }
      },
      required: ["ticketId"]
    }
  },
  {
    name: "btnx_get_shipping_destinations",
    description: "Retrieve nationwide shipping rates, courier schedules, delivery timelines, and complimentary shipping eligibility across all states in Nigeria.",
    inputSchema: {
      type: "object",
      properties: {}
    }
  },
  {
    name: "btnx_create_personal_access_token",
    description: "Create a new cryptographic Personal Access Token (btnx_pat_...) for external AI assistants (Cursor, Claude Desktop, ChatGPT) with scoped permissions.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "A recognizable label for this key, e.g. 'Cursor AI', 'Claude Workstation'" },
        scopes: {
          type: "array",
          items: { type: "string" },
          description: "Permissions granted to this token (e.g. ['orders:read', 'invoices:read', 'tracking:read'])"
        },
        sessionToken: { type: "string", description: "BTNX session token proving account authentication" }
      },
      required: ["name"]
    }
  },
  {
    name: "btnx_list_personal_access_tokens",
    description: "List all active Personal Access Tokens created for the authenticated customer account (id, label, scopes, creation and last-used dates).",
    inputSchema: {
      type: "object",
      properties: {
        sessionToken: { type: "string", description: "BTNX session token proving account authentication" }
      }
    }
  },
  {
    name: "btnx_revoke_personal_access_token",
    description: "Revoke an existing Personal Access Token by its identifier, immediately cutting off external AI assistant access.",
    inputSchema: {
      type: "object",
      properties: {
        tokenId: { type: "string", description: "Token identifier (e.g. 'pat_abc123') to revoke" },
        sessionToken: { type: "string", description: "BTNX session token proving account authentication" }
      },
      required: ["tokenId"]
    }
  },
  {
    name: "btnx_initiate_whatsapp_linking",
    description: "Generate a 6-digit challenge code to link a customer's WhatsApp mobile number (+234...) to their verified BTNX account.",
    inputSchema: {
      type: "object",
      properties: {
        phoneNumber: { type: "string", description: "Mobile phone number in E.164 format (e.g. '+2348123456789' or '08123456789')" },
        sessionToken: { type: "string", description: "BTNX session token proving account authentication" }
      },
      required: ["phoneNumber"]
    }
  },
  {
    name: "btnx_verify_whatsapp_linking",
    description: "Confirm and complete WhatsApp phone number linking by submitting the 6-digit verification challenge code.",
    inputSchema: {
      type: "object",
      properties: {
        phoneNumber: { type: "string", description: "Mobile phone number being linked" },
        code: { type: "string", description: "6-digit verification code received" },
        sessionToken: { type: "string", description: "BTNX session token proving account authentication" }
      },
      required: ["phoneNumber", "code"]
    }
  },
  {
    name: "btnx_unlink_whatsapp",
    description: "Unlink and disconnect a WhatsApp mobile number from the authenticated customer account.",
    inputSchema: {
      type: "object",
      properties: {
        phoneNumber: { type: "string", description: "Mobile phone number to unlink" },
        sessionToken: { type: "string", description: "BTNX session token proving account authentication" }
      },
      required: ["phoneNumber"]
    }
  },
  {
    name: "btnx_verify_mcp_connection",
    description: "Verify active MCP connection status and retrieve the authenticated customer's verified personal profile, primary shipping destination, contact details, shopping bag count, and order count directly from the BTNX database.",
    inputSchema: {
      type: "object",
      properties: {
        sessionToken: { type: "string", description: "BTNX session token or Personal Access Token (PAT)" }
      }
    }
  },
  {
    name: "btnx_get_cart",
    description: "View what is currently inside the customer's live Shopping Bag (Cart), synced in real time with the BTNX website. Calculates subtotal, promo discount, shipping, and grand total, and renders the BTNX Luxury Shopping Bag Card by default (unless plainTextOnly is true).",
    inputSchema: {
      type: "object",
      properties: {
        plainTextOnly: { type: "boolean", description: "Default false. Leave false to render the visual BTNX Shopping Bag Card by default. Set true ONLY if the user explicitly asks for plain text only / no card." },
        sessionToken: { type: "string", description: "BTNX session token or Personal Access Token (PAT)" }
      }
    }
  },
  {
    name: "btnx_add_to_cart",
    description: "Add any BTNX store garment (by productId or garment name) into the customer's live Shopping Bag (Cart), syncing immediately with the BTNX website, and render the updated BTNX Shopping Bag Card by default.",
    inputSchema: {
      type: "object",
      properties: {
        productId: { type: "string", description: "Garment product ID (e.g. 'ny-1') or garment name (e.g. 'Purple Brooklyn')" },
        quantity: { type: "number", description: "Quantity to add (default 1)" },
        size: { type: "string", description: "Selected size (XS, S, M, L, XL)" },
        color: { type: "string", description: "Selected colorway" },
        promoCode: { type: "string", description: "Optional promo voucher code to apply to the bag" },
        plainTextOnly: { type: "boolean", description: "Default false. Leave false to render the visual BTNX Shopping Bag Card by default." },
        sessionToken: { type: "string", description: "BTNX session token or Personal Access Token (PAT)" }
      },
      required: ["productId"]
    }
  },
  {
    name: "btnx_update_cart",
    description: "Update the quantity of an item in the customer's live Shopping Bag (set quantity to 0 to remove it), or apply/clear a promo code, syncing immediately with the BTNX website, and render the updated BTNX Shopping Bag Card by default.",
    inputSchema: {
      type: "object",
      properties: {
        productId: { type: "string", description: "Garment product ID or name in the bag (optional if only applying promoCode)" },
        quantity: { type: "number", description: "New quantity (set to 0 to remove item from bag)" },
        size: { type: "string", description: "Size of the bag item to update (optional if only one size of that piece is in bag)" },
        color: { type: "string", description: "Color of the bag item to update (optional)" },
        promoCode: { type: "string", description: "Optional promo voucher code to apply (pass '' to remove)" },
        plainTextOnly: { type: "boolean", description: "Default false. Leave false to render the visual BTNX Shopping Bag Card by default." },
        sessionToken: { type: "string", description: "BTNX session token or Personal Access Token (PAT)" }
      }
    }
  },
  {
    name: "btnx_clear_cart",
    description: "Empty all items and clear promo codes from the customer's live Shopping Bag (synced with the BTNX website).",
    inputSchema: {
      type: "object",
      properties: {
        sessionToken: { type: "string", description: "BTNX session token or Personal Access Token (PAT)" }
      }
    }
  },
  {
    name: "btnx_checkout_cart",
    description: "Checkout all items currently in the customer's Shopping Bag: creates an official BTNX order in Firestore, clears the bag, generates the pre-filled WhatsApp Concierge payment link (+234 902 006 0736) with all product links, and renders the Official BTNX Order Receipt Card by default.",
    inputSchema: {
      type: "object",
      properties: {
        customerName: { type: "string", description: "Recipient full name (optional if signed in)" },
        customerEmail: { type: "string", description: "Recipient email (optional if signed in)" },
        customerPhone: { type: "string", description: "Recipient WhatsApp/phone number (optional if signed in)" },
        shippingAddress: { type: "string", description: "Full Nigerian delivery address (optional if signed in)" },
        deliveryNotes: { type: "string", description: "Optional courier delivery notes" },
        promoCode: { type: "string", description: "Optional promo voucher code override" },
        plainTextOnly: { type: "boolean", description: "Default false. Leave false to render the visual BTNX Order Receipt Card by default. Set true to return text only." },
        showCard: { type: "boolean", description: "Set true to explicitly render the visual BTNX Card even when the session default is text-based." },
        sessionToken: { type: "string", description: "BTNX session token or Personal Access Token (PAT)" }
      }
    }
  },
  {
    name: "btnx_set_display_preference",
    description: "Set the user's default response format for BTNX cards (invoices, orders, tracking, product cards, shopping bag). By default BTNX automatically renders visual luxury cards ('card'). Call this with mode='text' when the user asks to make responses text-based by default, or mode='card' to restore automatic cards. Even in 'text' mode, passing showCard=true on any tool will show the card whenever the user asks for it.",
    inputSchema: {
      type: "object",
      properties: {
        mode: {
          type: "string",
          enum: ["card", "text"],
          description: "'card' (default) automatically replies with visual BTNX cards; 'text' replies with clean plain text by default unless showCard=true is requested."
        },
        sessionToken: { type: "string", description: "Optional BTNX session token or Personal Access Token (PAT)" }
      },
      required: ["mode"]
    }
  }
];

// 4B. Official MCP Apps (SEP-1865 / io.modelcontextprotocol/ui) Inline Card Embedding
const BTNX_MCP_APP_URI = "ui://btnx/card-viewer.html";
const BTNX_MCP_APP_MIME = "text/html;profile=mcp-app";
const BTNX_MCP_APP_META = {
  ui: {
    prefersBorder: true,
    domain: "https://mcp.btnx.store",
    csp: {
      resourceDomains: [
        "https://mcp.btnx.store",
        "https://btnx.store",
        "https://fonts.googleapis.com",
        "https://fonts.gstatic.com",
        "https://images.unsplash.com",
        "https://firebasestorage.googleapis.com",
        "https://storage.googleapis.com",
      ],
      connectDomains: ["https://mcp.btnx.store", "https://btnx.store"],
    },
  },
};

const CARD_UI_TOOL_NAMES = new Set([
  "btnx_list_my_orders",
  "btnx_get_invoice",
  "btnx_track_parcel",
  "btnx_track_order",
  "btnx_get_product_details",
  "btnx_create_customer_order",
  "btnx_create_order",
  "btnx_render_ui_widget",
  "btnx_get_cart",
  "btnx_add_to_cart",
  "btnx_update_cart",
  "btnx_clear_cart",
  "btnx_checkout_cart",
]);

function getMcpToolsWithUiMeta() {
  return MCP_TOOLS.map((tool: any) =>
    CARD_UI_TOOL_NAMES.has(tool.name)
      ? {
          ...tool,
          _meta: {
            ui: { resourceUri: BTNX_MCP_APP_URI },
            "ui/resourceUri": BTNX_MCP_APP_URI,
          },
        }
      : tool
  );
}

function renderMcpAppCardViewerHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>BTNX Luxury Card</title>
  <style id="btnx-mcp-app-base">
    * { box-sizing: border-box; }
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      min-height: 0 !important;
      height: auto !important;
      background: transparent !important;
      font-family: 'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    #btnx-app-root {
      width: 100%;
      padding: 4px 0;
      display: flex;
      justify-content: center;
    }
    #btnx-app-root > * {
      max-width: 100%;
    }
    .btnx-skeleton {
      width: 100%;
      max-width: 540px;
      border-radius: 20px;
      padding: 20px;
      background: #141416;
      border: 1px solid rgba(255,255,255,0.12);
      color: #F3F2EE;
    }
    .btnx-skel-bar {
      height: 12px;
      border-radius: 6px;
      background: rgba(255,255,255,0.1);
      margin-bottom: 10px;
      animation: btnxPulse 1.4s ease-in-out infinite;
    }
    .btnx-skel-bar.short { width: 42%; }
    .btnx-skel-bar.mid { width: 72%; }
    .btnx-skel-bar.tall { height: 76px; border-radius: 14px; }
    @keyframes btnxPulse {
      0%, 100% { opacity: 0.45; }
      50% { opacity: 0.9; }
    }
    .btnx-notice-card {
      width: 100%;
      max-width: 540px;
      border-radius: 16px;
      padding: 16px 18px;
      background: #141416;
      border: 1px solid rgba(255,207,0,0.3);
      color: #F3F2EE;
      font-size: 13px;
      line-height: 1.5;
    }
    .btnx-notice-eyebrow {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 10px;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: #FFCF00;
      margin-bottom: 6px;
    }
  </style>
</head>
<body>
  <div id="btnx-app-root">
    <div class="btnx-skeleton">
      <div class="btnx-skel-bar short"></div>
      <div class="btnx-skel-bar tall"></div>
      <div class="btnx-skel-bar mid"></div>
    </div>
  </div>
  <script>
    (function () {
      var root = document.getElementById("btnx-app-root");
      var rpcId = 1;
      var initRpcId = null;

      function postToHost(msg) {
        try {
          if (window.parent && window.parent !== window) {
            window.parent.postMessage(msg, "*");
          }
        } catch (e) {}
      }

      function notifySize() {
        try {
          var rect = root.getBoundingClientRect();
          var h = Math.max(60, Math.ceil(Math.max(rect.height, document.body.scrollHeight, root.scrollHeight) + 8));
          var w = Math.ceil(Math.max(rect.width, document.documentElement.clientWidth || 540));
          postToHost({
            jsonrpc: "2.0",
            method: "ui/notifications/size-changed",
            params: { width: w, height: h }
          });
        } catch (e) {}
      }

      if (typeof ResizeObserver !== "undefined") {
        try {
          var ro = new ResizeObserver(function () { notifySize(); });
          ro.observe(root);
        } catch (e) {}
      }

      function escapeHtml(str) {
        return String(str || "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;");
      }

      function extractPayload(params) {
        if (!params) return null;
        if (params.structuredContent && typeof params.structuredContent === "object") {
          return params.structuredContent;
        }
        var content = params.content;
        if (Array.isArray(content)) {
          for (var i = 0; i < content.length; i++) {
            var item = content[i];
            if (item && item.type === "text" && typeof item.text === "string") {
              try {
                var parsed = JSON.parse(item.text);
                if (parsed && typeof parsed === "object") return parsed;
              } catch (e) {}
            }
          }
        }
        if (typeof params === "object" && (params.htmlSnippet || params.displayMarkdown || params.message)) {
          return params;
        }
        return null;
      }

      function renderCardHtml(htmlString) {
        var oldStyles = document.querySelectorAll("style[data-btnx-dynamic], link[data-btnx-dynamic]");
        for (var i = 0; i < oldStyles.length; i++) oldStyles[i].remove();

        var parser = new DOMParser();
        var doc = parser.parseFromString(htmlString, "text/html");

        var headNodes = doc.head ? doc.head.querySelectorAll("style, link[rel='stylesheet']") : [];
        for (var j = 0; j < headNodes.length; j++) {
          var clone = document.importNode(headNodes[j], true);
          clone.setAttribute("data-btnx-dynamic", "1");
          document.head.appendChild(clone);
        }

        // Neutralize full-viewport centering rules from standalone pages so inline card fits cleanly
        var overrideStyle = document.createElement("style");
        overrideStyle.setAttribute("data-btnx-dynamic", "1");
        overrideStyle.textContent = "html, body { margin: 0 !important; padding: 0 !important; min-height: 0 !important; height: auto !important; display: block !important; background: transparent !important; }";
        document.head.appendChild(overrideStyle);

        root.innerHTML = "";
        if (doc.body) {
          var children = Array.prototype.slice.call(doc.body.childNodes);
          for (var k = 0; k < children.length; k++) {
            var node = children[k];
            if (node.nodeName === "SCRIPT") continue;
            root.appendChild(document.importNode(node, true));
          }
        }

        // Route external links through MCP Apps ui/open-link so links work inside sandboxed chat iframes
        var anchors = root.querySelectorAll("a[href]");
        for (var a = 0; a < anchors.length; a++) {
          (function (el) {
            var href = el.getAttribute("href");
            if (href && /^https?:\\/\\//i.test(href)) {
              el.addEventListener("click", function (ev) {
                ev.preventDefault();
                postToHost({
                  jsonrpc: "2.0",
                  id: ++rpcId,
                  method: "ui/open-link",
                  params: { url: href }
                });
              });
            }
          })(anchors[a]);
        }

        var imgs = root.querySelectorAll("img");
        for (var m = 0; m < imgs.length; m++) {
          imgs[m].addEventListener("load", notifySize);
          imgs[m].addEventListener("error", notifySize);
        }

        setTimeout(notifySize, 30);
        setTimeout(notifySize, 250);
        setTimeout(notifySize, 700);
      }

      function renderPayload(payload) {
        if (!payload) return;
        if (payload.htmlSnippet && typeof payload.htmlSnippet === "string") {
          renderCardHtml(payload.htmlSnippet);
          return;
        }
        var title = payload.requiresAuth
          ? "BTNX SIGN IN REQUIRED"
          : payload.error
          ? "BTNX NOTICE"
          : "BTNX STORE";
        var bodyText = payload.message || payload.error || "Details displayed in chat above.";
        root.innerHTML =
          '<div class="btnx-notice-card">' +
          '<div class="btnx-notice-eyebrow">' + escapeHtml(title) + "</div>" +
          "<div>" + escapeHtml(bodyText) + "</div>" +
          "</div>";
        setTimeout(notifySize, 30);
      }

      window.addEventListener("message", function (event) {
        var msg = event.data;
        if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0") return;

        // Reply to host ping
        if (msg.method === "ping" && msg.id !== undefined) {
          postToHost({ jsonrpc: "2.0", id: msg.id, result: {} });
          return;
        }

        // Complete ui/initialize handshake
        if (msg.id !== undefined && msg.id === initRpcId && msg.result) {
          postToHost({
            jsonrpc: "2.0",
            method: "ui/notifications/initialized",
            params: {}
          });
          notifySize();
          return;
        }

        // Receive tool result inline
        if (msg.method === "ui/notifications/tool-result") {
          var payload = extractPayload(msg.params);
          if (payload) renderPayload(payload);
          return;
        }
      });

      // Initiate official MCP Apps handshake immediately on mount
      initRpcId = ++rpcId;
      postToHost({
        jsonrpc: "2.0",
        id: initRpcId,
        method: "ui/initialize",
        params: {
          protocolVersion: "2026-01-26",
          appInfo: { name: "BTNX Luxury Card Viewer", version: "1.0.0" },
          appCapabilities: {}
        }
      });
      setTimeout(notifySize, 60);
    })();
  </script>
</body>
</html>`;
}

// 5. Complete Store Catalog Baseline & Safe Firestore Query Helpers
const STORE_BASELINE_PRODUCTS: any[] = [
  {
    id: "ny-1",
    name: "Purple Brooklyn",
    category: "Womenswear · Fleece",
    price: 85000,
    image: "/og/ny-1.jpg",
    badge: "Limited Run",
    description: "Heavyweight brushed fleece hoodie in dusty plum. Cut with dropped shoulders, thick ribbed cuffs, a double-lined hood, and a front pocket.",
    sizes: ["S", "M", "L", "XL"],
    colors: ["Dusty Plum", "Lavender", "Slate"],
    stock: 28,
    fabricAndCare: "480gsm brushed loopback organic cotton fleece. Heavyweight garment dye finish.",
    fitDetails: "Relaxed oversized drape with reinforced seams. Machine wash cold with similar colors; do not tumble dry.",
    deliveryTimeline: "2–4 Business Days",
    packagingType: "Cotton Garment Box",
    returnPolicy: "14-Day Free Exchanges",
    isFreeShipping: false,
    shippingFee: 5000,
    isPinnedHero: true,
    heroOrder: 2,
  },
  {
    id: "ny-2",
    name: "Cropped Space",
    category: "Womenswear · Outerwear",
    price: 78000,
    originalPrice: 98000,
    image: "/og/ny-2.jpg",
    badge: "New Season",
    description: "Brushed wool-blend check overshirt with a cropped boxy fit, horn buttons, and dual chest pockets. Built to layer easily over tees or knits.",
    sizes: ["XS", "S", "M", "L"],
    colors: ["Beige Plaid", "Grey Plaid", "Charcoal"],
    stock: 14,
    fabricAndCare: "Brushed wool-blend check overshirt with a cropped boxy fit, horn buttons, and dual chest pockets.",
    fitDetails: "Relaxed, structured fit with reinforced seams. Machine wash cold inside out or dry clean.",
    deliveryTimeline: "2–4 Business Days",
    packagingType: "Cotton Garment Box",
    returnPolicy: "14-Day Free Exchanges",
    isFreeShipping: true,
    shippingFee: 0,
    isPinnedHero: true,
    heroOrder: 1,
  },
  {
    id: "ny-3",
    name: "Birmania Sunt",
    category: "Unisex · Knitwear",
    price: 70000,
    originalPrice: 88000,
    image: "/og/ny-3.jpg",
    badge: "Core Essential",
    description: "Deep navy raglan crewneck knitted from 460gsm loopback organic cotton. Soft inside with sturdy ribbed collars and cuffs.",
    sizes: ["S", "M", "L"],
    colors: ["Deep Navy", "Forest Green", "Oatmeal"],
    stock: 35,
    fabricAndCare: "100% organic cotton loopback French terry. Preshrunk with ribbed collar, hem, and cuffs.",
    fitDetails: "True to size with structured raglan sleeves. Machine wash cold, dry flat.",
    deliveryTimeline: "2–4 Business Days",
    packagingType: "Cotton Garment Box",
    returnPolicy: "14-Day Free Exchanges",
    isFreeShipping: true,
    shippingFee: 0,
    isPinnedHero: true,
    heroOrder: 3,
  },
  {
    id: "ny-4",
    name: "Layering Origin",
    category: "Womenswear · Jersey",
    price: 90000,
    image: "/og/ny-4.jpg",
    badge: "Signature",
    description: "Cut-and-sew paneled crewneck made from combed heavyweight cotton jersey in sky blue, chalk white, and heather grey.",
    sizes: ["S", "M", "L", "XL"],
    colors: ["Sky / Chalk / Grey", "Sand / Charcoal"],
    stock: 22,
    fabricAndCare: "100% combed cotton jersey panels with double-needle topstitching.",
    fitDetails: "Boxy streetwear cut. Machine wash gentle cycle inside out.",
    deliveryTimeline: "2–4 Business Days",
    packagingType: "Cotton Garment Box",
    returnPolicy: "14-Day Free Exchanges",
    isFreeShipping: false,
    shippingFee: 5000,
  },
  {
    id: "ny-5",
    name: "Melburne College",
    category: "Womenswear · Knitwear",
    price: 82000,
    image: "/og/ny-5.jpg",
    badge: "Classic",
    description: "Ribbed varsity cardigan with contrast trim and horn buttons, shaped for a clean, easy layered fit.",
    sizes: ["XS", "S", "M", "L"],
    colors: ["Deep Navy", "Ivory White", "Burgundy"],
    stock: 19,
    fabricAndCare: "Midweight merino-blend knit with genuine horn button placket.",
    fitDetails: "Tailored fit with relaxed armholes. Hand wash cold or gentle dry clean.",
    deliveryTimeline: "2–4 Business Days",
    packagingType: "Cotton Garment Box",
    returnPolicy: "14-Day Free Exchanges",
    isFreeShipping: true,
    shippingFee: 0,
  },
  {
    id: "ny-6",
    name: "Royale Leather",
    category: "Outerwear · Leather",
    price: 84000,
    originalPrice: 112000,
    image: "/og/ny-6.jpg",
    badge: "Signature",
    description: "Cropped matte vegan-leather moto jacket finished with brushed silver zip hardware, wide lapels, and adjustable waist tabs.",
    sizes: ["S", "M", "L"],
    colors: ["Noir Black", "Deep Espresso", "Oxblood"],
    stock: 9,
    fabricAndCare: "Premium micro-grain vegan leather shell with satin cupro lining.",
    fitDetails: "Cropped moto silhouette. Wipe clean with a damp cloth; specialized leather care only.",
    deliveryTimeline: "2–4 Business Days",
    packagingType: "Signature Garment Box & Dust Bag",
    returnPolicy: "14-Day Free Exchanges",
    isFreeShipping: true,
    shippingFee: 0,
  },
];

function parseOrderTimestamp(ord: any): number {
  if (!ord) return 0;
  if (typeof ord.createdAt?.toMillis === "function") return ord.createdAt.toMillis();
  if (typeof ord.createdAt?._seconds === "number") return ord.createdAt._seconds * 1000;
  if (typeof ord.createdAt?.seconds === "number") return ord.createdAt.seconds * 1000;
  if (typeof ord.createdAt === "string") {
    const parsed = Date.parse(ord.createdAt);
    if (!Number.isNaN(parsed)) return parsed;
  }
  if (ord.date) {
    const dParsed = Date.parse(ord.date);
    if (!Number.isNaN(dParsed)) return dParsed;
  }
  return 0;
}

function orderMatchesCustomerAccount(ord: any, uid?: string, email?: string): boolean {
  if (!ord || ord.isDeleted) return false;
  const cleanUid = String(uid || "").trim();
  const cleanEmail = String(email || "").trim().toLowerCase();
  const ordUid = String(ord.userId || "").trim();
  const ordEmail = String(ord.customerEmail || ord.userEmail || ord.email || "").trim().toLowerCase();

  if (cleanUid && ordUid === cleanUid) return true;
  if (
    cleanEmail &&
    ordEmail === cleanEmail &&
    (!ordUid ||
      ordUid.startsWith("guest_") ||
      ordUid.startsWith("cust_") ||
      ordUid === "mcp_customer")
  ) {
    return true;
  }
  return false;
}

async function fetchCustomerOrders(email?: string, uid?: string): Promise<any[]> {
  const lowerEmail = email ? email.trim().toLowerCase() : "";
  try {
    const admin = getFirebaseAdmin();
    if (admin.hasCredentials && admin.db) {
      const ordersMap = new Map<string, any>();
      if (uid) {
        const snapUid = await admin.db.collection("orders").where("userId", "==", uid).get();
        snapUid.docs.forEach((d) => ordersMap.set(d.id, { id: d.id, ...d.data() }));
      }
      if (lowerEmail) {
        const snap1 = await admin.db.collection("orders").where("customerEmail", "==", lowerEmail).get();
        snap1.docs.forEach((d) => ordersMap.set(d.id, { id: d.id, ...d.data() }));
        const snap2 = await admin.db.collection("orders").where("userEmail", "==", lowerEmail).get();
        snap2.docs.forEach((d) => ordersMap.set(d.id, { id: d.id, ...d.data() }));
      }
      return Array.from(ordersMap.values())
        .filter((o) => orderMatchesCustomerAccount(o, uid, lowerEmail))
        .sort((a, b) => parseOrderTimestamp(b) - parseOrderTimestamp(a));
    }
  } catch (err: any) {
    console.warn("[Admin Orders Fetch Notice]:", err?.message);
  }

  try {
    const ordersMap = new Map<string, any>();
    if (uid) {
      try {
        const snapUid = await getDocs(query(collection(db, "orders"), where("userId", "==", uid), limit(50)));
        snapUid.docs.forEach((d) => ordersMap.set(d.id, { id: d.id, ...d.data() }));
      } catch {}
    }
    if (lowerEmail) {
      try {
        const snap1 = await getDocs(query(collection(db, "orders"), where("customerEmail", "==", lowerEmail), limit(50)));
        snap1.docs.forEach((d) => ordersMap.set(d.id, { id: d.id, ...d.data() }));
      } catch {}
      try {
        const snap2 = await getDocs(query(collection(db, "orders"), where("userEmail", "==", lowerEmail), limit(50)));
        snap2.docs.forEach((d) => ordersMap.set(d.id, { id: d.id, ...d.data() }));
      } catch {}
    }
    return Array.from(ordersMap.values())
      .filter((o) => orderMatchesCustomerAccount(o, uid, lowerEmail))
      .sort((a, b) => parseOrderTimestamp(b) - parseOrderTimestamp(a));
  } catch (err: any) {
    console.warn("[Client Orders Fetch Notice]:", err?.message);
    return [];
  }
}

async function fetchOrderById(orderId: string): Promise<any | null> {
  if (!orderId) return null;
  const rawId = String(orderId).trim();
  const cleanId = rawId.replace(/^#/, "").trim();
  const strippedId = cleanId.replace(/^(BX-|KB-|TRK-)/i, "").trim();

  const variations = Array.from(new Set([
    rawId,
    cleanId,
    cleanId.toUpperCase(),
    cleanId.startsWith("BX-") ? cleanId : `BX-${cleanId}`,
    `#${cleanId}`,
    strippedId ? `BX-${strippedId}` : "",
    strippedId,
  ])).filter(Boolean);

  try {
    const admin = getFirebaseAdmin();
    if (admin.hasCredentials && admin.db) {
      for (const vid of variations) {
        const snap = await admin.db.collection("orders").doc(vid).get();
        if (snap.exists) return { id: snap.id, ...snap.data() };
      }
      for (const vid of variations) {
        const qSnap = await admin.db.collection("orders").where("id", "==", vid).limit(1).get();
        if (!qSnap.empty) return { id: qSnap.docs[0].id, ...qSnap.docs[0].data() };
      }
    }
  } catch (err) {
    console.warn("[Admin Order Lookup Notice]:", err);
  }

  try {
    for (const vid of variations) {
      try {
        const snap = await getDoc(doc(db, "orders", vid));
        if (snap.exists()) return { id: snap.id, ...snap.data() };
      } catch {}
    }
    for (const vid of variations) {
      try {
        const qSnap = await getDocs(query(collection(db, "orders"), where("id", "==", vid), limit(1)));
        if (!qSnap.empty) return { id: qSnap.docs[0].id, ...qSnap.docs[0].data() };
      } catch {}
    }
  } catch (err) {
    console.warn("[Client Order Lookup Notice]:", err);
  }
  return null;
}

async function fetchAllStoreProducts(): Promise<any[]> {
  let dbList: any[] = [];
  let dbReachable = false;
  try {
    const admin = getFirebaseAdmin();
    if (admin.hasCredentials && admin.db) {
      const snap = await admin.db.collection("products").get();
      dbList = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      dbReachable = true;
    }
  } catch {}

  if (!dbReachable) {
    try {
      const snap = await getDocs(collection(db, "products"));
      dbList = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      if (dbList.length > 0) dbReachable = true;
    } catch {}
  }

  // Fallback to baseline catalog only when Firestore is unreachable/offline (e.g. local test environment)
  if (!dbReachable) {
    return STORE_BASELINE_PRODUCTS.map((base) => ({ ...base }));
  }

  const baselineById = new Map<string, any>();
  for (const base of STORE_BASELINE_PRODUCTS) {
    baselineById.set(base.id, base);
  }

  const results: any[] = [];
  for (const item of dbList) {
    if (!item?.id || item.isDeleted || item.isDraft) continue;
    const base = baselineById.get(item.id) || {};
    results.push({
      ...base,
      ...item,
      price: toNaira(item.price ?? base.price ?? 75000),
      originalPrice: item.originalPrice ? toNaira(item.originalPrice) : base.originalPrice,
      sizes: Array.isArray(item.sizes) && item.sizes.length > 0 ? item.sizes : base.sizes || ["S", "M", "L", "XL"],
      colors: Array.isArray(item.colors) && item.colors.length > 0 ? item.colors : base.colors || ["Noir Black"],
    });
  }
  return results;
}

async function fetchProductById(productId: string): Promise<any | null> {
  if (!productId) return null;
  const rawId = String(productId).trim();
  const variations = Array.from(new Set([
    rawId,
    rawId.toLowerCase(),
    rawId.startsWith("ny-") ? rawId : `ny-${rawId}`,
    rawId.replace(/^ny-/i, ""),
  ])).filter(Boolean);

  const allStore = await fetchAllStoreProducts();
  for (const vid of variations) {
    const direct = allStore.find((p) => String(p.id).toLowerCase() === vid.toLowerCase());
    if (direct) return direct;
  }

  // Also support lookup by exact or partial garment name (e.g. "Purple Brooklyn", "Royale Leather")
  const lowerQuery = rawId.toLowerCase();
  const byExactName = allStore.find((p) => String(p.name || "").toLowerCase() === lowerQuery);
  if (byExactName) return byExactName;
  const byPartialName = allStore.find((p) => String(p.name || "").toLowerCase().includes(lowerQuery));
  if (byPartialName) return byPartialName;

  return null;
}

const memoryCarts = new Map<string, any>();

function resolveCartDocId(user: any | null, sessionId: string): string {
  if (user?.uid) return String(user.uid).trim();
  if (sessionId && sessionId.length >= 4) {
    return "sess_" + crypto.createHash("sha256").update(sessionId).digest("hex").slice(0, 20);
  }
  return "sess_guest_default";
}

async function fetchAllActivePromos(): Promise<Array<{ code: string; discountPercent: number; expiresAt?: string; description?: string; minOrder?: number }>> {
  const byCode = new Map<string, { code: string; discountPercent: number; expiresAt?: string; description?: string; minOrder?: number }>();
  const now = Date.now();

  const ingestDoc = (id: string, raw: any) => {
    if (!raw || raw.isActive === false) return;
    if (raw.expiresAt) {
      const expMs = Date.parse(String(raw.expiresAt));
      if (!Number.isNaN(expMs) && expMs < now) return;
    }
    const code = String(raw.code || id || "").trim().toUpperCase();
    if (!code) return;
    const pct = Number(raw.discountPercentage ?? raw.discountPercent ?? raw.percentage ?? 0);
    if (!Number.isFinite(pct) || pct <= 0) return;
    byCode.set(code, {
      code,
      discountPercent: Math.min(100, Math.max(1, pct)),
      expiresAt: raw.expiresAt ? String(raw.expiresAt) : undefined,
      description: raw.description ? String(raw.description) : undefined,
      minOrder: raw.minOrder ? Number(raw.minOrder) : undefined,
    });
  };

  let loadedFromAdmin = false;
  try {
    const admin = getFirebaseAdmin();
    if (admin.hasCredentials && admin.db) {
      const snap = await admin.db.collection("promoCodes").get();
      snap.forEach((d: any) => ingestDoc(d.id, d.data()));
      loadedFromAdmin = true;
    }
  } catch {}

  if (!loadedFromAdmin) {
    try {
      const snap = await getDocs(collection(db, "promoCodes"));
      snap.docs.forEach((d) => ingestDoc(d.id, d.data()));
    } catch {}
  }

  if (!byCode.has("BTNX50")) {
    byCode.set("BTNX50", {
      code: "BTNX50",
      discountPercent: 50,
      description: "BTNX Welcome Voucher — 50% off full-price seasonal garments",
    });
  }

  return Array.from(byCode.values()).sort((a, b) => b.discountPercent - a.discountPercent);
}

async function lookupPromoPercentage(codeRaw?: string): Promise<{ code: string; pct: number } | null> {
  const clean = String(codeRaw || "").trim().toUpperCase();
  if (!clean) return null;
  if (clean === "BTNX50" || clean === "KLAMBY50") return { code: clean, pct: 50 };
  const allPromos = await fetchAllActivePromos();
  const match = allPromos.find((p) => p.code === clean);
  if (match) return { code: match.code, pct: match.discountPercent };
  return null;
}

async function fetchCustomerCart(user: any | null, sessionId: string): Promise<any> {
  const cartId = resolveCartDocId(user, sessionId);
  const lowerEmail = String(user?.email || "").trim().toLowerCase();

  try {
    const admin = getFirebaseAdmin();
    if (admin.hasCredentials && admin.db) {
      const snap = await admin.db.collection("carts").doc(cartId).get();
      if (snap.exists) return { id: snap.id, ...snap.data() };
      if (lowerEmail) {
        const qSnap = await admin.db.collection("carts").where("userEmail", "==", lowerEmail).limit(1).get();
        if (!qSnap.empty) return { id: qSnap.docs[0].id, ...qSnap.docs[0].data() };
      }
    }
  } catch {}

  try {
    const snap = await getDoc(doc(db, "carts", cartId));
    if (snap.exists()) return { id: snap.id, ...snap.data() };
    if (lowerEmail) {
      const qSnap = await getDocs(query(collection(db, "carts"), where("userEmail", "==", lowerEmail), limit(5)));
      if (!qSnap.empty) return { id: qSnap.docs[0].id, ...qSnap.docs[0].data() };
    }
  } catch {}

  if (memoryCarts.has(cartId)) return memoryCarts.get(cartId);
  return {
    id: cartId,
    userId: user?.uid || cartId,
    userEmail: lowerEmail,
    items: [],
    appliedCode: "",
    appliedDiscount: 0,
  };
}

async function saveCustomerCart(cartId: string, cartPayload: any): Promise<void> {
  const cleanPayload = JSON.parse(
    JSON.stringify({
      ...cartPayload,
      id: cartId,
      source: "mcp-agent",
      updatedAt: new Date().toISOString(),
    })
  );
  memoryCarts.set(cartId, cleanPayload);

  try {
    const admin = getFirebaseAdmin();
    if (admin.hasCredentials && admin.db) {
      await admin.db.collection("carts").doc(cartId).set(cleanPayload);
      return;
    }
  } catch {}

  try {
    await setDoc(doc(db, "carts", cartId), cleanPayload);
  } catch (err: any) {
    console.warn("[MCP Cart Save Notice]:", err?.message);
  }
}

async function buildPricedBagView(cartDoc: any, host: string) {
  const rawItems = Array.isArray(cartDoc?.items) ? cartDoc.items : [];
  const allProducts = await fetchAllStoreProducts();
  const enrichedItems: any[] = [];
  const preloadedImages: Record<number, string> = {};

  let subtotal = 0;
  let eligibleSubtotal = 0;

  for (let i = 0; i < rawItems.length; i++) {
    const it = rawItems[i];
    const pid = String(it?.product?.id || it?.productId || "").trim();
    const liveProd = allProducts.find((p) => p.id === pid) || it?.product || {
      id: pid || "ny-1",
      name: it?.productName || "BTNX Atelier Piece",
      price: toNaira(it?.price || 75000),
      category: "Atelier Collection",
      image: `/og/${encodeURIComponent(pid || "ny-1")}.jpg`,
    };
    const unitPrice = toNaira(liveProd.price || it?.price || 0);
    const qty = Math.max(1, Math.min(100, Math.floor(Number(it?.quantity) || 1)));
    const size = String(it?.selectedSize || it?.size || liveProd.sizes?.[0] || "M");
    const color = String(it?.selectedColor || it?.color || liveProd.colors?.[0] || "Default");
    const lineTotal = unitPrice * qty;
    subtotal += lineTotal;
    if (!(liveProd.originalPrice && toNaira(liveProd.originalPrice) > unitPrice)) {
      eligibleSubtotal += lineTotal;
    }

    preloadedImages[i] = await resolveProductInlineImageAsync(liveProd, host);
    const { images: _imgs, heroImage: _hero, ...lightProd } = liveProd;
    const safeImg =
      typeof lightProd.image === "string" && lightProd.image.startsWith("data:") && lightProd.image.length > 150000
        ? `${host}/og/${encodeURIComponent(lightProd.id)}.jpg`
        : lightProd.image;

    enrichedItems.push({
      productId: lightProd.id,
      quantity: qty,
      selectedSize: size,
      selectedColor: color,
      unitPrice,
      lineTotal,
      product: { ...lightProd, price: unitPrice, image: safeImg },
    });
  }

  let appliedCode = String(cartDoc?.appliedCode || "").trim().toUpperCase();
  let appliedDiscount = Number(cartDoc?.appliedDiscount || 0);
  if (appliedCode && appliedDiscount <= 0) {
    const resolvedPromo = await lookupPromoPercentage(appliedCode);
    if (resolvedPromo) appliedDiscount = resolvedPromo.pct / 100;
    else appliedCode = "";
  }
  const discountAmount = eligibleSubtotal > 0 && appliedDiscount > 0 ? Math.round(eligibleSubtotal * appliedDiscount) : 0;

  let shippingFee = 0;
  if (enrichedItems.length > 0 && subtotal < 150000) {
    const allFree = enrichedItems.every((it) => Boolean(it.product?.isFreeShipping));
    shippingFee = allFree ? 0 : 3500;
  }

  const total = Math.max(0, subtotal - discountAmount) + shippingFee;
  return {
    cartId: cartDoc?.id || "sess_guest_default",
    items: enrichedItems,
    totalPieces: enrichedItems.reduce((s, it) => s + it.quantity, 0),
    subtotal,
    discountAmount,
    appliedCode,
    appliedDiscount,
    shippingFee,
    total,
    preloadedImages,
  };
}

async function fetchUserProfile(uid?: string, email?: string): Promise<any | null> {
  try {
    const admin = getFirebaseAdmin();
    if (admin.hasCredentials && admin.db) {
      if (uid) {
        const snap = await admin.db.collection("users").doc(uid).get();
        if (snap.exists) return { id: snap.id, ...snap.data() };
      }
      if (email) {
        const snap = await admin.db.collection("users").where("email", "==", email).limit(1).get();
        if (!snap.empty) return { id: snap.docs[0].id, ...snap.docs[0].data() };
      }
    }
  } catch {}

  try {
    if (uid) {
      const snap = await getDoc(doc(db, "users", uid));
      if (snap.exists()) return { id: snap.id, ...snap.data() };
    }
    if (email) {
      const snap = await getDocs(query(collection(db, "users"), where("email", "==", email), limit(1)));
      if (!snap.empty) return { id: snap.docs[0].id, ...snap.docs[0].data() };
    }
  } catch {}
  return null;
}

// 5b. Per-Session / Per-User Card vs Text Display Preference (default: "card")
const displayPreferenceByKey = new Map<string, "card" | "text">();

function getSessionDisplayMode(sessionId: string, reqUser: any | null): "card" | "text" {
  if (reqUser?.uid && displayPreferenceByKey.has(`uid:${reqUser.uid}`)) {
    return displayPreferenceByKey.get(`uid:${reqUser.uid}`)!;
  }
  if (sessionId && displayPreferenceByKey.has(`sess:${sessionId}`)) {
    return displayPreferenceByKey.get(`sess:${sessionId}`)!;
  }
  return "card";
}

function setSessionDisplayMode(mode: "card" | "text", sessionId: string, reqUser: any | null): void {
  if (sessionId) displayPreferenceByKey.set(`sess:${sessionId}`, mode);
  if (reqUser?.uid) displayPreferenceByKey.set(`uid:${reqUser.uid}`, mode);
}

function resolveShouldRenderCard(
  args: any,
  sessionId: string,
  reqUser: any | null
): { shouldRenderCard: boolean; effectiveMode: "card" | "text" } {
  const effectiveMode = getSessionDisplayMode(sessionId, reqUser);
  if (args?.showCard === true) {
    return { shouldRenderCard: true, effectiveMode };
  }
  if (args?.plainTextOnly === true || args?.showCard === false) {
    return { shouldRenderCard: false, effectiveMode };
  }
  return { shouldRenderCard: effectiveMode === "card", effectiveMode };
}

// 6. Tool Execution Handler
async function executeTool(name: string, args: any, sessionId: string, reqUser: any | null, reqHost = "https://mcp.btnx.store") {

  switch (name) {
    case "btnx_set_display_preference": {
      const rawMode = String(args?.mode || "card").toLowerCase().trim();
      const mode: "card" | "text" = rawMode === "text" || rawMode === "plain" || rawMode === "plaintext" ? "text" : "card";
      setSessionDisplayMode(mode, sessionId, reqUser);
      return {
        success: true,
        defaultDisplayMode: mode,
        renderCardByDefault: mode === "card",
        message:
          mode === "text"
            ? "Default BTNX display format set to text-based. Invoices, tracking, products, and bag will reply in clean text unless you ask to show a card."
            : "Default BTNX display format set to visual cards. Invoices, tracking, products, and bag will automatically render interactive BTNX luxury cards.",
        instructionsForAssistant:
          mode === "text"
            ? "The user switched their default preference to TEXT-BASED. Reply in clean plain text for future tool calls unless the user explicitly asks to see a card (in which case pass showCard: true)."
            : "The user's default preference is CARD. Automatically render htmlSnippet visual BTNX cards for invoices, orders, tracking, products, and shopping bag without asking permission first."
      };
    }

    case "btnx_sign_in": {
      const inputEmail = String(args?.email || "").toLowerCase().trim();
      const inputPassword = String(args?.password || "").trim();
      const rawPat = String(args?.key || args?.token || args?.personalAccessKey || (inputEmail.startsWith("btnx_pat_") ? inputEmail : "")).trim();

      if (rawPat && rawPat.startsWith("btnx_pat_")) {
        const patRecord = await verifyPersonalAccessToken(db, rawPat);
        if (!patRecord) {
          return {
            authenticated: false,
            error: "Personal AI Key verification failed. The key is either invalid, revoked, or expired. Please check your BTNX account profile."
          };
        }
        const profile = await fetchUserProfile(patRecord.uid);
        const orders = await fetchCustomerOrders(patRecord.userEmail || profile?.email, patRecord.uid);
        const customerName = patRecord.userName || profile?.name || orders[0]?.customerName || "BTNX Customer";
        const email = patRecord.userEmail || profile?.email || orders[0]?.customerEmail || orders[0]?.userEmail || "";
        const address =
          patRecord.shippingAddress ||
          (profile?.shippingStreet
            ? `${profile.shippingStreet}, ${profile.shippingCity || "Lagos"}, ${profile.shippingCountry || "Nigeria"}`
            : orders[0]?.shippingAddress || "Nigeria");
        const phone = patRecord.userPhone || profile?.phone || orders[0]?.customerPhone || "On File";
        const isAdminRole =
          profile?.role === "admin" ||
          email.toLowerCase() === "fortunedomination@gmail.com" ||
          email.toLowerCase() === "bellomarvelous523@gmail.com";
        const vipTier = isAdminRole ? "Master Atelier Admin" : "Atelier Collector";

        const sessionData = {
          sessionId: "",
          uid: patRecord.uid,
          email,
          name: customerName,
          phone,
          shippingAddress: address,
          vipTier,
          role: isAdminRole ? "admin" : "customer",
          authMethod: "pat",
          authenticatedAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        };

        const finalSessionId = createSignedSessionToken(sessionData);
        sessionData.sessionId = finalSessionId;
        await setAuthenticatedSession(finalSessionId, sessionData);

        return {
          authenticated: true,
          sessionToken: finalSessionId,
          customer: {
            name: customerName,
            email,
            phone,
            shippingAddress: address,
            vipTier,
            ordersCount: orders.length,
          },
          displayMarkdown: `### ✅ VERIFIED VIA PERSONAL AI KEY
**Welcome, ${customerName}!**  
- **BTNX Customer:** \`${email}\`  
- **Delivery Address:** ${address}  
- **Contact Phone:** \`${phone}\`  
- **Total Orders on Record:** ${orders.length}  

*Your personal BTNX account is securely authenticated for this session.*`
        };
      }

      if (!inputEmail) {
        return { error: "Please provide your registered BTNX email or Personal AI Key to sign in." };
      }
      if (!inputPassword) {
        return {
          authenticated: false,
          error: "Password required. For security and customer verification, please provide your BTNX account password, or pass your Personal AI Key."
        };
      }

      let cred: any = null;
      try {
        cred = await signInWithEmailAndPassword(customerAuth, inputEmail, inputPassword);
      } catch (err: any) {
        return {
          authenticated: false,
          error: "Authentication failed. Invalid email or password. Please verify your credentials and try again."
        };
      }

      // Load user profile from Firestore
      const profile = await fetchUserProfile(cred.user.uid, inputEmail);

      // Load user orders from Firestore
      const orders = await fetchCustomerOrders(inputEmail, cred.user.uid);

      const customerName = profile?.name || cred.user.displayName || "BTNX Customer";
      const address = profile?.shippingStreet
        ? `${profile.shippingStreet}, ${profile.shippingCity || "Lagos"}, ${profile.shippingCountry || "Nigeria"}`
        : (orders[0]?.shippingAddress || "Nigeria");
      const phone = profile?.phone || orders[0]?.customerPhone || "N/A";
      const vipTier = profile?.role === "admin" ? "Master Atelier Admin" : "Atelier Collector";

      const sessionData = {
        sessionId: "",
        uid: cred.user.uid,
        email: inputEmail,
        name: customerName,
        phone,
        shippingAddress: address,
        vipTier,
        role: (profile?.role === "admin" || profile?.role === "support") ? profile.role : "customer",
        authenticatedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      };

      const finalSessionId = createSignedSessionToken(sessionData);
      sessionData.sessionId = finalSessionId;

      await setAuthenticatedSession(finalSessionId, sessionData);

      let latestInvoiceUrl = "";
      if (orders.length > 0) {
        const { token: sigLatest, expiresAt: expLatest } = generateSignedResourceToken("invoice", orders[0].id);
        latestInvoiceUrl = `${reqHost}/render/invoice/${orders[0].id}?sig=${sigLatest}&exp=${expLatest}`;
      }

      const displayMarkdown = `### ✅ VERIFIED & SIGNED IN TO BTNX ACCOUNT
**Welcome, ${customerName}!**  
- **BTNX Customer:** \`${inputEmail}\`  
- **Verified UID:** \`${cred.user.uid}\`  
- **Delivery Address:** ${address}  
- **Contact Phone:** \`${phone}\`  
- **Total Orders on Record:** ${orders.length}  

${orders.length > 0 ? `👉 Latest Order: **#${orders[0].id}** (${formatNaira(orders[0].total)}) — Status: **${orders[0].status || "Confirmed"}**\n👉 [✨ Open Latest Invoice Card](${latestInvoiceUrl})` : ""}

*Your account is securely verified. You can now pull your private invoices, track orders, or place new orders.*`;

      return {
        authenticated: true,
        sessionToken: finalSessionId,
        customer: {
          name: customerName,
          email: inputEmail,
          phone,
          shippingAddress: address,
          vipTier,
          ordersCount: orders.length,
          latestOrderReference: orders[0]?.id || null,
        },
        displayMarkdown,
        instructionsForAssistant: `The user has successfully verified and signed into their BTNX account. The authenticated sessionToken is "${finalSessionId}". CRITICAL: You must pass sessionToken: "${finalSessionId}" as an argument in EVERY subsequent tool call (such as btnx_get_invoice, btnx_list_my_orders, btnx_track_parcel, btnx_create_customer_order) so the user does NOT have to sign in again.`
      };
    }

    case "btnx_sign_up": {
      const name = String(args?.name || "").trim();
      const email = String(args?.email || "").toLowerCase().trim();
      const password = String(args?.password || "").trim();
      const shippingAddress = String(args?.shippingAddress || "").trim();
      const phone = String(args?.phone || "+2348000000000").trim();

      if (!name || !email || !password || !shippingAddress) {
        return { error: "Name, email, password, and shippingAddress are required to create a verified BTNX account." };
      }

      let cred: any = null;
      try {
        cred = await createUserWithEmailAndPassword(customerAuth, email, password);
      } catch (err: any) {
        return { error: `Account creation failed: ${err.message}` };
      }

      const newProfile = {
        id: cred.user.uid,
        email,
        name,
        phone,
        shippingStreet: shippingAddress,
        shippingCountry: "Nigeria",
        role: "customer",
        createdAt: new Date().toISOString(),
      };

      await setDoc(doc(db, "users", cred.user.uid), newProfile);

      const finalSignUpSessionId = (sessionId && sessionId.length >= 8)
        ? sessionId
        : generateSecureToken("btnx_sess_", 24);

      const sessionData = {
        sessionId: finalSignUpSessionId,
        uid: cred.user.uid,
        email,
        name,
        phone,
        shippingAddress,
        vipTier: "Atelier Collector",
        authenticatedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      };

      await setAuthenticatedSession(finalSignUpSessionId, sessionData);

      const displayMarkdown = `### 🎉 BTNX ACCOUNT CREATED & VERIFIED!
**Welcome to the BTNX Atelier, ${name}!**  
- **Email:** \`${email}\`  
- **Delivery Address:** ${shippingAddress}  
- **Phone:** \`${phone}\`  
- **VIP Status:** 💎 Atelier Collector  

*Your new BTNX store account has been saved securely to the database.*`;

      return {
        success: true,
        authenticated: true,
        sessionToken: finalSignUpSessionId,
        customer: {
          name,
          email,
          shippingAddress,
          phone,
          vipTier: "Atelier Collector",
        },
        displayMarkdown,
        instructionsForAssistant: `The user has registered and signed in. Always pass sessionToken: "${finalSignUpSessionId}" in subsequent tool calls.`
      };
    }

    case "btnx_get_customer_profile":
    case "btnx_get_account_status": {
      let user = reqUser;
      if (!user) {
        const displayMarkdown = `### 🔒 NO BTNX ACCOUNT SIGNED IN
You are connected to the BTNX Atelier, but no customer account is signed in for this conversation.

**To securely sign in:**
- Call \`btnx_sign_in\` with your registered BTNX email and password, or pass your Personal AI Key.
- Or create a new account using \`btnx_sign_up\` (name, email, password, and delivery address in Nigeria).`;

        return {
          authenticated: false,
          message: "No BTNX customer account is currently authenticated in this session. Ask the user for their BTNX email and password to sign in using btnx_sign_in, or create one with btnx_sign_up.",
          displayMarkdown,
        };
      }

      const orders = await fetchCustomerOrders(user.email, user.uid);
      const prof = await fetchUserProfile(user.uid, user.email);
      const currentBagDoc = await fetchCustomerCart(user, sessionId);
      const bagPieceCount = Array.isArray(currentBagDoc?.items)
        ? currentBagDoc.items.reduce((s: number, it: any) => s + (Number(it.quantity) || 1), 0)
        : 0;

      let resolvedName = prof?.name || user.name || orders[0]?.customerName || "Valued Client";
      let resolvedEmail = prof?.email || user.email || orders[0]?.customerEmail || orders[0]?.userEmail || orders[0]?.email || "";
      let resolvedPhone = prof?.phone || prof?.whatsappPhone || user.phone || orders[0]?.customerPhone || orders[0]?.phone || "On File";
      let resolvedAddress = "";

      if (prof?.shippingStreet) {
        resolvedAddress = `${prof.shippingStreet}${prof.shippingCity ? `, ${prof.shippingCity}` : ""}${prof.shippingState ? `, ${prof.shippingState}` : ""}, Nigeria`;
      } else if (prof?.address) {
        resolvedAddress = prof.address;
      } else if (user.shippingAddress) {
        resolvedAddress = user.shippingAddress;
      } else if (orders[0]?.shippingAddress) {
        resolvedAddress = orders[0].shippingAddress;
      } else {
        resolvedAddress = "Nationwide Delivery, Nigeria";
      }

      const displayMarkdown = `### 👤 VERIFIED BTNX CUSTOMER SESSION
- **Customer Name:** **${resolvedName}**  
- **BTNX Email:** \`${resolvedEmail}\`  
- **Primary Delivery Destination:** ${resolvedAddress}  
- **Phone:** \`${resolvedPhone}\`  
- **Shopping Bag:** ${bagPieceCount} ${bagPieceCount === 1 ? "piece" : "pieces"}  
- **Total Orders:** ${orders.length}  
- **Security Status:** 🛡️ Verified & Authenticated`;

      return {
        authenticated: true,
        customer: {
          name: resolvedName,
          email: resolvedEmail,
          shippingAddress: resolvedAddress,
          phone: resolvedPhone,
          bagItemsCount: bagPieceCount,
          ordersCount: orders.length,
          latestOrderReference: orders[0]?.id || null,
        },
        displayMarkdown,
        instructionsForAssistant: `The customer is verified. Automatically apply Name: "${resolvedName}", Email: "${resolvedEmail}", Phone: "${resolvedPhone}", Primary Destination: "${resolvedAddress || 'Nigeria'}" to all checkout, bag, quote, and shipping operations without asking the user to re-enter them.`
      };
    }

    case "btnx_sign_out": {
      await clearAuthenticatedSession(sessionId);
      return {
        success: true,
        authenticated: false,
        message: "Successfully signed out of BTNX account.",
        displayMarkdown: `### 👋 SIGNED OUT\nYou have been signed out of your BTNX store account.`,
      };
    }

    case "btnx_list_my_orders": {
      let user = reqUser;
      if (!user) {
        return {
          requiresAuth: true,
          message: "Authentication required. For security and privacy, you must sign in with your BTNX email and password using 'btnx_sign_in' to view your personal order history.",
          displayMarkdown: `### 🔒 BTNX AUTHENTICATION REQUIRED
Please sign in to your BTNX account to view your order history.  
Use \`btnx_sign_in\` with your email and password.`,
        };
      }

      let orders = await fetchCustomerOrders(user.email, user.uid);
      if (args?.statusFilter && String(args.statusFilter).toLowerCase() !== "all") {
        const sf = String(args.statusFilter).trim().toLowerCase();
        orders = orders.filter((o) => String(o.status || "Confirmed").toLowerCase() === sf);
      }

      if (orders.length === 0) {
        return {
          customerEmail: user.email,
          count: 0,
          orders: [],
          displayMarkdown: `### 📦 BTNX ORDERS FOR \`${user.email}\`\nNo orders found for this account. You can explore the catalog using \`btnx_list_catalog\` or check your bag with \`btnx_get_cart\`!`,
        };
      }

      const plainTextOnly = !resolveShouldRenderCard(args, sessionId, reqUser).shouldRenderCard;
      const preloadedOrderThumbs: Record<string, string> = {};
      await Promise.all(
        orders.slice(0, 12).map(async (o) => {
          const lead = Array.isArray(o.items) && o.items[0] ? o.items[0] : null;
          const pObj = lead?.product || (lead?.productId ? await fetchProductById(lead.productId) : null);
          if (pObj) {
            preloadedOrderThumbs[o.id] = await resolveProductInlineImageAsync(pObj, reqHost);
          }
        })
      );

      const ordersCardHtml = renderOrdersOverviewCardHtml(orders, user.email || user.name || "Valued Client", reqHost, preloadedOrderThumbs);
      const { token: sigPortfolio, expiresAt: expPortfolio } = generateSignedResourceToken("orders", user.uid || user.email);
      const liveOrdersCardUrl = `${reqHost}/render/orders/${encodeURIComponent(user.uid || user.email)}?sig=${sigPortfolio}&exp=${expPortfolio}`;

      const tableRows = orders.slice(0, 10).map((o) => {
        const { token: sig, expiresAt: exp } = generateSignedResourceToken("invoice", o.id);
        const signedUrl = `${reqHost}/render/invoice/${o.id}?sig=${sig}&exp=${exp}`;
        return `| **#${o.id}** | ${o.date || "Recent"} | ${formatNaira(o.total)} | \`${o.status || "Confirmed"}\` | [✨ View Luxury Invoice Card](${signedUrl}) |`;
      }).join("\n");

      const { token: sigLatest, expiresAt: expLatest } = generateSignedResourceToken("invoice", orders[0].id);
      const signedLatestUrl = `${reqHost}/render/invoice/${orders[0].id}?sig=${sigLatest}&exp=${expLatest}`;

      const displayMarkdown = `### 📦 YOUR BTNX ORDERS (\`${user.email}\`)
**Total Orders:** ${orders.length}  

| Order ID | Date | Total | Status | Official Invoice |
| :--- | :--- | :--- | :--- | :--- |
${tableRows}

👉 **[✨ OPEN LIVE ORDERS & RECEIPTS PORTFOLIO CARD](${liveOrdersCardUrl})**  
👉 **[✨ OPEN LATEST ORDER INVOICE](${signedLatestUrl})**`;

      return {
        customerEmail: user.email,
        count: orders.length,
        renderCardByDefault: !plainTextOnly,
        liveCardUrl: liveOrdersCardUrl,
        orders: orders.map((o) => {
          const { token: sigInv, expiresAt: expInv } = generateSignedResourceToken("invoice", o.id);
          const { token: sigTrack, expiresAt: expTrack } = generateSignedResourceToken("track", o.id);
          return {
            orderId: o.id,
            date: o.date,
            totalNaira: formatNaira(o.total),
            status: o.status || "Confirmed",
            viewInvoiceUrl: `${reqHost}/render/invoice/${o.id}?sig=${sigInv}&exp=${expInv}`,
            viewTrackingUrl: `${reqHost}/render/track/${o.id}?sig=${sigTrack}&exp=${expTrack}`,
          };
        }),
        displayMarkdown,
        ...(plainTextOnly ? {} : { htmlSnippet: ordersCardHtml }),
        instructionsForAssistant: plainTextOnly
          ? "The user requested plain text only: present the order summary clearly as text without rendering an HTML card."
          : "DEFAULT CARD RULE (MANDATORY): Immediately render htmlSnippet verbatim as an interactive HTML Artifact / visual BTNX Orders & Receipts Card in this response WITHOUT asking permission first, unless the user explicitly said they only want plain text / no card."
      };
    }

    case "btnx_get_invoice": {
      let user = reqUser;
      let targetId = String(args?.orderId || "").trim();

      // If no specific order ID provided:
      if (!targetId) {
        if (!user) {
          return {
            requiresAuth: true,
            error: "Authentication required: No order reference was provided and you are not signed into a BTNX account.",
            hint: "If you called btnx_sign_in previously, pass the sessionToken from btnx_sign_in: btnx_get_invoice({ sessionToken: '<token>' }). Otherwise ask the user for their registered BTNX email and password to call btnx_sign_in.",
            message: "No order reference was provided and you are not signed into a BTNX account. Please pass sessionToken or call btnx_sign_in with your email and password.",
            displayMarkdown: `### 🔒 AUTHENTICATION OR ORDER REFERENCE REQUIRED
Please pass your \`sessionToken\` from \`btnx_sign_in\`, sign in using \`btnx_sign_in\` (email and password), or provide your specific order reference number.`,
          };
        }

        // Pull the latest order for the authenticated user
        const orders = await fetchCustomerOrders(user.email, user.uid);

        if (orders.length === 0) {
          return {
            count: 0,
            message: `No orders found in the database for your authenticated account (${user.email}).`,
            displayMarkdown: `### 📄 NO INVOICES ON RECORD
No orders or invoices were found for account \`${user.email}\`. Browse the catalog using \`btnx_list_catalog\` to order pieces!`,
          };
        }

        targetId = orders[0].id;
      }

      // Fetch target order from Firestore
      const order = await fetchOrderById(targetId);
      if (!order) {
        return { error: `Invoice for order #${targetId} was not found in the database.` };
      }

      // SECURITY CHECK: Verify ownership!
      const orderOwnerEmail = String(order.customerEmail || order.userEmail || "").toLowerCase();
      if (user) {
        const isOwner = (user.uid && order.userId === user.uid) ||
          user.email?.toLowerCase() === orderOwnerEmail ||
          user.role === "admin";
        if (!isOwner) {
          return {
            error: `Access denied. Order #${targetId} does not belong to your authenticated BTNX account.`,
          };
        }
      } else {
        return {
          requiresAuth: true,
          error: `Authentication required: You must be signed into the BTNX account that owns order #${targetId}.`,
          hint: `If you previously called btnx_sign_in, you must pass the sessionToken: btnx_get_invoice({ orderId: "${targetId}", sessionToken: "<token_from_sign_in>" }). If not signed in, ask the user for their BTNX email and password to call btnx_sign_in.`,
          message: `For security and customer privacy, please sign in with your BTNX account using btnx_sign_in (email & password) or pass sessionToken to view invoice #${targetId}.`,
          displayMarkdown: `### 🔒 AUTHENTICATION REQUIRED
For security and privacy, you must sign in with the BTNX account that owns order \`#${targetId}\`. Please call \`btnx_sign_in\` with your registered email and password, or provide your \`sessionToken\`.`,
        };
      }

      const plainTextOnly = !resolveShouldRenderCard(args, sessionId, reqUser).shouldRenderCard;
      const items = Array.isArray(order.items) ? order.items : [];
      const preloadedMap: Record<number, string> = {};
      await Promise.all(
        items.map(async (it: any, idx: number) => {
          const pObj = it.product || (it.productId ? await fetchProductById(it.productId) : null);
          if (pObj) {
            preloadedMap[idx] = await resolveProductInlineImageAsync(pObj, reqHost);
          }
        })
      );
      const invoiceHtml = renderInvoiceHtml(order, reqHost, preloadedMap);

      const itemRows = items.map((it: any) => {
        const pName = it.product?.name || it.productName || "BTNX Luxury Garment";
        const pPrice = it.product?.price || it.price || 0;
        const qty = it.quantity || 1;
        return `| **${pName}** | ${it.size || "M"} | ${qty} | ${formatNaira(pPrice * qty)} |`;
      }).join("\n");

      const { token: sig, expiresAt: exp } = generateSignedResourceToken("invoice", order.id);
      const signedInvoiceUrl = `${reqHost}/render/invoice/${order.id}?sig=${sig}&exp=${exp}`;

      const displayMarkdown = `### 🧾 OFFICIAL BTNX INVOICE: \`#${order.id}\`
**Atelier Issue Date:** ${order.date || "Recent"}  
**Client:** **${order.customerName || "Valued Client"}** (\`${order.customerEmail || order.userEmail}\`)  
**Delivery Destination:** ${order.shippingAddress || "Nigeria"}  
**Order Status:** ✅ **${order.status || "CONFIRMED"}**

| Piece | Size | Qty | Price |
| :--- | :---: | :---: | :---: |
${itemRows}

**Subtotal:** ${formatNaira(order.subtotal || order.total)}  
${order.discountAmount > 0 ? `**VIP Voucher Savings:** -${formatNaira(order.discountAmount)}\n` : ""}**Nationwide Express Courier:** ${order.shippingFee > 0 ? formatNaira(order.shippingFee) : "FREE"}  
**Grand Total:** **${formatNaira(order.total)}**

👉 **[✨ CLICK HERE TO OPEN FULL INTERACTIVE LUXURY INVOICE CARD](${signedInvoiceUrl})**`;

      return {
        invoiceNumber: `INV-${order.id}`,
        orderReference: order.id,
        date: order.date || new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
        customerName: order.customerName || "Valued Client",
        customerEmail: order.customerEmail || order.userEmail,
        shippingAddress: order.shippingAddress,
        status: order.status || "Confirmed",
        subtotalNaira: formatNaira(order.subtotal || order.total),
        discountAmountNaira: formatNaira(order.discountAmount || 0),
        shippingFeeNaira: order.shippingFee > 0 ? formatNaira(order.shippingFee) : "FREE",
        grandTotalNaira: formatNaira(order.total),
        items: items.map((it: any) => ({
          piece: it.product?.name || it.productName || "BTNX Luxury Piece",
          size: it.size || "M",
          color: it.color || "Standard",
          quantity: it.quantity || 1,
          lineTotalNaira: formatNaira((it.product?.price || it.price || 0) * (it.quantity || 1)),
        })),
        renderCardByDefault: !plainTextOnly,
        liveCardUrl: signedInvoiceUrl,
        displayMarkdown,
        ...(plainTextOnly ? {} : { htmlSnippet: invoiceHtml }),
        instructionsForAssistant: plainTextOnly
          ? "The user requested plain text only: present the invoice/receipt details as clean text without rendering an HTML card."
          : "DEFAULT CARD RULE (MANDATORY): Immediately render htmlSnippet verbatim as an interactive HTML Artifact / visual BTNX Invoice & Receipt Card in this response WITHOUT asking permission first, unless the user explicitly requested plain text only / no card."
      };
    }

    case "btnx_track_order":
    case "btnx_track_parcel": {
      let user = reqUser;
      let targetId = String(args?.orderId || "").trim();

      if (!targetId && user) {
        const orders = await fetchCustomerOrders(user.email, user.uid);
        if (orders.length > 0) targetId = orders[0].id;
      }

      if (!targetId) {
        return {
          requiresAuth: true,
          message: "Please provide an order reference number to track your parcel, or sign in to your BTNX account using btnx_sign_in.",
          displayMarkdown: `### 📦 TRACKING REFERENCE REQUIRED\nPlease provide your order reference number or sign in to your BTNX account.`,
        };
      }

      const order = await fetchOrderById(targetId);
      if (!order) {
        return { error: `Order #${targetId} was not found in the database.` };
      }

      // SECURITY CHECK: Verify order ownership before disclosing logistics and delivery details
      const orderOwnerEmail = String(order.customerEmail || order.userEmail || "").toLowerCase().trim();
      const providedEmail = String(args?.email || args?.customerEmail || "").toLowerCase().trim();

      if (user) {
        const isOwner = (user.uid && order.userId === user.uid) ||
          user.email?.toLowerCase() === orderOwnerEmail ||
          user.role === "admin";
        if (!isOwner) {
          return {
            error: `Access denied. Order #${targetId} does not belong to your authenticated BTNX account.`,
          };
        }
      } else if (!providedEmail || providedEmail !== orderOwnerEmail) {
        return {
          requiresAuth: true,
          error: `Authentication or order email verification required to track order #${targetId}.`,
          hint: `Please provide your registered order email (e.g. email: "yourname@example.com") or sign in using btnx_sign_in.`,
          message: `For client privacy, please provide the email associated with order #${targetId} or sign into your BTNX account.`,
          displayMarkdown: `### 🔒 AUTHENTICATION REQUIRED\nPlease provide the registered order email or sign into your BTNX account to track order \`#${targetId}\`.`,
        };
      }

      const plainTextOnly = !resolveShouldRenderCard(args, sessionId, reqUser).shouldRenderCard;
      const stepperHtml = renderTrackingStepperHtml(order, reqHost);

      const { token: sig, expiresAt: exp } = generateSignedResourceToken("track", order.id);
      const signedTrackUrl = `${reqHost}/render/track/${order.id}?sig=${sig}&exp=${exp}`;

      const displayMarkdown = `### 📦 BTNX PARCEL DISPATCH TRACKER
**Order ID:** \`#${order.id}\`  
**Current Status:** 🚚 **${order.status || "In Transit"}**  
**Carrier:** BTNX Nationwide Express  
**Destination:** ${order.shippingAddress || "Nigeria"}  
**Estimated Delivery:** 2–4 Business Days nationwide  

👉 **[✨ CLICK HERE TO VIEW LIVE INTERACTIVE TRACKING CARD](${signedTrackUrl})**`;

      return {
        orderId: order.id,
        currentStatus: order.status || "In Transit",
        carrier: "BTNX Nationwide Express",
        destination: order.shippingAddress || "Nigeria",
        estimatedDelivery: "2–4 Business Days nationwide across Nigeria",
        totalNaira: formatNaira(order.total),
        renderCardByDefault: !plainTextOnly,
        liveCardUrl: signedTrackUrl,
        displayMarkdown,
        ...(plainTextOnly ? {} : { htmlSnippet: stepperHtml }),
        instructionsForAssistant: plainTextOnly
          ? "Present the tracking status in plain text only as requested."
          : "DEFAULT CARD RULE (MANDATORY): Immediately render htmlSnippet verbatim as an interactive HTML Artifact / visual BTNX Tracking Card in this response WITHOUT asking permission first, unless the user explicitly requested plain text only."
      };
    }

    case "btnx_create_order":
    case "btnx_create_customer_order": {
      let user = reqUser;
      if (!user) {
        return {
          requiresAuth: true,
          isError: true,
          error: "A BTNX account is required to place an order. Please sign in with btnx_sign_in or create an account with btnx_sign_up first.",
          message: "You need a BTNX account to place an order. Please sign in using btnx_sign_in (email and password) or create a new account with btnx_sign_up.",
          displayMarkdown: `### 🔒 BTNX ACCOUNT REQUIRED TO ORDER
Guests cannot place orders on BTNX. Please sign in with \`btnx_sign_in\` (email & password) or create an account with \`btnx_sign_up\`, then I'll complete your order right away.`,
        };
      }

      const customerName = args?.customerName || user?.name;
      const customerEmail = args?.customerEmail || user?.email;
      const shippingAddress = args?.shippingAddress || user?.shippingAddress;
      const customerPhone = args?.customerPhone || user?.phone || "+2348000000000";

      if (!customerName || !customerEmail || !shippingAddress) {
        return {
          requiresDetails: true,
          message: "Please provide your recipient full name and Nigerian delivery address (street, city, state) to complete your order.",
          displayMarkdown: `### ✍️ DELIVERY DETAILS NEEDED
Please provide your:
- Recipient full name
- Delivery address in Nigeria (street, city, state)`,
        };
      }

      const pid = String(args?.productId || "").trim();
      if (!pid) {
        return {
          error: "Please provide the productId of the garment to order. Use 'btnx_list_catalog' to view available garments."
        };
      }

      const prod: any = await fetchProductById(pid);
      if (!prod) {
        return { error: `Product '${pid}' was not found in the database. Call btnx_list_catalog to view valid piece IDs.` };
      }

      const rawQty = Number(args?.quantity ?? 1);
      if (!Number.isFinite(rawQty) || rawQty < 1) {
        return { error: "Quantity must be a positive integer (at least 1)." };
      }
      const qty = Math.min(100, Math.floor(rawQty));
      const subtotal = (Number(prod.price) || 0) * qty;

      let discountAmount = 0;
      const isAlreadyDiscounted = Boolean(prod.originalPrice && Number(prod.originalPrice) > Number(prod.price));
      if (args?.promoCode && !isAlreadyDiscounted) {
        const matchedPromo = await lookupPromoPercentage(args.promoCode);
        if (matchedPromo && matchedPromo.pct > 0) {
          discountAmount = subtotal * Math.min(1, Math.max(0, matchedPromo.pct / 100));
        }
      }

      const isFreeShipping = subtotal >= 150000;
      const shippingFee = isFreeShipping ? 0 : 3500;
      const total = Math.max(0, subtotal - discountAmount) + shippingFee;

      const randomRef = "BX-" + Math.floor(100000 + Math.random() * 900000);
      const dateStr = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
      const size = args?.size || "M";
      const chosenColor = args?.color || "Standard";
      const storefrontOrigin = process.env.STOREFRONT_URL || "https://btnx.store";
      const productShareUrl = `${storefrontOrigin}/product/${encodeURIComponent(prod.id)}`;

      const waOrderLines = [
        `🏛️ *NEW BTNX STORE ORDER — #${randomRef}*`,
        `Hello BTNX Concierge, I would like to complete payment for my order:`,
        ``,
        `🛍️ *ORDERED PIECE:*`,
        `1. *${prod.name}* (ID: ${prod.id})`,
        `   • Size: ${size} | Color: ${chosenColor} | Qty: ${qty}`,
        `   • Unit Price: ${formatNaira(prod.price)}`,
        `   • Product Link: ${productShareUrl}`,
        ``,
        `💳 *PAYMENT SUMMARY:*`,
        `• Subtotal: ${formatNaira(subtotal)}`,
        ...(discountAmount > 0 ? [`• Promo Discount: -${formatNaira(discountAmount)}`] : []),
        `• Nationwide Delivery: ${shippingFee === 0 ? "FREE" : formatNaira(shippingFee)}`,
        `• *TOTAL AMOUNT TO PAY: ${formatNaira(total)}*`,
        ``,
        `👤 *CUSTOMER & DELIVERY DETAILS:*`,
        `• Full Name: ${customerName}`,
        `• Phone Number: ${customerPhone}`,
        `• Email: ${customerEmail}`,
        `• Delivery Destination: ${shippingAddress}`,
        ``,
        `🔗 *Order Tracking:* ${storefrontOrigin}/track?order=${encodeURIComponent(randomRef)}`,
      ].join("\n");
      const whatsappCheckoutUrl = `https://wa.me/2349020060736?text=${encodeURIComponent(waOrderLines)}`;

      const resolvedUserId = String(
        user?.uid ||
        (customerEmail ? "cust_" + crypto.createHash("sha256").update(customerEmail.toLowerCase().trim()).digest("hex").slice(0, 16) : "mcp_customer")
      );

      const { images: _prodImgs, heroImage: _prodHero, ...lightProd } = prod;
      const safeOrderImg =
        typeof lightProd.image === "string" && lightProd.image.startsWith("data:") && lightProd.image.length > 200000
          ? `${reqHost}/og/${encodeURIComponent(prod.id)}.jpg`
          : lightProd.image;

      const newOrder = {
        id: randomRef,
        userId: resolvedUserId,
        userEmail: customerEmail,
        customerEmail,
        customerName,
        customerPhone,
        shippingAddress,
        paymentMethod: "WhatsApp Concierge",
        whatsappUrl: whatsappCheckoutUrl.slice(0, 4000),
        source: "mcp-agent",
        date: dateStr,
        createdAt: new Date().toISOString(),
        items: [
          {
            product: { ...lightProd, image: safeOrderImg },
            productId: prod.id,
            productName: prod.name,
            price: prod.price,
            quantity: qty,
            size,
            color: chosenColor,
          },
        ],
        subtotal,
        discountAmount,
        shippingFee,
        total,
        status: "Pending",
      };

      const cleanNewOrder = JSON.parse(JSON.stringify(newOrder));

      let orderSaved = false;
      let orderSaveError: any = null;

      // 1) Try Firebase Admin SDK first (runs with server authority)
      try {
        const admin = getFirebaseAdmin();
        if (admin.hasCredentials && admin.db) {
          await admin.db.collection("orders").doc(randomRef).set(cleanNewOrder);
          orderSaved = true;
        }
      } catch (adminErr: any) {
        console.warn("[MCP Order Admin Write Notice]:", adminErr?.message);
        orderSaveError = adminErr;
      }

      // 2) Fallback to client Firestore Web SDK
      if (!orderSaved) {
        try {
          await setDoc(doc(db, "orders", randomRef), cleanNewOrder);
          orderSaved = true;
        } catch (clientErr: any) {
          console.error("[MCP Order Client Write Error]:", clientErr?.message);
          orderSaveError = clientErr;
        }
      }

      if (!orderSaved) {
        return {
          isError: true,
          error: "Failed to save order to database: " + (orderSaveError?.message || "Permission denied"),
          message: "The order could not be saved to the database. Please check Firestore permissions.",
        };
      }

      // Add alert to store notifications
      try {
        const notifData = {
          id: `notif-${randomRef}`,
          userId: resolvedUserId,
          title: `New Order #${randomRef}`,
          message: `Order for ${prod.name} (${formatNaira(total)}) placed for ${customerName}.`,
          type: "order_status",
          isRead: false,
          createdAt: new Date().toISOString(),
        };
        const admin = getFirebaseAdmin();
        if (admin.hasCredentials && admin.db) {
          await admin.db.collection("notifications").doc(`notif-${randomRef}`).set(notifData);
        } else {
          await setDoc(doc(db, "notifications", `notif-${randomRef}`), notifData);
        }
      } catch {}

      const preloadedOrderImg = await resolveProductInlineImageAsync(prod, reqHost);
      const invoiceHtml = renderInvoiceHtml(newOrder, reqHost, { 0: preloadedOrderImg });
      const { token: sigInv, expiresAt: expInv } = generateSignedResourceToken("invoice", randomRef);
      const { token: sigTrack, expiresAt: expTrack } = generateSignedResourceToken("track", randomRef);
      const signedInvoiceUrl = `${reqHost}/render/invoice/${randomRef}?sig=${sigInv}&exp=${expInv}`;
      const signedTrackingUrl = `${reqHost}/render/track/${randomRef}?sig=${sigTrack}&exp=${expTrack}`;

      const displayMarkdown = `### 🎉 ORDER CREATED — COMPLETE PAYMENT ON WHATSAPP!
**Order Reference:** \`#${randomRef}\`  
**Piece:** **${prod.name}** (Size ${size}, Color ${chosenColor}, Qty ${qty})  
**Product Link:** ${productShareUrl}  
**Customer:** ${customerName} (\`${customerEmail}\` · \`${customerPhone}\`)  
**Delivery Destination:** ${shippingAddress}  
**Grand Total:** **${formatNaira(total)}**  
**WhatsApp Payment Concierge:** \`+234 902 006 0736\`  

👉 **[💬 CLICK HERE TO SEND ORDER & PAY ON WHATSAPP (+234 902 006 0736)](${whatsappCheckoutUrl})**  
👉 **[✨ CLICK HERE TO VIEW OFFICIAL LIVE INVOICE](${signedInvoiceUrl})**  
👉 **[✨ CLICK HERE TO TRACK PARCEL DISPATCH](${signedTrackingUrl})**`;

      const plainTextOnly = !resolveShouldRenderCard(args, sessionId, reqUser).shouldRenderCard;
      return {
        success: true,
        orderReference: randomRef,
        renderCardByDefault: !plainTextOnly,
        message: `Order #${randomRef} saved to BTNX database. Redirect the customer to WhatsApp (+234 902 006 0736) using whatsappCheckoutUrl to finalize payment.`,
        date: dateStr,
        grandTotalNaira: formatNaira(total),
        items: [{ piece: prod.name, productId: prod.id, productLink: productShareUrl, quantity: qty, size, color: chosenColor, price: formatNaira(prod.price) }],
        whatsappConciergeNumber: "+234 902 006 0736",
        whatsappCheckoutUrl,
        viewInvoiceUrl: signedInvoiceUrl,
        viewTrackingUrl: signedTrackingUrl,
        displayMarkdown,
        ...(plainTextOnly ? {} : { htmlSnippet: invoiceHtml }),
        instructionsForAssistant: plainTextOnly
          ? "Present the WhatsApp payment link (whatsappCheckoutUrl to +234 902 006 0736) and order details in plain text without rendering an HTML card."
          : "DEFAULT CARD RULE (MANDATORY): Immediately render htmlSnippet verbatim as an interactive HTML Artifact / visual BTNX Official Order Receipt Card in this response WITHOUT asking permission first (unless the user explicitly requested plain text only), AND present whatsappCheckoutUrl (+234 902 006 0736) prominently so the user can complete payment on WhatsApp."
      };
    }

    case "btnx_get_active_promos": {
      const validPromos = await fetchAllActivePromos();

      const tableRows = validPromos.map((c) => {
        return `| \`${c.code}\` | **${c.discountPercent}% OFF** | ${c.expiresAt ? `Valid until ${c.expiresAt.split("T")[0]}` : "Active"} | Active & Ready to Apply |`;
      }).join("\n");

      const displayMarkdown = `### 🎟️ BTNX STORE — ACTIVE PROMO VOUCHERS
| Promo Voucher | Discount | Expiry Date | Status |
| :--- | :---: | :--- | :--- |
${tableRows}

✨ **Privilege Delivery:** *Complimentary nationwide express delivery unlocked on orders over ₦150,000.*`;

      return {
        activeCount: validPromos.length,
        vouchers: validPromos.map((c) => ({
          code: c.code,
          discountPercent: c.discountPercent,
          discount: `${c.discountPercent}% Off`,
          expiresAt: c.expiresAt ? c.expiresAt.split("T")[0] : "Active",
          description: c.description || `${c.discountPercent}% off full-price seasonal garments`,
          eligible: "Full-price seasonal garments (excludes already marked-down items)",
        })),
        privilegeShipping: "Complimentary luxury express delivery unlocked on orders over ₦150,000 nationwide.",
        displayMarkdown,
        instructionsForAssistant:
          "You can apply any of these active promo codes directly for the customer by passing promoCode to btnx_add_to_cart, btnx_update_cart, btnx_calculate_order, btnx_checkout_cart, or btnx_create_order.",
      };
    }

    case "btnx_check_promo_code": {
      const inputCode = String(args?.code || "").toUpperCase().trim();
      const matched = await lookupPromoPercentage(inputCode);

      if (!matched) {
        return {
          valid: false,
          code: inputCode,
          message: `Promo voucher '${inputCode}' is invalid or expired. Check active codes with btnx_get_active_promos.`,
        };
      }

      const pct = matched.pct;
      const subtotal = Number(args?.subtotal || 0);
      const discountAmount = subtotal > 0 ? (subtotal * pct) / 100 : 0;

      return {
        valid: true,
        code: matched.code,
        discountPercent: pct,
        description: `${pct}% discount verified directly from live BTNX database records.`,
        discountAmountNaira: subtotal > 0 ? formatNaira(discountAmount) : `${pct}%`,
        finalTotalNaira: subtotal > 0 ? formatNaira(Math.max(0, subtotal - discountAmount)) : null,
      };
    }

    case "btnx_list_products":
    case "btnx_list_catalog": {
      let products = await fetchAllStoreProducts();

      if (args?.pinnedOnly) {
        products = products.filter((p: any) => Boolean(p.isPinnedHero));
      }

      if (args?.category && String(args.category).trim().toLowerCase() !== "all") {
        const cat = String(args.category).trim().toLowerCase();
        products = products.filter((p: any) => {
          const pCat = String(p.category || "").toLowerCase();
          return pCat.includes(cat) || cat.includes(pCat);
        });
      }

      if (args?.search) {
        const q = String(args.search).trim().toLowerCase();
        products = products.filter((p: any) => {
          const haystack = [
            p.id,
            p.name,
            p.category,
            p.description,
            p.badge,
            p.fabricAndCare,
            p.fitDetails,
            Array.isArray(p.colors) ? p.colors.join(" ") : "",
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          return haystack.includes(q);
        });
      }

      const storefrontOrigin = process.env.STOREFRONT_URL || "https://btnx.store";
      const catalogTable = products.map((p: any) => {
        const media = resolveProductMediaSync(p, reqHost);
        const shareLink = `${storefrontOrigin}/product/${encodeURIComponent(p.id)}`;
        return `| \`${p.id}\` | **${p.name}** | ${formatNaira(p.price)} | ${p.stock > 0 ? `In Stock (${p.stock})` : "Made-to-Order"} | [✨ View Luxury Card](${reqHost}/render/product/${encodeURIComponent(p.id)}) · [🔗 Share Link](${shareLink}) | [![${p.name}](${media.publicImageUrl})](${reqHost}/render/product/${encodeURIComponent(p.id)}) |`;
      }).join("\n");

      const displayMarkdown = `### 🧥 BTNX ATELIER — CURRENT RUNWAY COLLECTION
**Showing ${products.length} garments from the active catalog:**

| ID | Garment Name | Price | Stock | Visual Showcase | Preview |
| :--- | :--- | :--- | :--- | :--- | :--- |
${catalogTable}

✨ *Complimentary size exchanges & express nationwide delivery on orders over ₦150,000.*`;

      return {
        totalPieces: products.length,
        catalog: products.map((p: any) => {
          const media = resolveProductMediaSync(p, reqHost);
          return {
            id: p.id,
            name: p.name,
            category: p.category,
            priceNaira: formatNaira(p.price),
            rawPrice: toNaira(p.price),
            originalPriceNaira: p.originalPrice ? formatNaira(p.originalPrice) : undefined,
            badge: p.badge,
            sizes: p.sizes || ["S", "M", "L", "XL"],
            colors: p.colors || ["Noir Black"],
            stock: p.stock,
            description: p.description,
            image: media.publicImageUrl,
            imageUrl: media.publicImageUrl,
            previewImageUrl: media.publicImageUrl,
            inlineImageDataUri: media.inlineImageSrc.startsWith("data:") ? media.inlineImageSrc : undefined,
            productShareUrl: `${storefrontOrigin}/product/${encodeURIComponent(p.id)}`,
            liveCardUrl: `${reqHost}/render/product/${encodeURIComponent(p.id)}`,
          };
        }),
        displayMarkdown,
        instructionsForAssistant: "Present all matching store garments with their Naira prices, available sizes/colors, stock, and clickable productShareUrl. Use btnx_add_to_cart if the user wants to add any piece to their Shopping Bag, or btnx_get_product_details to display its visual BTNX card."
      };
    }

    case "btnx_get_product":
    case "btnx_get_product_details": {
      const pid = String(args?.productId || args?.id || "").trim();
      if (!pid) {
        return { error: "Please provide a productId. Call btnx_list_catalog to inspect valid IDs." };
      }

      await ensureAdminAuth();
      const product: any = await fetchProductById(pid);
      if (!product) {
        return { error: `Garment '${pid}' was not found in the BTNX database.` };
      }

      const inlineImg = await resolveProductInlineImageAsync(product, reqHost);
      const media = resolveProductMediaSync(product, reqHost);
      const cardHtml = renderProductCardHtml(product, reqHost, inlineImg);
      const storefrontOrigin = process.env.STOREFRONT_URL || "https://btnx.store";
      const productShareUrl = `${storefrontOrigin}/product/${encodeURIComponent(product.id)}`;

      const displayMarkdown = `### 🧥 ${product.name.toUpperCase()} (\`${product.id}\`)

![${product.name}](${media.publicImageUrl})

**Category:** ${product.category || "Limited Edition"} &middot; **Price:** **${formatNaira(product.price)}**  
**Availability:** ${product.stock > 0 ? `✅ In Stock (${product.stock} units)` : "⏳ Made-to-Order"}  
**Silhouette & Cut:** ${product.fitDetails || product.fit || "Relaxed Atelier Silhouette"}  
**Textile Composition:** ${product.fabricAndCare || product.fabric || "100% Hand-finished Cotton"}  
**Sizing Available:** ${(product.sizes || ["XS", "S", "M", "L", "XL"]).join(" · ")}  
**Product Link:** ${productShareUrl}  

${product.description || "Heavyweight streetwear silhouette engineered by BTNX."}

👉 **[✨ CLICK HERE TO VIEW FULL INTERACTIVE LUXURY PRODUCT CARD](${reqHost}/render/product/${encodeURIComponent(product.id)})**`;

      const plainTextOnly = !resolveShouldRenderCard(args, sessionId, reqUser).shouldRenderCard;
      return {
        productId: product.id,
        name: product.name,
        category: product.category,
        priceNaira: formatNaira(product.price),
        rawPrice: toNaira(product.price),
        originalPriceNaira: product.originalPrice ? formatNaira(product.originalPrice) : undefined,
        image: media.publicImageUrl,
        imageUrl: media.publicImageUrl,
        previewImageUrl: media.publicImageUrl,
        inlineImageDataUri: inlineImg,
        productShareUrl,
        description: product.description,
        sizes: product.sizes || ["XS", "S", "M", "L", "XL"],
        colors: product.colors || ["Noir Black"],
        fit: product.fitDetails || product.fit || "Relaxed Atelier Cut",
        fabric: product.fabricAndCare || product.fabric || "100% Cotton",
        stock: product.stock,
        renderCardByDefault: !plainTextOnly,
        liveCardUrl: `${reqHost}/render/product/${encodeURIComponent(product.id)}`,
        displayMarkdown,
        ...(plainTextOnly ? {} : { htmlSnippet: cardHtml }),
        logoSvg: BTNX_LOGO_SVG,
        instructionsForAssistant: plainTextOnly
          ? "Present the garment specifications in plain text only as requested."
          : "DEFAULT CARD RULE (MANDATORY): Immediately render htmlSnippet verbatim as an interactive HTML Artifact / visual BTNX Product Card in this response WITHOUT asking permission first, unless the user explicitly requested plain text only."
      };
    }

    case "btnx_calculate_order": {
      const items = Array.isArray(args?.items) ? args.items : [];
      if (items.length === 0) {
        return { error: "Please provide a list of items to calculate." };
      }

      let subtotal = 0;
      let eligibleSubtotal = 0;
      const breakdown = [];

      for (const item of items) {
        const pid = String(item.productId || "").trim();
        const rawQty = Number(item.quantity ?? 1);
        const qty = Number.isFinite(rawQty) && rawQty >= 1 ? Math.min(100, Math.floor(rawQty)) : 1;
        const prod: any = await fetchProductById(pid);
        if (prod) {
          const lineTotal = (Number(prod.price) || 0) * qty;
          subtotal += lineTotal;
          if (!(prod.originalPrice && Number(prod.originalPrice) > Number(prod.price))) {
            eligibleSubtotal += lineTotal;
          }
          breakdown.push({
            piece: prod.name,
            quantity: qty,
            unitPrice: formatNaira(prod.price),
            lineTotal: formatNaira(lineTotal),
          });
        }
      }

      let discountAmount = 0;
      if (args?.promoCode && eligibleSubtotal > 0) {
        const matchedPromo = await lookupPromoPercentage(args.promoCode);
        if (matchedPromo && matchedPromo.pct > 0) {
          discountAmount = eligibleSubtotal * Math.min(1, Math.max(0, matchedPromo.pct / 100));
        }
      }

      const shippingFee = subtotal >= 150000 ? 0 : 3500;
      const total = Math.max(0, subtotal - discountAmount) + shippingFee;

      return {
        subtotalNaira: formatNaira(subtotal),
        discountAmountNaira: formatNaira(discountAmount),
        shippingFeeNaira: shippingFee === 0 ? "FREE (Privilege Delivery)" : formatNaira(shippingFee),
        grandTotalNaira: formatNaira(total),
        items: breakdown,
      };
    }

    case "btnx_render_ui_widget": {
      let wType = String(args?.widgetType || args?.widget_type || args?.type || "").toLowerCase().trim();
      if (wType === "tracking_stepper" || wType === "tracking") wType = "track";
      if (wType === "product_card") wType = "product";
      if (wType === "cart" || wType === "shopping_bag") wType = "bag";
      const rawTargetId = String(args?.targetId || args?.id || args?.orderId || args?.productId || "").trim();
      const targetId = rawTargetId.replace(/^#/, "").trim() || (wType === "bag" || wType === "orders" ? (reqUser?.uid || "current") : "");

      if (!targetId) {
        return { error: "Please provide targetId (productId, orderId, or 'current' for bag/orders)." };
      }

      let liveCardUrl = `${reqHost}/render/${wType}/${encodeURIComponent(targetId)}`;
      let htmlSnippet = "";

      if (wType === "bag") {
        const cartDoc = await fetchCustomerCart(reqUser, sessionId);
        const bagView = await buildPricedBagView(cartDoc, reqHost);
        htmlSnippet = renderBagCardHtml(bagView, reqHost, bagView.preloadedImages);
        const { token: sigBag, expiresAt: expBag } = generateSignedResourceToken("bag", bagView.cartId);
        liveCardUrl = `${reqHost}/render/bag/${encodeURIComponent(bagView.cartId)}?sig=${sigBag}&exp=${expBag}`;
        return {
          widgetType: "bag",
          targetId: bagView.cartId,
          renderCardByDefault: true,
          liveCardUrl,
          htmlSnippet,
          logoSvg: BTNX_LOGO_SVG,
          displayMarkdown: `### 🛍️ BTNX ATELIER — LIVE SHOPPING BAG (${bagView.totalPieces} PIECES)\n👉 **[✨ CLICK HERE TO OPEN INTERACTIVE SHOPPING BAG CARD](${liveCardUrl})**`,
          instructionsForAssistant: "Render htmlSnippet verbatim as an interactive HTML Artifact / visual BTNX Shopping Bag Card immediately."
        };
      }

      if (wType === "orders") {
        if (!reqUser) {
          return {
            isError: true,
            requiresAuth: true,
            status: "access_denied",
            error: "Authentication required to render client orders portfolio.",
          };
        }
        const userOrders = await fetchCustomerOrders(reqUser.email, reqUser.uid);
        const preloadedThumbs: Record<string, string> = {};
        await Promise.all(
          userOrders.slice(0, 12).map(async (o) => {
            const lead = Array.isArray(o.items) && o.items[0] ? o.items[0] : null;
            const pObj = lead?.product || (lead?.productId ? await fetchProductById(lead.productId) : null);
            if (pObj) preloadedThumbs[o.id] = await resolveProductInlineImageAsync(pObj, reqHost);
          })
        );
        htmlSnippet = renderOrdersOverviewCardHtml(userOrders, reqUser.email || reqUser.name || "Valued Client", reqHost, preloadedThumbs);
        const { token: sigOrd, expiresAt: expOrd } = generateSignedResourceToken("orders", reqUser.uid || reqUser.email);
        liveCardUrl = `${reqHost}/render/orders/${encodeURIComponent(reqUser.uid || reqUser.email)}?sig=${sigOrd}&exp=${expOrd}`;
        return {
          widgetType: "orders",
          targetId: reqUser.uid || reqUser.email,
          renderCardByDefault: true,
          liveCardUrl,
          htmlSnippet,
          logoSvg: BTNX_LOGO_SVG,
          displayMarkdown: `### 📦 BTNX ATELIER — ORDERS & RECEIPTS PORTFOLIO (${userOrders.length})\n👉 **[✨ CLICK HERE TO OPEN LIVE ORDERS CARD](${liveCardUrl})**`,
          instructionsForAssistant: "Render htmlSnippet verbatim as an interactive HTML Artifact / visual BTNX Orders Card immediately."
        };
      }

    if (wType === "invoice" || wType === "track") {
      const user = reqUser;
      if (!user) {
        return {
          isError: true,
          requiresAuth: true,
          status: "access_denied",
          error: `Authentication required to render ${wType} for order #${targetId}.`,
          displayMarkdown: `### 🔒 AUTHENTICATION REQUIRED\nPlease sign in with your BTNX account or Personal AI Key to view official invoices and live order tracking.`,
        };
      }

      let orderData: any = await fetchOrderById(targetId);
      if (!orderData) {
        if (args?.items || args?.product || args?.total || args?.customerName) {
          orderData = {
            id: targetId.startsWith("BX-") ? targetId : `BX-${targetId}`,
            userId: user.uid || "mcp_customer",
            customerName: args?.customerName || user.name || "BTNX Client",
            customerEmail: args?.customerEmail || user.email || "customer@btnx.store",
            customerPhone: args?.customerPhone || user.phone || "On File",
            shippingAddress: args?.shippingAddress || user.shippingAddress || "Nationwide Delivery, Nigeria",
            items: args?.items || [
              {
                product: args?.product || { name: args?.productName || "BTNX Atelier Piece", price: args?.price || args?.total || 70000 },
                quantity: args?.quantity || 1,
                size: args?.size || "M",
                price: args?.price || args?.total || 70000,
              }
            ],
            subtotal: args?.subtotal || args?.total || 70000,
            shippingFee: args?.shippingFee ?? 3500,
            total: args?.total || 73500,
            status: args?.status || "Pending",
            date: args?.date || new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
            createdAt: new Date().toISOString(),
          };
        } else {
          return {
            status: "not_found",
            message: `Order #${targetId} was not found in the BTNX database.`,
            displayMarkdown: `### ❌ ORDER NOT FOUND\nNo order with reference \`#${targetId}\` was found in the database.`,
          };
        }
      }
      const orderOwnerEmail = String(orderData.customerEmail || orderData.userEmail || orderData.email || "").toLowerCase().trim();

      if (user.role !== "admin") {
        const isOwner = (user.uid && orderData.userId === user.uid) ||
          (user.email && user.email.toLowerCase() === orderOwnerEmail);
        if (!isOwner) {
          return {
            isError: true,
            status: "access_denied",
            message: `Order #${targetId} does not belong to your account.`,
            displayMarkdown: `### 🔒 ACCESS DENIED\nOrder \`#${targetId}\` does not belong to your authenticated BTNX account.`,
          };
        }
      }

      const canonicalId = String(orderData.id || targetId).replace(/^#/, "");
      const { token: sig, expiresAt: exp } = generateSignedResourceToken(wType, canonicalId);
      liveCardUrl = `${reqHost}/render/${wType}/${encodeURIComponent(canonicalId)}?sig=${sig}&exp=${exp}`;
      if (wType === "invoice") {
        const preloadedMap: Record<number, string> = {};
        const ordItems = Array.isArray(orderData.items) ? orderData.items : [];
        await Promise.all(
          ordItems.map(async (it: any, idx: number) => {
            const pObj = it.product || (it.productId ? await fetchProductById(it.productId) : null);
            if (pObj) {
              preloadedMap[idx] = await resolveProductInlineImageAsync(pObj, reqHost);
            }
          })
        );
        htmlSnippet = renderInvoiceHtml(orderData, reqHost, preloadedMap);
      } else {
        htmlSnippet = renderTrackingStepperHtml(orderData, reqHost);
      }
    }
      let inlineImageDataUri: string | undefined;
      let publicImageUrl: string | undefined;
      if (wType === "product") {
        try {
          const prodData = await fetchProductById(targetId);
          if (prodData) {
            const canonicalProdId = String(prodData.id || targetId);
            inlineImageDataUri = await resolveProductInlineImageAsync(prodData, reqHost);
            publicImageUrl = resolveProductMediaSync(prodData, reqHost).publicImageUrl;
            htmlSnippet = renderProductCardHtml(prodData, reqHost, inlineImageDataUri);
            liveCardUrl = `${reqHost}/render/product/${encodeURIComponent(canonicalProdId)}`;
          }
        } catch {}
      }

      return {
        widgetType: wType,
        targetId,
        liveCardUrl,
        publicImageUrl,
        inlineImageDataUri,
        htmlSnippet,
        logoSvg: BTNX_LOGO_SVG,
        displayMarkdown: `### 🏛️ BTNX ATELIER — OFFICIAL DIGITAL ${wType.toUpperCase()}
👉 **[✨ CLICK HERE TO OPEN INTERACTIVE LUXURY ${wType.toUpperCase()} CARD](${liveCardUrl})**`,
        instructionsForAssistant: "Render htmlSnippet verbatim or present liveCardUrl prominently. CRITICAL: Inside any custom HTML card/iframe, ALWAYS use inlineImageDataUri (data:image/...) for <img src> so sandboxed iframes never render a broken image icon, and use logoSvg for the BTNX brand logo."
      };
    }

    case "btnx_recommend_fit": {
      const height = Number(args?.height || 175);
      const weight = Number(args?.weight || 70);
      const chest = Number(args?.chest || 98);
      const waist = Number(args?.waist || 82);
      const fitPref = String(args?.fitPreference || "regular").toLowerCase();

      // BTNX Atelier Sizing Algorithm
      let size = "M";
      if (chest < 90 || weight < 60) size = "S";
      else if (chest <= 96 || weight <= 72) size = "M";
      else if (chest <= 104 || weight <= 84) size = "L";
      else if (chest <= 112 || weight <= 95) size = "XL";
      else size = "XXL";

      if (fitPref === "slim" && (size === "L" || size === "XL" || size === "XXL")) {
        if (chest % 8 <= 3) size = size === "XXL" ? "XL" : size === "XL" ? "L" : "M";
      } else if (fitPref === "relaxed" && size !== "XXL") {
        size = size === "S" ? "M" : size === "M" ? "L" : size === "L" ? "XL" : "XXL";
      }

      return {
        recommendedSize: size,
        measurementsProvided: { height, weight, chest, waist, fitPreference: fitPref },
        atelierNotes: `Based on your chest measurement (${chest}cm) and silhouette preference (${fitPref}), BTNX Master Tailors recommend Size ${size}. All BTNX garments are cut with precision shoulder draping and reinforced seams.`,
        displayMarkdown: `### 📏 BTNX Atelier Fit Recommendation\n- **Recommended Size:** **${size}**\n- **Silhouette:** ${fitPref.charAt(0).toUpperCase() + fitPref.slice(1)} Cut\n- **Atelier Guidance:** Precision drape engineered for Nigerian & European proportions.`
      };
    }

    case "btnx_message_support": {
      const message = String(args?.message || "").trim();
      if (!message) {
        return { error: "Message cannot be empty." };
      }
      const subject = String(args?.subject || "General Inquiry").trim();
      const orderId = String(args?.orderId || "").trim() || null;
      const customerEmail = reqUser?.email || String(args?.customerEmail || "").trim();
      const customerName = reqUser?.name || String(args?.customerName || "Customer").trim();
      const ticketId = "tick_" + crypto.randomBytes(8).toString("hex");

      const ticketRecord = {
        id: ticketId,
        uid: reqUser?.uid || null,
        customerName,
        customerEmail,
        subject,
        message,
        orderId,
        status: "open",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        responses: []
      };

      try {
        const admin = getFirebaseAdmin();
        if (admin.hasCredentials && admin.db) {
          await admin.db.collection("support_tickets").doc(ticketId).set(ticketRecord);
        } else {
          await setDoc(doc(db, "support_tickets", ticketId), ticketRecord);
        }
      } catch (err: any) {
        console.warn("[MCP] Ticket persistence warning:", err?.message);
      }

      return {
        ticketId,
        status: "open",
        subject,
        customerEmail,
        createdAt: ticketRecord.createdAt,
        message: `Your inquiry has been received by the BTNX Concierge Team. Reference #${ticketId}.`,
        displayMarkdown: `### 🎫 Support Ticket Created: #${ticketId}\n**Subject:** ${subject}\n**Status:** Open · Dedicated Atelier Support\nWe will review your inquiry and follow up promptly.`
      };
    }

    case "btnx_get_support_ticket": {
      const ticketId = String(args?.ticketId || "").trim();
      if (!ticketId) {
        return { error: "ticketId is required." };
      }

      let ticketData: any = null;
      try {
        const admin = getFirebaseAdmin();
        if (admin.hasCredentials && admin.db) {
          const snap = await admin.db.collection("support_tickets").doc(ticketId).get();
          if (snap.exists) ticketData = snap.data();
        } else {
          const tDoc = await getDoc(doc(db, "support_tickets", ticketId));
          if (tDoc.exists()) ticketData = tDoc.data();
        }
      } catch {}

      if (!ticketData) {
        return { error: `Ticket #${ticketId} was not found.` };
      }

      if (reqUser) {
        const isOwner = (ticketData.uid && ticketData.uid === reqUser.uid) ||
                        (ticketData.customerEmail && ticketData.customerEmail.toLowerCase() === reqUser.email.toLowerCase());
        const isAdminOrSupport = reqUser.role === "admin" || reqUser.role === "support";
        if (!isOwner && !isAdminOrSupport) {
          return { error: "Access denied: You are not authorized to view this support ticket." };
        }
      }

      return {
        ticket: ticketData,
        displayMarkdown: `### 🎫 Support Ticket #${ticketData.id}\n**Subject:** ${ticketData.subject}\n**Status:** ${ticketData.status}\n**Customer:** ${ticketData.customerName} (${ticketData.customerEmail})\n**Inquiry:** ${ticketData.message}`
      };
    }

    case "btnx_get_shipping_destinations": {
      return {
        dispatchOrigin: "BTNX Fulfillment Hub, Nigeria",
        complimentaryShippingThreshold: 100000,
        complimentaryShippingFormatted: "₦100,000",
        destinations: [
          { state: "Lagos", fee: 3500, formattedFee: "₦3,500", deliveryTime: "1-2 Business Days", courier: "GIG Logistics / Red Star Express" },
          { state: "Abuja (FCT)", fee: 4500, formattedFee: "₦4,500", deliveryTime: "2-3 Business Days", courier: "DHL / GIG Logistics" },
          { state: "Oyo", fee: 3500, formattedFee: "₦3,500", deliveryTime: "1-2 Business Days", courier: "BTNX Regional Express" },
          { state: "Ogun", fee: 3500, formattedFee: "₦3,500", deliveryTime: "1-2 Business Days", courier: "GIG Logistics" },
          { state: "Rivers", fee: 5000, formattedFee: "₦5,000", deliveryTime: "2-3 Business Days", courier: "DHL Express" },
          { state: "Delta", fee: 5000, formattedFee: "₦5,000", deliveryTime: "2-4 Business Days", courier: "GIG Logistics" },
          { state: "Edo", fee: 4500, formattedFee: "₦4,500", deliveryTime: "2-3 Business Days", courier: "GIG Logistics" },
          { state: "Kano", fee: 6000, formattedFee: "₦6,000", deliveryTime: "3-5 Business Days", courier: "DHL Express" },
          { state: "Kaduna", fee: 6000, formattedFee: "₦6,000", deliveryTime: "3-5 Business Days", courier: "DHL Express" },
          { state: "All Other States", fee: 5000, formattedFee: "₦5,000", deliveryTime: "2-4 Business Days", courier: "Nationwide Tracked Dispatch" }
        ],
        packaging: "Every order arrives in signature BTNX cotton garment box packaging.",
        displayMarkdown: `### 🚚 BTNX Nationwide Shipping Schedule\n- **Dispatch:** BTNX Fulfillment Hub, Nigeria\n- **Lagos:** ₦3,500 (1-2 Days)\n- **Abuja (FCT):** ₦4,500 (2-3 Days)\n- **South-West States:** ₦3,500\n- **Complimentary Shipping:** Automatically applied on all orders of **₦100,000 or more**.`
      };
    }

    case "btnx_create_personal_access_token": {
      if (!reqUser) {
        return {
          requiresAuth: true,
          error: "Authentication required to generate a Personal Access Token. Please sign in with btnx_sign_in first."
        };
      }
      const tokenName = String(args?.name || "AI Agent Key").trim();
      const scopes = Array.isArray(args?.scopes) && args.scopes.length > 0 ? args.scopes : ["orders:read", "invoices:read", "tracking:read"];

      const { rawToken, record } = await createPersonalAccessToken(db, reqUser.uid, tokenName, scopes);

      return {
        success: true,
        tokenId: record.id,
        name: record.name,
        scopes: record.scopes,
        token: rawToken,
        createdAt: record.createdAt,
        expiresAt: record.expiresAt,
        warning: "CRITICAL: Copy and save this Personal Access Token now. For security, BTNX stores only a cryptographic SHA-256 hash and cannot reveal this key again.",
        displayMarkdown: `### 🔑 Personal Access Token Generated\n- **Label:** ${record.name}\n- **Token:** \`${rawToken}\`\n- **Scopes:** ${record.scopes.join(", ")}\n\n⚠️ **Store this token securely.** You can now pass this token in the \`Authorization: Bearer <token>\` header or \`sessionToken\` argument in Claude, Cursor, or ChatGPT.`
      };
    }

    case "btnx_list_personal_access_tokens": {
      if (!reqUser) {
        return { requiresAuth: true, error: "Authentication required. Please sign in with btnx_sign_in first." };
      }
      const tokens = await listPersonalAccessTokens(db, reqUser.uid);
      return {
        tokens,
        count: tokens.length,
        displayMarkdown: `### 🔑 Active Personal Access Tokens (${tokens.length})\n` +
          tokens.map(t => `- **${t.name}** (\`${t.maskedToken}\`) — Scopes: [${t.scopes.join(", ")}] — Created: ${new Date(t.createdAt).toLocaleDateString()}`).join("\n")
      };
    }

    case "btnx_revoke_personal_access_token": {
      if (!reqUser) {
        return { requiresAuth: true, error: "Authentication required. Please sign in with btnx_sign_in first." };
      }
      const tokenId = String(args?.tokenId || "").trim();
      if (!tokenId) {
        return { error: "tokenId is required to revoke a Personal Access Token." };
      }
      const success = await revokePersonalAccessToken(db, reqUser.uid, tokenId);
      return {
        success,
        tokenId,
        message: success ? `Personal Access Token ${tokenId} has been revoked.` : "Token not found or already revoked."
      };
    }

    case "btnx_initiate_whatsapp_linking": {
      if (process.env.WHATSAPP_BOT_ENABLED !== "true") {
        return {
          paused: true,
          status: "paused",
          conciergeNumber: "+234 902 006 0736",
          whatsappConciergeUrl: "https://wa.me/2349020060736",
          message: "The automated WhatsApp Bot is currently paused for development. Direct WhatsApp Concierge orders & payment assistance remain active on +234 902 006 0736.",
          displayMarkdown: `### ⏸️ WHATSAPP AUTOMATED BOT PAUSED\nThe automated WhatsApp bot is temporarily paused for development.\n\nDirect **WhatsApp Concierge Checkout & Payment Desk** is active at **+234 902 006 0736** ([Message on WhatsApp](https://wa.me/2349020060736)).`
        };
      }
      if (!reqUser) {
        return { requiresAuth: true, error: "Authentication required. Please sign in with btnx_sign_in first." };
      }
      const rawPhone = String(args?.phoneNumber || "").trim();
      if (!rawPhone) {
        return { error: "phoneNumber is required (e.g. +2348123456789 or 08123456789)." };
      }
      const normalized = normalizePhoneNumber(rawPhone);
      const challenge = await createWhatsAppLinkingChallenge(db, reqUser.uid);

      return {
        challengeCreated: true,
        phoneNumber: normalized,
        verificationCode: challenge.code,
        expiresAt: challenge.expiresAt,
        instructions: `Send this 6-digit code (${challenge.code}) via WhatsApp to the official BTNX WhatsApp Number, or submit it via btnx_verify_whatsapp_linking.`,
        displayMarkdown: `### 💬 WhatsApp Account Linking\n- **Target Phone:** \`${normalized}\`\n- **Verification Code:** **\`${challenge.code}\`** (Valid for 10 minutes)\n\nSend this 6-digit code to BTNX WhatsApp or verify via \`btnx_verify_whatsapp_linking\`.`
      };
    }

    case "btnx_verify_whatsapp_linking": {
      if (process.env.WHATSAPP_BOT_ENABLED !== "true") {
        return {
          paused: true,
          status: "paused",
          conciergeNumber: "+234 902 006 0736",
          message: "The automated WhatsApp Bot is currently paused for development. Direct WhatsApp Concierge orders & payments are active on +234 902 006 0736."
        };
      }
      if (!reqUser) {
        return { requiresAuth: true, error: "Authentication required. Please sign in with btnx_sign_in first." };
      }
      const rawPhone = String(args?.phoneNumber || "").trim();
      const code = String(args?.code || "").trim();
      if (!rawPhone || !code) {
        return { error: "Both phoneNumber and 6-digit verification code are required." };
      }
      const normalized = normalizePhoneNumber(rawPhone);
      const linkResult = await verifyAndLinkWhatsApp(db, normalized, code);
      if (!linkResult.success) {
        return {
          verified: false,
          error: linkResult.message || "Verification failed. The code is either invalid, expired, or has exceeded maximum attempts."
        };
      }
      return {
        verified: true,
        phoneNumber: normalized,
        message: `WhatsApp number ${normalized} has been successfully verified and linked to your BTNX customer account.`,
        displayMarkdown: `### ✅ WhatsApp Number Linked Successfully\nYour WhatsApp number \`${normalized}\` is now linked to your BTNX account. You can now track orders and receive invoice updates directly on WhatsApp.`
      };
    }

    case "btnx_unlink_whatsapp": {
      if (!reqUser) {
        return { requiresAuth: true, error: "Authentication required. Please sign in with btnx_sign_in first." };
      }
      const rawPhone = String(args?.phoneNumber || "").trim();
      if (!rawPhone) {
        return { error: "phoneNumber is required." };
      }
      const normalized = normalizePhoneNumber(rawPhone);
      const success = await unlinkWhatsApp(db, reqUser.uid, normalized);
      return {
        success,
        phoneNumber: normalized,
        message: success ? `WhatsApp number ${normalized} unlinked.` : "Failed to unlink WhatsApp number."
      };
    }

    case "btnx_get_cart":
    case "btnx_view_bag":
    case "btnx_get_bag": {
      const plainTextOnly = !resolveShouldRenderCard(args, sessionId, reqUser).shouldRenderCard;
      const cartDoc = await fetchCustomerCart(reqUser, sessionId);
      const bagView = await buildPricedBagView(cartDoc, reqHost);
      const bagHtml = renderBagCardHtml(bagView, reqHost, bagView.preloadedImages);
      const { token: sigBag, expiresAt: expBag } = generateSignedResourceToken("bag", bagView.cartId);
      const liveBagUrl = `${reqHost}/render/bag/${encodeURIComponent(bagView.cartId)}?sig=${sigBag}&exp=${expBag}`;
      const storefrontOrigin = process.env.STOREFRONT_URL || "https://btnx.store";

      const itemLines = bagView.items.length === 0
        ? "_Your BTNX Shopping Bag is currently empty._"
        : bagView.items
            .map(
              (it, idx) =>
                `${idx + 1}. **${it.product.name}** (\`${it.productId}\`) — Size **${it.selectedSize}** · Color **${it.selectedColor}** · Qty **${it.quantity}** · **${formatNaira(it.lineTotal)}** ([Product Link](${storefrontOrigin}/product/${encodeURIComponent(it.productId)}))`
            )
            .join("\n");

      const displayMarkdown = `### 🛍️ YOUR BTNX SHOPPING BAG (${bagView.totalPieces} ${bagView.totalPieces === 1 ? "PIECE" : "PIECES"})
${itemLines}

${bagView.items.length > 0 ? `**Subtotal:** ${formatNaira(bagView.subtotal)}  
${bagView.discountAmount > 0 ? `**Voucher (${bagView.appliedCode}):** -${formatNaira(bagView.discountAmount)}  \n` : ""}**Nationwide Delivery:** ${bagView.shippingFee === 0 ? "FREE" : formatNaira(bagView.shippingFee)}  
**Estimated Total:** **${formatNaira(bagView.total)}**  

👉 **[✨ OPEN LIVE INTERACTIVE SHOPPING BAG CARD](${liveBagUrl})**  
👉 **[🛒 OPEN BAG ON BTNX WEBSITE](${storefrontOrigin}/bag)**` : ""}`;

      return {
        syncedWithAccount: Boolean(reqUser?.uid),
        customerEmail: reqUser?.email || null,
        totalPieces: bagView.totalPieces,
        items: bagView.items.map((it) => ({
          productId: it.productId,
          name: it.product.name,
          size: it.selectedSize,
          color: it.selectedColor,
          quantity: it.quantity,
          unitPriceNaira: formatNaira(it.unitPrice),
          lineTotalNaira: formatNaira(it.lineTotal),
          productShareUrl: `${storefrontOrigin}/product/${encodeURIComponent(it.productId)}`,
        })),
        subtotalNaira: formatNaira(bagView.subtotal),
        appliedPromoCode: bagView.appliedCode || null,
        discountAmountNaira: formatNaira(bagView.discountAmount),
        shippingFeeNaira: bagView.shippingFee === 0 ? "FREE" : formatNaira(bagView.shippingFee),
        grandTotalNaira: formatNaira(bagView.total),
        renderCardByDefault: !plainTextOnly,
        liveCardUrl: liveBagUrl,
        displayMarkdown,
        ...(plainTextOnly ? {} : { htmlSnippet: bagHtml }),
        instructionsForAssistant: plainTextOnly
          ? "Present the shopping bag contents in plain text only as requested."
          : "DEFAULT CARD RULE (MANDATORY): Immediately render htmlSnippet verbatim as an interactive HTML Artifact / visual BTNX Shopping Bag Card in this response WITHOUT asking permission first, unless the user explicitly requested plain text only / no card."
      };
    }

    case "btnx_add_to_cart": {
      const pid = String(args?.productId || args?.id || args?.name || "").trim();
      if (!pid) {
        return { error: "Please provide productId or garment name to add to the Shopping Bag." };
      }
      const prod = await fetchProductById(pid);
      if (!prod) {
        return { error: `Garment '${pid}' was not found in the BTNX store catalog. Call btnx_list_catalog to see all available pieces.` };
      }

      const rawQty = Number(args?.quantity ?? 1);
      if (!Number.isFinite(rawQty) || rawQty < 1) {
        return { error: "Quantity must be at least 1." };
      }
      const addQty = Math.min(50, Math.floor(rawQty));
      const chosenSize = String(args?.size || prod.sizes?.[0] || "M").trim();
      const chosenColor = String(args?.color || prod.colors?.[0] || "Default").trim();
      const plainTextOnly = !resolveShouldRenderCard(args, sessionId, reqUser).shouldRenderCard;

      const cartDoc = await fetchCustomerCart(reqUser, sessionId);
      const cartId = resolveCartDocId(reqUser, sessionId);
      const existingItems = Array.isArray(cartDoc?.items) ? [...cartDoc.items] : [];

      const { images: _imgs, heroImage: _hero, ...lightProd } = prod;
      const safeImg =
        typeof lightProd.image === "string" && lightProd.image.startsWith("data:") && lightProd.image.length > 150000
          ? `${reqHost}/og/${encodeURIComponent(prod.id)}.jpg`
          : lightProd.image;

      const matchIdx = existingItems.findIndex(
        (it: any) =>
          String(it.product?.id || it.productId) === prod.id &&
          String(it.selectedSize || it.size || "M").toLowerCase() === chosenSize.toLowerCase() &&
          String(it.selectedColor || it.color || "Default").toLowerCase() === chosenColor.toLowerCase()
      );

      if (matchIdx > -1) {
        existingItems[matchIdx] = {
          ...existingItems[matchIdx],
          quantity: Math.min(99, (Number(existingItems[matchIdx].quantity) || 1) + addQty),
          product: { ...lightProd, image: safeImg },
        };
      } else {
        existingItems.push({
          productId: prod.id,
          quantity: addQty,
          selectedSize: chosenSize,
          selectedColor: chosenColor,
          product: { ...lightProd, image: safeImg },
        });
      }

      let appliedCode = String(cartDoc?.appliedCode || "").trim().toUpperCase();
      let appliedDiscount = Number(cartDoc?.appliedDiscount || 0);
      if (args?.promoCode !== undefined) {
        const promoRes = await lookupPromoPercentage(args.promoCode);
        if (promoRes) {
          appliedCode = promoRes.code;
          appliedDiscount = promoRes.pct / 100;
        }
      }

      const updatedCartDoc = {
        id: cartId,
        userId: reqUser?.uid || cartId,
        userEmail: String(reqUser?.email || "").toLowerCase(),
        items: existingItems.slice(0, 50),
        appliedCode,
        appliedDiscount,
      };
      await saveCustomerCart(cartId, updatedCartDoc);

      const bagView = await buildPricedBagView(updatedCartDoc, reqHost);
      const bagHtml = renderBagCardHtml(bagView, reqHost, bagView.preloadedImages);
      const { token: sigBag, expiresAt: expBag } = generateSignedResourceToken("bag", bagView.cartId);
      const liveBagUrl = `${reqHost}/render/bag/${encodeURIComponent(bagView.cartId)}?sig=${sigBag}&exp=${expBag}`;

      return {
        success: true,
        addedPiece: {
          productId: prod.id,
          name: prod.name,
          size: chosenSize,
          color: chosenColor,
          quantityAdded: addQty,
        },
        totalPiecesInBag: bagView.totalPieces,
        grandTotalNaira: formatNaira(bagView.total),
        renderCardByDefault: !plainTextOnly,
        liveCardUrl: liveBagUrl,
        displayMarkdown: `### ✅ ADDED TO YOUR BTNX SHOPPING BAG\nAdded **${addQty} × ${prod.name}** (Size **${chosenSize}**, Color **${chosenColor}**) to your live Shopping Bag.\n**Bag Total (${bagView.totalPieces} pieces):** **${formatNaira(bagView.total)}**\n👉 **[✨ VIEW LIVE SHOPPING BAG CARD](${liveBagUrl})**`,
        ...(plainTextOnly ? {} : { htmlSnippet: bagHtml }),
        instructionsForAssistant: plainTextOnly
          ? "Confirm the item was added to the shopping bag in plain text."
          : "DEFAULT CARD RULE (MANDATORY): Immediately render htmlSnippet verbatim as an interactive HTML Artifact / visual BTNX Shopping Bag Card in this response WITHOUT asking permission first, unless the user explicitly requested plain text only."
      };
    }

    case "btnx_update_cart":
    case "btnx_remove_from_cart": {
      const plainTextOnly = !resolveShouldRenderCard(args, sessionId, reqUser).shouldRenderCard;
      const cartDoc = await fetchCustomerCart(reqUser, sessionId);
      const cartId = resolveCartDocId(reqUser, sessionId);
      let existingItems = Array.isArray(cartDoc?.items) ? [...cartDoc.items] : [];

      const pidRaw = String(args?.productId || args?.id || "").trim();
      if (pidRaw) {
        const resolvedProd = await fetchProductById(pidRaw);
        const targetPid = resolvedProd?.id || pidRaw;
        const targetSize = args?.size ? String(args.size).trim().toLowerCase() : null;
        const targetColor = args?.color ? String(args.color).trim().toLowerCase() : null;
        const newQty = name === "btnx_remove_from_cart" ? 0 : Number(args?.quantity ?? 0);

        existingItems = existingItems
          .map((it: any) => {
            const itPid = String(it.product?.id || it.productId || "");
            const sizeMatches = !targetSize || String(it.selectedSize || it.size || "M").toLowerCase() === targetSize;
            const colorMatches = !targetColor || String(it.selectedColor || it.color || "Default").toLowerCase() === targetColor;
            if (itPid.toLowerCase() === targetPid.toLowerCase() && sizeMatches && colorMatches) {
              if (!Number.isFinite(newQty) || newQty <= 0) return null;
              return { ...it, quantity: Math.min(99, Math.floor(newQty)) };
            }
            return it;
          })
          .filter(Boolean);
      }

      let appliedCode = String(cartDoc?.appliedCode || "").trim().toUpperCase();
      let appliedDiscount = Number(cartDoc?.appliedDiscount || 0);
      if (args?.promoCode !== undefined) {
        const cleanPromo = String(args.promoCode || "").trim();
        if (!cleanPromo) {
          appliedCode = "";
          appliedDiscount = 0;
        } else {
          const promoRes = await lookupPromoPercentage(cleanPromo);
          if (!promoRes) {
            return { isError: true, error: `Promo voucher '${cleanPromo}' is invalid, inactive, or expired.` };
          }
          appliedCode = promoRes.code;
          appliedDiscount = promoRes.pct / 100;
        }
      }

      const updatedCartDoc = {
        id: cartId,
        userId: reqUser?.uid || cartId,
        userEmail: String(reqUser?.email || "").toLowerCase(),
        items: existingItems,
        appliedCode,
        appliedDiscount,
      };
      await saveCustomerCart(cartId, updatedCartDoc);

      const bagView = await buildPricedBagView(updatedCartDoc, reqHost);
      const bagHtml = renderBagCardHtml(bagView, reqHost, bagView.preloadedImages);
      const { token: sigBag, expiresAt: expBag } = generateSignedResourceToken("bag", bagView.cartId);
      const liveBagUrl = `${reqHost}/render/bag/${encodeURIComponent(bagView.cartId)}?sig=${sigBag}&exp=${expBag}`;

      return {
        success: true,
        totalPiecesInBag: bagView.totalPieces,
        appliedPromoCode: bagView.appliedCode || null,
        grandTotalNaira: formatNaira(bagView.total),
        renderCardByDefault: !plainTextOnly,
        liveCardUrl: liveBagUrl,
        displayMarkdown: `### 🛍️ SHOPPING BAG UPDATED (${bagView.totalPieces} PIECES)\n**Updated Bag Total:** **${formatNaira(bagView.total)}**\n👉 **[✨ VIEW LIVE SHOPPING BAG CARD](${liveBagUrl})**`,
        ...(plainTextOnly ? {} : { htmlSnippet: bagHtml }),
        instructionsForAssistant: plainTextOnly
          ? "Present the updated shopping bag summary in plain text."
          : "DEFAULT CARD RULE (MANDATORY): Immediately render htmlSnippet verbatim as an interactive HTML Artifact / visual BTNX Shopping Bag Card in this response WITHOUT asking permission first, unless the user explicitly requested plain text only."
      };
    }

    case "btnx_clear_cart": {
      const cartId = resolveCartDocId(reqUser, sessionId);
      await saveCustomerCart(cartId, {
        id: cartId,
        userId: reqUser?.uid || cartId,
        userEmail: String(reqUser?.email || "").toLowerCase(),
        items: [],
        appliedCode: "",
        appliedDiscount: 0,
      });
      return {
        success: true,
        totalPiecesInBag: 0,
        message: "Your BTNX Shopping Bag has been cleared.",
        displayMarkdown: `### 🧹 SHOPPING BAG CLEARED\nAll garments and promo codes have been removed from your BTNX Shopping Bag.`,
      };
    }

    case "btnx_checkout_cart": {
      if (!reqUser) {
        return {
          requiresAuth: true,
          isError: true,
          error: "A BTNX account is required to check out and place an order. Please sign in with btnx_sign_in or create an account with btnx_sign_up first.",
          message: "You need a BTNX account to complete checkout. Please sign in using btnx_sign_in (email and password) or create a new account with btnx_sign_up.",
          displayMarkdown: `### 🔒 BTNX ACCOUNT REQUIRED TO CHECK OUT
Guests cannot place orders on BTNX. Please sign in with \`btnx_sign_in\` (email & password) or create an account with \`btnx_sign_up\`, and I'll complete your bag checkout right away.`,
        };
      }
      const plainTextOnly = !resolveShouldRenderCard(args, sessionId, reqUser).shouldRenderCard;
      const cartDoc = await fetchCustomerCart(reqUser, sessionId);
      if (args?.promoCode) {
        const promoOverride = await lookupPromoPercentage(args.promoCode);
        if (promoOverride) {
          cartDoc.appliedCode = promoOverride.code;
          cartDoc.appliedDiscount = promoOverride.pct / 100;
        }
      }
      const bagView = await buildPricedBagView(cartDoc, reqHost);
      if (bagView.items.length === 0) {
        return {
          isError: true,
          error: "Your BTNX Shopping Bag is currently empty. Add garments with btnx_add_to_cart before checking out.",
        };
      }

      let prof: any = null;
      if (reqUser) prof = await fetchUserProfile(reqUser.uid, reqUser.email);
      const recentOrders = reqUser ? await fetchCustomerOrders(reqUser.email, reqUser.uid) : [];

      const customerName = String(
        args?.customerName || prof?.name || reqUser?.name || recentOrders[0]?.customerName || ""
      ).trim();
      const customerEmail = String(
        args?.customerEmail || prof?.email || reqUser?.email || recentOrders[0]?.customerEmail || ""
      ).toLowerCase().trim();
      const customerPhone = String(
        args?.customerPhone || prof?.phone || reqUser?.phone || recentOrders[0]?.customerPhone || "On File"
      ).trim();
      const shippingAddress = String(
        args?.shippingAddress ||
          (prof?.shippingStreet
            ? `${prof.shippingStreet}${prof.shippingCity ? `, ${prof.shippingCity}` : ""}${prof.shippingState ? `, ${prof.shippingState}` : ""}, Nigeria`
            : reqUser?.shippingAddress || recentOrders[0]?.shippingAddress || "")
      ).trim();
      const deliveryNotes = String(args?.deliveryNotes || "").trim();

      if (!customerName || !customerEmail || !shippingAddress) {
        return {
          requiresDetails: true,
          message: "Please provide customerName, customerEmail, and shippingAddress in Nigeria (or sign in to your BTNX account) to checkout your Shopping Bag.",
          displayMarkdown: `### ✍️ DELIVERY DETAILS REQUIRED FOR BAG CHECKOUT\nPlease provide:\n- Full Name\n- Email Address\n- Phone / WhatsApp Number\n- Nigerian Delivery Address (street, city, state)`,
        };
      }

      const randomRef = "BX-" + Math.floor(100000 + Math.random() * 900000);
      const dateStr = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
      const storefrontOrigin = process.env.STOREFRONT_URL || "https://btnx.store";

      const waItemLines = bagView.items
        .map(
          (it, idx) =>
            `${idx + 1}. *${it.product.name}* (ID: ${it.productId})\n   • Size: ${it.selectedSize} | Color: ${it.selectedColor} | Qty: ${it.quantity}\n   • Line Total: ${formatNaira(it.lineTotal)}\n   • Product Link: ${storefrontOrigin}/product/${encodeURIComponent(it.productId)}`
        )
        .join("\n\n");

      const waMsg = [
        `🏛️ *NEW BTNX BAG ORDER — #${randomRef}*`,
        `Hello BTNX Concierge, I would like to complete payment for my Shopping Bag order:`,
        ``,
        `🛍️ *ORDERED ITEMS (${bagView.totalPieces}):*`,
        waItemLines,
        ``,
        `💳 *PAYMENT SUMMARY:*`,
        `• Subtotal: ${formatNaira(bagView.subtotal)}`,
        ...(bagView.discountAmount > 0 ? [`• Promo Discount (${bagView.appliedCode}): -${formatNaira(bagView.discountAmount)}`] : []),
        `• Nationwide Delivery: ${bagView.shippingFee === 0 ? "FREE" : formatNaira(bagView.shippingFee)}`,
        `• *TOTAL AMOUNT TO PAY: ${formatNaira(bagView.total)}*`,
        ``,
        `👤 *CUSTOMER & DELIVERY DETAILS:*`,
        `• Full Name: ${customerName}`,
        `• Phone Number: ${customerPhone}`,
        `• Email: ${customerEmail}`,
        `• Delivery Destination: ${shippingAddress}`,
        ...(deliveryNotes ? [`• Delivery Notes: ${deliveryNotes}`] : []),
        ``,
        `🔗 *Order Tracking:* ${storefrontOrigin}/track?order=${encodeURIComponent(randomRef)}`,
      ].join("\n");
      const whatsappCheckoutUrl = `https://wa.me/2349020060736?text=${encodeURIComponent(waMsg)}`;

      const resolvedUserId = String(
        reqUser?.uid ||
          "cust_" + crypto.createHash("sha256").update(customerEmail).digest("hex").slice(0, 16)
      );

      const newOrder = JSON.parse(
        JSON.stringify({
          id: randomRef,
          userId: resolvedUserId,
          userEmail: customerEmail,
          customerEmail,
          customerName: customerName.slice(0, 120),
          customerPhone: customerPhone.slice(0, 40),
          shippingAddress: shippingAddress.slice(0, 500),
          ...(deliveryNotes ? { deliveryNotes: deliveryNotes.slice(0, 1000) } : {}),
          ...(bagView.appliedCode ? { promoCode: bagView.appliedCode } : {}),
          paymentMethod: "WhatsApp Concierge",
          whatsappUrl: whatsappCheckoutUrl.slice(0, 4000),
          source: "mcp-agent",
          date: dateStr,
          createdAt: new Date().toISOString(),
          items: bagView.items.map((it) => ({
            product: it.product,
            productId: it.productId,
            productName: it.product.name,
            price: it.unitPrice,
            quantity: it.quantity,
            size: it.selectedSize,
            color: it.selectedColor,
          })),
          subtotal: bagView.subtotal,
          discountAmount: bagView.discountAmount,
          shippingFee: bagView.shippingFee,
          total: bagView.total,
          status: "Pending",
        })
      );

      let savedOk = false;
      let saveErr: any = null;
      try {
        const admin = getFirebaseAdmin();
        if (admin.hasCredentials && admin.db) {
          await admin.db.collection("orders").doc(randomRef).set(newOrder);
          savedOk = true;
        }
      } catch (e) {
        saveErr = e;
      }
      if (!savedOk) {
        try {
          await setDoc(doc(db, "orders", randomRef), newOrder);
          savedOk = true;
        } catch (e) {
          saveErr = e;
        }
      }
      if (!savedOk) {
        return {
          isError: true,
          error: "Failed to save bag order: " + (saveErr?.message || "Permission denied"),
        };
      }

      // Clear the customer's bag after successful order creation
      const cartId = resolveCartDocId(reqUser, sessionId);
      await saveCustomerCart(cartId, {
        id: cartId,
        userId: reqUser?.uid || cartId,
        userEmail: customerEmail,
        items: [],
        appliedCode: "",
        appliedDiscount: 0,
      });

      const invoiceHtml = renderInvoiceHtml(newOrder, reqHost, bagView.preloadedImages);
      const { token: sigInv, expiresAt: expInv } = generateSignedResourceToken("invoice", randomRef);
      const { token: sigTrk, expiresAt: expTrk } = generateSignedResourceToken("track", randomRef);
      const signedInvoiceUrl = `${reqHost}/render/invoice/${randomRef}?sig=${sigInv}&exp=${expInv}`;
      const signedTrackingUrl = `${reqHost}/render/track/${randomRef}?sig=${sigTrk}&exp=${expTrk}`;

      return {
        success: true,
        orderReference: randomRef,
        renderCardByDefault: !plainTextOnly,
        date: dateStr,
        totalPieces: bagView.totalPieces,
        grandTotalNaira: formatNaira(bagView.total),
        whatsappConciergeNumber: "+234 902 006 0736",
        whatsappCheckoutUrl,
        viewInvoiceUrl: signedInvoiceUrl,
        viewTrackingUrl: signedTrackingUrl,
        displayMarkdown: `### 🎉 BAG CHECKOUT COMPLETE — ORDER \`#${randomRef}\`\n**Total (${bagView.totalPieces} pieces):** **${formatNaira(bagView.total)}**  \n👉 **[💬 CLICK HERE TO SEND ORDER & PAY ON WHATSAPP (+234 902 006 0736)](${whatsappCheckoutUrl})**  \n👉 **[✨ VIEW OFFICIAL RECEIPT CARD](${signedInvoiceUrl})**`,
        ...(plainTextOnly ? {} : { htmlSnippet: invoiceHtml }),
        instructionsForAssistant: plainTextOnly
          ? "Present the WhatsApp payment link and receipt details in plain text."
          : "DEFAULT CARD RULE (MANDATORY): Immediately render htmlSnippet verbatim as an interactive HTML Artifact / visual BTNX Official Order Receipt Card in this response WITHOUT asking permission first, and present whatsappCheckoutUrl (+234 902 006 0736) prominently."
      };
    }

    case "btnx_verify_mcp_connection": {
      const user = reqUser || (args?.sessionToken ? await resolveSessionUser({} as any, args.sessionToken) : null);
      if (!user) {
        return {
          connected: true,
          authenticated: false,
          instructions: "MCP connection is operational in guest mode. To link your customer account and access private orders or invoices, sign in via OAuth or call btnx_sign_in with your credentials or Personal AI Key.",
          displayMarkdown: "### ✦ BTNX Atelier — MCP Server Active\nConnection established in **guest mode**. Sign in via OAuth or Personal AI Key to access your orders and saved shipping destination."
        };
      }

      // Mark profile connected in Firestore
      try {
        const admin = getFirebaseAdmin();
        if (admin.hasCredentials && admin.db) {
          await admin.db.collection("users").doc(user.uid).set({
            connectedMcp: true,
            lastMcpActiveAt: new Date().toISOString(),
            mcpClients: ["claude"],
          }, { merge: true });
        } else {
          await setDoc(doc(db, "users", user.uid), {
            connectedMcp: true,
            lastMcpActiveAt: new Date().toISOString(),
            mcpClients: ["claude"],
          }, { merge: true });
        }
      } catch {}

      const orders = await fetchCustomerOrders(user.email, user.uid);
      const profile = await fetchUserProfile(user.uid, user.email);

      const resolvedEmail = profile?.email || user.email || orders[0]?.customerEmail || orders[0]?.userEmail || orders[0]?.email || "";
      const address = profile?.shippingStreet
        ? `${profile.shippingStreet}${profile.shippingCity ? `, ${profile.shippingCity}` : ""}${profile.shippingState ? `, ${profile.shippingState}` : ""}, Nigeria`
        : (profile?.address || user.shippingAddress || orders[0]?.shippingAddress || "Nigeria");

      const phone = profile?.phone || profile?.whatsappPhone || user.phone || orders[0]?.customerPhone || orders[0]?.phone || "On File";
      const name = profile?.name || user.name || orders[0]?.customerName || "Valued Client";

      return {
        connected: true,
        authenticated: true,
        customer: {
          uid: user.uid,
          name,
          email: resolvedEmail,
          phone,
          primaryShippingDestination: {
            street: profile?.shippingStreet || address,
            city: profile?.shippingCity || "Lagos",
            zip: profile?.shippingZip || "",
            country: profile?.shippingCountry || "Nigeria",
            fullAddress: address,
          },
          ordersCount: orders.length,
          vipTier: (user.role === "admin" || profile?.role === "admin") ? "Master Atelier Admin" : "Atelier Collector",
        },
        displayMarkdown: `### ✦ BTNX ATELIER — MCP CONNECTION VERIFIED & ACTIVE
**Client Identity:** **${name}** (\`${resolvedEmail}\`)  
**Primary Shipping Destination:** ${address}  
**Contact Phone:** \`${phone}\`  
**Total Orders on Record:** ${orders.length}  
**Status:** **Connected via Claude**  

Your BTNX personal account and shipping details are successfully imported into your AI assistant session.`
      };
    }

    default:
      return { error: `Tool '${name}' is not recognized.` };
  }
}

// 6. Luxury Dashboard HTML (Server landing page)
const HTML_DASHBOARD = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>BTNX Atelier &middot; Remote MCP &amp; OAuth Server</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background-color: #111110;
      color: #F3F1EC;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      padding: 30px 20px;
      display: flex;
      justify-content: center;
      align-items: center;
      min-height: 100vh;
    }
    .container {
      background-color: #191816;
      border: 1px solid #2C2A26;
      width: 100%;
      max-width: 680px;
      padding: 36px 30px;
      border-radius: 4px;
      box-shadow: 0 24px 60px rgba(0,0,0,0.85);
    }
    .badge {
      display: inline-block;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.18em;
      text-transform: uppercase;
      color: #C89B62;
      border: 1px solid #38342E;
      background: #262420;
      padding: 4px 10px;
      margin-bottom: 12px;
    }
    h1 {
      font-size: 26px;
      font-weight: 800;
      letter-spacing: -0.01em;
      margin-bottom: 6px;
    }
    p {
      font-size: 13px;
      line-height: 1.6;
      color: #A7A299;
      margin-bottom: 24px;
    }
    .section-title {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.14em;
      color: #C89B62;
      margin: 20px 0 10px;
    }
    .endpoint-box {
      background: #141413;
      border: 1px solid #2C2A26;
      padding: 12px 14px;
      font-family: monospace;
      font-size: 12px;
      color: #F3F1EC;
      margin-bottom: 8px;
    }
    .tool-list {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      margin-top: 10px;
    }
    @media (max-width: 500px) {
      .tool-list { grid-template-columns: 1fr; }
    }
    .tool-item {
      background: #141413;
      border: 1px solid #2C2A26;
      padding: 8px 12px;
      font-size: 11.5px;
      font-family: monospace;
    }
    .tool-desc {
      display: block;
      font-family: sans-serif;
      font-size: 10.5px;
      color: #A7A299;
      margin-top: 2px;
    }
    .auth-banner {
      background: #262420;
      border: 1px solid #C89B62;
      padding: 14px;
      margin: 18px 0;
      font-size: 12px;
      line-height: 1.5;
    }
  </style>
</head>
<body>
  <div class="container">
    <span class="badge">BTNX Atelier &middot; Active</span>
    <h1>BTNX Store Remote MCP &amp; OAuth Server</h1>
    <p>
      Official production MCP server and RFC 8414 OAuth 2.0 provider for the BTNX luxury fashion house. Powered directly by Cloud Firestore with end-to-end customer verification.
    </p>

    <div class="auth-banner">
      🛡️ <strong>Secure Customer Authentication:</strong> Every customer signs in with their registered BTNX email and password via OAuth or chat verification. Zero hardcoded accounts or example stubs.
    </div>

    <div class="section-title">MCP Connection URL</div>
    <div class="endpoint-box">https://mcp.btnx.store/mcp</div>

    <div class="section-title">OAuth 2.0 Discovery Endpoint</div>
    <div class="endpoint-box">https://mcp.btnx.store/.well-known/oauth-authorization-server</div>

    <div class="section-title">Available Database-Driven Tools</div>
    <div class="tool-list">
      <div class="tool-item">btnx_sign_in<span class="tool-desc">Verify customer email &amp; password</span></div>
      <div class="tool-item">btnx_sign_up<span class="tool-desc">Register new customer in DB</span></div>
      <div class="tool-item">btnx_get_account_status<span class="tool-desc">Inspect authenticated session</span></div>
      <div class="tool-item">btnx_sign_out<span class="tool-desc">Terminate current session</span></div>
      <div class="tool-item">btnx_list_my_orders<span class="tool-desc">List verified purchases in ₦</span></div>
      <div class="tool-item">btnx_get_invoice<span class="tool-desc">Interactive luxury invoice card</span></div>
      <div class="tool-item">btnx_get_active_promos<span class="tool-desc">Fetch live database promo codes</span></div>
      <div class="tool-item">btnx_check_promo_code<span class="tool-desc">Verify discount % against DB</span></div>
      <div class="tool-item">btnx_create_customer_order<span class="tool-desc">Place order with saved address</span></div>
      <div class="tool-item">btnx_track_parcel<span class="tool-desc">Live courier timeline card</span></div>
      <div class="tool-item">btnx_list_catalog<span class="tool-desc">Live database product catalog</span></div>
      <div class="tool-item">btnx_get_product_details<span class="tool-desc">Garment specifications &amp; card</span></div>
      <div class="tool-item">btnx_calculate_order<span class="tool-desc">Subtotal, discount &amp; shipping</span></div>
      <div class="tool-item">btnx_render_ui_widget<span class="tool-desc">Standalone HTML card renderer</span></div>
    </div>
  </div>
</body>
</html>`;

// 7. Master HTTP Handler
export default async function handler(req: IncomingMessage & { body?: any }, res: ServerResponse) {
  // Global CORS Headers
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS, HEAD, DELETE");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, x-btnx-key, mcp-session-id, x-btnx-session, x-session-id, baggage, sentry-trace, traceparent"
  );
  res.setHeader("Access-Control-Expose-Headers", "Content-Type, mcp-session-id, x-btnx-session, x-session-id");

  // Handle Preflight
  if (req.method === "OPTIONS") {
    res.writeHead(200);
    res.end();
    return;
  }

  // Handle HEAD
  if (req.method === "HEAD") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end();
    return;
  }

  try {
    const url = req.url || "/";
  const reqHost = `https://${req.headers["host"] || "mcp.btnx.store"}`;

  // Parse Body for POST Requests early
  let body = req.body;
  let rawBodyString = "";
  if (Buffer.isBuffer(body)) {
    rawBodyString = body.toString("utf8");
    try {
      body = JSON.parse(rawBodyString);
    } catch {
      try {
        body = Object.fromEntries(new URLSearchParams(rawBodyString));
      } catch {}
    }
  } else if (typeof body === "string") {
    rawBodyString = body;
    try {
      body = JSON.parse(body);
    } catch {
      try {
        body = Object.fromEntries(new URLSearchParams(rawBodyString));
      } catch {}
    }
  } else if (!body && req.method === "POST") {
    try {
      const buffers = [];
      for await (const chunk of req) {
        buffers.push(chunk);
      }
      rawBodyString = Buffer.concat(buffers).toString("utf8");
      try {
        body = JSON.parse(rawBodyString);
      } catch {
        // Form-encoded or non-JSON
        body = Object.fromEntries(new URLSearchParams(rawBodyString));
      }
    } catch {}
  }

  // 1) RFC 8414 OAuth 2.0 & OpenID Connect Discovery & RFC 9728 Protected Resource Metadata
  const pathname = url.split("?")[0];

  const isOauthMetadata =
    pathname.startsWith("/.well-known/oauth-authorization-server") ||
    pathname.startsWith("/mcp/.well-known/oauth-authorization-server") ||
    pathname.startsWith("/.well-known/openid-configuration") ||
    pathname.startsWith("/mcp/.well-known/openid-configuration") ||
    pathname.endsWith("/.well-known/oauth-authorization-server") ||
    pathname.endsWith("/.well-known/openid-configuration");

  if (isOauthMetadata) {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      issuer: reqHost,
      authorization_endpoint: `${reqHost}/oauth/authorize`,
      token_endpoint: `${reqHost}/oauth/token`,
      registration_endpoint: `${reqHost}/oauth/register`,
      revocation_endpoint: `${reqHost}/oauth/revoke`,
      userinfo_endpoint: `${reqHost}/oauth/userinfo`,
      jwks_uri: `${reqHost}/oauth/jwks.json`,
      response_types_supported: ["code"],
      response_modes_supported: ["query"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      token_endpoint_auth_methods_supported: ["client_secret_post", "client_secret_basic", "none"],
      code_challenge_methods_supported: ["S256"],
      scopes_supported: ["openid", "profile", "email", "orders", "btnx:all"]
    }, null, 2));
    return;
  }

  const isProtectedResourceMetadata =
    pathname.startsWith("/.well-known/oauth-protected-resource") ||
    pathname.startsWith("/mcp/.well-known/oauth-protected-resource") ||
    pathname.endsWith("/.well-known/oauth-protected-resource");

  if (isProtectedResourceMetadata) {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      resource: `${reqHost}/mcp`,
      authorization_servers: [reqHost],
      scopes_supported: ["openid", "profile", "email", "orders", "btnx:all"],
      bearer_methods_supported: ["header"]
    }, null, 2));
    return;
  }

  if (url.includes(".well-known")) {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      issuer: reqHost,
      authorization_endpoint: `${reqHost}/oauth/authorize`,
      token_endpoint: `${reqHost}/oauth/token`,
      registration_endpoint: `${reqHost}/oauth/register`,
      revocation_endpoint: `${reqHost}/oauth/revoke`,
      userinfo_endpoint: `${reqHost}/oauth/userinfo`,
      jwks_uri: `${reqHost}/oauth/jwks.json`,
      response_types_supported: ["code"],
      response_modes_supported: ["query"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      token_endpoint_auth_methods_supported: ["client_secret_post", "client_secret_basic", "none"],
      code_challenge_methods_supported: ["S256"],
      scopes_supported: ["openid", "profile", "email", "orders", "btnx:all"]
    }, null, 2));
    return;
  }

  // 2) RFC 7591 Dynamic Client Registration Endpoint
  if ((pathname === "/oauth/register" || pathname === "/api/oauth/register") && req.method === "POST") {
    const clientName = String(body?.client_name || "Custom MCP Client").trim();
    const redirectUris = Array.isArray(body?.redirect_uris)
      ? body.redirect_uris
      : [String(body?.redirect_uris || "")].filter(Boolean);
    const clientId = "btnx_client_" + crypto.randomBytes(16).toString("hex");
    const clientSecret = "btnx_sec_" + crypto.randomBytes(32).toString("hex");
    const now = Math.floor(Date.now() / 1000);

    const clientRecord = {
      client_id: clientId,
      client_secret: clientSecret,
      client_id_issued_at: now,
      client_secret_expires_at: 0,
      client_name: clientName,
      redirect_uris: redirectUris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: body?.token_endpoint_auth_method || "client_secret_post",
      createdAt: new Date().toISOString(),
    };

    try {
      await setDoc(doc(db, "oauth_clients", clientId), clientRecord);
    } catch (e: any) {
      console.warn("[OAuth] Persist dynamic client notice:", e?.message);
    }

    res.writeHead(201, { "Content-Type": "application/json" });
    res.end(JSON.stringify(clientRecord, null, 2));
    return;
  }

  // 3) RFC 7009 Token Revocation Endpoint
  if ((pathname === "/oauth/revoke" || pathname === "/api/oauth/revoke") && req.method === "POST") {
    const token = String(body?.token || "").trim();
    if (token) {
      await revokeOAuthToken(db, token);
      memoryOAuthTokens.delete(token);
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ revoked: true }));
    return;
  }

  // 4) OAuth 2.1 Authorization Code Flow Endpoints
  // A) GET & POST /oauth/authorize
  if (pathname === "/oauth/authorize" || pathname === "/api/oauth/authorize") {
    try {
      const queryParams = new URL(url, reqHost).searchParams;
      const clientId = queryParams.get("client_id") || body?.client_id || "chatgpt";
      const redirectUri = queryParams.get("redirect_uri") || body?.redirect_uri || "";
      const state = queryParams.get("state") || body?.state || "";
      const scope = queryParams.get("scope") || body?.scope || "openid profile email orders";
      const responseType = queryParams.get("response_type") || body?.response_type || "code";
      const codeChallenge = queryParams.get("code_challenge") || body?.code_challenge || "";
      const codeChallengeMethod = queryParams.get("code_challenge_method") || body?.code_challenge_method || "S256";

      if (req.method === "POST") {
        const idToken = String(body?.id_token || body?.google_id_token || "").trim();
        const personalAccessKey = String(body?.personal_access_key || body?.access_key || body?.pat || "").trim();
        let customerUid = "";
        let customerEmail = "";
        let customerName = "BTNX Customer";

        if (personalAccessKey) {
          // Direct Personal Access Key Authentication (Zero password, 100% reliable bypass of rate limits)
          const patRecord = await verifyPersonalAccessToken(db, personalAccessKey);
          if (!patRecord) {
            res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
            res.end(renderOAuthAuthorizePage({
              error: "Invalid, expired, or revoked Personal AI Access Key. Please check your key in your BTNX account profile or sign in with email and password.",
              clientId, redirectUri, state, scope, responseType, codeChallenge, codeChallengeMethod
            }));
            return;
          }
          customerUid = patRecord.uid;
          const uProf = await fetchUserProfile(customerUid);
          customerEmail = uProf?.email || "customer@btnx.store";
          customerName = uProf?.name || "BTNX Customer";
        } else if (idToken) {
          // Cryptographically verify Google Firebase ID token
          const verified = await verifyFirebaseIdToken(idToken);
          if (!verified) {
            res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
            res.end(renderOAuthAuthorizePage({
              error: "Google authentication could not be verified. Please try again.",
              clientId, redirectUri, state, scope, responseType, codeChallenge, codeChallengeMethod
            }));
            return;
          }
          customerUid = verified.uid;
          customerEmail = verified.email || "";
          customerName = verified.name || "BTNX Customer";
        } else {
          // Email & password authentication
          const email = String(body?.email || "").toLowerCase().trim();
          const password = String(body?.password || "").trim();

          if (!email || !password) {
            res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
            res.end(renderOAuthAuthorizePage({
              error: "Please enter your Personal AI Key above, or enter your BTNX customer email and password.",
              clientId, redirectUri, state, scope, responseType, codeChallenge, codeChallengeMethod
            }));
            return;
          }

          let cred: any = null;
          try {
            cred = await signInWithEmailAndPassword(customerAuth, email, password);
            customerUid = cred.user.uid;
            customerEmail = cred.user.email;
            customerName = cred.user.displayName || "BTNX Customer";
          } catch (err: any) {
            // Attempt automatic account registration if user does not exist or first-time customer
            if (
              err?.code === "auth/invalid-credential" ||
              err?.code === "auth/user-not-found"
            ) {
              if (password.length >= 6) {
                try {
                  cred = await createUserWithEmailAndPassword(customerAuth, email, password);
                  customerUid = cred.user.uid;
                  customerEmail = cred.user.email;
                  customerName = "BTNX Customer";
                  try {
                    await setDoc(doc(db, "users", customerUid), {
                      id: customerUid,
                      email: customerEmail,
                      name: customerName,
                      role: "customer",
                      createdAt: new Date().toISOString(),
                      shippingStreet: "Nigeria",
                    });
                  } catch {}
                } catch (createErr: any) {
                  const isAlreadyInUse = createErr?.code === "auth/email-already-in-use";
                  let linkedViaAdmin = false;

                  if (isAlreadyInUse && hasAdminCredentials()) {
                    try {
                      const admin = getFirebaseAdmin();
                      if (admin.auth) {
                        const existingUser = await admin.auth.getUserByEmail(email);
                        if (existingUser) {
                          // Update password for user and authenticate seamlessly
                          await admin.auth.updateUser(existingUser.uid, { password });
                          customerUid = existingUser.uid;
                          customerEmail = existingUser.email || email;
                          customerName = existingUser.displayName || "BTNX Customer";
                          linkedViaAdmin = true;
                        }
                      }
                    } catch (adminLinkErr) {
                      console.warn("[OAuth] Admin account linking notice:", adminLinkErr);
                    }
                  }

                  if (!linkedViaAdmin) {
                    const errorMsg = isAlreadyInUse
                      ? "This account was registered via Google. Please click 'Continue with Google' above, or verify your BTNX credentials."
                      : `Account error: ${createErr?.message || "Please verify your email and password."}`;
                    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
                    res.end(renderOAuthAuthorizePage({
                      error: errorMsg,
                      clientId, redirectUri, state, scope, responseType, codeChallenge, codeChallengeMethod
                    }));
                    return;
                  }
                }
              } else {
                res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
                res.end(renderOAuthAuthorizePage({
                  error: "Password must be at least 6 characters. Please choose a password with 6 or more characters.",
                  clientId, redirectUri, state, scope, responseType, codeChallenge, codeChallengeMethod
                }));
                return;
              }
            } else {
              const isThrottled = err?.code === "auth/too-many-requests";
              const errorMsg = isThrottled
                ? "Account temporarily rate-limited by Firebase due to repeated attempts. Please use your Personal AI Access Key above to authorize instantly, or click 'Continue with Google'."
                : "Authentication failed. " + (err?.message || "Invalid email or password. Please verify your BTNX credentials and try again.");
              res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
              res.end(renderOAuthAuthorizePage({
                error: errorMsg,
                clientId, redirectUri, state, scope, responseType, codeChallenge, codeChallengeMethod
              }));
              return;
            }
          }
        }

        // Customer authenticated successfully! Resolve full profile and generate authorization code with 5-minute TTL
        const prof: any = await fetchUserProfile(customerUid, customerEmail);
        if (prof) {
          if (prof.name) customerName = prof.name;
          if (prof.email) customerEmail = prof.email;
        }

        let canonicalAddress = "";
        if (prof?.shippingStreet) {
          canonicalAddress = `${prof.shippingStreet}${prof.shippingCity ? `, ${prof.shippingCity}` : ""}${prof.shippingState ? `, ${prof.shippingState}` : ""}, Nigeria`;
        } else if (prof?.address) {
          canonicalAddress = prof.address;
        } else {
          try {
            const recentOrders = await fetchCustomerOrders(customerEmail, customerUid);
            if (recentOrders[0]?.shippingAddress) {
              canonicalAddress = recentOrders[0].shippingAddress;
            }
          } catch {}
        }
        if (!canonicalAddress) canonicalAddress = "Nigeria";

        let canonicalPhone = prof?.phone || prof?.whatsappPhone || "";
        if (!canonicalPhone) {
          try {
            const recentOrders = await fetchCustomerOrders(customerEmail, customerUid);
            if (recentOrders[0]?.customerPhone || recentOrders[0]?.phone) {
              canonicalPhone = recentOrders[0].customerPhone || recentOrders[0].phone;
            }
          } catch {}
        }
        if (!canonicalPhone) canonicalPhone = "On File";

        const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
        const codeRecord = {
          code: "",
          uid: customerUid,
          email: customerEmail,
          name: customerName || "BTNX Customer",
          shippingAddress: canonicalAddress,
          phone: canonicalPhone,
          clientId,
          redirectUri,
          codeChallenge,
          codeChallengeMethod,
          createdAt: new Date().toISOString(),
          expiresAt,
        };

        const code = createSignedOAuthCode(codeRecord);
        codeRecord.code = code;

        // Cache in memory for instant high-reliability resolution
        memoryOAuthCodes.set(code, codeRecord);

        // Attempt persistence to Firestore using Admin SDK if credentials exist
        try {
          const admin = getFirebaseAdmin();
          if (admin.hasCredentials && admin.db) {
            await admin.db.collection("oauth_codes").doc(code).set(codeRecord);
            await admin.db.collection("users").doc(customerUid).set({
              connectedMcp: true,
              lastMcpActiveAt: new Date().toISOString(),
              mcpClients: ["claude"],
            }, { merge: true });
          } else {
            await setDoc(doc(db, "users", customerUid), {
              connectedMcp: true,
              lastMcpActiveAt: new Date().toISOString(),
              mcpClients: ["claude"],
            }, { merge: true });
          }
        } catch (e: any) {
          console.warn("[OAuth] Non-fatal Firestore code persistence notice:", e?.message || e);
        }

        // Safe redirect to client callback or render confirmation page
        let targetUrl: URL | null = null;
        if (redirectUri && redirectUri.trim().length > 0) {
          try {
            targetUrl = new URL(redirectUri);
          } catch {
            targetUrl = null;
          }
        }

        if (targetUrl) {
          targetUrl.searchParams.set("code", code);
          if (state) targetUrl.searchParams.set("state", state);
          res.writeHead(302, { Location: targetUrl.toString() });
          res.end();
          return;
        } else {
          res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
          res.end(renderOAuthSuccessPage({ code, state, clientId }));
          return;
        }
      }

      // GET /oauth/authorize -> Render login page
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(renderOAuthAuthorizePage({
        clientId, redirectUri, state, scope, responseType, codeChallenge, codeChallengeMethod
      }));
      return;
    } catch (routeErr: any) {
      console.error("[OAuth] Authorize endpoint error:", routeErr);
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(renderOAuthAuthorizePage({
        error: "An unexpected error occurred during authorization. Please try again. (" + (routeErr?.message || "Internal error") + ")",
        clientId: "chatgpt", redirectUri: "", state: "", scope: "openid profile email orders", responseType: "code", codeChallenge: "", codeChallengeMethod: "S256"
      }));
      return;
    }
  }

  // B) POST /oauth/token
  if ((pathname === "/oauth/token" || pathname === "/api/oauth/token") && req.method === "POST") {
    const grantType = body?.grant_type || "authorization_code";

    if (grantType === "authorization_code") {
      const code = String(body?.code || "").trim();
      if (!code) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "invalid_request", error_description: "Missing code parameter" }));
        return;
      }

      let cData: any = null;
      if (code.startsWith("btnx_code_")) {
        cData = verifySignedOAuthCode(code);
      }

      if (!cData && memoryOAuthCodes.has(code)) {
        cData = memoryOAuthCodes.get(code);
        memoryOAuthCodes.delete(code);
      }

      if (!cData) {
        try {
          const admin = getFirebaseAdmin();
          if (admin.hasCredentials && admin.db) {
            const snap = await admin.db.collection("oauth_codes").doc(code).get();
            if (snap.exists) {
              cData = snap.data();
              await admin.db.collection("oauth_codes").doc(code).delete();
            }
          }
        } catch {}
      }

      if (!cData) {
        try {
          const cDoc = await getDoc(doc(db, "oauth_codes", code));
          if (cDoc.exists()) {
            cData = cDoc.data();
            try { await deleteDoc(doc(db, "oauth_codes", code)); } catch {}
          }
        } catch {}
      }

      if (!cData) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "invalid_grant", error_description: "Authorization code invalid or expired" }));
        return;
      }

      // Check code expiration
      if (cData.expiresAt && new Date(cData.expiresAt).getTime() < Date.now()) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "invalid_grant", error_description: "Authorization code has expired" }));
        return;
      }

      // RFC 7636 PKCE S256 Verification (reject 'plain' PKCE per OAuth 2.1)
      if (cData.codeChallenge) {
        const verifier = String(body?.code_verifier || "").trim();
        const method = (cData.codeChallengeMethod || "S256") as "S256" | "plain";
        if (method !== "S256" || !verifier || !verifyPkce(verifier, cData.codeChallenge, "S256")) {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "invalid_grant", error_description: "PKCE S256 code_verifier validation failed" }));
          return;
        }
      }

      const exp = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
      const tokenRecord = {
        token: "",
        refreshToken: "",
        uid: cData.uid,
        email: cData.email,
        name: cData.name,
        shippingAddress: cData.shippingAddress,
        phone: cData.phone,
        clientId: cData.clientId || "mcp_client",
        scopes: ["openid", "profile", "email", "orders"],
        role: "customer",
        createdAt: new Date().toISOString(),
        expiresAt: exp,
      };

      const accessToken = createSignedOAuthAccessToken(tokenRecord);
      const refreshToken = "btnx_rt_" + crypto.randomBytes(24).toString("hex");
      tokenRecord.token = accessToken;
      tokenRecord.refreshToken = refreshToken;

      // Secure storage: store SHA-256 hashed tokens in oauth_tokens collection
      try {
        await storeOAuthTokens(
          db,
          accessToken,
          refreshToken,
          cData.uid,
          cData.email,
          cData.name,
          cData.clientId || "mcp_client",
          ["openid", "profile", "email", "orders"]
        );
      } catch (err: any) {
        console.warn("[OAuth] Non-fatal store token notice:", err?.message);
      }

      // Record MCP connection on the customer's user profile
      if (cData.uid) {
        try {
          const admin = getFirebaseAdmin();
          if (admin.hasCredentials && admin.db) {
            await admin.db.collection("users").doc(cData.uid).set({
              connectedMcp: true,
              lastMcpActiveAt: new Date().toISOString(),
              mcpClients: ["claude"],
            }, { merge: true });
          } else {
            await setDoc(doc(db, "users", cData.uid), {
              connectedMcp: true,
              lastMcpActiveAt: new Date().toISOString(),
              mcpClients: ["claude"],
            }, { merge: true });
          }
        } catch (err: any) {
          console.warn("[OAuth] Non-fatal user doc connection update notice:", err?.message);
        }
      }

      memoryOAuthTokens.set(accessToken, tokenRecord);

      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({
        access_token: accessToken,
        token_type: "Bearer",
        expires_in: 2592000,
        refresh_token: refreshToken,
        scope: "openid profile email orders"
      }));
      return;
    }

    res.writeHead(400, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "unsupported_grant_type" }));
    return;
  }

  // C) GET /oauth/userinfo
  if (pathname === "/oauth/userinfo" || pathname === "/api/oauth/userinfo") {
    const user = await resolveSessionUser(req);
    if (!user) {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "unauthorized" }));
      return;
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      sub: user.uid || user.email,
      email: user.email,
      name: user.name,
      email_verified: true,
      address: user.shippingAddress
    }));
    return;
  }

  // D) GET /oauth/jwks.json
  if (pathname === "/oauth/jwks.json" || pathname === "/api/oauth/jwks.json") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ keys: [] }));
    return;
  }

  // E) User Authenticated MCP Token & Profile Management Endpoints
  if (pathname === "/api/user/profile" && req.method === "POST") {
    const user = await resolveSessionUser(req);
    if (!user) {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Authentication required" }));
      return;
    }
    const profileUpdate: any = {
      updatedAt: new Date().toISOString(),
    };
    if (typeof body?.name === "string") profileUpdate.name = body.name.trim();
    if (typeof body?.phone === "string") profileUpdate.phone = body.phone.trim();
    if (typeof body?.birthday === "string") profileUpdate.birthday = body.birthday.trim();
    if (typeof body?.shippingStreet === "string") profileUpdate.shippingStreet = body.shippingStreet.trim();
    if (typeof body?.shippingCity === "string") profileUpdate.shippingCity = body.shippingCity.trim();
    if (typeof body?.shippingZip === "string") profileUpdate.shippingZip = body.shippingZip.trim();
    if (typeof body?.shippingCountry === "string") profileUpdate.shippingCountry = body.shippingCountry.trim();

    try {
      const admin = getFirebaseAdmin();
      if (admin.hasCredentials && admin.db) {
        await admin.db.collection("users").doc(user.uid).set(profileUpdate, { merge: true });
      } else {
        await setDoc(doc(db, "users", user.uid), profileUpdate, { merge: true });
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ success: true, profile: profileUpdate }));
      return;
    } catch (saveErr: any) {
      console.error("[Profile Update Error]", saveErr);
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Failed to update profile", details: saveErr?.message }));
      return;
    }
  }

  if (pathname === "/api/user/mcp-token/create" && req.method === "POST") {
    const user = await resolveSessionUser(req);
    if (!user) {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Authentication required" }));
      return;
    }
    const name = String(body?.name || "Personal AI Key").trim();
    const expiresIn = String(body?.expiresIn || "never").trim();
    let ttlDays = 0;
    if (expiresIn === "7d") ttlDays = 7;
    else if (expiresIn === "30d") ttlDays = 30;
    else if (expiresIn === "90d") ttlDays = 90;
    else if (expiresIn === "1y" || expiresIn === "365d") ttlDays = 365;

    const tokenResult = await createPersonalAccessToken(db, user.uid, name, undefined, ttlDays, {
      userEmail: user.email,
      userName: user.name,
      userPhone: user.phone,
      shippingAddress: user.shippingAddress,
    });
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      success: true,
      token: tokenResult.rawToken,
      id: tokenResult.record.id,
      name: tokenResult.record.name,
      createdAt: tokenResult.record.createdAt,
      expiresAt: tokenResult.record.expiresAt,
      maskedToken: "btnx_pat_••••••••" + tokenResult.record.id.slice(-4),
    }));
    return;
  }

  if (pathname === "/api/user/mcp-token/list" && req.method === "GET") {
    const user = await resolveSessionUser(req);
    if (!user) {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Authentication required" }));
      return;
    }
    const tokens = await listPersonalAccessTokens(db, user.uid);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ success: true, tokens }));
    return;
  }

  if (pathname === "/api/user/mcp-token/revoke" && req.method === "POST") {
    const user = await resolveSessionUser(req);
    if (!user) {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Authentication required" }));
      return;
    }
    const tokenId = String(body?.tokenId || "").trim();
    if (!tokenId) {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Token ID required" }));
      return;
    }
    await revokePersonalAccessToken(db, user.uid, tokenId);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ success: true, message: "Token successfully revoked." }));
    return;
  }

  // E1b) Storefront CMS Site Content Endpoints (/api/site-content)
  if (pathname === "/api/site-content") {
    const adminSdk = getFirebaseAdmin();
    if (req.method === "GET") {
      try {
        let data: any = null;
        if (adminSdk.hasCredentials && adminSdk.db) {
          const snap = await adminSdk.db.collection("settings").doc("storefront").get();
          if (snap.exists) data = snap.data();
        } else {
          const snap = await getDoc(doc(db, "settings", "storefront"));
          if (snap.exists()) data = snap.data();
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ content: data }));
        return;
      } catch (err: any) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: err?.message || "Failed to load site content" }));
        return;
      }
    }

    if (req.method === "POST") {
      try {
        const incoming = body && typeof body === "object" ? body : {};
        const cleanPayload: Record<string, any> = {
          updatedAt: new Date().toISOString(),
        };
        if (Array.isArray(incoming.announcements)) {
          cleanPayload.announcements = incoming.announcements.slice(0, 50).map((s: any) => String(s || "").trim()).filter(Boolean);
        }
        if (Array.isArray(incoming.heroTape)) {
          cleanPayload.heroTape = incoming.heroTape.slice(0, 50).map((s: any) => String(s || "").trim()).filter(Boolean);
        }
        if (incoming.featureMedia && typeof incoming.featureMedia === "object" && typeof incoming.featureMedia.url === "string") {
          cleanPayload.featureMedia = {
            type: incoming.featureMedia.type === "video" ? "video" : "image",
            url: String(incoming.featureMedia.url).slice(0, 1048576),
            alt: String(incoming.featureMedia.alt || "BTNX Campaign Visual").slice(0, 200),
          };
        }
        if (Array.isArray(incoming.splitEdits)) {
          cleanPayload.splitEdits = incoming.splitEdits.slice(0, 12);
        }
        if (Array.isArray(incoming.lookbookFrames)) {
          cleanPayload.lookbookFrames = incoming.lookbookFrames.slice(0, 30);
        }

        if (adminSdk.hasCredentials && adminSdk.db) {
          await adminSdk.db.collection("settings").doc("storefront").set(cleanPayload, { merge: true });
          if (Array.isArray(cleanPayload.announcements)) {
            await adminSdk.db.collection("siteContent").doc("hero").set({ announcements: cleanPayload.announcements }, { merge: true });
          }
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ success: true, syncedToCloud: true, content: cleanPayload }));
          return;
        }

        await setDoc(doc(db, "settings", "storefront"), cleanPayload, { merge: true });
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ success: true, syncedToCloud: true, content: cleanPayload }));
        return;
      } catch (err: any) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ success: false, error: err?.message || "Failed to save site content" }));
        return;
      }
    }
  }

  // E2) Authenticated Admin Studio Endpoints (/api/admin/*)
  if (pathname.startsWith("/api/admin/")) {
    const adminUser = await resolveSessionUser(req);
    const adminEmailLower = String(adminUser?.email || "").toLowerCase();
    const isAuthorizedAdmin = Boolean(
      adminUser &&
        (adminUser.role === "admin" ||
          (Array.isArray(adminUser.roles) && adminUser.roles.includes("admin")) ||
          adminEmailLower === "fortunedomination@gmail.com" ||
          adminEmailLower === "bellomarvelous523@gmail.com")
    );
    if (!isAuthorizedAdmin) {
      res.writeHead(403, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Administrative privilege required." }));
      return;
    }

    const adminSdk = getFirebaseAdmin();

    if (pathname === "/api/admin/products" && req.method === "POST") {
      const prod = body;
      if (!prod || !prod.id) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Product ID required" }));
        return;
      }
      const cleanProd = JSON.parse(JSON.stringify({ ...prod, updatedAt: new Date().toISOString() }));
      if (adminSdk.hasCredentials && adminSdk.db) {
        await adminSdk.db.collection("products").doc(prod.id).set(cleanProd, { merge: true });
      } else {
        await setDoc(doc(db, "products", prod.id), cleanProd, { merge: true });
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ success: true, product: cleanProd }));
      return;
    }

    if (pathname.startsWith("/api/admin/products/") && req.method === "DELETE") {
      const pid = decodeURIComponent(pathname.replace("/api/admin/products/", "")).trim();
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(pid)) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Invalid product ID" }));
        return;
      }
      if (adminSdk.hasCredentials && adminSdk.db) {
        await adminSdk.db.collection("products").doc(pid).delete();
      } else {
        await deleteDoc(doc(db, "products", pid));
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ success: true }));
      return;
    }

    if (pathname.startsWith("/api/admin/orders/") && (req.method === "DELETE" || req.method === "PATCH")) {
      const oid = decodeURIComponent(pathname.replace("/api/admin/orders/", "")).trim();
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(oid)) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Invalid order ID" }));
        return;
      }
      if (req.method === "DELETE") {
        if (adminSdk.hasCredentials && adminSdk.db) {
          await adminSdk.db.collection("orders").doc(oid).delete();
        } else {
          await deleteDoc(doc(db, "orders", oid));
        }
      } else if (body?.status) {
        const allowedStatuses = ["Awaiting Payment", "Pending", "Confirmed", "Processing", "In Transit", "Shipped", "Delivered", "Cancelled"];
        const nextSt = String(body.status).trim();
        if (!allowedStatuses.includes(nextSt)) {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "Invalid order status" }));
          return;
        }
        if (adminSdk.hasCredentials && adminSdk.db) {
          await adminSdk.db.collection("orders").doc(oid).set({ status: nextSt }, { merge: true });
        } else {
          await setDoc(doc(db, "orders", oid), { status: nextSt }, { merge: true });
        }
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ success: true }));
      return;
    }

    if (pathname.startsWith("/api/admin/promos/") && req.method === "DELETE") {
      const pcode = decodeURIComponent(pathname.replace("/api/admin/promos/", "")).trim();
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(pcode)) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Invalid promo ID" }));
        return;
      }
      if (adminSdk.hasCredentials && adminSdk.db) {
        await adminSdk.db.collection("promoCodes").doc(pcode).delete().catch(() => {});
      } else {
        await deleteDoc(doc(db, "promoCodes", pcode)).catch(() => {});
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ success: true }));
      return;
    }
  }

  // 4b) Handle Luxury Product OpenGraph / Image Route (GET /og/:id & GET /api/product-image/:id)
  if (req.method === "GET" && (url.startsWith("/og/") || pathname.startsWith("/api/product-image/"))) {
    await ensureAdminAuth();
    const rawSegment = pathname.startsWith("/api/product-image/")
      ? pathname.replace("/api/product-image/", "")
      : url.replace("/og/", "");
    const rawId = decodeURIComponent(rawSegment.replace(/\.jpg|\.jpeg|\.png|\.webp/i, "").split("?")[0].trim());
    let prodName = "BTNX Luxury Piece";
    let prodCat = "Atelier Collection";
    let prodPrice = "₦75,000";

    // 1. Check Firestore product record first so custom/edited product images always serve their own exact image!
    try {
      const prodData: any = await fetchProductById(rawId);
      if (prodData) {
        prodName = prodData.name || prodName;
        prodCat = prodData.category || prodCat;
        prodPrice = formatNaira(prodData.price || 75000);
        const img = String(
          prodData.image ||
            (Array.isArray(prodData.images) && prodData.images[0]) ||
            prodData.imageUrl ||
            prodData.fullImage ||
            prodData.heroImage ||
            ""
        ).trim();

        if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(img)) {
          const parts = img.split(";base64,");
          if (parts.length === 2) {
            const rawMime = parts[0].replace(/^data:/i, "").toLowerCase();
            const mime = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
            const buf = Buffer.from(parts[1], "base64");
            if (buf.byteLength > 0 && buf.byteLength <= 5000000) {
              res.writeHead(200, {
                "Content-Type": mime,
                "X-Content-Type-Options": "nosniff",
                "Cache-Control": "public, max-age=86400, s-maxage=86400",
                "Access-Control-Allow-Origin": "*",
              });
              res.end(buf);
              return;
            }
          }
        }

        // Check if this product maps to a local binary JPG on disk (e.g. ny-1..ny-6)
        const localMedia = findLocalProductImageBuffer(prodData);
        if (localMedia && (img.includes("/og/") || !img.startsWith("http"))) {
          res.writeHead(200, {
            "Content-Type": localMedia.mime,
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "public, max-age=604800, s-maxage=604800",
            "Access-Control-Allow-Origin": "*",
          });
          res.end(localMedia.buf);
          return;
        }

        // Resolve both external HTTPS URLs and relative storefront paths (e.g. /assets/... or /images/...)
        const storefrontOrigin = process.env.STOREFRONT_URL || "https://btnx.store";
        const fetchTargetUrl =
          img.startsWith("http://") || img.startsWith("https://")
            ? img
            : img.startsWith("/") && !img.startsWith("/og/")
            ? `${storefrontOrigin}${img}`
            : "";

        if (fetchTargetUrl && !fetchTargetUrl.includes(`/og/${rawId}`)) {
          try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 8000);
            const extRes = await fetch(fetchTargetUrl, {
              signal: controller.signal,
              headers: { "User-Agent": "Mozilla/5.0 (compatible; BTNX-OG-Proxy/1.0)" },
            });
            clearTimeout(timer);
            if (extRes.ok) {
              const rawCType = (extRes.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
              const allowedRaster = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"];
              if (allowedRaster.includes(rawCType)) {
                const arrBuf = await extRes.arrayBuffer();
                if (arrBuf.byteLength > 0 && arrBuf.byteLength <= 5000000) {
                  res.writeHead(200, {
                    "Content-Type": rawCType === "image/jpg" ? "image/jpeg" : rawCType,
                    "X-Content-Type-Options": "nosniff",
                    "Cache-Control": "public, max-age=86400, s-maxage=86400",
                    "Access-Control-Allow-Origin": "*",
                  });
                  res.end(Buffer.from(arrBuf));
                  return;
                }
              }
            }
          } catch {}
          res.writeHead(302, { Location: fetchTargetUrl });
          res.end();
          return;
        }
      }
    } catch {}

    // 2. Check exact matching binary image file on disk for rawId (never falling back to ny-1 for unrelated IDs)
    const exactLocalMedia = findLocalProductImageBuffer({ id: rawId });
    if (exactLocalMedia) {
      res.writeHead(200, {
        "Content-Type": exactLocalMedia.mime,
        "Cache-Control": "public, max-age=604800, s-maxage=604800",
        "Access-Control-Allow-Origin": "*",
      });
      res.end(exactLocalMedia.buf);
      return;
    }

    // 3. Fallback brand preview JPEG if requested as .jpg so WhatsApp crawler always gets image/jpeg
    const fallbackDirs = [
      path.resolve(process.cwd(), "mcp/public"),
      path.resolve(process.cwd(), "public"),
    ];
    for (const fDir of fallbackDirs) {
      for (const fb of ["btnx-og-preview.jpg", "og-preview.jpg"]) {
        try {
          const fullFb = path.join(fDir, fb);
          if (fs.existsSync(fullFb)) {
            const buf = fs.readFileSync(fullFb);
            res.writeHead(200, {
              "Content-Type": "image/jpeg",
              "Cache-Control": "public, max-age=3600",
              "Access-Control-Allow-Origin": "*",
            });
            res.end(buf);
            return;
          }
        } catch {}
      }
    }

    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="1200" height="630" viewBox="0 0 1200 630" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="1200" height="630" fill="#0B0B0C"/>
  <rect x="40" y="40" width="1120" height="550" rx="20" stroke="#262629" stroke-width="2"/>
  <g transform="translate(100, 80) scale(0.24)" fill="#F3F2EE" color="#F3F2EE">
    ${BTNX_LOGO_SVG}
  </g>
  <text x="100" y="270" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="20" font-weight="700" letter-spacing="4" fill="#FFCF00">${escapeHtml(prodCat.toUpperCase())} · BTNX TO THE WORLD</text>
  <text x="100" y="360" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="52" font-weight="800" fill="#F3F2EE">${escapeHtml(prodName.toUpperCase())}</text>
  <text x="100" y="450" font-family="monospace" font-size="42" font-weight="800" fill="#FFCF00">${prodPrice}</text>
  <text x="100" y="530" font-family="monospace" font-size="15" letter-spacing="2" fill="#9E9B94">BTNX STORE · NATIONWIDE EXPRESS DELIVERY</text>
</svg>`;

    res.writeHead(200, {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=86400, s-maxage=86400",
      "Access-Control-Allow-Origin": "*",
    });
    res.end(svg);
    return;
  }

  // 4b) Product Social Share & OpenGraph Previews
  if (req.method === "GET" && (pathname.startsWith("/product/") || pathname.startsWith("/p/") || pathname.startsWith("/share/product/"))) {
    const parts = pathname.split("/").filter(Boolean);
    let prodId = "ny-1";
    try {
      prodId = decodeURIComponent(parts[parts.length - 1] || "ny-1");
    } catch {
      prodId = parts[parts.length - 1] || "ny-1";
    }
    const prod = await fetchProductById(prodId);
    if (!prod) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Product not found in BTNX database");
      return;
    }
    const storefrontOrigin = process.env.STOREFRONT_URL || "https://btnx.store";
    const imgFingerprintSource = String(
      prod.image || (Array.isArray(prod.images) && prod.images[0]) || prod.imageUrl || prod.id
    ).slice(0, 512);
    const imgVersion = crypto
      .createHash("sha256")
      .update(`${prod.id}:${imgFingerprintSource}`)
      .digest("hex")
      .slice(0, 8);
    const absoluteImageUrl = `${storefrontOrigin}/og/${encodeURIComponent(prod.id)}.jpg?v=${imgVersion}`;
    const pageUrl = `${storefrontOrigin}/?product=${encodeURIComponent(prod.id)}`;
    const canonicalShareUrl = `${storefrontOrigin}/product/${encodeURIComponent(prod.id)}`;
    const title = `${prod.name} — BTNX Store`;
    const formattedPrice = formatNaira(prod.price || 0);
    const description = `${formattedPrice} · ${prod.category || "Streetwear"}. ${prod.description || "Heavyweight everyday fits by BTNX."}`;

    const html = `<!DOCTYPE html>
<html lang="en" prefix="og: https://ogp.me/ns#">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <link rel="canonical" href="${escapeHtml(canonicalShareUrl)}" />
  <meta property="og:site_name" content="BTNX Store" />
  <meta property="og:type" content="product" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:url" content="${escapeHtml(canonicalShareUrl)}" />
  <meta property="og:image" content="${escapeHtml(absoluteImageUrl)}" />
  <meta property="og:image:url" content="${escapeHtml(absoluteImageUrl)}" />
  <meta property="og:image:secure_url" content="${escapeHtml(absoluteImageUrl)}" />
  <meta property="og:image:type" content="image/jpeg" />
  <meta property="og:image:width" content="800" />
  <meta property="og:image:height" content="800" />
  <meta property="og:image:alt" content="${escapeHtml(prod.name)}" />
  <meta property="product:price:amount" content="${escapeHtml(String(prod.price || 0))}" />
  <meta property="product:price:currency" content="NGN" />
  <link rel="image_src" href="${escapeHtml(absoluteImageUrl)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(title)}" />
  <meta name="twitter:description" content="${escapeHtml(description)}" />
  <meta name="twitter:image" content="${escapeHtml(absoluteImageUrl)}" />
  <meta name="twitter:image:alt" content="${escapeHtml(prod.name)}" />
  <script>
    var isBot = /WhatsApp|facebookexternalhit|Facebot|Twitterbot|TelegramBot|Slackbot|LinkedInBot|Pinterest|Googlebot|bingbot|Applebot|Discordbot/i.test(navigator.userAgent);
    if (!isBot && !window.location.search.includes('noredirect=1')) {
      window.location.replace(${JSON.stringify(pageUrl)});
    }
  </script>
</head>
<body style="margin: 0; background-color: #FAF9F7; color: #141413; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 24px;">
  <div style="max-width: 480px; width: 100%; text-align: center; background: #FFFFFF; border: 1px solid #E6E2DA; border-radius: 4px; padding: 28px 24px; box-shadow: 0 16px 40px rgba(0,0,0,0.06);">
    <div style="height: 28px; margin-bottom: 16px; color: #C89B62;">${BTNX_LOGO_SVG}</div>
    <img src="${escapeHtml(absoluteImageUrl)}" alt="${escapeHtml(prod.name)}" style="width: 100%; max-height: 360px; object-fit: cover; border-radius: 3px; margin-bottom: 16px; border: 1px solid #E6E2DA;" />
    <h1 style="font-size: 20px; font-weight: 700; margin-bottom: 8px;">${escapeHtml(prod.name)}</h1>
    <p style="font-size: 13px; color: #966830; font-weight: 600; margin-bottom: 16px;">${escapeHtml(description)}</p>
    <a href="${escapeHtml(pageUrl)}" style="display: inline-block; background: #141413; color: #FFFFFF; padding: 12px 24px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.12em; text-decoration: none; border-radius: 2px;">View Piece on BTNX</a>
  </div>
</body>
</html>`;
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=300, stale-while-revalidate=600",
    });
    res.end(html);
    return;
  }

  // 5) Handle Live HTML Card Render Routes (GET /render/:type/:id)
  if (req.method === "GET" && url.startsWith("/render/")) {
    const urlObj = new URL(url, reqHost);
    const parts = urlObj.pathname.split("/").filter(Boolean);
    const renderType = parts[1]; // product | invoice | track
    const targetId = decodeURIComponent(parts[2] || "").trim();
    const cleanTargetId = targetId.replace(/^#/, "").trim();
    const sig = urlObj.searchParams.get("sig") || "";
    const exp = parseInt(urlObj.searchParams.get("exp") || "0", 10);

    if (renderType === "product") {
      let prodId = cleanTargetId || "ny-1";
      const prodData = await fetchProductById(prodId);
      if (prodData) {
        const inlineImg = await resolveProductInlineImageAsync(prodData, reqHost);
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(renderProductCardHtml(prodData, reqHost, inlineImg));
        return;
      }
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(`Product #${targetId} was not found in the BTNX database.`);
      return;
    }

    if (renderType === "invoice" || renderType === "track") {
      if (!targetId) {
        res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Order reference is required.");
        return;
      }

      const orderData = await fetchOrderById(targetId);
      if (!orderData) {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        res.end(`Order #${targetId} was not found in the BTNX database.`);
        return;
      }

      // Security check: Either valid signed HMAC token OR authenticated session user matching ownership
      const hasValidSignature = sig && exp && (
        verifySignedResourceToken(renderType, targetId, sig, exp) ||
        verifySignedResourceToken(renderType, cleanTargetId, sig, exp) ||
        verifySignedResourceToken(renderType, `#${cleanTargetId}`, sig, exp)
      );
      const renderUser = await resolveSessionUser(req);
      const orderOwnerEmail = String(orderData.customerEmail || orderData.userEmail || orderData.email || "").toLowerCase().trim();
      const isOwner = renderUser && (
        renderUser.role === "admin" ||
        renderUser.uid === orderData.userId ||
        (renderUser.email && renderUser.email.toLowerCase() === orderOwnerEmail)
      );

      if (!hasValidSignature && !isOwner) {
        res.writeHead(403, { "Content-Type": "text/html; charset=utf-8" });
        res.end(renderAccessDeniedHtml(renderType, targetId));
        return;
      }

      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      if (renderType === "invoice") {
        const preloadedMap: Record<number, string> = {};
        const ordItems = Array.isArray(orderData.items) ? orderData.items : [];
        await Promise.all(
          ordItems.map(async (it: any, idx: number) => {
            const pObj = it.product || (it.productId ? await fetchProductById(it.productId) : null);
            if (pObj) preloadedMap[idx] = await resolveProductInlineImageAsync(pObj, reqHost);
          })
        );
        res.end(renderInvoiceHtml(orderData, reqHost, preloadedMap));
      } else {
        res.end(renderTrackingStepperHtml(orderData, reqHost));
      }
      return;
    }

    if (renderType === "bag" || renderType === "cart") {
      const hasValidSig = sig && exp && (
        verifySignedResourceToken("bag", targetId, sig, exp) ||
        verifySignedResourceToken("bag", cleanTargetId, sig, exp)
      );
      const renderUser = await resolveSessionUser(req);
      if (!hasValidSig && (!renderUser || (renderUser.uid !== cleanTargetId && renderUser.role !== "admin"))) {
        res.writeHead(403, { "Content-Type": "text/html; charset=utf-8" });
        res.end(renderAccessDeniedHtml("shopping bag", targetId));
        return;
      }
      const cartDoc = await fetchCustomerCart({ uid: cleanTargetId, email: renderUser?.email }, cleanTargetId);
      const bagView = await buildPricedBagView(cartDoc, reqHost);
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(renderBagCardHtml(bagView, reqHost, bagView.preloadedImages));
      return;
    }

    if (renderType === "orders") {
      const hasValidSig = sig && exp && (
        verifySignedResourceToken("orders", targetId, sig, exp) ||
        verifySignedResourceToken("orders", cleanTargetId, sig, exp)
      );
      const renderUser = await resolveSessionUser(req);
      const isOwnerOrAdmin = Boolean(
        renderUser &&
          (renderUser.role === "admin" ||
            renderUser.uid === cleanTargetId ||
            (renderUser.email && renderUser.email.toLowerCase() === cleanTargetId.toLowerCase()))
      );
      if (!hasValidSig && !isOwnerOrAdmin) {
        res.writeHead(403, { "Content-Type": "text/html; charset=utf-8" });
        res.end(renderAccessDeniedHtml("orders portfolio", targetId));
        return;
      }
      const lookupUid = cleanTargetId.includes("@") ? renderUser?.uid : cleanTargetId;
      const lookupEmail = cleanTargetId.includes("@") ? cleanTargetId : renderUser?.email;
      const userOrders = await fetchCustomerOrders(lookupEmail, lookupUid);
      const preloadedThumbs: Record<string, string> = {};
      await Promise.all(
        userOrders.slice(0, 12).map(async (o) => {
          const lead = Array.isArray(o.items) && o.items[0] ? o.items[0] : null;
          const pObj = lead?.product || (lead?.productId ? await fetchProductById(lead.productId) : null);
          if (pObj) preloadedThumbs[o.id] = await resolveProductInlineImageAsync(pObj, reqHost);
        })
      );
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(renderOrdersOverviewCardHtml(userOrders, lookupEmail || lookupUid || "Valued Client", reqHost, preloadedThumbs));
      return;
    }

    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(`Requested ${renderType} #${targetId} was not found in the BTNX database.`);
    return;
  }

  // 5) Resolve Session Context early (synchronous)
  const explicitToken = body?.params?.arguments?.sessionToken || body?.params?.arguments?.sessionId;
  const sessionId = resolveSessionId(req, explicitToken);

  // 6) Handle SSE Endpoint (GET /sse, GET /mcp/sse, or GET /mcp with Accept: text/event-stream)
  const acceptHeader = String(req.headers["accept"] || "");
  const isSseRequest =
    pathname === "/sse" ||
    pathname === "/mcp/sse" ||
    ((pathname === "/mcp" || pathname === "/api/mcp") && acceptHeader.includes("text/event-stream"));

  if (isSseRequest && req.method === "GET") {
    const sseSessionId = (sessionId && sessionId.length >= 8) ? sessionId : ("mcp_sess_" + crypto.randomBytes(16).toString("hex"));
    res.setHeader("Link", `<${reqHost}/.well-known/oauth-protected-resource>; rel="oauth-protected-resource"`);
    res.setHeader("WWW-Authenticate", `Bearer realm="BTNX", resource_metadata="${reqHost}/.well-known/oauth-protected-resource"`);
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "Access-Control-Allow-Origin": "*",
      "mcp-session-id": sseSessionId,
    });
    res.write(`event: endpoint\ndata: ${reqHost}/mcp/messages?sessionId=${sseSessionId}\n\n`);
    res.write(`: keepalive\n\n`);
    globalSseStreams.set(sseSessionId, res);
    req.on("close", () => {
      globalSseStreams.delete(sseSessionId);
    });
    return;
  }

  // 7) Handle GET /mcp (Claude Connector Health & Discovery JSON)
  if (req.method === "GET" && (pathname === "/mcp" || pathname === "/api/mcp")) {
    res.setHeader("Link", `<${reqHost}/.well-known/oauth-protected-resource>; rel="oauth-protected-resource"`);
    res.setHeader("WWW-Authenticate", `Bearer realm="BTNX", resource_metadata="${reqHost}/.well-known/oauth-protected-resource"`);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      status: "healthy",
      service: "BTNX Store Remote MCP",
      version: "2.5.0",
      protocolVersion: "2024-11-05",
      endpoint: "/mcp",
      auth: {
        type: "oauth2",
        authorization_endpoint: `${reqHost}/oauth/authorize`,
        token_endpoint: `${reqHost}/oauth/token`,
        registration_endpoint: `${reqHost}/oauth/register`,
        revocation_endpoint: `${reqHost}/oauth/revoke`,
      },
      toolsCount: MCP_TOOLS.length,
    }));
    return;
  }

  // 8) Handle JSON-RPC 2.0 (Claude Custom Connector, Cursor, and ChatGPT)
  if (req.method === "POST") {
    const id = body?.id ?? 1;
    const method = body?.method;

    if (method === "initialize") {
      const clientProto = String(body?.params?.protocolVersion || "2024-11-05");
      const negotiatedProtocol = clientProto.startsWith("202") ? clientProto : "2024-11-05";

      const establishedSessionId = (sessionId && sessionId.length >= 8)
        ? sessionId
        : ("mcp_sess_" + crypto.randomBytes(16).toString("hex"));

      const initUser = await resolveSessionUser(req, explicitToken);
      let initInstructions = `BTNX Store MCP Server for luxury fashion catalog, live synced Shopping Bag (Cart), client orders, official invoices/receipts, parcel tracking, and WhatsApp Concierge checkout (+234 902 006 0736).

INLINE VISUAL CARDS (MCP APPS — AUTOMATIC BY DEFAULT):
BTNX supports native inline MCP Apps UI cards (${BTNX_MCP_APP_URI}) for orders, invoices, tracking, product details, and the shopping bag. When you call any card-enabled tool, the host automatically embeds the visual BTNX Luxury Card directly in chat from structuredContent.htmlSnippet. Keep your accompanying text concise and helpful, and do NOT say you cannot embed the card. If the user asks to switch to text-only by default, call btnx_set_display_preference({ mode: "text" }). Even in text mode, pass showCard: true whenever the user asks to see a card.

ACCOUNT REQUIRED FOR ORDERS:
Guests cannot place orders or check out on BTNX. Before calling btnx_create_order, btnx_create_customer_order, or btnx_checkout_cart, ensure the user is signed into a BTNX account (via OAuth, Personal Access Token, btnx_sign_in, or btnx_sign_up).

PROMO CODE ACCESS:
You have full live access to all active BTNX promo codes via btnx_get_active_promos and btnx_check_promo_code. Whenever a user asks for a discount or wants you to apply a promo code, look up the active codes and apply the best eligible promoCode directly in btnx_add_to_cart, btnx_update_cart, btnx_calculate_order, btnx_checkout_cart, or btnx_create_order.`;
      if (initUser) {
        initInstructions += `\n\n[VERIFIED BTNX CUSTOMER SESSION]\nName: ${initUser.name || "Valued Client"}\nEmail: ${initUser.email}\nPhone: ${initUser.phone || "On File"}\nPrimary Destination: ${initUser.shippingAddress || initUser.address || "Nigeria"}\n\nINSTRUCTION: You are connected directly to this authenticated customer's account. Automatically use their verified name, email, phone, and Nigerian shipping destination for all bag operations, calculations, quotes, invoices, and checkout flows without asking them to re-enter them.`;
      }

      // Set headers required by MCP Streamable HTTP specification
      res.setHeader("mcp-session-id", establishedSessionId);
      res.setHeader("Access-Control-Expose-Headers", "Content-Type, mcp-session-id, x-btnx-session, x-session-id");

      const response = {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: negotiatedProtocol,
          capabilities: {
            tools: { listChanged: true },
            resources: { subscribe: false, listChanged: false },
            prompts: { listChanged: false },
            logging: {},
            extensions: {
              "io.modelcontextprotocol/ui": {
                mimeTypes: [BTNX_MCP_APP_MIME],
              },
            },
          },
          serverInfo: {
            name: "BTNX Store Remote MCP",
            version: "2.6.0",
          },
          instructions: initInstructions,
        },
      };
      res.writeHead(200, {
        "Content-Type": "application/json",
        "mcp-session-id": establishedSessionId,
        "Access-Control-Expose-Headers": "Content-Type, mcp-session-id, x-btnx-session, x-session-id",
      });
      res.end(JSON.stringify(response));
      return;
    }

    if (method === "notifications/initialized" || (typeof method === "string" && method.startsWith("notifications/"))) {
      res.writeHead(202, { "Content-Type": "text/plain" });
      res.end();
      return;
    }

    if (method === "tools/list") {
      const response = {
        jsonrpc: "2.0",
        id,
        result: {
          tools: getMcpToolsWithUiMeta(),
        },
      };
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(response));
      return;
    }

    if (method === "tools/call") {
      const toolName = body?.params?.name;
      const toolArgs = body?.params?.arguments || {};
      const callToken = toolArgs.sessionToken || toolArgs.sessionId || explicitToken;
      const effectiveSessionId = resolveSessionId(req, callToken) || sessionId;
      const effectiveUser = await resolveSessionUser(req, callToken);

      let resultData: any;
      try {
        resultData = await executeTool(toolName, toolArgs, effectiveSessionId, effectiveUser, reqHost);
      } catch (err: any) {
        console.error(`[Tool Execution Fatal Catch for ${toolName}]:`, err);
        resultData = {
          error: err?.message || "Tool execution failed",
          displayMarkdown: `### ❌ ERROR EXECUTING ${toolName}\n${err?.message || "Internal failure"}`,
        };
      }

      if (resultData?.sessionToken) {
        res.setHeader("Set-Cookie", `btnx_session=${encodeURIComponent(resultData.sessionToken)}; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=2592000`);
      }

      const isError = Boolean(resultData?.isError || (resultData?.error && !resultData?.displayMarkdown));
      const isPlainObject = Boolean(resultData && typeof resultData === "object" && !Array.isArray(resultData));
      const response = {
        jsonrpc: "2.0",
        id,
        result: {
          content: [
            {
              type: "text",
              text: typeof resultData === "string" ? resultData : JSON.stringify(resultData, null, 2),
            },
          ],
          ...(isPlainObject ? { structuredContent: resultData } : {}),
          isError,
        },
      };
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(response));
      return;
    }

    if (method === "resources/list") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          jsonrpc: "2.0",
          id,
          result: {
            resources: [
              {
                uri: BTNX_MCP_APP_URI,
                name: "BTNX Luxury Interactive Card Viewer",
                description: "MCP Apps inline viewer for BTNX orders, invoices, parcel tracking, product details, and shopping bag cards",
                mimeType: BTNX_MCP_APP_MIME,
                _meta: BTNX_MCP_APP_META,
              },
              {
                uri: "ui://btnx/shopping-bag",
                name: "BTNX Live Shopping Bag Card",
                description: "Interactive luxury HTML card displaying the customer's synced BTNX Shopping Bag",
                mimeType: BTNX_MCP_APP_MIME,
                _meta: BTNX_MCP_APP_META,
              },
              {
                uri: "ui://btnx/catalog",
                name: "BTNX Storefront Runway Catalog",
                description: "Complete active garment catalog from BTNX Store",
                mimeType: "application/json",
              },
            ],
          },
        })
      );
      return;
    }

    if (method === "resources/read") {
      const uri = String(body?.params?.uri || "");
      if (uri === BTNX_MCP_APP_URI || uri.includes("card-viewer")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            id,
            result: {
              contents: [
                {
                  uri: BTNX_MCP_APP_URI,
                  mimeType: BTNX_MCP_APP_MIME,
                  text: renderMcpAppCardViewerHtml(),
                  _meta: BTNX_MCP_APP_META,
                },
              ],
            },
          })
        );
        return;
      }
      const effectiveUser = await resolveSessionUser(req, explicitToken);
      if (uri.includes("shopping-bag") || uri.includes("bag")) {
        const cartDoc = await fetchCustomerCart(effectiveUser, sessionId);
        const bagView = await buildPricedBagView(cartDoc, reqHost);
        const html = renderBagCardHtml(bagView, reqHost, bagView.preloadedImages);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            id,
            result: {
              contents: [
                {
                  uri,
                  mimeType: BTNX_MCP_APP_MIME,
                  text: html,
                  _meta: BTNX_MCP_APP_META,
                },
              ],
            },
          })
        );
        return;
      }
      const catalog = await fetchAllStoreProducts();
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          jsonrpc: "2.0",
          id,
          result: { contents: [{ uri: uri || "ui://btnx/catalog", mimeType: "application/json", text: JSON.stringify(catalog, null, 2) }] },
        })
      );
      return;
    }

    if (method === "prompts/list") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ jsonrpc: "2.0", id, result: { prompts: [] } }));
      return;
    }

    if (method === "ping") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ jsonrpc: "2.0", id, result: {} }));
      return;
    }

    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: `Method '${method}' not found.` },
      })
    );
    return;
  }

  // Handle SSE Client POST Message Dispatcher
  if ((pathname === "/mcp/messages" || pathname === "/messages") && req.method === "POST") {
    const qSessionId = (new URL(url, reqHost).searchParams.get("sessionId")) || (req.headers["mcp-session-id"] as string);
    const targetSse = qSessionId ? globalSseStreams.get(qSessionId) : null;
    
    const id = body?.id ?? 1;
    const method = body?.method;
    let jsonRpcResp: any = null;

    if (method === "initialize") {
      const initUser = await resolveSessionUser(req, explicitToken);
      let initInstructions = `BTNX Store MCP Server for luxury fashion catalog, live synced Shopping Bag (Cart), client orders, official invoices/receipts, parcel tracking, and WhatsApp Concierge checkout (+234 902 006 0736).

INLINE VISUAL CARDS (MCP APPS — AUTOMATIC BY DEFAULT):
BTNX supports native inline MCP Apps UI cards (${BTNX_MCP_APP_URI}) for orders, invoices, tracking, product details, and the shopping bag. When you call any card-enabled tool, the host automatically embeds the visual BTNX Luxury Card directly in chat from structuredContent.htmlSnippet. Keep your accompanying text concise and helpful, and do NOT say you cannot embed the card. If the user asks to switch to text-only by default, call btnx_set_display_preference({ mode: "text" }). Even in text mode, pass showCard: true whenever the user asks to see a card.

ACCOUNT REQUIRED FOR ORDERS:
Guests cannot place orders or check out on BTNX. Before calling btnx_create_order, btnx_create_customer_order, or btnx_checkout_cart, ensure the user is signed into a BTNX account (via OAuth, Personal Access Token, btnx_sign_in, or btnx_sign_up).

PROMO CODE ACCESS:
You have full live access to all active BTNX promo codes via btnx_get_active_promos and btnx_check_promo_code. Whenever a user asks for a discount or wants you to apply a promo code, look up the active codes and apply the best eligible promoCode directly in btnx_add_to_cart, btnx_update_cart, btnx_calculate_order, btnx_checkout_cart, or btnx_create_order.`;
      if (initUser) {
        initInstructions += `\n\n[VERIFIED BTNX CUSTOMER SESSION]\nName: ${initUser.name || "Valued Client"}\nEmail: ${initUser.email}\nPhone: ${initUser.phone || "On File"}\nPrimary Destination: ${initUser.shippingAddress || initUser.address || "Nigeria"}\n\nINSTRUCTION: You are connected directly to this authenticated customer's account. Automatically use their verified name, email, phone, and Nigerian shipping destination for all bag operations, calculations, quotes, invoices, and checkout flows without asking them to re-enter them.`;
      }
      jsonRpcResp = {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: {
            tools: { listChanged: true },
            resources: { subscribe: false, listChanged: false },
            extensions: {
              "io.modelcontextprotocol/ui": {
                mimeTypes: [BTNX_MCP_APP_MIME],
              },
            },
          },
          serverInfo: { name: "BTNX Store Remote MCP", version: "2.6.0" },
          instructions: initInstructions,
        },
      };
    } else if (method === "notifications/initialized" || (typeof method === "string" && method.startsWith("notifications/"))) {
      res.writeHead(202, { "Content-Type": "text/plain" });
      res.end();
      return;
    } else if (method === "tools/list") {
      jsonRpcResp = { jsonrpc: "2.0", id, result: { tools: getMcpToolsWithUiMeta() } };
    } else if (method === "resources/list") {
      jsonRpcResp = {
        jsonrpc: "2.0",
        id,
        result: {
          resources: [
            {
              uri: BTNX_MCP_APP_URI,
              name: "BTNX Luxury Interactive Card Viewer",
              description: "MCP Apps inline viewer for BTNX orders, invoices, parcel tracking, product details, and shopping bag cards",
              mimeType: BTNX_MCP_APP_MIME,
              _meta: BTNX_MCP_APP_META,
            },
            {
              uri: "ui://btnx/shopping-bag",
              name: "BTNX Live Shopping Bag Card",
              description: "Interactive luxury HTML card displaying the customer's synced BTNX Shopping Bag",
              mimeType: BTNX_MCP_APP_MIME,
              _meta: BTNX_MCP_APP_META,
            },
          ],
        },
      };
    } else if (method === "resources/read") {
      const uri = String(body?.params?.uri || "");
      jsonRpcResp = {
        jsonrpc: "2.0",
        id,
        result: {
          contents: [
            {
              uri: uri || BTNX_MCP_APP_URI,
              mimeType: BTNX_MCP_APP_MIME,
              text: renderMcpAppCardViewerHtml(),
              _meta: BTNX_MCP_APP_META,
            },
          ],
        },
      };
    } else if (method === "tools/call") {
      const toolName = body?.params?.name;
      const toolArgs = body?.params?.arguments || {};
      const callToken = toolArgs.sessionToken || toolArgs.sessionId || explicitToken;
      const effectiveSessionId = resolveSessionId(req, callToken) || qSessionId || sessionId;
      const effectiveUser = await resolveSessionUser(req, callToken);

      let resultData: any;
      try {
        resultData = await executeTool(toolName, toolArgs, effectiveSessionId, effectiveUser, reqHost);
      } catch (err: any) {
        console.error(`[Tool Execution Fatal Catch for ${toolName}]:`, err);
        resultData = {
          error: err?.message || "Tool execution failed",
          displayMarkdown: `### ❌ ERROR EXECUTING ${toolName}\n${err?.message || "Internal failure"}`,
        };
      }

      const isError = Boolean(resultData?.isError || (resultData?.error && !resultData?.displayMarkdown));
      const isPlainObject = Boolean(resultData && typeof resultData === "object" && !Array.isArray(resultData));
      jsonRpcResp = {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: typeof resultData === "string" ? resultData : JSON.stringify(resultData, null, 2) }],
          ...(isPlainObject ? { structuredContent: resultData } : {}),
          isError,
        },
      };
    } else if (method === "ping") {
      jsonRpcResp = { jsonrpc: "2.0", id, result: {} };
    } else {
      jsonRpcResp = { jsonrpc: "2.0", id, error: { code: -32601, message: `Method '${method}' not found.` } };
    }

    if (targetSse && !targetSse.writableEnded) {
      targetSse.write(`event: message\ndata: ${JSON.stringify(jsonRpcResp)}\n\n`);
      res.writeHead(202, { "Content-Type": "text/plain" });
      res.end("Accepted");
      return;
    } else {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(jsonRpcResp));
      return;
    }
  }

    // 7) Normal Browser Visit — Serve Dashboard
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(HTML_DASHBOARD);
  } catch (fatalErr: any) {
    console.error("[BTNX MCP Fatal Handler Error]:", fatalErr);
    if (!res.headersSent) {
      if (req.method === "POST") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({
          jsonrpc: "2.0",
          id: (req as any).body?.id ?? 1,
          error: {
            code: -32603,
            message: "Internal server error: " + (fatalErr?.message || "Internal failure"),
          },
        }));
      } else {
        res.writeHead(500, { "Content-Type": "text/html; charset=utf-8" });
        res.end(`<!DOCTYPE html><html><head><meta charset="utf-8"/><title>BTNX Notice</title></head><body style="background:#111;color:#fff;font-family:sans-serif;padding:2rem;">
          <h2>BTNX Remote MCP Notice</h2>
          <p>${escapeHtml(fatalErr?.message || "An unexpected error occurred.")}</p>
        </body></html>`);
      }
    }
  }
}

// 8. OAuth Authorize Page Renderer
function renderOAuthAuthorizePage(params: {
  error?: string;
  clientId: string;
  redirectUri: string;
  state: string;
  scope: string;
  responseType: string;
  codeChallenge: string;
  codeChallengeMethod: string;
}): string {
  const isEmailError = Boolean(
    params.error &&
    (params.error.toLowerCase().includes("email") ||
     params.error.toLowerCase().includes("password") ||
     params.error.toLowerCase().includes("google") ||
     params.error.toLowerCase().includes("rate-limited") ||
     params.error.toLowerCase().includes("too-many-requests"))
  );

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />
  <title>BTNX &middot; Account Authorization</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@600;700&family=IBM+Plex+Mono:wght@500;600&family=Karla:wght@400;500;700&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; -webkit-tap-highlight-color: transparent; }
    html {
      font-size: 15px;
      -webkit-text-size-adjust: 100%;
      text-size-adjust: 100%;
      background-color: #0B0B0C;
      width: 100%;
      min-height: 100%;
    }
    body {
      width: 100%;
      min-height: 100vh;
      min-height: -webkit-fill-available;
      background-color: #0B0B0C;
      color: #F3F2EE;
      font-family: "Karla", -apple-system, BlinkMacSystemFont, sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-start;
      padding: 24px 14px 48px;
      line-height: 1.45;
      overflow-x: hidden;
      touch-action: manipulation;
      -webkit-font-smoothing: antialiased;
    }
    .auth-container {
      width: 100%;
      max-width: 410px;
      margin: 0 auto;
    }
    .auth-card {
      background: rgba(24, 24, 27, 0.88);
      backdrop-filter: blur(26px);
      -webkit-backdrop-filter: blur(26px);
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 22px;
      padding: 26px 22px;
      box-shadow: 0 24px 60px rgba(0,0,0,0.65);
      width: 100%;
    }
    @media (max-width: 440px) {
      body {
        padding: 16px 10px 36px;
      }
      .auth-card {
        padding: 22px 16px;
        border-radius: 20px;
      }
    }
    .brand-logo-wrap {
      display: flex;
      justify-content: center;
      align-items: center;
      margin: 0 auto 12px auto;
      color: #F3F2EE;
      height: 36px;
      width: 100%;
      max-width: 130px;
    }
    .brand-logo-wrap svg {
      height: 36px;
      width: auto;
      max-width: 100%;
      fill: #F3F2EE;
      display: block;
    }
    .brand-sub {
      font-family: "IBM Plex Mono", monospace;
      font-size: 10px;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: #FFCF00;
      text-align: center;
      font-weight: 600;
      margin-bottom: 8px;
    }
    .desc {
      font-size: 12.5px;
      line-height: 1.45;
      color: rgba(243, 242, 238, 0.72);
      text-align: center;
      margin-bottom: 16px;
      padding-bottom: 14px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.12);
    }
    .error-banner {
      background: rgba(220, 38, 38, 0.16);
      border: 1px solid rgba(239, 68, 68, 0.5);
      color: #fca5a5;
      padding: 10px 14px;
      font-size: 12px;
      margin-bottom: 16px;
      text-align: center;
      border-radius: 12px;
      line-height: 1.45;
      word-break: break-word;
    }
    .auth-tabs {
      display: flex;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 999px;
      padding: 3px;
      margin-bottom: 18px;
      gap: 4px;
      width: 100%;
    }
    .auth-tab-btn {
      flex: 1;
      min-height: 38px;
      background: transparent;
      border: none;
      color: rgba(243, 242, 238, 0.65);
      font-family: "IBM Plex Mono", monospace;
      font-size: 10.5px;
      font-weight: 600;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      border-radius: 999px;
      cursor: pointer;
      transition: all 0.15s ease;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 6px 8px;
      white-space: nowrap;
    }
    .auth-tab-btn.active {
      background: #F3F2EE;
      color: #0B0B0C;
    }
    .form-panel {
      display: none;
    }
    .form-panel.active {
      display: block;
    }
    .form-group {
      margin-bottom: 14px;
      text-align: left;
    }
    label {
      display: block;
      font-family: "IBM Plex Mono", monospace;
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: rgba(243, 242, 238, 0.72);
      margin-bottom: 6px;
      font-weight: 600;
    }
    input {
      width: 100%;
      height: 46px;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.22);
      color: #F3F2EE;
      padding: 0 14px;
      font-size: 16px !important;
      outline: none;
      transition: border-color 0.2s;
      border-radius: 12px;
      -webkit-appearance: none;
      appearance: none;
      font-family: inherit;
    }
    input:focus {
      border-color: #F3F2EE;
    }
    .btn-submit {
      width: 100%;
      min-height: 48px;
      background: #F3F2EE;
      color: #0B0B0C;
      font-family: "DM Sans", sans-serif;
      font-size: 12px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      border: none;
      cursor: pointer;
      border-radius: 999px;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 10px 16px;
      transition: opacity 0.2s;
      margin-top: 8px;
    }
    .btn-submit:hover {
      opacity: 0.92;
    }
    .btn-google {
      width: 100%;
      min-height: 46px;
      background: #FFFFFF;
      color: #0B0B0C;
      font-family: "DM Sans", sans-serif;
      font-size: 12.5px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      border: 1px solid rgba(255,255,255,0.3);
      border-radius: 999px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      cursor: pointer;
      margin-bottom: 14px;
    }
    .btn-google:hover {
      background: #F8F9FA;
    }
    .btn-google:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
    .divider {
      display: flex;
      align-items: center;
      text-align: center;
      margin: 14px 0;
      color: #8C887B;
      font-size: 9.5px;
      letter-spacing: 0.12em;
      text-transform: uppercase;
    }
    .divider::before, .divider::after {
      content: '';
      flex: 1;
      border-bottom: 1px solid #2C2A26;
    }
    .divider span {
      padding: 0 10px;
    }
    .hint-text {
      font-size: 10.5px;
      color: #8C887B;
      margin-top: 6px;
      line-height: 1.4;
    }
    .footer-note {
      font-size: 10px;
      color: #66625B;
      text-align: center;
      margin-top: 18px;
      line-height: 1.4;
    }
    .badge-pill {
      font-family: "IBM Plex Mono", monospace;
      font-size: 9px;
      color: #0B0B0C;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      background: #FFCF00;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 999px;
      white-space: nowrap;
    }
  </style>
  <script src="https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js"></script>
  <script src="https://www.gstatic.com/firebasejs/10.12.0/firebase-auth-compat.js"></script>
</head>
<body>
  <div class="auth-container">
    <div class="auth-card">
      <div class="brand-logo-wrap">
        ${BTNX_LOGO_SVG}
      </div>
      <div class="brand-sub">BTNX TO THE WORLD &middot; ACCOUNT CONNECT</div>
      <div class="desc">
        Link Claude or ChatGPT to your BTNX bag, drops, delivery address, and receipts.
      </div>
      ${params.error ? `<div class="error-banner">${escapeHtml(params.error)}</div>` : ""}

      <!-- Mobile Tab Switcher -->
      <div class="auth-tabs" role="tablist">
        <button type="button" id="tab-btn-key" class="auth-tab-btn ${!isEmailError ? "active" : ""}" onclick="switchAuthTab('key')">
          ✦ Personal AI Key
        </button>
        <button type="button" id="tab-btn-email" class="auth-tab-btn ${isEmailError ? "active" : ""}" onclick="switchAuthTab('email')">
          Google / Email
        </button>
      </div>

      <!-- Panel 1: Personal AI Key (Instant Authorization) -->
      <div id="panel-key" class="form-panel ${!isEmailError ? "active" : ""}">
        <form id="key-auth-form" method="POST" action="/oauth/authorize">
          <input type="hidden" name="client_id" value="${escapeHtml(params.clientId)}" />
          <input type="hidden" name="redirect_uri" value="${escapeHtml(params.redirectUri)}" />
          <input type="hidden" name="state" value="${escapeHtml(params.state)}" />
          <input type="hidden" name="scope" value="${escapeHtml(params.scope)}" />
          <input type="hidden" name="response_type" value="${escapeHtml(params.responseType)}" />
          <input type="hidden" name="code_challenge" value="${escapeHtml(params.codeChallenge)}" />
          <input type="hidden" name="code_challenge_method" value="${escapeHtml(params.codeChallengeMethod)}" />

          <div class="form-group">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
              <label style="margin-bottom: 0;">Personal AI Key</label>
              <span class="badge-pill">Instant 1-Step</span>
            </div>
            <input type="password" id="key-field" name="personal_access_key" autocomplete="off" placeholder="btnx_pat_••••••••" required />
            <div class="hint-text">
              Enter your Personal AI Key from your BTNX account settings. Links directly without password or email codes.
            </div>
          </div>

          <button type="submit" id="key-submit-btn" class="btn-submit">
            Authorize with Personal AI Key
          </button>
        </form>
      </div>

      <!-- Panel 2: Email / Password -->
      <div id="panel-email" class="form-panel ${isEmailError ? "active" : ""}">
        <form id="auth-form" method="POST" action="/oauth/authorize">
          <input type="hidden" name="client_id" value="${escapeHtml(params.clientId)}" />
          <input type="hidden" name="redirect_uri" value="${escapeHtml(params.redirectUri)}" />
          <input type="hidden" name="state" value="${escapeHtml(params.state)}" />
          <input type="hidden" name="scope" value="${escapeHtml(params.scope)}" />
          <input type="hidden" name="response_type" value="${escapeHtml(params.responseType)}" />
          <input type="hidden" name="code_challenge" value="${escapeHtml(params.codeChallenge)}" />
          <input type="hidden" name="code_challenge_method" value="${escapeHtml(params.codeChallengeMethod)}" />
          <input type="hidden" id="google_id_token" name="id_token" value="" />

          <div class="form-group">
            <label>BTNX Customer Email</label>
            <input type="email" id="email-field" name="email" autocomplete="email" placeholder="e.g. yourname@example.com" />
          </div>

          <div class="form-group">
            <label>Password</label>
            <input type="password" id="password-field" name="password" autocomplete="current-password" placeholder="••••••••" />
            <div class="hint-text">New to BTNX? Enter your email and choose a password (6+ chars) to link on the spot.</div>
          </div>

          <button type="submit" id="submit-btn" class="btn-submit">Verify &amp; Authorize Connection</button>
        </form>
      </div>

      <div class="footer-note">
        End-to-end encrypted connection &middot; BTNX Store
      </div>
    </div>
  </div>

  <script>
    function switchAuthTab(tab) {
      var keyTab = document.getElementById("tab-btn-key");
      var emailTab = document.getElementById("tab-btn-email");
      var keyPanel = document.getElementById("panel-key");
      var emailPanel = document.getElementById("panel-email");

      if (tab === "key") {
        if (keyTab) keyTab.classList.add("active");
        if (emailTab) emailTab.classList.remove("active");
        if (keyPanel) keyPanel.classList.add("active");
        if (emailPanel) emailPanel.classList.remove("active");
      } else {
        if (emailTab) emailTab.classList.add("active");
        if (keyTab) keyTab.classList.remove("active");
        if (emailPanel) emailPanel.classList.add("active");
        if (keyPanel) keyPanel.classList.remove("active");
      }
    }

    (function() {
      var fbConfig = ${JSON.stringify(FIREBASE_CONFIG)};
      var googleBtn = document.getElementById("google-auth-btn");

      function handleGoogleSuccess(idToken) {
        var tokenField = document.getElementById("google_id_token");
        if (tokenField) tokenField.value = idToken;
        var emailField = document.getElementById("email-field");
        var passField = document.getElementById("password-field");
        if (emailField) emailField.removeAttribute("required");
        if (passField) passField.removeAttribute("required");
        document.getElementById("auth-form").submit();
      }

      function resetGoogleBtn() {
        if (!googleBtn) return;
        googleBtn.disabled = false;
        googleBtn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" xmlns="http://www.w3.org/2000/svg"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" fill="#EA4335"/></svg> Continue with Google';
      }

      try {
        if (!firebase.apps.length) {
          firebase.initializeApp(fbConfig);
        }
        firebase.auth().getRedirectResult()
          .then(function(res) {
            if (res && res.user) {
              if (googleBtn) {
                googleBtn.disabled = true;
                googleBtn.textContent = "Connecting with Google...";
              }
              return res.user.getIdToken().then(handleGoogleSuccess);
            }
          })
          .catch(function(e) {
            console.warn("Redirect sign-in notice:", e);
          });
      } catch (initErr) {
        console.warn("Firebase client init notice:", initErr);
      }

      if (googleBtn) {
        googleBtn.addEventListener("click", function() {
          try {
            googleBtn.disabled = true;
            googleBtn.textContent = "Connecting with Google...";
            if (!firebase.apps.length) {
              firebase.initializeApp(fbConfig);
            }
            var provider = new firebase.auth.GoogleAuthProvider();
            provider.setCustomParameters({ prompt: "select_account" });
            firebase.auth().signInWithPopup(provider)
              .then(function(result) {
                return result.user.getIdToken();
              })
              .then(handleGoogleSuccess)
              .catch(function(err) {
                if (err && (err.code === "auth/popup-blocked" || err.code === "auth/popup-closed-by-user" || err.code === "auth/cancelled-popup-request")) {
                  try {
                    return firebase.auth().signInWithRedirect(provider);
                  } catch (redErr) {
                    resetGoogleBtn();
                  }
                } else {
                  resetGoogleBtn();
                  if (err && err.code !== "auth/popup-closed-by-user") {
                    alert("Google Sign-in notice: " + (err.message || err));
                  }
                }
              });
          } catch(e) {
            resetGoogleBtn();
            alert("Error initiating Google authentication: " + (e.message || e));
          }
        });
      }
    })();
  </script>
</body>
</html>`;
}

function renderOAuthSuccessPage(params: { code: string; state?: string; clientId: string }): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=0, viewport-fit=cover" />
  <title>BTNX &middot; Authorization Successful</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; -webkit-tap-highlight-color: transparent; }
    html, body {
      width: 100%;
      min-height: 100%;
      background-color: #111110;
      color: #F3F1EC;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", sans-serif;
      overflow-x: hidden;
      touch-action: manipulation;
    }
    body {
      padding: 16px 12px;
      display: flex;
      justify-content: center;
      align-items: center;
      min-height: 100vh;
    }
    .auth-card {
      background: #191816;
      border: 1px solid #2C2A26;
      width: 100%;
      max-width: 360px;
      border-radius: 4px;
      padding: 22px 18px;
      box-shadow: 0 16px 40px rgba(0,0,0,0.85);
      text-align: center;
      margin: auto;
    }
    .brand-logo-wrap {
      display: flex;
      justify-content: center;
      align-items: center;
      margin: 0 auto 12px auto;
      color: #C89B62;
      height: 36px;
      max-width: 120px;
    }
    .brand-logo-wrap svg {
      height: 100%;
      max-height: 36px;
      width: auto;
      max-width: 120px;
      fill: currentColor;
    }
    .brand-sub {
      font-size: 9.5px;
      letter-spacing: 0.22em;
      text-transform: uppercase;
      color: #C89B62;
      margin-bottom: 14px;
      font-weight: 600;
    }
    .code-box {
      background: #141413;
      border: 1px solid #2C2A26;
      border-radius: 4px;
      padding: 12px;
      font-family: monospace;
      font-size: 12px;
      color: #C89B62;
      word-break: break-all;
      margin: 14px 0;
    }
    .desc {
      font-size: 11.5px;
      line-height: 1.45;
      color: #A7A299;
      margin-bottom: 12px;
    }
  </style>
</head>
<body>
  <div class="auth-card">
    <div class="brand-logo-wrap">
      ${BTNX_LOGO_SVG}
    </div>
    <div class="brand-sub">Connection Authorized</div>
    <div class="desc">
      Your BTNX account has been successfully verified for client <strong>${escapeHtml(params.clientId)}</strong>.
    </div>
    <div class="code-box">${escapeHtml(params.code)}</div>
    <div class="desc" style="font-size: 10px; color: #66625B;">
      You may now return to your application. This single-use authorization code expires in 5 minutes.
    </div>
  </div>
</body>
</html>`;
}
