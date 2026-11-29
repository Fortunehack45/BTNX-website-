import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { Product } from "../types";
import { toNaira } from "../utils/currency";

interface SeoManagerProps {
  activeProduct: Product | null;
}

interface RouteMeta {
  title: string;
  description: string;
  robots: string;
}

const DEFAULT_META: RouteMeta = {
  title: "BTNX | Clean Everyday Clothing",
  description:
    "Shop BTNX for clean everyday tees, hoodies, outerwear, and heavyweight fits with nationwide delivery.",
  robots: "index, follow",
};

const ROUTE_META: Record<string, RouteMeta> = {
  "/": DEFAULT_META,
  "/shop": {
    title: "Shop All | BTNX",
    description:
      "Shop the full BTNX drop across tees, hoodies, outerwear, and everyday fits with nationwide delivery.",
    robots: "index, follow",
  },
  "/promos": {
    title: "Promo Codes & Deals | BTNX",
    description:
      "Check active BTNX promo codes and seasonal markdowns on hoodies, tees, and outerwear.",
    robots: "index, follow",
  },
  "/saved": {
    title: "Saved Items | BTNX",
    description: "Check your saved BTNX pieces and move them straight to your bag.",
    robots: "noindex, nofollow",
  },
  "/bag": {
    title: "Your Bag | BTNX",
    description: "Review your BTNX bag, drop a promo code, and check out in seconds.",
    robots: "noindex, nofollow",
  },
  "/notifications": {
    title: "Notifications | BTNX",
    description: "Order updates, shipping alerts, and new drop news for your BTNX account.",
    robots: "noindex, nofollow",
  },
  "/track": {
    title: "Track Your Order | BTNX",
    description:
      "See where your BTNX order is right now, delivered nationwide.",
    robots: "index, follow",
  },
};

function upsertMeta(attr: "name" | "property", key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertLink(rel: string, href: string) {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", rel);
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

export default function SeoManager({ activeProduct }: SeoManagerProps) {
  const location = useLocation();

  useEffect(() => {
    const pathname = location.pathname || "/";
    const routeMeta = ROUTE_META[pathname] || DEFAULT_META;
    const origin = window.location.origin;
    const canonicalUrl = activeProduct
      ? `${origin}/product/${encodeURIComponent(activeProduct.id)}`
      : `${origin}${pathname}`;
    const previewImageUrl = activeProduct
      ? activeProduct.image && activeProduct.image.startsWith("http")
        ? activeProduct.image
        : `${origin}/og/${encodeURIComponent(activeProduct.id)}.jpg`
      : `${origin}/btnx-og-preview.jpg`;

    const title = activeProduct
      ? `${activeProduct.name} | BTNX`
      : routeMeta.title;
    const description = activeProduct?.description
      ? activeProduct.description.slice(0, 158)
      : routeMeta.description;
    const robots = activeProduct ? "index, follow" : routeMeta.robots;

    document.title = title;
    upsertLink("canonical", canonicalUrl);
    upsertMeta("name", "description", description);
    upsertMeta("name", "robots", robots);
    upsertMeta("property", "og:url", canonicalUrl);
    upsertMeta("property", "og:title", title);
    upsertMeta("property", "og:description", description);
    upsertMeta("property", "og:image", previewImageUrl);
    upsertMeta("property", "og:image:secure_url", previewImageUrl);
    upsertMeta("name", "twitter:title", title);
    upsertMeta("name", "twitter:description", description);
    upsertMeta("name", "twitter:image", previewImageUrl);

    const existingProductLd = document.getElementById("btnx-product-jsonld");
    if (activeProduct) {
      const ldEl =
        existingProductLd ||
        (() => {
          const s = document.createElement("script");
          s.id = "btnx-product-jsonld";
          s.type = "application/ld+json";
          document.head.appendChild(s);
          return s;
        })();

      const productSchema = {
        "@context": "https://schema.org",
        "@type": "Product",
        name: activeProduct.name,
        description: activeProduct.description || description,
        category: activeProduct.category,
        image: activeProduct.image ? [activeProduct.image] : [previewImageUrl],
        brand: {
          "@type": "Brand",
          name: "BTNX",
        },
        offers: {
          "@type": "Offer",
          priceCurrency: "NGN",
          price: Math.round(toNaira(activeProduct.price || 0)),
          availability: "https://schema.org/InStock",
          url: canonicalUrl,
        },
      };
      ldEl.textContent = JSON.stringify(productSchema);
    } else if (existingProductLd) {
      existingProductLd.remove();
    }
  }, [location.pathname, activeProduct]);

  return null;
}
