import { Request, Response } from 'express';
import { FIRST_ORDER_COUPON, MAX_DELIVERY_KM, OrderService, OrderValidationError } from '../services/order.service';
import { GeoInputError, pointFrom } from '../services/geo.service';
import { REFERRAL } from '../services/referral.service';
import { AppDataSource } from '../config/database';
import { User } from '../entities/User';
import { Order, ORDER_STATUSES } from '../entities/Order';

// The signed-in customer, set by authMiddleware
const currentUserId = (req: Request): string => (req as any).userId;

// Loads an order only if it belongs to the signed-in customer; anyone else's order looks like it doesn't exist
async function findOwnOrder(req: Request): Promise<Order | null> {
  const id = parseInt(req.params.id);
  if (Number.isNaN(id)) return null;
  const order = await OrderService.findById(id);
  return order && order.userId === currentUserId(req) ? order : null;
}

// UPI Configuration
const UPI_CONFIG = {
  upiId: 'anikivi.atmanand@ibl',
  businessName: 'KrishiCart',
  currency: 'INR',
};

export const OrderController = {
  async create(req: Request, res: Response): Promise<void> {
    try {
      // Any userId, price or total in the body is ignored: the order belongs to the signed-in customer and is priced on the server
      const { userName, userMobile, deliveryAddress, pinCode, paymentMethod = 'UPI', items, couponCode, vehicleTypeId, dropLat, dropLng } = req.body;

      if (!userName || !userMobile || !deliveryAddress || !pinCode || !Array.isArray(items) || !items.length) {
        res.status(400).json({ error: 'Missing required fields' });
        return;
      }

      if (paymentMethod !== 'UPI' && paymentMethod !== 'COD') {
        res.status(400).json({ error: 'Invalid payment method' });
        return;
      }

      const order = await OrderService.create({
        userId: currentUserId(req),
        userName,
        userMobile,
        deliveryAddress,
        pinCode,
        paymentMethod,
        couponCode: typeof couponCode === 'string' && couponCode.trim() ? couponCode : undefined,
        vehicleTypeId: typeof vehicleTypeId === 'string' && vehicleTypeId ? vehicleTypeId : undefined,
        dropPoint: pointFrom(dropLat, dropLng, 'Delivery location'),
        items: items.map((item: any) => ({ productId: item?.productId, quantity: item?.quantity, selectedVariants: item?.selectedVariants })),
      });

      // For COD orders, no payment details needed
      if (paymentMethod === 'COD') {
        res.status(201).json({
          order,
          payment: null,
        });
        return;
      }

      // Generate UPI payment link for UPI orders - simplified for better bank compatibility
      const amount = Number(order.totalAmount).toFixed(2);
      const upiLink = `upi://pay?pa=${UPI_CONFIG.upiId}&am=${amount}`;

      res.status(201).json({
        order,
        payment: {
          upiId: UPI_CONFIG.upiId,
          businessName: UPI_CONFIG.businessName,
          amount: Number(order.totalAmount),
          transactionNote: order.upiTransactionNote,
          upiLink,
        },
      });
    } catch (error) {
      if (error instanceof OrderValidationError || error instanceof GeoInputError) {
        res.status(400).json({ error: error.message });
        return;
      }
      console.error('Error creating order:', error);
      res.status(500).json({ error: 'Failed to create order' });
    }
  },

  async getById(req: Request, res: Response): Promise<void> {
    try {
      const order = await findOwnOrder(req);

      if (!order) {
        res.status(404).json({ error: 'Order not found' });
        return;
      }

      res.json(order);
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch order' });
    }
  },

  async getByUser(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.params.userId;
      const orders = await OrderService.findByUserId(userId);
      res.json(orders);
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch orders' });
    }
  },

  async markPaymentSubmitted(req: Request, res: Response): Promise<void> {
    try {
      const ownOrder = await findOwnOrder(req);

      if (!ownOrder) {
        res.status(404).json({ error: 'Order not found' });
        return;
      }

      res.json(await OrderService.markPaymentSubmitted(ownOrder.id));
    } catch (error) {
      res.status(500).json({ error: 'Failed to update order' });
    }
  },

  // Whether the signed-in customer can still use the first-order coupon, plus what else comes off their next order:
  // the referral bonus (a referred customer's first order) and their Krishi credit balance
  async getFirstOrderCoupon(req: Request, res: Response): Promise<void> {
    try {
      const userId = currentUserId(req);
      const [eligible, customer] = await Promise.all([
        OrderService.isFirstOrder(userId),
        AppDataSource.getRepository(User).findOne({ where: { id: userId } }),
      ]);
      res.json({
        ...FIRST_ORDER_COUPON,
        eligible,
        referralBonus: eligible && customer?.referredBy ? REFERRAL.friendBonus : 0,
        creditBalance: Number(customer?.creditBalance ?? 0),
      });
    } catch (error) {
      console.error('Error checking first-order coupon:', error);
      res.status(500).json({ error: 'Failed to check coupon' });
    }
  },

  // How far the customer's pin is from the shop, so checkout can show each vehicle's charge before the order is placed.
  // distanceKm is null while the shop isn't on the map yet
  async deliveryQuote(req: Request, res: Response): Promise<void> {
    try {
      const point = pointFrom(req.body?.lat, req.body?.lng, 'Delivery location');
      if (!point) {
        res.status(400).json({ error: 'Pin the delivery location' });
        return;
      }
      const distance = await OrderService.distanceFromShop(point);
      if (distance && distance.km > MAX_DELIVERY_KM) {
        res.status(400).json({ error: `You are ${Math.round(distance.km)} km from the shop. We deliver up to ${MAX_DELIVERY_KM} km.` });
        return;
      }
      res.json({ distanceKm: distance?.km ?? null, source: distance?.source ?? null });
    } catch (error) {
      if (error instanceof GeoInputError) {
        res.status(400).json({ error: error.message });
        return;
      }
      console.error('Error working out the delivery distance:', error);
      res.status(500).json({ error: 'Could not work out the distance' });
    }
  },

  async getUPIConfig(req: Request, res: Response): Promise<void> {
    res.json({
      upiId: UPI_CONFIG.upiId,
      businessName: UPI_CONFIG.businessName,
    });
  },

  async getSavedAddresses(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.params.userId;
      const addresses = await OrderService.getSavedAddresses(userId);
      res.json(addresses);
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch saved addresses' });
    }
  },
};

// Admin Order Controller
export const AdminOrderController = {
  async assignDriver(req: Request, res: Response): Promise<void> {
    try {
      const id = parseInt(req.params.id);
      const order = Number.isNaN(id) ? null : await OrderService.assignDriver(id, req.body?.driverId);
      if (!order) {
        res.status(404).json({ error: 'Order not found' });
        return;
      }
      res.json(order);
    } catch (error) {
      if (error instanceof OrderValidationError) {
        res.status(400).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: 'Failed to assign the driver' });
    }
  },

  async getAll(req: Request, res: Response): Promise<void> {
    try {
      const { paymentStatus, orderStatus } = req.query;
      const orders = await OrderService.findAll({
        paymentStatus: paymentStatus as any,
        orderStatus: orderStatus as any,
      });
      res.json(orders);
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch orders' });
    }
  },

  async verifyPayment(req: Request, res: Response): Promise<void> {
    try {
      const id = parseInt(req.params.id);
      const order = await OrderService.verifyPayment(id);

      if (!order) {
        res.status(404).json({ error: 'Order not found' });
        return;
      }

      res.json(order);
    } catch (error) {
      res.status(500).json({ error: 'Failed to verify payment' });
    }
  },

  async updateStatus(req: Request, res: Response): Promise<void> {
    try {
      const id = parseInt(req.params.id);
      const { orderStatus } = req.body;

      if (!ORDER_STATUSES.includes(orderStatus)) {
        res.status(400).json({ error: `Order status must be one of: ${ORDER_STATUSES.join(', ')}` });
        return;
      }

      const order = await OrderService.updateOrderStatus(id, orderStatus);

      if (!order) {
        res.status(404).json({ error: 'Order not found' });
        return;
      }

      res.json(order);
    } catch (error) {
      res.status(500).json({ error: 'Failed to update order status' });
    }
  },

  async getStats(req: Request, res: Response): Promise<void> {
    try {
      const stats = await OrderService.getStats();
      res.json(stats);
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch stats' });
    }
  },
};
