import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  BTNX_WHATSAPP_NUMBER,
  BTNX_WHATSAPP_DISPLAY,
  buildProductShareUrl,
  buildWhatsAppOrderMessage,
  buildWhatsAppOrderUrl,
  isSafeWhatsAppUrl,
} from "../src/utils/whatsappCheckout.js";

describe("BTNX WhatsApp Concierge Checkout & Product Link Suite", () => {
  const sampleCustomer = {
    fullName: "Adaeze Okonkwo",
    phone: "+234 803 123 4567",
    email: "adaeze@example.com",
    streetAddress: "14 Awolowo Way, Oke-Fia",
    city: "Osogbo",
    state: "Osun State",
    postalCode: "230212",
    country: "Nigeria",
    deliveryNotes: "Call on arrival at main gate",
  };

  const sampleItems = [
    {
      product: {
        id: "ny-3",
        name: "Birmania Sunt Knitwear",
        category: "Knitwear",
        price: 70000,
        image: "/og/ny-3.jpg",
        description: "Hand-finished knitwear",
      },
      quantity: 2,
      selectedSize: "L",
      selectedColor: "Noir Black",
    },
  ];

  it("uses official WhatsApp Concierge target +234 902 006 0736", () => {
    assert.equal(BTNX_WHATSAPP_NUMBER, "2349020060736");
    assert.equal(BTNX_WHATSAPP_DISPLAY, "+234 902 006 0736");
  });

  it("generates unique canonical product preview URLs", () => {
    const url = buildProductShareUrl("ny-3");
    assert.match(url, /\/product\/ny-3$/);
  });

  it("embeds all customer details, itemized pricing, and product links in WhatsApp message", () => {
    const msg = buildWhatsAppOrderMessage({
      orderId: "BX-778899",
      items: sampleItems,
      subtotal: 140000,
      discountAmount: 0,
      shippingFee: 3500,
      finalTotal: 143500,
      customer: sampleCustomer,
    });

    assert.ok(msg.includes("BX-778899"));
    assert.ok(msg.includes("Birmania Sunt Knitwear"));
    assert.ok(msg.includes("/product/ny-3"));
    assert.ok(msg.includes("Size: L"));
    assert.ok(msg.includes("Color: Noir Black"));
    assert.ok(msg.includes("Adaeze Okonkwo"));
    assert.ok(msg.includes("+234 803 123 4567"));
    assert.ok(msg.includes("adaeze@example.com"));
    assert.ok(msg.includes("14 Awolowo Way, Oke-Fia"));
    assert.ok(msg.includes("Osogbo"));
    assert.ok(msg.includes("Osun State"));
    assert.ok(msg.includes("Call on arrival at main gate"));
  });

  it("builds a valid wa.me redirect URL to 2349020060736 and validates URL scheme safety", () => {
    const waUrl = buildWhatsAppOrderUrl({
      orderId: "BX-778899",
      items: sampleItems,
      subtotal: 140000,
      discountAmount: 0,
      shippingFee: 3500,
      finalTotal: 143500,
      customer: sampleCustomer,
    });

    assert.ok(waUrl.startsWith("https://wa.me/2349020060736?text="));
    assert.equal(isSafeWhatsAppUrl(waUrl), true);
    assert.equal(isSafeWhatsAppUrl("javascript:alert(1)"), false);
    assert.equal(isSafeWhatsAppUrl("https://evil.example.com/wa.me"), false);
  });
});
