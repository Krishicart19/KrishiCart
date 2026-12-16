import { EntityManager, In } from 'typeorm';
import { AppDataSource } from '../config/database';
import { Order, PaymentMethod, PaymentStatus, OrderStatus } from '../entities/Order';
import { OrderItem } from '../entities/OrderItem';
import { Product } from '../entities/Product';
import { User } from '../entities/User';
import { REFERRAL, ReferralService } from './referral.service';
import { Driver } from '../entities/Driver';
import { DeliveryVehicleError, chooseDeliveryVehicle, deliveryChargeFor, estimateLoad } from './deliveryVehicle.service';
import { Distance, GeoService, Point } from './geo.service';
import { PlaceService } from './place.service';

// Farther than this from the shop is not delivered by the shop
export const MAX_DELIVERY_KM = 300;

const orderRepository = () => AppDataSource.getRepository(Order);
const productRepository = () => AppDataSource.getRepository(Product);

export const MAX_QUANTITY_PER_ITEM = 1000;

// The delivery charge depends on the vehicle chosen at checkout: see deliveryVehicle.service.ts
export { FREE_DELIVERY_THRESHOLD, DELIVERY_FEE } from './deliveryVehicle.service';

// Money off a customer's first order. Must match the app's src/config/coupons.ts
export const FIRST_ORDER_COUPON = { code: 'WELCOME50', discount: 50, minItemsTotal: 199 };

// A problem with what the customer sent (unknown product, bad quantity); the controller turns it into a 400
export class OrderValidationError extends Error {}

// The customer only chooses what and how many: names, images and prices are always read from the catalogue
export interface CreateOrderData {
  userId: string;
  userName: string;
  userMobile: string;
  deliveryAddress: string;
  pinCode: string;
  paymentMethod: PaymentMethod;
  // Optional; checked here, and the order is refused if it does not apply
  couponCode?: string;
  // The delivery vehicle picked at checkout; without one, the smallest vehicle that fits
  vehicleTypeId?: string;
  // Where the customer pinned the delivery on the map; the charge then goes by the distance from the shop
  dropPoint?: Point;
  items: {
    productId: string;
    quantity: number;
    selectedVariants?: string;
  }[];
}

// What a customer may see of the driver on their order: never the shop's notes about them
function forCustomer(order: Order): Order {
  if (order.driver) {
    const { name, mobile, vehicleNumber } = order.driver;
    order.driver = order.orderStatus === 'cancelled' ? null : ({ name, mobile, vehicleNumber } as Driver);
  }
  return order;
}

// Same rule as the app's sellingPrice: the stored price is the MRP and the discount percentage comes off it
function sellingPrice(product: Product): number {
  const price = Number(product.price);
  const discount = product.discount ?? 0;
  return discount > 0 ? Math.round(price * (1 - discount / 100)) : price;
}

export const OrderService = {
  async create(data: CreateOrderData): Promise<Order> {
    for (const item of data.items) {
      if (typeof item.productId !== 'string' || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > MAX_QUANTITY_PER_ITEM) {
        throw new OrderValidationError('Each item needs a product and a quantity between 1 and 1000');
      }
    }

    const productIds = [...new Set(data.items.map((item) => item.productId))];
    const products = await productRepository().find({ where: { id: In(productIds) } });
    const productsById = new Map(products.map((product) => [product.id, product]));
    const missing = productIds.filter((id) => !productsById.has(id));
    if (missing.length > 0) {
      throw new OrderValidationError('Some items in your cart are no longer available');
    }

    const pricedItems = data.items.map((item) => {
      const product = productsById.get(item.productId)!;
      return { product, quantity: item.quantity, price: sellingPrice(product), selectedVariants: item.selectedVariants };
    });
    const itemsTotal = pricedItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
    // The order keeps the grand total; the delivery charge is what's left after the items and the discounts below
    const load = estimateLoad(pricedItems.map((item) => ({ name: item.product.name, unit: item.product.unit, quantity: item.quantity })));
    let vehicle;
    try {
      vehicle = await chooseDeliveryVehicle(data.vehicleTypeId, load);
    } catch (error) {
      if (error instanceof DeliveryVehicleError) throw new OrderValidationError(error.message);
      throw error;
    }
    const distance = data.dropPoint ? await this.distanceFromShop(data.dropPoint) : null;
    if (distance && distance.km > MAX_DELIVERY_KM) {
      throw new OrderValidationError(`You are ${Math.round(distance.km)} km from the shop. We deliver up to ${MAX_DELIVERY_KM} km.`);
    }
    const deliveryFee = deliveryChargeFor(vehicle, itemsTotal, distance?.km ?? null);
    const couponDiscount = data.couponCode ? await this.couponDiscountFor(data.userId, data.couponCode, itemsTotal) : 0;

    const isCOD = data.paymentMethod === 'COD';

    // One transaction, so credit is only ever spent on an order that is actually saved. The customer's row is
    // locked while their balance is read and reduced, so two orders at once can't both spend the same credit
    const orderId = await AppDataSource.transaction(async (manager) => {
      const customer = await manager.findOne(User, { where: { id: data.userId }, lock: { mode: 'pessimistic_write' } });

      // A referred customer's first order gets extra money off, on top of any coupon
      const referralBonus = customer?.referredBy && itemsTotal >= REFERRAL.minItemsTotal && (await this.isFirstOrder(data.userId, manager))
        ? Math.min(REFERRAL.friendBonus, itemsTotal - couponDiscount)
        : 0;
      const beforeCredit = itemsTotal + deliveryFee - couponDiscount - referralBonus;
      const creditUsed = customer ? ReferralService.creditUsableFor(Number(customer.creditBalance), beforeCredit) : 0;
      if (creditUsed > 0) {
        await manager.decrement(User, { id: data.userId }, 'creditBalance', creditUsed);
      }
      const totalAmount = beforeCredit - creditUsed;

      const repo = manager.getRepository(Order);
      const order = repo.create({
        userId: data.userId,
        userName: data.userName,
        userMobile: data.userMobile,
        deliveryAddress: data.deliveryAddress,
        pinCode: data.pinCode,
        totalAmount,
        couponCode: couponDiscount > 0 ? FIRST_ORDER_COUPON.code : null,
        vehicleTypeId: vehicle?.id ?? null,
        vehicleName: vehicle?.name ?? null,
        deliveryFee,
        dropLat: data.dropPoint?.lat ?? null,
        dropLng: data.dropPoint?.lng ?? null,
        distanceKm: distance?.km ?? null,
        distanceSource: distance?.source ?? null,
        couponDiscount,
        referralBonus,
        creditUsed,
        paymentMethod: data.paymentMethod,
        paymentStatus: isCOD ? 'verified' : 'pending', // COD orders are auto-verified
        orderStatus: isCOD ? 'confirmed' : 'placed', // COD orders are auto-confirmed
      });

      const savedOrder = await repo.save(order);

      // Generate UPI transaction note (only for UPI payments)
      if (!isCOD) {
        savedOrder.upiTransactionNote = `KC${savedOrder.id}`;
        await repo.save(savedOrder);
      }

      // Create order items
      const itemRepo = manager.getRepository(OrderItem);
      for (const item of pricedItems) {
        const orderItem = itemRepo.create({
          orderId: savedOrder.id,
          productId: item.product.id,
          productName: item.product.name,
          productImage: item.product.imageUrl,
          quantity: item.quantity,
          price: item.price,
          unit: item.product.unit,
          selectedVariants: item.selectedVariants,
        });
        await itemRepo.save(orderItem);
      }

      return savedOrder.id;
    });

    return this.findById(orderId) as Promise<Order>;
  },

  // From the shop to the customer's pin; null until admin has put the shop on the map
  async distanceFromShop(dropPoint: Point): Promise<Distance | null> {
    const shop = await PlaceService.shop();
    return shop ? GeoService.distance([{ lat: shop.lat, lng: shop.lng }, dropPoint]) : null;
  },

  // A first order is one placed while the customer has no other order, apart from cancelled ones
  async isFirstOrder(userId: string, manager?: EntityManager): Promise<boolean> {
    const previous = await (manager ? manager.getRepository(Order) : orderRepository())
      .createQueryBuilder('order')
      .where('order.userId = :userId', { userId })
      .andWhere('order.orderStatus != :cancelled', { cancelled: 'cancelled' })
      .getCount();
    return previous === 0;
  },

  // How much the coupon takes off these items, or a validation error saying why it cannot be used
  async couponDiscountFor(userId: string, code: string, itemsTotal: number): Promise<number> {
    if (code.trim().toUpperCase() !== FIRST_ORDER_COUPON.code) {
      throw new OrderValidationError('This coupon code is not valid');
    }
    if (itemsTotal < FIRST_ORDER_COUPON.minItemsTotal) {
      throw new OrderValidationError(`${FIRST_ORDER_COUPON.code} needs items worth at least ₹${FIRST_ORDER_COUPON.minItemsTotal}`);
    }
    if (!(await this.isFirstOrder(userId))) {
      throw new OrderValidationError(`${FIRST_ORDER_COUPON.code} is only for your first order`);
    }
    return Math.min(FIRST_ORDER_COUPON.discount, itemsTotal);
  },

  // For the customer: the driver shows only their name, phone and vehicle number
  async findById(id: number): Promise<Order | null> {
    const order = await orderRepository().findOne({
      where: { id },
      relations: ['items', 'driver'],
    });
    return order && forCustomer(order);
  },

  async findByUserId(userId: string): Promise<Order[]> {
    const orders = await orderRepository().find({
      where: { userId },
      relations: ['items', 'driver'],
      order: { createdAt: 'DESC' },
    });
    return orders.map(forCustomer);
  },

  // Admin: give an order to one of the shop's drivers, until it is delivered or cancelled
  async assignDriver(id: number, driverId: unknown): Promise<Order | null> {
    const order = await orderRepository().findOne({ where: { id } });
    if (!order) return null;
    if (order.orderStatus === 'delivered' || order.orderStatus === 'cancelled') {
      throw new OrderValidationError(`This order is ${order.orderStatus}; its driver can't be changed`);
    }
    const driver = await AppDataSource.getRepository(Driver).findOneBy({ id: Number(driverId) });
    if (!driver) throw new OrderValidationError('Choose a driver');
    if (!driver.isActive) throw new OrderValidationError(`${driver.name} is switched off`);
    order.driverId = driver.id;
    await orderRepository().save(order);
    return orderRepository().findOne({ where: { id }, relations: ['items', 'driver'] });
  },

  async getSavedAddresses(userId: string): Promise<Array<{
    userName: string;
    userMobile: string;
    deliveryAddress: string;
    pinCode: string;
  }>> {
    const orders = await orderRepository().find({
      where: { userId },
      order: { createdAt: 'DESC' },
      select: ['userName', 'userMobile', 'deliveryAddress', 'pinCode'],
    });

    // Get unique addresses based on address + pinCode combination
    const uniqueAddresses = new Map();
    for (const order of orders) {
      const key = `${order.deliveryAddress}-${order.pinCode}`;
      if (!uniqueAddresses.has(key)) {
        uniqueAddresses.set(key, {
          userName: order.userName,
          userMobile: order.userMobile,
          deliveryAddress: order.deliveryAddress,
          pinCode: order.pinCode,
        });
      }
    }

    return Array.from(uniqueAddresses.values());
  },

  async findAll(options?: { paymentStatus?: PaymentStatus; orderStatus?: OrderStatus }): Promise<Order[]> {
    const query = orderRepository()
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.items', 'items')
      .leftJoinAndSelect('order.driver', 'driver')
      .orderBy('order.createdAt', 'DESC');

    if (options?.paymentStatus) {
      query.andWhere('order.paymentStatus = :paymentStatus', { paymentStatus: options.paymentStatus });
    }

    if (options?.orderStatus) {
      query.andWhere('order.orderStatus = :orderStatus', { orderStatus: options.orderStatus });
    }

    return query.getMany();
  },

  async updatePaymentStatus(id: number, status: PaymentStatus): Promise<Order | null> {
    const repo = orderRepository();
    const order = await repo.findOne({ where: { id } });

    if (!order) return null;

    order.paymentStatus = status;
    if (status === 'verified') {
      order.verifiedAt = new Date();
      order.orderStatus = 'confirmed';
    }

    return repo.save(order);
  },

  // Also settles referral money: delivering a referred customer's first order rewards whoever referred them, and
  // cancelling an order gives back any credit it used
  async updateOrderStatus(id: number, status: OrderStatus): Promise<Order | null> {
    return AppDataSource.transaction(async (manager) => {
      const repo = manager.getRepository(Order);
      const order = await repo.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });

      if (!order) return null;

      const previousStatus = order.orderStatus;
      order.orderStatus = status;
      // Cash on delivery is collected at the door, so a delivered COD order is paid (and counts towards revenue)
      if (status === 'delivered' && order.paymentMethod === 'COD' && order.paymentStatus !== 'verified') {
        order.paymentStatus = 'verified';
        order.verifiedAt = new Date();
      }
      if (status === 'delivered' && previousStatus !== 'delivered') {
        await ReferralService.rewardReferrerIfDue(manager, order);
      }
      if (status === 'cancelled' && previousStatus !== 'cancelled') {
        await ReferralService.refundCreditIfDue(manager, order);
      }
      return repo.save(order);
    });
  },

  async markPaymentSubmitted(id: number): Promise<Order | null> {
    return this.updatePaymentStatus(id, 'submitted');
  },

  async verifyPayment(id: number): Promise<Order | null> {
    return this.updatePaymentStatus(id, 'verified');
  },

  async getStats() {
    const repo = orderRepository();

    const totalOrders = await repo.count();
    const pendingPayments = await repo.count({ where: { paymentStatus: 'pending' } });
    const submittedPayments = await repo.count({ where: { paymentStatus: 'submitted' } });
    const verifiedPayments = await repo.count({ where: { paymentStatus: 'verified' } });

    const revenueResult = await repo
      .createQueryBuilder('order')
      .select('SUM(order.totalAmount)', 'total')
      .where('order.paymentStatus = :status', { status: 'verified' })
      .getRawOne();

    return {
      totalOrders,
      pendingPayments,
      submittedPayments,
      verifiedPayments,
      totalRevenue: parseFloat(revenueResult?.total || '0'),
    };
  },
};
