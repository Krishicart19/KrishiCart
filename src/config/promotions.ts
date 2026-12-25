// Built-in Home screen promotions. The app shows what is managed in the admin dashboard (Promotions page);
// these are only the fallback for when that cannot be loaded, e.g. the backend is unreachable.

// Messages shown one after another in the running note under the search bar
export const TICKER_MESSAGES = [
  'Free delivery on orders above ₹499',
  'Cash on Delivery available',
  'Genuine brands at the best prices',
  'Fresh stock of tiles, pipes & fittings every week',
];

export type PromoBannerConfig = {
  // Full image for the banner (any https URL, e.g. one uploaded in the admin). When empty, the designed banner is shown.
  imageUrl: string;
  title: string;
  subtitle: string;
  badge: string;
  // Colours of the designed banner
  backgroundColor: string;
  accentColor: string;
};

// Sliding advertisements at the top of Home; they advance automatically and can be swiped
export const AD_SLIDES: PromoBannerConfig[] = [
  {
    imageUrl: '',
    title: 'Up to 30% OFF',
    subtitle: 'On cement, pipes & building materials',
    badge: 'MEGA SALE',
    backgroundColor: '#1B7F3A',
    accentColor: '#FFD60A',
  },
  {
    imageUrl: '',
    title: 'Modular Kitchens',
    subtitle: 'Kitchen systems, sinks & fittings for every home',
    badge: 'NEW RANGE',
    backgroundColor: '#8A4B12',
    accentColor: '#FFC107',
  },
  {
    imageUrl: '',
    title: 'Free Delivery',
    subtitle: 'On all orders above ₹499',
    badge: 'THIS WEEK',
    backgroundColor: '#173B5C',
    accentColor: '#7FD1FF',
  },
];

// Sliding advertisements at the very bottom of Home, after Most Selling Products
export const BOTTOM_AD_SLIDES: PromoBannerConfig[] = [
  {
    imageUrl: '',
    title: 'Bulk Orders?',
    subtitle: 'Special prices for contractors & builders',
    badge: 'BUSINESS',
    backgroundColor: '#3B2A6B',
    accentColor: '#C9B8FF',
  },
  {
    imageUrl: '',
    title: 'Refer & Earn ₹100',
    subtitle: 'For every friend who places an order',
    badge: 'INVITE',
    backgroundColor: '#0F5C55',
    accentColor: '#7FE0D3',
  },
];

export type AdTileConfig = {
  title: string;
  subtitle: string;
  emoji: string;
  backgroundColor: string;
  textColor: string;
};

// Advertisement grid tiles; not shown on Home at the moment (the AdGrid component can display them)
export const AD_TILES: AdTileConfig[] = [
  { title: 'Wires & MCB', subtitle: 'Safe wiring for every home', emoji: '⚡', backgroundColor: '#E6F4EA', textColor: '#173B2B' },
  { title: 'Paints', subtitle: 'Buy 2, get 1 free', emoji: '🎨', backgroundColor: '#FFF3D6', textColor: '#5C3B00' },
  { title: 'Sanitary', subtitle: 'New arrivals', emoji: '🚿', backgroundColor: '#E3F0FB', textColor: '#14385C' },
  { title: 'Tools', subtitle: 'Starting ₹199', emoji: '🔧', backgroundColor: '#F6E8F3', textColor: '#4A1E44' },
  { title: 'Cement & Sand', subtitle: 'Bulk order discounts', emoji: '🧱', backgroundColor: '#F3ECE4', textColor: '#4A2E14' },
  { title: 'Pipes & Fittings', subtitle: 'Up to 25% off', emoji: '🚰', backgroundColor: '#E4F1F8', textColor: '#123E56' },
  { title: 'Tiles & Stone', subtitle: 'Floor & wall tiling', emoji: '🧱', backgroundColor: '#F4F6DC', textColor: '#3E4512' },
  { title: 'Lighting', subtitle: 'LED bulbs & fittings', emoji: '💡', backgroundColor: '#E8F5EF', textColor: '#17402D' },
];

// Second set of advertisement grid tiles; not shown on Home at the moment
export const BOTTOM_AD_TILES: AdTileConfig[] = [
  { title: 'Door Locks', subtitle: 'Locks & handles', emoji: '🔒', backgroundColor: '#EAF6E1', textColor: '#24461A' },
  { title: 'Electricals', subtitle: 'Wires & switches', emoji: '💡', backgroundColor: '#FFF0E0', textColor: '#5C2E00' },
  { title: 'Plywood & Boards', subtitle: 'For furniture & interiors', emoji: '🪵', backgroundColor: '#E0F4F7', textColor: '#0E4650' },
  { title: 'Hardware', subtitle: 'Nuts, bolts & more', emoji: '🔩', backgroundColor: '#ECECF4', textColor: '#2B2B4A' },
  { title: 'Safety Gear', subtitle: 'Gloves, boots & more', emoji: '🦺', backgroundColor: '#FFF1E6', textColor: '#5A2A00' },
  { title: 'Water Tanks', subtitle: 'Free delivery', emoji: '🛢️', backgroundColor: '#E6EEF9', textColor: '#1A3358' },
  { title: 'Paint & Tools', subtitle: 'Colours for every wall', emoji: '🎨', backgroundColor: '#F1EAF7', textColor: '#3D1F55' },
  { title: 'Door & Window', subtitle: 'Fittings from ₹149', emoji: '🚪', backgroundColor: '#F7EFE3', textColor: '#4D3317' },
];

// Offers Grid on Home, after Most Selling Products and just above the bottom sliding ads (shown two per row)
export const OFFER_AD_TILES: AdTileConfig[] = [
  { title: 'CCTV & Networking', subtitle: 'Keep your home safe', emoji: '📹', backgroundColor: '#FFF6D9', textColor: '#5C4300' },
  { title: 'Home Appliances', subtitle: 'Everyday home appliances', emoji: '📺', backgroundColor: '#E9F3E6', textColor: '#22451B' },
  { title: 'Roofing Sheets', subtitle: 'Bulk rates', emoji: '🏠', backgroundColor: '#EEF0F6', textColor: '#2A3352' },
  { title: 'Kitchen Sinks & Faucets', subtitle: 'Sinks, taps & more', emoji: '🚰', backgroundColor: '#FDEFE7', textColor: '#5A2A12' },
];
