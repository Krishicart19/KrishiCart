import axios from 'axios';
import type { SheetRow } from '../catalog/productSheet';

const API_BASE = '/api/admin';

// The session is an httpOnly cookie the browser sends by itself; this page never sees the token.
// The server rejects admin requests without X-Requested-With, which other sites cannot add
const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
  headers: { 'X-Requested-With': 'XMLHttpRequest' },
});

// Session checks and logins answer 401 as a normal result, so only other requests send the admin back to the login page
const NO_REDIRECT_URLS = ['/auth/profile', '/auth/login'];

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && !NO_REDIRECT_URLS.includes(error.config?.url) && window.location.pathname !== '/login') {
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export type Admin = {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

// What the owner sees to check who is calling before resetting their password
export type Customer = {
  id: string;
  fullName: string;
  mobileNumber: string;
  address: string;
  pinCode: string;
  createdAt: string;
  orderCount: number;
  lastOrder: { id: number; totalAmount: number; createdAt: string } | null;
};

export type Category = {
  id: string;
  name: string;
  icon?: string;
  parentId?: string | null;
  products?: Product[];
};

export type Product = {
  id: string;
  categoryId: string;
  name: string;
  unit?: string;
  price: number;
  rating?: number;
  emoji?: string;
  color?: string;
  description?: string;
  stock?: number;
  discount?: number;
  imageUrl?: string;
  // JSON of the option groups; null when the product has none (and sent as null to remove them)
  variants?: string | null;
  brand?: string | null;
  // JSON list of { label, value }, shown as the Specifications table in the app; null when there are none
  specifications?: string | null;
  category?: Category;
  images?: ProductImage[];
};

// The stored price is the original price; customers pay it minus the discount (same rule as the app)
export function sellingPrice(product: Pick<Product, 'price' | 'discount'>): number {
  const discount = product.discount ?? 0;
  const price = Number(product.price);
  return discount > 0 ? Math.round(price * (1 - discount / 100)) : price;
}

export type ImportSummary = {
  dryRun: boolean;
  created: number;
  updated: number;
  failed: number;
  results: { row: number; id: string; name: string; action: 'create' | 'update' | 'error'; errors: string[] }[];
};

export type ProductImage = {
  id: number;
  productId: string;
  imageUrl: string;
  isPrimary: boolean;
  sortOrder: number;
};

// Where a promotion appears on the app's Home screen
export type PromotionType = 'ticker' | 'top_ad' | 'bottom_ad' | 'tile' | 'bottom_tile' | 'offer_tile';

export type Promotion = {
  id: number;
  type: PromotionType;
  title: string;
  subtitle: string | null;
  badge: string | null;
  emoji: string | null;
  imageUrl: string | null;
  backgroundColor: string | null;
  // Badge/circle colour on sliding ads; text colour on tiles
  accentColor: string | null;
  sortOrder: number;
  isActive: boolean;
};

// A kind of vehicle and its rates: baseFare covers the first baseKm, then perKmRate for every started km after
export type VehicleType = {
  id: string;
  name: string;
  capacity: string | null;
  maxWeightKg: number;
  baseFare: number;
  baseKm: number;
  perKmRate: number;
  sortOrder: number;
  isActive: boolean;
};

export type Driver = {
  id: number;
  name: string;
  mobile: string;
  vehicleTypeId: string;
  vehicleType?: VehicleType;
  vehicleNumber: string;
  notes: string | null;
  isActive: boolean;
  createdAt: string;
};

// Same rule as the server (backend/src/services/transport.service.ts), for showing example fares while editing
export function fareFor(vehicle: Pick<VehicleType, 'baseFare' | 'baseKm' | 'perKmRate'>, distanceKm: number): number {
  const extraKm = Math.max(0, Math.ceil(Math.round((distanceKm - vehicle.baseKm) * 100) / 100));
  return Math.round(vehicle.baseFare + extraKm * vehicle.perKmRate);
}

export type TripStatus = 'booked' | 'assigned' | 'picked_up' | 'delivered' | 'cancelled';

// A NammaGadi booking
export type Trip = {
  id: number;
  userId: string;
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
  pickupSlot: 'morning' | 'afternoon' | 'evening' | null;
  pickupLat: number | null;
  pickupLng: number | null;
  dropLat: number | null;
  dropLng: number | null;
  distanceKm: number;
  // "road": from the road map; "straight": straight line × 1.4 (map not reachable); "customer": typed by the customer
  distanceSource: 'road' | 'straight' | 'customer';
  routeKm: number | null;
  estimatedFare: number;
  finalFare: number | null;
  status: TripStatus;
  driverId: number | null;
  driver: Driver | null;
  adminNote: string | null;
  cancelledBy: 'customer' | 'shop' | null;
  createdAt: string;
};

// Sent on window when a trip changes, so the menu's new-trips badge can update
export const TRIPS_CHANGED = 'krishicart:trips-changed';

export type TripChanges = { driverId?: number; status?: TripStatus; finalFare?: number | null; adminNote?: string };

export type OrderStatus = 'placed' | 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
export type PaymentStatus = 'pending' | 'submitted' | 'verified' | 'failed';

export type OrderItem = {
  id: number;
  productId: string;
  productName: string;
  productImage: string | null;
  quantity: number;
  price: number | string;
  unit: string | null;
  selectedVariants: string | null;
};

export type Order = {
  id: number;
  userId: string;
  userName: string;
  userMobile: string;
  deliveryAddress: string;
  pinCode: string;
  totalAmount: number | string;
  paymentMethod: 'UPI' | 'COD';
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  upiTransactionNote: string | null;
  createdAt: string;
  verifiedAt: string | null;
  items: OrderItem[];
  // The delivery vehicle the customer chose and what it cost (in the total); empty on older orders
  vehicleTypeId: string | null;
  vehicleName: string | null;
  deliveryFee: number | null;
  // The customer's delivery pin and its distance from the shop, when they pinned it
  dropLat: number | null;
  dropLng: number | null;
  distanceKm: number | null;
  distanceSource: 'road' | 'straight' | null;
  routeKm: number | null;
  driverId: number | null;
  driver?: Driver | null;
};

// The shop (where shop orders start; one only) or another place goods are picked up from
export type Place = { id: number; name: string; address: string | null; lat: number; lng: number; isShop: boolean };

export type FoundPlace = { name: string; address: string; lat: number; lng: number };

// One line of a stop's checklist
export type StopItem = { name: string; quantity: string; loaded: boolean; delivered: boolean };

export type RouteStop = { id: number | null; name: string; address: string | null; lat: number; lng: number; items: StopItem[] };

export type RouteKind = 'trip' | 'order';

// The route a driver follows for a trip or order: stops in order, each with what to load there, then the drop
export type RouteView = {
  kind: RouteKind;
  id: number;
  finished: boolean;
  // false: nothing saved yet, these are the suggested stops
  planned: boolean;
  vehicleName: string | null;
  driver: { name: string; mobile: string; vehicleNumber: string } | null;
  stops: RouteStop[];
  drop: { name: string; mobile: string; address: string; lat: number | null; lng: number | null };
  routeKm: number | null;
  // What the customer was charged, and what this route would cost with the vehicle's rates
  fare: { charged: number | null; forRoute: number | null };
  // What is still needed before the driver can get links
  problems: string[];
  links: string[];
  message: string;
  whatsapp: string | null;
};

export type RoutePlan = { stops: Omit<RouteStop, 'id'>[]; drop?: { lat: number; lng: number } };

// A UPI order whose money hasn't been confirmed yet; the customer may or may not have tapped "I've paid".
// The one rule for "UPI payments to check" on Orders, the Dashboard and the menu badge
export const awaitingPayment = (order: Order) =>
  order.paymentMethod === 'UPI' && order.paymentStatus !== 'verified' && order.orderStatus !== 'cancelled';

export type OrderStats = {
  totalOrders: number;
  pendingPayments: number;
  submittedPayments: number;
  verifiedPayments: number;
  totalRevenue: number;
};

export type DashboardStats = {
  products: {
    totalProducts: number;
    lowStock: number;
    outOfStock: number;
  };
  categories: number;
  users: number;
};

export const adminApi = {
  // Auth
  async login(email: string, password: string) {
    const { data } = await api.post<{ admin: Admin }>('/auth/login', { email, password });
    return data;
  },

  async logout() {
    await api.post('/auth/logout');
  },

  async getProfile() {
    const { data } = await api.get<Admin>('/auth/profile');
    return data;
  },

  // Admin accounts (owner only)
  async getAdmins() {
    const { data } = await api.get<Admin[]>('/auth/admins');
    return data;
  },

  async createAdmin(name: string, email: string, password: string) {
    const { data } = await api.post<Admin>('/auth/create', { name, email, password });
    return data;
  },

  // Customers (owner only)
  async findCustomer(mobile: string) {
    const { data } = await api.get<Customer>('/customers', { params: { mobile } });
    return data;
  },

  // The new password comes back this once; the server keeps only its hash
  async resetCustomerPassword(id: string) {
    const { data } = await api.post<{ password: string }>(`/customers/${id}/reset-password`);
    return data.password;
  },

  // Dashboard
  async getDashboardStats() {
    const { data } = await api.get<DashboardStats>('/dashboard/stats');
    return data;
  },

  // Products
  async getProducts(params?: { categoryId?: string; search?: string; page?: number; limit?: number }) {
    const { data } = await api.get<{ products: Product[]; pagination: any }>('/products', { params });
    return data;
  },

  async getProduct(id: string) {
    const { data } = await api.get<Product>(`/products/${id}`);
    return data;
  },

  async createProduct(product: Omit<Product, 'category' | 'images'>) {
    const { data } = await api.post<Product>('/products', product);
    return data;
  },

  async updateProduct(id: string, product: Partial<Product>) {
    const { data } = await api.put<Product>(`/products/${id}`, product);
    return data;
  },

  // Bulk upload: with dryRun the rows are only checked; without it the good rows are saved
  async importProducts(rows: SheetRow[], dryRun: boolean) {
    const { data } = await api.post<ImportSummary>('/products/import', { rows, dryRun });
    return data;
  },

  // Every product at once, for the sheet download
  async getAllProducts() {
    const { data } = await api.get<{ products: Product[] }>('/products', { params: { page: 1, limit: 10000 } });
    return data.products;
  },

  async deleteProduct(id: string) {
    await api.delete(`/products/${id}`);
  },

  async updateStock(id: string, stock: number) {
    const { data } = await api.patch<Product>(`/products/${id}/stock`, { stock });
    return data;
  },

  async uploadProductImage(productId: string, file: File, isPrimary: boolean = false) {
    const formData = new FormData();
    formData.append('image', file);
    formData.append('isPrimary', String(isPrimary));
    const { data } = await api.post(`/products/${productId}/images`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },

  async deleteProductImage(imageId: number) {
    await api.delete(`/images/${imageId}`);
  },

  // Categories
  // The server sends them in the shop's order (main categories among themselves, subcategories within their main);
  // listed here as each main category followed by its own subcategories
  async getCategories() {
    const { data } = await api.get<Category[]>('/categories');
    const mains = data.filter((category) => !category.parentId);
    const tree = mains.flatMap((main) => [main, ...data.filter((category) => category.parentId === main.id)]);
    // Anything whose main category is missing still shows, at the end
    return [...tree, ...data.filter((category) => !tree.includes(category))];
  },

  async getCategory(id: string) {
    const { data } = await api.get<Category>(`/categories/${id}`);
    return data;
  },

  async createCategory(category: Category) {
    const { data } = await api.post<Category>('/categories', category);
    return data;
  },

  async updateCategory(id: string, category: Partial<Category>) {
    const { data } = await api.put<Category>(`/categories/${id}`, category);
    return data;
  },

  async deleteCategory(id: string) {
    await api.delete(`/categories/${id}`);
  },

  async getCategoryStats() {
    const { data } = await api.get('/categories/stats');
    return data;
  },

  // Orders
  async getOrders(): Promise<Order[]> {
    const { data } = await api.get('/orders');
    return data;
  },

  async getOrderStats(): Promise<OrderStats> {
    const { data } = await api.get('/orders/stats');
    return data;
  },

  async verifyOrderPayment(id: number): Promise<Order> {
    const { data } = await api.put(`/orders/${id}/verify`);
    return data;
  },

  async assignOrderDriver(id: number, driverId: number): Promise<Order> {
    const { data } = await api.put(`/orders/${id}/driver`, { driverId });
    return data;
  },

  async updateOrderStatus(id: number, orderStatus: OrderStatus): Promise<Order> {
    const { data } = await api.put(`/orders/${id}/status`, { orderStatus });
    return data;
  },

  // Promotions
  async getPromotions(): Promise<Promotion[]> {
    const { data } = await api.get('/promotions');
    return data;
  },

  async createPromotion(promotion: Partial<Promotion>): Promise<Promotion> {
    const { data } = await api.post('/promotions', promotion);
    return data;
  },

  async updatePromotion(id: number, promotion: Partial<Promotion>): Promise<Promotion> {
    const { data } = await api.put(`/promotions/${id}`, promotion);
    return data;
  },

  async deletePromotion(id: number) {
    await api.delete(`/promotions/${id}`);
  },

  // Transport
  async getVehicleTypes(): Promise<VehicleType[]> {
    const { data } = await api.get('/vehicle-types');
    return data;
  },

  async createVehicleType(vehicle: Partial<VehicleType>): Promise<VehicleType> {
    const { data } = await api.post('/vehicle-types', vehicle);
    return data;
  },

  async updateVehicleType(id: string, vehicle: Partial<VehicleType>): Promise<VehicleType> {
    const { data } = await api.put(`/vehicle-types/${id}`, vehicle);
    return data;
  },

  async getDrivers(): Promise<Driver[]> {
    const { data } = await api.get('/drivers');
    return data;
  },

  async createDriver(driver: Partial<Driver>): Promise<Driver> {
    const { data } = await api.post('/drivers', driver);
    return data;
  },

  async updateDriver(id: number, driver: Partial<Driver>): Promise<Driver> {
    const { data } = await api.put(`/drivers/${id}`, driver);
    return data;
  },

  async deleteDriver(id: number) {
    await api.delete(`/drivers/${id}`);
  },

  async getTrips(): Promise<Trip[]> {
    const { data } = await api.get('/trips');
    return data;
  },

  async getNewTripCount(): Promise<number> {
    const { data } = await api.get('/trips/new-count');
    return data.count;
  },

  async updateTrip(id: number, changes: TripChanges): Promise<Trip> {
    const { data } = await api.put(`/trips/${id}`, changes);
    return data;
  },

  async getPlaces(): Promise<Place[]> {
    const { data } = await api.get('/places');
    return data;
  },

  async createPlace(place: Omit<Place, 'id'>): Promise<Place> {
    const { data } = await api.post('/places', place);
    return data;
  },

  async updatePlace(id: number, place: Partial<Omit<Place, 'id'>>): Promise<Place> {
    const { data } = await api.put(`/places/${id}`, place);
    return data;
  },

  async deletePlace(id: number) {
    await api.delete(`/places/${id}`);
  },

  async searchPlaces(query: string): Promise<FoundPlace[]> {
    const { data } = await api.get('/places/search', { params: { q: query } });
    return data;
  },

  async getRoute(kind: RouteKind, id: number): Promise<RouteView> {
    const { data } = await api.get(`/routes/${kind}/${id}`);
    return data;
  },

  async saveRoute(kind: RouteKind, id: number, plan: RoutePlan): Promise<RouteView> {
    const { data } = await api.put(`/routes/${kind}/${id}`, plan);
    return data;
  },

  async shortestRoute(kind: RouteKind, id: number): Promise<RouteView> {
    const { data } = await api.post(`/routes/${kind}/${id}/shortest`);
    return data;
  },

  async checkRouteItem(kind: RouteKind, id: number, check: { stopId: number; index: number; field: 'loaded' | 'delivered'; value: boolean }): Promise<RouteView> {
    const { data } = await api.put(`/routes/${kind}/${id}/check`, check);
    return data;
  },

  async uploadPromotionImage(file: File): Promise<string> {
    const formData = new FormData();
    formData.append('image', file);
    const { data } = await api.post('/upload/promotion-image', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data.url;
  },
};

export default adminApi;
