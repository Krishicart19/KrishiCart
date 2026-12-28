import type { AdTileConfig, PromoBannerConfig } from '../config/promotions';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { Category, Product, ProductImage, ProductSpecification } from '../types/catalog';

// On a phone, reach the backend on the same computer Expo Go loaded the app from (hostUri is e.g. "10.198.160.24:8081"),
// so it keeps working when that computer's IP changes. Web runs on the computer itself, so it uses localhost.
const devHost = Constants.expoConfig?.hostUri?.split(':')[0];
const API_BASE = Platform.OS === 'web' || !devHost
  ? 'http://localhost:3001/api'
  : `http://${devHost}:3001/api`;

type APIProductImage = {
  id: number;
  productId: string;
  imageUrl: string;
  isPrimary: boolean;
  sortOrder: number;
};

type APIProduct = {
  id: string;
  categoryId: string;
  name: string;
  unit: string;
  price: string | number;
  rating: string | number;
  emoji: string;
  color: string;
  description: string;
  discount?: number;
  imageUrl?: string;
  images?: APIProductImage[];
  variants?: string;
  stock?: number;
  reviewCount?: number;
  brand?: string | null;
  // JSON list of { label, value }
  specifications?: string | null;
};

// Specifications come as JSON text; anything unreadable is left out rather than breaking the product page
function parseSpecifications(text?: string | null): ProductSpecification[] {
  if (!text) return [];
  try {
    const list = JSON.parse(text);
    return Array.isArray(list)
      ? list.filter((item) => item && typeof item.label === 'string' && typeof item.value === 'string')
      : [];
  } catch {
    return [];
  }
}

// A goods vehicle customers can book on NammaGadi: baseFare covers the first baseKm, then perKmRate per km
export type VehicleType = {
  id: string;
  name: string;
  capacity: string | null;
  maxWeightKg: number;
  baseFare: number;
  baseKm: number;
  perKmRate: number;
};

// A point on the map
export type GeoPoint = { lat: number; lng: number };

// A place found by the map search
export type FoundPlace = GeoPoint & { name: string; address: string };

// How the distance was found: on the road map, or as a straight line × 1.4 when the map could not be reached.
// A null distance means the shop is not on the map yet, so the delivery charge stays as before
export type DistanceQuote = { distanceKm: number | null; source: 'road' | 'straight' | null };

export type TripStatus = 'booked' | 'assigned' | 'picked_up' | 'delivered' | 'cancelled';

// A NammaGadi booking as the customer sees it; fare is the final fare once the shop sets one, otherwise the estimate
export type Trip = {
  id: number;
  userName: string;
  userMobile: string;
  vehicleTypeId: string;
  vehicleName: string;
  pickupAddress: string;
  dropAddress: string;
  dropContactName: string | null;
  dropContactMobile: string | null;
  goodsDescription: string;
  approxWeightKg: number | null;
  loadingHelp: boolean;
  pickupDate: string | null;
  pickupSlot: string | null;
  distanceKm: number;
  // "customer" when the customer typed the km instead of pinning both ends
  distanceSource: 'road' | 'straight' | 'customer';
  estimatedFare: number;
  finalFare: number | null;
  fare: number;
  status: TripStatus;
  adminNote: string | null;
  cancelledBy: 'customer' | 'shop' | null;
  driver: { name: string; mobile: string; vehicleNumber: string } | null;
  createdAt: string;
};

export type TripBooking = {
  vehicleTypeId: string;
  pickupAddress: string;
  dropAddress: string;
  dropContactName?: string;
  dropContactMobile?: string;
  goodsDescription: string;
  approxWeightKg?: number;
  loadingHelp: boolean;
  pickupDate?: string;
  pickupSlot?: string;
  // Used when the pickup and drop are not both pinned; otherwise the server finds the road distance itself
  distanceKm?: number;
  pickupLat?: number;
  pickupLng?: number;
  dropLat?: number;
  dropLng?: number;
};

export type Review = {
  id: number;
  productId: string;
  userName: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ReviewSummary = {
  average: number;
  count: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
};

export type User = {
  id: string;
  fullName: string;
  email: string;
  mobileNumber: string;
  pinCode: string;
  address: string;
  createdAt: string;
  updatedAt: string;
};

export type SignUpData = {
  fullName: string;
  email: string;
  mobileNumber: string;
  password: string;
  pinCode: string;
  address: string;
  // A friend's code, typed at sign-up only
  referralCode?: string;
};

export type SignInData = {
  mobileNumber: string;
  password: string;
};

export type AuthResponse = {
  user: User;
  token: string;
};

const mapProduct = (p: APIProduct): Product => ({
  id: p.id,
  categoryId: p.categoryId,
  name: p.name,
  unit: p.unit,
  price: Number(p.price),
  rating: Number(p.rating),
  emoji: p.emoji,
  color: p.color,
  description: p.description,
  discount: p.discount || 0,
  imageUrl: p.imageUrl,
  images: p.images,
  variants: p.variants,
  stock: p.stock ?? 0,
  reviewCount: p.reviewCount ?? 0,
  brand: p.brand || undefined,
  specifications: parseSpecifications(p.specifications),
});

async function signInRequest(path: 'signup' | 'signin', body: object, problem: string): Promise<AuthResponse | null> {
  const response = await fetch(`${API_BASE}/auth/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || problem);
  return response.status === 202 ? null : result;
}

export const api = {
  async getCategories(): Promise<Category[]> {
    const response = await fetch(`${API_BASE}/categories`);
    if (!response.ok) throw new Error('Failed to fetch categories');
    return response.json();
  },

  async getProducts(categoryId?: string): Promise<Product[]> {
    const url = categoryId && categoryId !== 'all'
      ? `${API_BASE}/products?category=${categoryId}`
      : `${API_BASE}/products`;
    const response = await fetch(url);
    if (!response.ok) throw new Error('Failed to fetch products');
    const data: APIProduct[] = await response.json();
    return data.map(mapProduct);
  },

  async getProduct(id: string): Promise<Product> {
    const response = await fetch(`${API_BASE}/products/${id}`);
    if (!response.ok) throw new Error('Failed to fetch product');
    const data: APIProduct = await response.json();
    return mapProduct(data);
  },

  // Running note, sliding ads and ad tiles for Home, as managed in the admin dashboard
  async getPromotions(): Promise<HomePromotions> {
    const response = await fetch(`${API_BASE}/promotions`);
    if (!response.ok) throw new Error('Failed to fetch promotions');
    return response.json();
  },

  // Vehicles and fares for NammaGadi, as set in admin (Vehicle rates)
  async getVehicleTypes(): Promise<VehicleType[]> {
    const response = await fetch(`${API_BASE}/vehicle-types`);
    if (!response.ok) throw new Error('Failed to fetch vehicles');
    return response.json();
  },

  // NammaGadi: the signed-in customer's vehicle bookings
  async getMyTrips(token: string): Promise<Trip[]> {
    const response = await fetch(`${API_BASE}/trips`, { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error('Failed to load your trips');
    return response.json();
  },

  async bookTrip(token: string, booking: TripBooking): Promise<Trip> {
    const response = await fetch(`${API_BASE}/trips`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(booking),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'Could not book the vehicle');
    return result;
  },

  // Road distance between the pinned pickup and drop, for the fare before booking
  async quoteTrip(token: string, pickup: GeoPoint, drop: GeoPoint): Promise<DistanceQuote & { distanceKm: number }> {
    const response = await fetch(`${API_BASE}/trips/quote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ pickupLat: pickup.lat, pickupLng: pickup.lng, dropLat: drop.lat, dropLng: drop.lng }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'Could not work out the distance');
    return result;
  },

  // How far a pinned delivery location is from the shop
  async deliveryQuote(token: string, point: GeoPoint): Promise<DistanceQuote> {
    const response = await fetch(`${API_BASE}/orders/delivery-quote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(point),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'Could not work out the distance');
    return result;
  },

  // Finds a place by name or address, to pin it
  async searchPlaces(token: string, query: string): Promise<FoundPlace[]> {
    const response = await fetch(`${API_BASE}/places/search?q=${encodeURIComponent(query)}`, { headers: { Authorization: `Bearer ${token}` } });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'Search is not working right now');
    return result;
  },

  async cancelTrip(token: string, id: number): Promise<Trip> {
    const response = await fetch(`${API_BASE}/trips/${id}/cancel`, { method: 'PUT', headers: { Authorization: `Bearer ${token}` } });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'Could not cancel the trip');
    return result;
  },

  // Most-sold products (topped up with the highest rated while there are few orders)
  async getBestSellers(limit = 10): Promise<Product[]> {
    const response = await fetch(`${API_BASE}/products/best-sellers?limit=${limit}`);
    if (!response.ok) throw new Error('Failed to fetch best sellers');
    const data: APIProduct[] = await response.json();
    return data.map(mapProduct);
  },

  async searchProducts(query: string): Promise<Product[]> {
    const response = await fetch(`${API_BASE}/products/search?q=${encodeURIComponent(query)}`);
    if (!response.ok) throw new Error('Search failed');
    const data: APIProduct[] = await response.json();
    return data.map(mapProduct);
  },

  // Both take two calls while the server asks for SMS codes: the first checks the details and has a code sent (null), the
  // second carries that code. Otherwise the first one is enough
  async signUp(data: SignUpData, code?: string): Promise<AuthResponse | null> {
    return signInRequest('signup', { ...data, code }, 'Sign up failed');
  },

  async signIn(data: SignInData, code?: string): Promise<AuthResponse | null> {
    return signInRequest('signin', { ...data, code }, 'Sign in failed');
  },

  async getReviews(productId: string): Promise<{ summary: ReviewSummary; reviews: Review[] }> {
    const response = await fetch(`${API_BASE}/products/${encodeURIComponent(productId)}/reviews`);
    if (!response.ok) throw new Error('Failed to load reviews');
    return response.json();
  },

  // Whether the signed-in customer may review this product (they ordered it), and their review if any
  async getMyReview(token: string, productId: string): Promise<{ canReview: boolean; review: Review | null }> {
    const response = await fetch(`${API_BASE}/products/${encodeURIComponent(productId)}/reviews/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) throw new Error('Failed to load your review');
    return response.json();
  },

  async saveReview(token: string, productId: string, rating: number, comment: string): Promise<Review> {
    const response = await fetch(`${API_BASE}/products/${encodeURIComponent(productId)}/reviews`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ rating, comment }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not save your review');
    return result;
  },

  // Whether reset codes can be sent by SMS; if not, customers are sent to the shop
  async canResetBySms(): Promise<boolean> {
    const response = await fetch(`${API_BASE}/auth/reset-options`);
    if (!response.ok) throw new Error('Failed to load reset options');
    return (await response.json()).sms === true;
  },

  // Texts a reset code; the reply is the same whether or not the number has an account
  async requestPasswordReset(mobileNumber: string): Promise<string> {
    const response = await fetch(`${API_BASE}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobileNumber }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not send the code');
    return result.message;
  },

  async resetPassword(mobileNumber: string, code: string, newPassword: string): Promise<string> {
    const response = await fetch(`${API_BASE}/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobileNumber, code, newPassword }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not reset the password');
    return result.message;
  },

  // Null when the server says this sign-in is no longer valid. No connection or a server problem throws instead, since
  // that says nothing about the sign-in
  async getProfile(token: string): Promise<User | null> {
    const response = await fetch(`${API_BASE}/auth/profile`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const result = await response.json();
    if (response.status === 401 || response.status === 404) return null;
    if (!response.ok) throw new Error(result.error || 'Failed to fetch profile');
    return result;
  },

  // After a password change the response also carries a replacement token
  async updateProfile(token: string, data: Partial<SignUpData> & { currentPassword?: string }): Promise<User & { token?: string }> {
    const response = await fetch(`${API_BASE}/auth/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Failed to update profile');
    return result;
  },

  // Voice shopping on phones without their own speech recognition. The server gets its speech model ready; if that fails,
  // the first sentence simply takes longer
  prepareVoice(): void {
    fetch(`${API_BASE}/voice/prepare`, { method: 'POST' }).catch(() => {});
  },

  // One recorded sentence (16 kHz, one channel, 16-bit) into words; empty when none were heard
  async transcribeVoice(sound: Uint8Array): Promise<string> {
    const response = await fetch(`${API_BASE}/voice/transcribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: sound as unknown as BodyInit,
    });
    if (!response.ok) throw new Error('Failed to understand the recording');
    const { text } = await response.json();
    return text;
  },

  // Orders
  async getUPIConfig(): Promise<{ upiId: string; businessName: string }> {
    const response = await fetch(`${API_BASE}/orders/upi-config`);
    if (!response.ok) throw new Error('Failed to fetch UPI config');
    return response.json();
  },

  // Order endpoints need the signed-in customer's token and only ever return that customer's own orders
  async createOrder(token: string, data: CreateOrderData): Promise<CreateOrderResponse> {
    const response = await fetch(`${API_BASE}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(data),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Failed to create order');
    return result;
  },

  // Also says what else comes off the next order: the referral bonus (a referred customer's first order) and credit
  async getFirstOrderCoupon(token: string): Promise<{ code: string; discount: number; minItemsTotal: number; eligible: boolean; referralBonus: number; creditBalance: number }> {
    const response = await fetch(`${API_BASE}/orders/coupon/first-order`, { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error('Failed to check coupon');
    return response.json();
  },

  async getReferral(token: string): Promise<ReferralSummary> {
    const response = await fetch(`${API_BASE}/auth/referral`, { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error('Failed to load referral details');
    return response.json();
  },

  async getOrder(token: string, id: number): Promise<Order> {
    const response = await fetch(`${API_BASE}/orders/${id}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error('Failed to fetch order');
    return response.json();
  },

  async getUserOrders(token: string, userId: string): Promise<Order[]> {
    const response = await fetch(`${API_BASE}/orders/user/${userId}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error('Failed to fetch orders');
    return response.json();
  },

  async markPaymentSubmitted(token: string, orderId: number): Promise<Order> {
    const response = await fetch(`${API_BASE}/orders/${orderId}/payment-submitted`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) throw new Error('Failed to update order');
    return response.json();
  },

  async getSavedAddresses(token: string, userId: string): Promise<SavedAddress[]> {
    const response = await fetch(`${API_BASE}/orders/addresses/${userId}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error('Failed to fetch saved addresses');
    return response.json();
  },
};

export type SavedAddress = {
  userName: string;
  userMobile: string;
  deliveryAddress: string;
  pinCode: string;
};

export type OrderItem = {
  id: number;
  productId: string;
  productName: string;
  productImage?: string;
  quantity: number;
  price: number;
  unit?: string;
  selectedVariants?: string;
};

// Profile's "Refer a friend" card
export type ReferralSummary = {
  code: string;
  creditBalance: number;
  friendsJoined: number;
  friendsRewarded: number;
  friendBonus: number;
  referrerReward: number;
};

export type Order = {
  id: number;
  userId: string;
  userName: string;
  userMobile: string;
  deliveryAddress: string;
  pinCode: string;
  // Net of any coupon, and including any delivery fee
  totalAmount: number;
  couponCode?: string | null;
  couponDiscount?: number | string;
  referralBonus?: number | string;
  creditUsed?: number | string;
  paymentMethod: 'UPI' | 'COD';
  paymentStatus: 'pending' | 'submitted' | 'verified' | 'failed';
  orderStatus: 'placed' | 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
  upiTransactionNote: string;
  createdAt: string;
  items: OrderItem[];
  // The delivery vehicle chosen at checkout and its charge; empty on older orders
  vehicleTypeId?: string | null;
  vehicleName?: string | null;
  deliveryFee?: number | null;
  // From the shop to the pinned delivery location, when there was one
  distanceKm?: number | null;
  // Once the shop assigns one
  driver?: { name: string; mobile: string; vehicleNumber: string } | null;
};

// What the customer chooses; the server fills in names and prices from the catalogue and works out the total
export type CreateOrderData = {
  userName: string;
  userMobile: string;
  deliveryAddress: string;
  pinCode: string;
  paymentMethod: 'UPI' | 'COD';
  // Checked again by the server, which refuses the order if it does not apply
  couponCode?: string;
  // Checked by the server too: it must be in use and big enough for the order
  vehicleTypeId?: string;
  // The delivery location pinned on the map; the charge then goes by the distance from the shop
  dropLat?: number;
  dropLng?: number;
  items: {
    productId: string;
    quantity: number;
    selectedVariants?: string;
  }[];
};

export type CreateOrderResponse = {
  order: Order;
  payment: {
    upiId: string;
    businessName: string;
    amount: number;
    transactionNote: string;
    upiLink: string;
  } | null;
};

export type HomePromotions = {
  tickerMessages: string[];
  topAds: PromoBannerConfig[];
  bottomAds: PromoBannerConfig[];
  tiles: AdTileConfig[];
  bottomTiles: AdTileConfig[];
  offerTiles: AdTileConfig[];
};

export const getApiUrl = (): string => API_BASE;
