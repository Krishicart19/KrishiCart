import { Request, Response } from 'express';
import { TripService, quoteTrip, tripForCustomer } from '../services/trip.service';
import { TransportInputError } from '../services/transport.service';

// The signed-in customer, set by authMiddleware
const currentUserId = (req: Request): string => (req as any).userId;

function fail(res: Response, error: unknown, what: string): void {
  if (error instanceof TransportInputError) {
    res.status(400).json({ error: error.message });
    return;
  }
  console.error(`Failed to ${what}:`, error);
  res.status(500).json({ error: `Failed to ${what}` });
}

// Customers: NammaGadi bookings
export const TripController = {
  async book(req: Request, res: Response): Promise<void> {
    try {
      const trip = await TripService.book(currentUserId(req), req.body ?? {});
      res.status(201).json(tripForCustomer(trip));
    } catch (error) {
      fail(res, error, 'book the vehicle');
    }
  },

  // { distanceKm, source } from the pinned pickup to the pinned drop
  async quote(req: Request, res: Response): Promise<void> {
    try {
      const distance = await quoteTrip(req.body ?? {});
      res.json({ distanceKm: distance.km, source: distance.source });
    } catch (error) {
      fail(res, error, 'work out the distance');
    }
  },

  async mine(req: Request, res: Response): Promise<void> {
    try {
      res.json((await TripService.findForCustomer(currentUserId(req))).map(tripForCustomer));
    } catch (error) {
      fail(res, error, 'fetch your trips');
    }
  },

  async cancel(req: Request, res: Response): Promise<void> {
    try {
      const id = Number(req.params.id);
      const trip = Number.isInteger(id) ? await TripService.cancelByCustomer(currentUserId(req), id) : null;
      if (!trip) {
        res.status(404).json({ error: 'Trip not found' });
        return;
      }
      res.json(tripForCustomer(trip));
    } catch (error) {
      fail(res, error, 'cancel the trip');
    }
  },
};

// Admin: every booking, with full driver details
export const AdminTripController = {
  async getAll(req: Request, res: Response): Promise<void> {
    try {
      res.json(await TripService.findAll());
    } catch (error) {
      fail(res, error, 'fetch trips');
    }
  },

  async countNew(req: Request, res: Response): Promise<void> {
    try {
      res.json({ count: await TripService.countNew() });
    } catch (error) {
      fail(res, error, 'count new trips');
    }
  },

  async update(req: Request, res: Response): Promise<void> {
    try {
      const id = Number(req.params.id);
      const trip = Number.isInteger(id) ? await TripService.updateByAdmin(id, req.body ?? {}) : null;
      if (!trip) {
        res.status(404).json({ error: 'Trip not found' });
        return;
      }
      res.json(trip);
    } catch (error) {
      fail(res, error, 'update the trip');
    }
  },
};
