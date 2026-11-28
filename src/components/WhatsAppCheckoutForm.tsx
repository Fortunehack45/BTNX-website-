import React, { useState, useEffect } from "react";
import {
  MessageCircle,
  Sparkles,
  Check,
  MapPin,
  User as UserIcon,
  Phone,
  Mail,
  FileText,
  ExternalLink,
  ShieldCheck,
} from "lucide-react";
import { CartItem, Order } from "../types";
import { formatNaira } from "../utils/currency";
import CustomSelect from "./CustomSelect";
import BrandLogo from "./BrandLogo";
import { db } from "../lib/firebase";
import { doc, setDoc } from "firebase/firestore";
import {
  BTNX_WHATSAPP_DISPLAY,
  NIGERIAN_STATES,
  CheckoutCustomerDetails,
  loadSavedCheckoutDetails,
  saveCheckoutDetailsToStorage,
  buildWhatsAppOrderUrl,
  buildProductShareUrl,
} from "../utils/whatsappCheckout";

interface WhatsAppCheckoutFormProps {
  cart: CartItem[];
  subtotal: number;
  discountAmount: number;
  appliedCode?: string;
  shippingFee: number;
  finalTotal: number;
  currentUser: any | null;
  userData?: any | null;
  compact?: boolean;
  onOpenAuth?: () => void;
  onAddToast: (message: string, type: "success" | "error" | "info") => void;
  onOrderCreated: (order: Order, whatsappUrl: string) => void;
}

const STATE_OPTIONS = NIGERIAN_STATES.map((st) => ({ value: st, label: st }));

export default function WhatsAppCheckoutForm({
  cart,
  subtotal,
  discountAmount,
  appliedCode,
  shippingFee,
  finalTotal,
  currentUser,
  userData,
  compact = false,
  onOpenAuth,
  onAddToast,
  onOrderCreated,
}: WhatsAppCheckoutFormProps) {
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [streetAddress, setStreetAddress] = useState("");
  const [city, setCity] = useState("");
  const [stateRegion, setStateRegion] = useState("Lagos State");
  const [postalCode, setPostalCode] = useState("");
  const [country, setCountry] = useState("Nigeria");
  const [deliveryNotes, setDeliveryNotes] = useState("");
  const [saveForNextTime, setSaveForNextTime] = useState(true);
  const [autofillAppliedBadge, setAutofillAppliedBadge] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [savedLocalProfile, setSavedLocalProfile] = useState<Partial<CheckoutCustomerDetails> | null>(() =>
    loadSavedCheckoutDetails()
  );

  const hasSavedProfile = Boolean(
    userData?.name ||
      userData?.phone ||
      userData?.shippingStreet ||
      currentUser?.displayName ||
      currentUser?.email ||
      savedLocalProfile?.fullName
  );

  const applySmartAutofill = (showNotification = false) => {
    const saved = loadSavedCheckoutDetails();
    const resolvedName =
      userData?.name ||
      currentUser?.displayName ||
      saved?.fullName ||
      "";
    const resolvedPhone =
      userData?.phone ||
      userData?.whatsappPhone ||
      saved?.phone ||
      "";
    const resolvedEmail =
      currentUser?.email ||
      userData?.email ||
      saved?.email ||
      "";
    const resolvedStreet =
      userData?.shippingStreet ||
      userData?.address ||
      saved?.streetAddress ||
      "";
    const resolvedCity =
      userData?.shippingCity ||
      saved?.city ||
      "";
    const resolvedState =
      userData?.shippingState ||
      saved?.state ||
      (resolvedCity.toLowerCase().includes("abuja")
        ? "Abuja (FCT)"
        : "Lagos State");
    const resolvedZip =
      userData?.shippingZip ||
      saved?.postalCode ||
      "";
    const resolvedCountry =
      userData?.shippingCountry ||
      saved?.country ||
      "Nigeria";
    const resolvedNotes = saved?.deliveryNotes || "";

    let filledCount = 0;
    if (resolvedName) {
      setFullName(resolvedName);
      filledCount++;
    }
    if (resolvedPhone) {
      setPhone(resolvedPhone);
      filledCount++;
    }
    if (resolvedEmail) {
      setEmail(resolvedEmail);
      filledCount++;
    }
    if (resolvedStreet) {
      setStreetAddress(resolvedStreet);
      filledCount++;
    }
    if (resolvedCity) {
      setCity(resolvedCity);
      filledCount++;
    }
    if (resolvedState && NIGERIAN_STATES.includes(resolvedState)) {
      setStateRegion(resolvedState);
    }
    if (resolvedZip) {
      setPostalCode(resolvedZip);
    }
    if (resolvedCountry) {
      setCountry(resolvedCountry);
    }
    if (resolvedNotes && !deliveryNotes) {
      setDeliveryNotes(resolvedNotes);
    }

    if (filledCount > 0) {
      const sourceLabel = userData?.name || currentUser?.email ? "BTNX Account" : "Saved Profile";
      setAutofillAppliedBadge(`Autofilled from ${sourceLabel}`);
      if (showNotification) {
        onAddToast(`Details autofilled from your ${sourceLabel}.`, "success");
      }
    } else if (showNotification) {
      if (!currentUser && onOpenAuth) {
        onAddToast("Sign in to autofill from your BTNX account, or enter your details once to save them.", "info");
        onOpenAuth();
      } else {
        onAddToast("Enter your delivery details once and we will save them for instant 1-click autofill.", "info");
      }
    }
  };

  // Automatically pre-populate on mount or when userData loads
  useEffect(() => {
    if (!fullName && !phone && !streetAddress) {
      applySmartAutofill(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.uid, userData?.name, userData?.phone, userData?.shippingStreet]);

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0 || isSubmitting) return;

    if (!fullName.trim() || !phone.trim() || !streetAddress.trim() || !city.trim()) {
      onAddToast("Please enter your full name, phone number, street address, and city.", "error");
      return;
    }

    setIsSubmitting(true);

    const customerDetails: CheckoutCustomerDetails = {
      fullName: fullName.trim(),
      phone: phone.trim(),
      email: email.trim() || currentUser?.email || "",
      streetAddress: streetAddress.trim(),
      city: city.trim(),
      state: stateRegion.trim() || "Lagos State",
      postalCode: postalCode.trim(),
      country: country.trim() || "Nigeria",
      deliveryNotes: deliveryNotes.trim(),
    };

    if (saveForNextTime) {
      saveCheckoutDetailsToStorage(customerDetails);
      setSavedLocalProfile(customerDetails);
    }

    // Sync updated shipping details to authenticated customer's Firestore profile in background
    // Omit `email` on merge so Firestore's immutable email rule never blocks shipping updates
    if (currentUser?.uid) {
      const userShippingUpdate: Record<string, any> = {
        id: currentUser.uid,
        uid: currentUser.uid,
        name: customerDetails.fullName.slice(0, 120),
        phone: customerDetails.phone.slice(0, 40),
        shippingStreet: customerDetails.streetAddress.slice(0, 250),
        shippingCity: customerDetails.city.slice(0, 120),
        shippingState: customerDetails.state.slice(0, 120),
        shippingZip: customerDetails.postalCode.slice(0, 32),
        shippingCountry: customerDetails.country.slice(0, 120),
        updatedAt: new Date().toISOString(),
      };
      if (!userData?.email && currentUser.email) {
        userShippingUpdate.email = currentUser.email.slice(0, 254);
      }
      void setDoc(doc(db, "users", currentUser.uid), userShippingUpdate, { merge: true }).catch(
        () => {}
      );
    }

    const randomId = `BX-${Math.floor(100000 + Math.random() * 900000)}`;
    const whatsappUrl = buildWhatsAppOrderUrl({
      orderId: randomId,
      items: cart,
      subtotal,
      discountAmount,
      appliedCode,
      shippingFee,
      finalTotal,
      customer: customerDetails,
    });

    const formattedDestination = [
      customerDetails.streetAddress,
      customerDetails.city,
      customerDetails.state,
      customerDetails.postalCode,
      customerDetails.country,
    ]
      .filter(Boolean)
      .join(", ");

    const guestId = `guest_${customerDetails.phone.replace(/\D/g, "").slice(-10) || Date.now()}`;

    const newOrder: Order = {
      id: randomId,
      userId: currentUser?.uid || guestId,
      userEmail: customerDetails.email || currentUser?.email || "",
      customerName: customerDetails.fullName.slice(0, 120),
      customerEmail: customerDetails.email.slice(0, 254),
      customerPhone: customerDetails.phone.slice(0, 40),
      phone: customerDetails.phone.slice(0, 40),
      shippingStreet: customerDetails.streetAddress.slice(0, 250),
      shippingCity: customerDetails.city.slice(0, 120),
      shippingState: customerDetails.state.slice(0, 120),
      shippingZip: customerDetails.postalCode.slice(0, 32),
      shippingCountry: customerDetails.country.slice(0, 120),
      shippingAddress: formattedDestination.slice(0, 500),
      deliveryNotes: customerDetails.deliveryNotes.slice(0, 1000),
      subtotal,
      discountAmount,
      shippingFee,
      promoCode: appliedCode || undefined,
      promoCodeId: appliedCode || undefined,
      paymentMethod: "WhatsApp Concierge",
      whatsappUrl: whatsappUrl.slice(0, 4000),
      source: "whatsapp-checkout",
      date: new Date().toLocaleDateString("en-US", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
      createdAt: new Date().toISOString(),
      total: finalTotal,
      status: "Pending",
      items: cart.map((item) => {
        const { images: _imgs, heroImage: _hero, ...restProd } = item.product;
        const safeImg =
          restProd.image && restProd.image.startsWith("data:") && restProd.image.length > 200000
            ? `/og/${encodeURIComponent(restProd.id)}.jpg`
            : restProd.image;
        return {
          product: { ...restProd, image: safeImg },
          quantity: item.quantity,
          size: item.selectedSize || "M",
          color: item.selectedColor || "Default",
        };
      }),
    };

    // Persist order locally and start Firestore write BEFORE navigating away
    onOrderCreated(newOrder, whatsappUrl);

    // Open WhatsApp directly within the user gesture handler so mobile browsers never block the redirect
    try {
      const popup = window.open(whatsappUrl, "_blank", "noopener,noreferrer");
      if (!popup) {
        setTimeout(() => {
          window.location.href = whatsappUrl;
        }, 180);
      }
    } catch {
      setTimeout(() => {
        window.location.href = whatsappUrl;
      }, 180);
    }

    setIsSubmitting(false);
  };

  return (
    <form onSubmit={handleSubmitOrder} className="space-y-5">
      {/* ZTTW Dark WhatsApp Concierge Banner */}
      <div className="p-4 sm:p-5 bg-[#0B0B0C] border border-white/12 text-[#F3F2EE] rounded-2xl space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <BrandLogo className="h-5 w-auto text-[#F3F2EE]" />
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#25D366]/18 border border-[#25D366]/40 text-[#4ADE80] text-[10px] font-mono uppercase tracking-[0.1em] rounded-full shrink-0">
            <MessageCircle className="w-3 h-3" />
            WHATSAPP CHECKOUT
          </span>
        </div>
        <p className="text-xs text-white/75 leading-relaxed">
          Enter your delivery details below and click submit. You will be redirected directly to our official WhatsApp Payment Desk (
          <strong className="font-mono text-[#F3F2EE]">{BTNX_WHATSAPP_DISPLAY}</strong>) with your product links, sizes, and full delivery summary pre-filled.
        </p>
      </div>

      {/* Smart 1-Click Autofill Bar */}
      <div className="p-3.5 bg-[#EFEBE3] dark:bg-white/6 border border-[#D8D5CD] dark:border-white/12 rounded-2xl flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-[#0B0B0C] dark:text-[#FFCF00] shrink-0" />
          <div className="min-w-0">
            <span className="font-display text-xs font-bold uppercase text-[#0B0B0C] dark:text-[#F3F2EE] block">
              INSTANT CHECKOUT AUTOFILL
            </span>
            <span className="text-[11px] text-[#62605B] dark:text-white/65 block truncate">
              {autofillAppliedBadge
                ? `✓ ${autofillAppliedBadge}`
                : hasSavedProfile
                ? "Fill all fields from your saved profile in 1 click"
                : "Sign in or save your details once for 1-click checkout"}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => applySmartAutofill(true)}
            className="min-h-[34px] px-3.5 py-1.5 bg-[#0B0B0C] dark:bg-[#F3F2EE] text-[#F3F2EE] dark:text-[#0B0B0C] text-[10px] font-mono uppercase tracking-[0.1em] font-semibold rounded-full inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
          >
            <Sparkles className="w-3 h-3 text-[#FFCF00] dark:text-[#0B0B0C]" />
            <span>{hasSavedProfile ? "Autofill Details" : "Sign In & Autofill"}</span>
          </button>
        </div>
      </div>

      {/* Customer & Delivery Information Inputs */}
      <div className="space-y-3.5">
        <div>
          <label className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[#62605B] dark:text-white/60 mb-1.5">
            <UserIcon className="w-3 h-3 text-[#0B0B0C] dark:text-[#FFCF00]" />
            <span>Full Name *</span>
          </label>
          <input
            type="text"
            name="name"
            autoComplete="name"
            required
            placeholder="e.g. Fortune Esho"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full min-h-[44px] px-4 py-2.5 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/15 focus:border-[#0B0B0C] dark:focus:border-white rounded-xl text-sm text-[#0B0B0C] dark:text-[#F3F2EE] placeholder-[#62605B]/70 dark:placeholder-white/40 outline-none"
          />
        </div>

        <div className={compact ? "space-y-3.5" : "grid grid-cols-1 sm:grid-cols-2 gap-3.5"}>
          <div>
            <label className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[#62605B] dark:text-white/60 mb-1.5">
              <Phone className="w-3 h-3 text-[#0B0B0C] dark:text-[#FFCF00]" />
              <span>Phone / WhatsApp Number *</span>
            </label>
            <input
              type="tel"
              name="tel"
              autoComplete="tel"
              required
              placeholder="e.g. +234 801 234 5678"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full min-h-[44px] px-4 py-2.5 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/15 focus:border-[#0B0B0C] dark:focus:border-white rounded-xl text-sm font-mono text-[#0B0B0C] dark:text-[#F3F2EE] placeholder-[#62605B]/70 dark:placeholder-white/40 outline-none"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[#62605B] dark:text-white/60 mb-1.5">
              <Mail className="w-3 h-3 text-[#0B0B0C] dark:text-[#FFCF00]" />
              <span>Email Address</span>
            </label>
            <input
              type="email"
              name="email"
              autoComplete="email"
              placeholder="you@example.com (for receipt)"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full min-h-[44px] px-4 py-2.5 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/15 focus:border-[#0B0B0C] dark:focus:border-white rounded-xl text-sm text-[#0B0B0C] dark:text-[#F3F2EE] placeholder-[#62605B]/70 dark:placeholder-white/40 outline-none"
            />
          </div>
        </div>

        <div>
          <label className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[#62605B] dark:text-white/60 mb-1.5">
            <MapPin className="w-3 h-3 text-[#0B0B0C] dark:text-[#FFCF00]" />
            <span>Delivery Street Address &amp; Landmark *</span>
          </label>
          <input
            type="text"
            name="street-address"
            autoComplete="street-address"
            required
            placeholder="House number, street name, nearest landmark"
            value={streetAddress}
            onChange={(e) => setStreetAddress(e.target.value)}
            className="w-full min-h-[44px] px-4 py-2.5 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/15 focus:border-[#0B0B0C] dark:focus:border-white rounded-xl text-sm text-[#0B0B0C] dark:text-[#F3F2EE] placeholder-[#62605B]/70 dark:placeholder-white/40 outline-none"
          />
        </div>

        <div className={compact ? "space-y-3.5" : "grid grid-cols-1 sm:grid-cols-2 gap-3.5"}>
          <div>
            <label className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[#62605B] dark:text-white/60 mb-1.5">
              City / Town *
            </label>
            <input
              type="text"
              name="address-level2"
              autoComplete="address-level2"
              required
              placeholder="e.g. Lekki, Ikeja, Abuja"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full min-h-[44px] px-4 py-2.5 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/15 focus:border-[#0B0B0C] dark:focus:border-white rounded-xl text-sm text-[#0B0B0C] dark:text-[#F3F2EE] placeholder-[#62605B]/70 dark:placeholder-white/40 outline-none"
            />
          </div>

          <div>
            <label className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[#62605B] dark:text-white/60 mb-1.5">
              State / Location *
            </label>
            <CustomSelect
              value={stateRegion}
              onChange={setStateRegion}
              options={STATE_OPTIONS}
              ariaLabel="Delivery State"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3.5">
          <div>
            <label className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[#62605B] dark:text-white/60 mb-1.5">
              Postal Code (Optional)
            </label>
            <input
              type="text"
              name="postal-code"
              autoComplete="postal-code"
              placeholder="e.g. 100001"
              value={postalCode}
              onChange={(e) => setPostalCode(e.target.value)}
              className="w-full min-h-[42px] px-4 py-2 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/15 focus:border-[#0B0B0C] dark:focus:border-white rounded-xl text-xs font-mono text-[#0B0B0C] dark:text-[#F3F2EE] placeholder-[#62605B]/70 dark:placeholder-white/40 outline-none"
            />
          </div>
          <div>
            <label className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[#62605B] dark:text-white/60 mb-1.5">
              Country
            </label>
            <input
              type="text"
              name="country-name"
              autoComplete="country-name"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="w-full min-h-[42px] px-4 py-2 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/15 focus:border-[#0B0B0C] dark:focus:border-white rounded-xl text-xs text-[#0B0B0C] dark:text-[#F3F2EE] outline-none"
            />
          </div>
        </div>

        <div>
          <label className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[#62605B] dark:text-white/60 mb-1.5">
            <FileText className="w-3 h-3 text-[#0B0B0C] dark:text-[#FFCF00]" />
            <span>Delivery Notes / Instructions (Optional)</span>
          </label>
          <textarea
            rows={2}
            placeholder="Preferred delivery window, gate pass instructions, or gift note..."
            value={deliveryNotes}
            onChange={(e) => setDeliveryNotes(e.target.value)}
            className="w-full p-3.5 bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/15 focus:border-[#0B0B0C] dark:focus:border-white rounded-xl text-xs text-[#0B0B0C] dark:text-[#F3F2EE] placeholder-[#62605B]/70 dark:placeholder-white/40 outline-none resize-none"
          />
        </div>
      </div>

      {/* Attached Product Links Summary */}
      <div className="p-3.5 bg-[#EFEBE3] dark:bg-white/[0.05] border border-[#D8D5CD] dark:border-white/12 rounded-2xl space-y-2">
        <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.1em] text-[#62605B] dark:text-white/65">
          <span>ATTACHED PRODUCT LINKS ({cart.length})</span>
          <span>INCLUDED IN WHATSAPP</span>
        </div>
        <div className="space-y-1.5 max-h-28 overflow-y-auto">
          {cart.map((item) => (
            <div
              key={`${item.product.id}-${item.selectedSize}-${item.selectedColor}`}
              className="flex items-center justify-between gap-2 text-xs"
            >
              <span className="truncate text-[#0B0B0C] dark:text-[#F3F2EE] font-medium">
                {item.quantity}× {item.product.name} ({item.selectedSize || "M"} · {item.selectedColor || "Default"})
              </span>
              <a
                href={buildProductShareUrl(item.product.id)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-mono text-[10px] text-[#62605B] dark:text-white/60 hover:text-[#0B0B0C] dark:hover:text-white shrink-0"
              >
                <span>/product/{item.product.id}</span>
                <ExternalLink className="w-2.5 h-2.5" />
              </a>
            </div>
          ))}
        </div>
      </div>

      {/* Save for Future Autofill Toggle */}
      <label className="flex items-center gap-2.5 text-xs text-[#62605B] dark:text-white/70 cursor-pointer select-none">
        <button
          type="button"
          role="checkbox"
          aria-checked={saveForNextTime}
          onClick={() => setSaveForNextTime((v) => !v)}
          className={`w-4 h-4 rounded-[4px] border flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
            saveForNextTime
              ? "bg-[#0B0B0C] dark:bg-[#F3F2EE] border-[#0B0B0C] dark:border-[#F3F2EE] text-[#F3F2EE] dark:text-[#0B0B0C]"
              : "bg-white dark:bg-[#141416] border-[#D8D5CD] dark:border-white/25"
          }`}
        >
          {saveForNextTime && <Check className="w-3 h-3" />}
        </button>
        <span>Save my details for instant 1-click autofill on future orders</span>
      </label>

      {/* Primary WhatsApp Submit / Pay Button */}
      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full min-h-[52px] py-3.5 px-5 bg-[#25D366] hover:bg-[#20BD5A] text-[#0B0B0C] font-display font-bold text-xs uppercase tracking-[0.08em] rounded-full transition-colors flex items-center justify-center gap-2.5 cursor-pointer shadow-sm disabled:opacity-60"
      >
        <MessageCircle className="w-4 h-4 fill-current" />
        <span>SUBMIT &amp; PAY ON WHATSAPP ({formatNaira(finalTotal)})</span>
      </button>

      <div className="flex items-center justify-center gap-1.5 text-[10px] font-mono text-[#62605B] dark:text-white/55 text-center">
        <ShieldCheck className="w-3.5 h-3.5 text-[#0B0B0C] dark:text-[#FFCF00] shrink-0" />
        <span>Redirects to Official BTNX Concierge · {BTNX_WHATSAPP_DISPLAY}</span>
      </div>
    </form>
  );
}
