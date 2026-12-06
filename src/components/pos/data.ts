// Starting menu, add-ons and stock. The admin edits prices, stock
// and availability in the app; these are only the starting values.

export type Category = "chiffon" | "cream";
export type Size = "regular" | "large";

export type Product = {
  id: string; // also the image name in /public/products
  name: string;
  category: Category;
  price: Record<Size, number>;
  /** ingredient id -> amount per regular cup (large uses 1.4x) */
  recipe: Record<string, number>;
};

export type Addon = { id: string; name: string; price: number; uses: Record<string, number> };

export type Ingredient = { id: string; name: string; unit: string; qty: number; low: number };

export const CATEGORIES: { id: Category; name: string }[] = [
  { id: "chiffon", name: "Chiffon Cake Frost" },
  { id: "cream", name: "Cream Frost" },
];

export const SIZES: { id: Size; name: string; oz: number }[] = [
  { id: "regular", name: "Regular", oz: 16 },
  { id: "large", name: "Large", oz: 22 },
];

export const SUGAR = [0, 25, 50, 75, 100] as const;
export const ICE = ["Less", "Normal", "Extra"] as const;
export type Sugar = (typeof SUGAR)[number];
export type Ice = (typeof ICE)[number];

const chiffon = (id: string, name: string, flavour: string, extra: Record<string, number> = {}): Product => ({
  id,
  name,
  category: "chiffon",
  price: { regular: 89, large: 109 },
  recipe: { "frost-base": 180, [flavour]: 25, "chiffon-crumbs": 40, ...extra },
});

const cream = (id: string, name: string, flavour: string, extra: Record<string, number> = {}): Product => ({
  id,
  name,
  category: "cream",
  price: { regular: 99, large: 119 },
  recipe: { "frost-base": 180, [flavour]: 25, "whipped-cream": 45, ...extra },
});

export const PRODUCTS: Product[] = [
  chiffon("classic-chiffon", "Classic Chiffon", "vanilla"),
  chiffon("ube-chiffon", "Ube Chiffon", "ube"),
  chiffon("pandan-chiffon", "Pandan Chiffon", "pandan"),
  chiffon("mocha-chiffon", "Mocha Chiffon", "coffee"),
  chiffon("strawberry-chiffon", "Strawberry Chiffon", "strawberry", { "strawberry-bits": 20 }),
  chiffon("matcha-chiffon", "Matcha Chiffon", "matcha"),
  chiffon("choco-chiffon", "Choco Chiffon", "chocolate"),
  chiffon("mango-chiffon", "Mango Chiffon", "mango", { "mango-bits": 20 }),
  chiffon("red-velvet-chiffon", "Red Velvet Chiffon", "red-velvet"),
  chiffon("lemon-chiffon", "Lemon Chiffon", "lemon"),
  chiffon("buko-pandan-chiffon", "Buko Pandan Chiffon", "pandan", { nata: 20 }),
  chiffon("caramel-chiffon", "Caramel Chiffon", "caramel"),
  chiffon("banana-chiffon", "Banana Chiffon", "banana"),
  cream("cookies-cream", "Cookies and Cream", "vanilla", { "cookie-crumbs": 20 }),
  cream("strawberry-cream", "Strawberry Cream", "strawberry", { "strawberry-bits": 20, sauce: 10 }),
  cream("mango-cream", "Mango Cream", "mango", { "mango-bits": 20, sauce: 10 }),
  cream("caramel-biscuit", "Caramel Biscuit", "caramel", { "biscuit-crumbs": 20, sauce: 10 }),
  cream("blueberry-cream", "Blueberry Cream", "blueberry", { sauce: 10 }),
  cream("taro-cream", "Taro Cream", "ube"),
  cream("salted-caramel", "Salted Caramel", "caramel", { sauce: 10 }),
  cream("coffee-cream", "Coffee Cream", "coffee"),
  cream("matcha-cream", "Matcha Cream", "matcha"),
  cream("ube-cream", "Ube Cream", "ube", { sauce: 10 }),
  cream("choco-hazelnut", "Choco Hazelnut", "chocolate", { "biscuit-crumbs": 15, sauce: 10 }),
  cream("strawberry-cheesecake", "Strawberry Cheesecake", "strawberry", { "cream-cheese": 25, "biscuit-crumbs": 15, sauce: 10 }),
  cream("melon-cream", "Melon Cream", "melon", { "melon-bits": 20 }),
];

export const ADDONS: Addon[] = [
  { id: "crumbs", name: "Extra crumbs", price: 15, uses: { "chiffon-crumbs": 25 } },
  { id: "cream", name: "Extra cream", price: 15, uses: { "whipped-cream": 30 } },
  { id: "cheese", name: "Cheese foam", price: 25, uses: { "cream-cheese": 30 } },
  { id: "cookie", name: "Cookie crumbs", price: 15, uses: { "cookie-crumbs": 15 } },
  { id: "pearls", name: "Pearls", price: 15, uses: { pearls: 40 } },
  { id: "nata", name: "Nata de coco", price: 15, uses: { nata: 40 } },
];

/** Used by every cup, whatever the flavour. */
export const PER_CUP: Record<Size, Record<string, number>> = {
  regular: { "cup-16": 1, lid: 1, straw: 1 },
  large: { "cup-22": 1, lid: 1, straw: 1 },
};

export const INGREDIENTS: Ingredient[] = [
  { id: "cup-16", name: "Cups 16 oz", unit: "pcs", qty: 240, low: 50 },
  { id: "cup-22", name: "Cups 22 oz", unit: "pcs", qty: 160, low: 40 },
  { id: "lid", name: "Dome lids", unit: "pcs", qty: 380, low: 80 },
  { id: "straw", name: "Paper straws", unit: "pcs", qty: 60, low: 80 },
  { id: "frost-base", name: "Frost base", unit: "ml", qty: 18000, low: 4000 },
  { id: "chiffon-crumbs", name: "Chiffon crumbs", unit: "g", qty: 3200, low: 800 },
  { id: "whipped-cream", name: "Whipped cream", unit: "g", qty: 2600, low: 800 },
  { id: "cream-cheese", name: "Cream cheese", unit: "g", qty: 900, low: 300 },
  { id: "vanilla", name: "Vanilla", unit: "g", qty: 1200, low: 250 },
  { id: "ube", name: "Ube", unit: "g", qty: 1100, low: 250 },
  { id: "pandan", name: "Pandan", unit: "g", qty: 700, low: 250 },
  { id: "coffee", name: "Coffee", unit: "g", qty: 900, low: 250 },
  { id: "strawberry", name: "Strawberry", unit: "g", qty: 180, low: 250 },
  { id: "matcha", name: "Matcha", unit: "g", qty: 600, low: 200 },
  { id: "chocolate", name: "Chocolate", unit: "g", qty: 1000, low: 250 },
  { id: "mango", name: "Mango", unit: "g", qty: 850, low: 250 },
  { id: "caramel", name: "Caramel", unit: "g", qty: 950, low: 250 },
  { id: "blueberry", name: "Blueberry", unit: "g", qty: 500, low: 200 },
  { id: "red-velvet", name: "Red velvet", unit: "g", qty: 800, low: 250 },
  { id: "lemon", name: "Lemon", unit: "g", qty: 700, low: 250 },
  { id: "banana", name: "Banana", unit: "g", qty: 650, low: 250 },
  { id: "melon", name: "Melon", unit: "g", qty: 750, low: 250 },
  { id: "sauce", name: "Sauces", unit: "g", qty: 1400, low: 300 },
  { id: "strawberry-bits", name: "Strawberry bits", unit: "g", qty: 700, low: 200 },
  { id: "mango-bits", name: "Mango bits", unit: "g", qty: 650, low: 200 },
  { id: "melon-bits", name: "Melon bits", unit: "g", qty: 600, low: 200 },
  { id: "cookie-crumbs", name: "Cookie crumbs", unit: "g", qty: 800, low: 200 },
  { id: "biscuit-crumbs", name: "Biscuit crumbs", unit: "g", qty: 600, low: 200 },
  { id: "pearls", name: "Pearls", unit: "g", qty: 2000, low: 500 },
  { id: "nata", name: "Nata de coco", unit: "g", qty: 1500, low: 400 },
];

export type Staff = { id: string; name: string; role: "cashier" | "owner"; pin: string; active: boolean };

/** No built-in accounts: the first visit sets up the admin, who then adds staff. */
export const STAFF: Staff[] = [];

export type Settings = { shop: string; address: string; gcash: string; footer: string };
export const SETTINGS: Settings = { shop: "zeezty", address: "", gcash: "", footer: "Thank you!" };

export const LARGE_FACTOR = 1.4;
export const ICE_FACTOR: Record<Ice, number> = { Less: 0.85, Normal: 1, Extra: 1.1 };

export const peso = (n: number) => "₱" + n.toLocaleString("en-PH", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
