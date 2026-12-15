import axios from 'axios';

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
  category?: Category;
  images?: ProductImage[];
};

// The stored price is the original price; customers pay it minus the discount (same rule as the app)
export function sellingPrice(product: Pick<Product, 'price' | 'discount'>): number {
  const discount = product.discount ?? 0;
  const price = Number(product.price);
  return discount > 0 ? Math.round(price * (1 - discount / 100)) : price;
}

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
};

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
