import { Product } from "../types";

const COLOR_MAP: Record<string, string> = {
  // BTNX signature palette
  "dusty plum": "#735769",
  lavender: "#B3A6BE",
  slate: "#5A6065",
  "beige plaid": "#C9B9A0",
  "grey plaid": "#8E8D89",
  charcoal: "#333330",
  "deep navy": "#1E283A",
  "forest green": "#2A3E32",
  oatmeal: "#DED6C6",
  "sky / chalk / grey": "#9BB3C4",
  "sand / charcoal": "#C8BFA9",
  "ivory white": "#F4F0E8",
  burgundy: "#5C222A",
  "noir black": "#181817",
  "deep espresso": "#3B2820",
  oxblood: "#521E24",

  // Standard streetwear / admin colors
  black: "#0B0B0C",
  noir: "#141416",
  jet: "#111111",
  white: "#F7F6F2",
  chalk: "#F2EFE9",
  ivory: "#F4F0E8",
  cream: "#EDE6D6",
  ecru: "#E6DEC8",
  offwhite: "#F0ECE1",
  "off white": "#F0ECE1",
  beige: "#D2C5B0",
  sand: "#C8BFA9",
  khaki: "#B6A686",
  tan: "#B89972",
  camel: "#B28656",
  brown: "#5E402C",
  espresso: "#3B2820",
  chocolate: "#483022",
  mocha: "#7A5B47",
  rust: "#9E462B",
  terracotta: "#B8563A",
  red: "#B91C1C",
  crimson: "#991B1B",
  scarlet: "#DC2626",
  maroon: "#5C1B22",
  wine: "#5A1E28",
  pink: "#E598AC",
  rose: "#C96A7C",
  blush: "#E6C2C2",
  orange: "#D96B27",
  yellow: "#EAB308",
  mustard: "#CA8A04",
  gold: "#C59B38",
  green: "#1F6E43",
  emerald: "#059669",
  olive: "#556138",
  sage: "#7D8E78",
  mint: "#7EC4A6",
  teal: "#1F6F78",
  blue: "#2563EB",
  "sky blue": "#60A5FA",
  sky: "#7DD3FC",
  cobalt: "#1D4ED8",
  royal: "#1E40AF",
  navy: "#1B263B",
  denim: "#3B5978",
  indigo: "#312E81",
  purple: "#6D28D9",
  plum: "#6B385B",
  lilac: "#C4B5FD",
  grey: "#7D7B76",
  gray: "#7D7B76",
  heather: "#9A9892",
  ash: "#B8B5AE",
  silver: "#C0C2C5",
  stone: "#C8C2B6",
  default: "#966830",
};

export function getSwatchHex(colorName: string): string {
  const raw = colorName.trim();
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(raw)) {
    return raw;
  }
  const key = raw.toLowerCase();
  if (COLOR_MAP[key]) return COLOR_MAP[key];

  // Handle multi-part color names like "Forest / Cream" or "Washed Black"
  const parts = key.split(/[\s/,-]+/).filter(Boolean);
  for (let i = parts.length - 1; i >= 0; i--) {
    if (COLOR_MAP[parts[i]]) return COLOR_MAP[parts[i]];
  }
  return "#8A847B";
}

export function getColorImage(product: Product, color?: string): string {
  if (!color) return product.image;
  if (product.colorImages) {
    const exact = product.colorImages[color];
    if (exact) return exact;
    const lower = color.trim().toLowerCase();
    const matchedKey = Object.keys(product.colorImages).find(
      (k) => k.trim().toLowerCase() === lower
    );
    if (matchedKey && product.colorImages[matchedKey]) {
      return product.colorImages[matchedKey];
    }
  }
  return product.image;
}
