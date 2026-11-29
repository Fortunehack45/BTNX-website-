import { Order, Product } from "../types";
import { formatNaira } from "./currency";
import { db, auth } from "../lib/firebase";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  doc,
  setDoc,
  onSnapshot,
  query,
  deleteDoc,
} from "firebase/firestore";

export interface SupportAttachmentOrder {
  id: string;
  status: string;
  total: number;
  date: string;
  itemCount: number;
  firstItemName: string;
  firstItemImage?: string;
}

export interface SupportAttachmentProduct {
  id: string;
  name: string;
  category: string;
  price: number;
  image: string;
  selectedSize?: string;
  selectedColor?: string;
}

export interface SupportAttachmentAction {
  actionType: "address_update" | "size_exchange" | "payment_verify";
  title: string;
  details: Record<string, string>;
  status?: "pending" | "approved" | "completed";
}

export interface SupportMessage {
  id: string;
  sender: "customer" | "bot" | "agent" | "system";
  senderName: string;
  senderRole?: string;
  text: string;
  createdAt: string;
  images?: string[];
  attachedOrder?: SupportAttachmentOrder;
  attachedProduct?: SupportAttachmentProduct;
  attachedAction?: SupportAttachmentAction;
  suggestHumanTransfer?: boolean;
  quickReplies?: string[];
}

export interface SupportTicket {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  subject: string;
  topic: string;
  orderId?: string;
  status: "open" | "pending_human" | "human_active" | "resolved";
  mode: "bot" | "human";
  assignedAgent?: string;
  messages: SupportMessage[];
  createdAt: string;
  updatedAt: string;
  unreadByAdmin?: boolean;
  unreadByCustomer?: boolean;
  rating?: number; // 1 to 5 star rating
  feedbackComment?: string;
  feedbackSubmittedAt?: string;
}

export const SUPPORT_TOPICS = [
  "Order & Delivery Status",
  "Delivery Address Update",
  "Size Exchange or Return",
  "Garment Sizing & Fit Advice",
  "Promo Code or Payment Inquiry",
  "General Store Inquiry",
] as const;

const STORAGE_KEY = "btnx_support_tickets_v1";
const CHANNEL_NAME = "btnx_support_sync_channel";

function cleanLegacySupportText(text: string): string {
  if (!text) return text;
  return text
    .replace(/\bOsun\s+(desk|hub|flagship|studio|branch)\b/gi, "BTNX support")
    .replace(/\bBTNX\s+CONCIERGE\s+BOT\b/gi, "BTNX Support")
    .replace(/\bBTNX\s+Automated\s+Concierge\s+bot\b/gi, "BTNX Auto Reply")
    .replace(/\bBTNX\s+Client\s+Care(\s+desk)?\b/gi, "BTNX Support")
    .replace(/\bAutomated\s+Assistant\s*·\s*Instant\s+Reply\b/gi, "Auto Reply")
    .replace(/\bHuman\s+Customer\s+Care(\s+Specialist)?\b/gi, "Support Team")
    .replace(/\bSenior\s+Client\s+Advisor,\s*BTNX\s+Hub\b/gi, "BTNX Support")
    .replace(/\bClient\s+Care\b/gi, "Support")
    .replace(/\s*—\s*/g, ", ");
}

function sanitizeTicket(ticket: SupportTicket): SupportTicket {
  return {
    ...ticket,
    subject: cleanLegacySupportText(ticket.subject),
    assignedAgent: ticket.assignedAgent
      ? cleanLegacySupportText(ticket.assignedAgent)
      : ticket.assignedAgent,
    messages: (ticket.messages || []).map((msg) => ({
      ...msg,
      senderName: cleanLegacySupportText(msg.senderName),
      senderRole: msg.senderRole ? cleanLegacySupportText(msg.senderRole) : msg.senderRole,
      text: cleanLegacySupportText(msg.text),
    })),
  };
}

const SEED_TICKETS: SupportTicket[] = [
  {
    id: "CS-849201",
    userId: "demo-client-1",
    userEmail: "tunde.adeleke@example.com",
    userName: "Tunde Adeleke",
    subject: "Delivery timeline for Order #BX-849201",
    topic: "Order & Delivery Status",
    orderId: "BX-849201",
    status: "human_active",
    mode: "human",
    assignedAgent: "Adaobi N. · BTNX Support",
    createdAt: "2026-11-13T14:20:00.000Z",
    updatedAt: "2026-11-14T08:15:00.000Z",
    unreadByAdmin: true,
    unreadByCustomer: false,
    messages: [
      {
        id: "msg-seed-1",
        sender: "bot",
        senderName: "BTNX Support",
        senderRole: "Auto Reply",
        text: "Hey! Welcome to BTNX Support. Drop your order number or ask about delivery, size swaps, or sizing and we got you.",
        createdAt: "2026-11-13T14:20:00.000Z",
        quickReplies: [
          "Check my order status",
          "Update delivery address",
          "Talk to someone",
        ],
      },
      {
        id: "msg-seed-2",
        sender: "customer",
        senderName: "Tunde Adeleke",
        text: "Hello, I attached my order below. Can someone confirm if the rider will call before getting to Lekki?",
        createdAt: "2026-11-14T08:12:00.000Z",
        attachedOrder: {
          id: "BX-849201",
          status: "In Transit",
          total: 232500,
          date: "12 Nov 2026",
          itemCount: 2,
          firstItemName: "Purple Brooklyn Fleece Hoodie",
          firstItemImage: "",
        },
      },
      {
        id: "msg-seed-3",
        sender: "system",
        senderName: "System",
        text: "Adaobi N. from BTNX Support joined the chat.",
        createdAt: "2026-11-14T08:13:00.000Z",
      },
      {
        id: "msg-seed-4",
        sender: "agent",
        senderName: "Adaobi N.",
        senderRole: "BTNX Support",
        text: "Hey Tunde! Just checked dispatch #TRK-849201 for your Purple Brooklyn Fleece Hoodie and Birmania Crewneck. Your rider is doing the Lagos Island run today and will call you 30 mins before dropping off.",
        createdAt: "2026-11-14T08:15:00.000Z",
      },
    ],
  },
];

export function loadLocalTickets(): SupportTicket[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(SEED_TICKETS));
      return SEED_TICKETS;
    }
    const parsed = JSON.parse(raw) as SupportTicket[];
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed.map(sanitizeTicket)
      : SEED_TICKETS;
  } catch {
    return SEED_TICKETS;
  }
}

export function saveLocalTickets(tickets: SupportTicket[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tickets));
    window.dispatchEvent(new CustomEvent("btnx-support-updated"));
    if (typeof BroadcastChannel !== "undefined") {
      const bc = new BroadcastChannel(CHANNEL_NAME);
      bc.postMessage({ type: "SYNC_TICKETS", timestamp: Date.now() });
      bc.close();
    }
  } catch {
    // ignore quota or private mode issues
  }
}

export async function persistTicket(ticket: SupportTicket, syncFirestore = true) {
  const existing = loadLocalTickets();
  const idx = existing.findIndex((t) => t.id === ticket.id);
  const next =
    idx > -1
      ? existing.map((t) => (t.id === ticket.id ? ticket : t))
      : [ticket, ...existing];
  saveLocalTickets(next);

  if (syncFirestore && auth.currentUser) {
    try {
      const cleanMessages = (ticket.messages || []).slice(-100).map((m) => {
        const msg: any = {
          id: m.id,
          sender: m.sender,
          senderName: m.senderName || "Client",
          text: m.text || "",
          createdAt: m.createdAt,
        };
        if (m.senderRole) msg.senderRole = m.senderRole;
        if (m.images && m.images.length > 0) msg.images = m.images;
        if (m.attachedOrder) msg.attachedOrder = m.attachedOrder;
        if (m.attachedProduct) msg.attachedProduct = m.attachedProduct;
        if (m.attachedAction) msg.attachedAction = m.attachedAction;
        if (m.suggestHumanTransfer != null) msg.suggestHumanTransfer = Boolean(m.suggestHumanTransfer);
        if (m.quickReplies && m.quickReplies.length > 0) msg.quickReplies = m.quickReplies;
        return msg;
      });

      const docData: any = {
        id: ticket.id,
        userId: auth.currentUser.uid,
        userEmail: (ticket.userEmail || auth.currentUser.email || "guest@btnx.store").slice(0, 250),
        userName: (ticket.userName || "BTNX Client").slice(0, 115),
        subject: (ticket.subject || "Client Care Inquiry").slice(0, 195),
        topic: (ticket.topic || "General Store Inquiry").slice(0, 115),
        status: ticket.status,
        mode: ticket.mode,
        messages: cleanMessages,
        createdAt: ticket.createdAt,
        updatedAt: ticket.updatedAt,
        unreadByAdmin: Boolean(ticket.unreadByAdmin),
      };

      if (ticket.orderId) docData.orderId = ticket.orderId.slice(0, 120);
      if (ticket.assignedAgent) docData.assignedAgent = ticket.assignedAgent.slice(0, 115);
      if (ticket.unreadByCustomer != null) docData.unreadByCustomer = Boolean(ticket.unreadByCustomer);
      if (ticket.rating != null) docData.rating = Number(ticket.rating);
      if (ticket.feedbackComment) docData.feedbackComment = ticket.feedbackComment.slice(0, 500);
      if (ticket.feedbackSubmittedAt) docData.feedbackSubmittedAt = ticket.feedbackSubmittedAt;

      await setDoc(doc(db, "supportTickets", ticket.id), docData, { merge: true });
    } catch {
      // Fallback to localStorage seamlessly if guest or rule restricted
    }
  }
}

export async function removeTicket(ticketId: string) {
  const existing = loadLocalTickets();
  saveLocalTickets(existing.filter((t) => t.id !== ticketId));
  if (auth.currentUser) {
    try {
      await deleteDoc(doc(db, "supportTickets", ticketId));
    } catch {
      // ignore if local only
    }
  }
}

export function subscribeToSupportTickets(
  onUpdate: (tickets: SupportTicket[]) => void
): () => void {
  const emitSorted = (list: SupportTicket[]) => {
    const sorted = [...list]
      .map(sanitizeTicket)
      .sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
    onUpdate(sorted);
  };

  emitSorted(loadLocalTickets());

  const handleLocalUpdate = () => {
    emitSorted(loadLocalTickets());
  };

  window.addEventListener("btnx-support-updated", handleLocalUpdate);
  window.addEventListener("storage", handleLocalUpdate);

  let bc: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== "undefined") {
    bc = new BroadcastChannel(CHANNEL_NAME);
    bc.onmessage = (event) => {
      if (event.data?.ticket) {
        const incomingTicket = event.data.ticket as SupportTicket;
        const currentList = loadLocalTickets();
        const mergedMap = new Map<string, SupportTicket>();
        currentList.forEach((t) => mergedMap.set(t.id, t));
        mergedMap.set(incomingTicket.id, incomingTicket);
        const merged = Array.from(mergedMap.values());
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
        } catch {}
        emitSorted(merged);
      } else {
        emitSorted(loadLocalTickets());
      }
    };
  }

  let unsubFirestore: (() => void) | null = null;

  const startFirestoreListener = () => {
    if (unsubFirestore) {
      unsubFirestore();
      unsubFirestore = null;
    }
    try {
      const q = query(collection(db, "supportTickets"));
      unsubFirestore = onSnapshot(
        q,
        (snap) => {
          if (snap.empty) return;
          const remote = snap.docs.map((d) => d.data() as SupportTicket);
          const local = loadLocalTickets();
          const mergedMap = new Map<string, SupportTicket>();
          local.forEach((t) => mergedMap.set(t.id, t));
          remote.forEach((r) => {
            const existingLocal = mergedMap.get(r.id);
            if (
              !existingLocal ||
              new Date(r.updatedAt).getTime() >= new Date(existingLocal.updatedAt).getTime()
            ) {
              mergedMap.set(r.id, r);
            }
          });
          const merged = Array.from(mergedMap.values());
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
          } catch {}
          emitSorted(merged);
        },
        () => {
          // Guest user or offline: rely on local/BroadcastChannel seamlessly
        }
      );
    } catch {
      // ignore
    }
  };

  // Attempt initial subscription immediately
  startFirestoreListener();

  const unsubAuth = onAuthStateChanged(auth, () => {
    startFirestoreListener();
  });

  return () => {
    window.removeEventListener("btnx-support-updated", handleLocalUpdate);
    window.removeEventListener("storage", handleLocalUpdate);
    if (bc) bc.close();
    unsubAuth();
    if (unsubFirestore) unsubFirestore();
  };
}

export function orderToSupportAttachment(order: Order): SupportAttachmentOrder {
  const itemCount =
    order.items?.reduce((sum, item) => sum + (item.quantity || 1), 0) || 1;
  const firstItem = order.items?.[0]?.product;
  return {
    id: order.id,
    status: order.status || "Confirmed",
    total: order.total || 0,
    date: order.date || "Recent",
    itemCount,
    firstItemName: firstItem?.name || "BTNX Garment Piece",
    firstItemImage: firstItem?.image,
  };
}

export function productToSupportAttachment(
  product: Product,
  selectedSize?: string,
  selectedColor?: string
): SupportAttachmentProduct {
  return {
    id: product.id,
    name: product.name,
    category: product.category,
    price: product.price,
    image: product.image,
    selectedSize: selectedSize || product.sizes?.[0],
    selectedColor: selectedColor || product.colors?.[0],
  };
}

export async function compressImageFile(
  file: File,
  maxDim = 860,
  quality = 0.76
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(e.target?.result || ""));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = () => reject(new Error("Could not decode image"));
      img.src = String(e.target?.result || "");
    };
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

export function detectHumanEscalationIntent(text: string): boolean {
  const lower = text.toLowerCase();
  const triggers = [
    "human",
    "real person",
    "agent",
    "representative",
    "customer care",
    "speak to someone",
    "talk to someone",
    "live support",
    "supervisor",
    "manager",
    "operator",
    "staff",
    "transfer me",
    "need more help",
  ];
  return triggers.some((kw) => lower.includes(kw));
}

export function generateBotReply(params: {
  userText: string;
  attachedOrder?: SupportAttachmentOrder;
  attachedProduct?: SupportAttachmentProduct;
  attachedAction?: SupportAttachmentAction;
  images?: string[];
  availableOrders?: Order[];
}): {
  replyText: string;
  shouldEscalateToHuman: boolean;
  suggestHumanTransfer: boolean;
  quickReplies: string[];
} {
  const {
    userText,
    attachedOrder,
    attachedProduct,
    attachedAction,
    images,
    availableOrders = [],
  } = params;
  const clean = userText.toLowerCase().trim();

  if (detectHumanEscalationIntent(clean)) {
    return {
      replyText:
        "I am connecting you right away with a Human Customer Care Specialist at our BTNX desk. A live advisor is joining this conversation now to assist you personally.",
      shouldEscalateToHuman: true,
      suggestHumanTransfer: false,
      quickReplies: [
        "Share my order details",
        "Request phone callback",
      ],
    };
  }

  if (attachedAction) {
    if (attachedAction.actionType === "address_update") {
      return {
        replyText: `Got your address update request for ${
          attachedAction.details.orderId || "your order"
        } to "${attachedAction.details.newAddress || "your new spot"}". As long as the rider hasn't left yet, we can switch it. Want someone on our team to confirm right now?`,
        shouldEscalateToHuman: false,
        suggestHumanTransfer: true,
        quickReplies: [
          "Talk to someone to confirm",
          "Track my order status",
        ],
      };
    }
    if (attachedAction.actionType === "size_exchange") {
      return {
        replyText: `Your size swap request (${attachedAction.details.item || "Item"} · Size ${
          attachedAction.details.fromSize || "Current"
        } → Size ${
          attachedAction.details.toSize || "Requested"
        }) is logged under our 14-day free exchange policy. Want someone on the team to send your return label?`,
        shouldEscalateToHuman: false,
        suggestHumanTransfer: true,
        quickReplies: [
          "Talk to someone for return label",
          "View sizing & care guide",
        ],
      };
    }
    if (attachedAction.actionType === "payment_verify") {
      return {
        replyText: `Got payment reference "${
          attachedAction.details.reference || "N/A"
        }". It's in queue to check. Want someone on our team to verify it with you live?`,
        shouldEscalateToHuman: false,
        suggestHumanTransfer: true,
        quickReplies: [
          "Connect me to support",
          "Check promo code rules",
        ],
      };
    }
  }

  if (attachedOrder) {
    const st = attachedOrder.status.toLowerCase();
    const stageDesc =
      st === "delivered"
        ? "delivered and signed for"
        : st === "shipped" || st === "in transit"
        ? "in transit with our rider (about 1–2 business days)"
        : st === "processing"
        ? "packed and waiting for pickup"
        : "confirmed and getting packed now";

    return {
      replyText: `Checked Order #${attachedOrder.id} (${attachedOrder.itemCount} ${
        attachedOrder.itemCount === 1 ? "item" : "items"
      } · ${formatNaira(attachedOrder.total)}). Right now it's ${stageDesc}. Need the rider's number or want to change delivery details? Tap below to chat with our team.`,
      shouldEscalateToHuman: false,
      suggestHumanTransfer: true,
      quickReplies: [
        "Update delivery address for this order",
        "Request size exchange",
        "Talk to someone",
      ],
    };
  }

  if (attachedProduct) {
    return {
      replyText: `For "${attachedProduct.name}" (${attachedProduct.category} · ${formatNaira(
        attachedProduct.price
      )}), it's heavyweight with a clean relaxed fit. Go true to size for the normal fit, or size down if you like it tighter. Want someone on our team to share exact measurements?`,
      shouldEscalateToHuman: false,
      suggestHumanTransfer: true,
      quickReplies: [
        "Ask support for exact measurements",
        "How long is delivery to my state?",
        "Can I use promo code BTNX50?",
      ],
    };
  }

  if (images && images.length > 0) {
    return {
      replyText: `Got your ${images.length} ${
        images.length === 1 ? "photo" : "photos"
      }. We added them to your chat so our team can take a close look. Want me to hand this over to someone right now?`,
      shouldEscalateToHuman: false,
      suggestHumanTransfer: true,
      quickReplies: [
        "Yes, connect me to support",
        "Attach my order to this photo",
      ],
    };
  }

  // Check if user typed an Order ID in text (e.g., BX-849201)
  const orderMatch = userText.match(/(?:BX-|TRK-)?(\d{5,8})/i);
  if (orderMatch) {
    const code = `BX-${orderMatch[1]}`;
    const found = availableOrders.find(
      (o) => o.id.toUpperCase().includes(orderMatch[1])
    );
    if (found) {
      return {
        replyText: `Found Order #${found.id} (${formatNaira(
          found.total
        )}). Current status is "${
          found.status
        }". You can also attach the order card below or tap "Talk to someone" for live delivery updates.`,
        shouldEscalateToHuman: false,
        suggestHumanTransfer: true,
        quickReplies: [
          "Talk to someone",
          "Update delivery address",
        ],
      };
    }
    return {
      replyText: `Looked for reference #${code}. Orders go out within 24 hours. Use "Attach Order" below to share your card, or tap "Talk to someone" and we'll look it up manually.`,
      shouldEscalateToHuman: false,
      suggestHumanTransfer: true,
      quickReplies: [
        "Talk to someone",
        "How long does delivery take?",
      ],
    };
  }

  if (clean.includes("track") || clean.includes("where is") || clean.includes("delivery") || clean.includes("ship")) {
    return {
      replyText:
        "Orders go out within 24 hours. Lagos & South-West usually get theirs in 1–2 business days, and other states take 2–4 business days. Attach your order card below or tap Talk to someone for rider details.",
      shouldEscalateToHuman: false,
      suggestHumanTransfer: true,
      quickReplies: [
        "Attach my order",
        "Update delivery address",
        "Talk to someone",
      ],
    };
  }

  if (clean.includes("return") || clean.includes("exchange") || clean.includes("refund") || clean.includes("size")) {
    return {
      replyText:
        "You can swap sizes for free within 14 days of delivery as long as the tags are still on. Drop a Size Exchange card below or chat with someone on our team.",
      shouldEscalateToHuman: false,
      suggestHumanTransfer: true,
      quickReplies: [
        "Start a size exchange",
        "Talk to someone",
      ],
    };
  }

  if (clean.includes("promo") || clean.includes("discount") || clean.includes("voucher") || clean.includes("code") || clean.includes("btnx50")) {
    return {
      replyText:
        "Code BTNX50 takes 50% off eligible outerwear, knitwear, and heavyweight fleece at checkout (one code per order). If it didn't work in your bag, let someone on our team check it for you.",
      shouldEscalateToHuman: false,
      suggestHumanTransfer: true,
      quickReplies: [
        "Talk to someone",
        "Attach a product to check eligibility",
      ],
    };
  }

  return {
    replyText:
      "Thanks for hitting up BTNX Support! Tell us your order number, swap request, or sizing question, or tap below anytime to talk directly with a real person.",
    shouldEscalateToHuman: false,
    suggestHumanTransfer: true,
    quickReplies: [
      "Talk to someone",
      "Check order delivery status",
      "Start a size exchange",
    ],
  };
}

export function generateSimulatedHumanAgentReply(params: {
  customerName: string;
  userText: string;
  attachedOrder?: SupportAttachmentOrder;
  attachedProduct?: SupportAttachmentProduct;
  attachedAction?: SupportAttachmentAction;
  images?: string[];
}): string {
  const firstName = (params.customerName || "there").split(" ")[0];
  if (params.attachedOrder) {
    return `Hey ${firstName}, Adaobi here from BTNX. Pulled up Order #${
      params.attachedOrder.id
    } (${formatNaira(
      params.attachedOrder.total
    )}) right now. Everything's on track, let me know if you want the rider's contact or need us to change anything.`;
  }
  if (params.images && params.images.length > 0) {
    return `Hey ${firstName}, checked the ${
      params.images.length === 1 ? "photo" : `${params.images.length} photos`
    } you dropped. Appreciate how clear that is, I've saved it to your chat so we can sort this right away. How do you want to go ahead?`;
  }
  if (params.attachedAction) {
    return `Hey ${firstName}, just approved your ${params.attachedAction.title} request on our end. You'll also see the update in your notifications soon.`;
  }
  if (params.attachedProduct) {
    return `Hey ${firstName}, just checked stock on "${params.attachedProduct.name}". Fresh stock is ready to ship today, want me to hold a size for you?`;
  }
  return `Hey ${firstName}, thanks for reaching out. Looking at your chat personally right now. Drop your order card or photos anytime and I'll get you sorted.`;
}
