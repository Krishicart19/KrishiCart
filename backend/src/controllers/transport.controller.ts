import { Request, Response } from 'express';
import { DriverService, TransportInputError, VehicleTypeService, fareFor } from '../services/transport.service';

// Bad input answers 400 with the reason; anything else is logged and answers 500
function fail(res: Response, error: unknown, what: string): void {
  if (error instanceof TransportInputError) {
    res.status(400).json({ error: error.message });
    return;
  }
  console.error(`Failed to ${what}:`, error);
  res.status(500).json({ error: `Failed to ${what}` });
}

// Public: the vehicles and rates shown in the app
export const VehicleTypeController = {
  async getForApp(req: Request, res: Response): Promise<void> {
    try {
      res.json(await VehicleTypeService.findActiveForApp());
    } catch (error) {
      fail(res, error, 'fetch vehicles');
    }
  },
};

// Admin: vehicle types and their rates
export const AdminVehicleTypeController = {
  async getAll(req: Request, res: Response): Promise<void> {
    try {
      res.json(await VehicleTypeService.findAll());
    } catch (error) {
      fail(res, error, 'fetch vehicle types');
    }
  },

  async create(req: Request, res: Response): Promise<void> {
    try {
      res.status(201).json(await VehicleTypeService.create(req.body ?? {}));
    } catch (error) {
      fail(res, error, 'add vehicle type');
    }
  },

  async update(req: Request, res: Response): Promise<void> {
    try {
      const vehicle = await VehicleTypeService.update(req.params.id, req.body ?? {});
      if (!vehicle) {
        res.status(404).json({ error: 'Vehicle type not found' });
        return;
      }
      res.json(vehicle);
    } catch (error) {
      fail(res, error, 'update vehicle type');
    }
  },

  // Fare for one vehicle over a distance, with the rates as they are saved now
  async fare(req: Request, res: Response): Promise<void> {
    try {
      const vehicles = await VehicleTypeService.findAll();
      const vehicle = vehicles.find((item) => item.id === req.params.id);
      if (!vehicle) {
        res.status(404).json({ error: 'Vehicle type not found' });
        return;
      }
      const distanceKm = Number(req.query.km);
      res.json({ vehicleTypeId: vehicle.id, distanceKm, fare: fareFor(vehicle, distanceKm) });
    } catch (error) {
      fail(res, error, 'work out the fare');
    }
  },
};

// Admin: the shop's drivers
export const AdminDriverController = {
  async getAll(req: Request, res: Response): Promise<void> {
    try {
      res.json(await DriverService.findAll());
    } catch (error) {
      fail(res, error, 'fetch drivers');
    }
  },

  async create(req: Request, res: Response): Promise<void> {
    try {
      res.status(201).json(await DriverService.create(req.body ?? {}));
    } catch (error) {
      fail(res, error, 'add driver');
    }
  },

  async update(req: Request, res: Response): Promise<void> {
    try {
      const id = Number(req.params.id);
      const driver = Number.isInteger(id) ? await DriverService.update(id, req.body ?? {}) : null;
      if (!driver) {
        res.status(404).json({ error: 'Driver not found' });
        return;
      }
      res.json(driver);
    } catch (error) {
      fail(res, error, 'update driver');
    }
  },

  async delete(req: Request, res: Response): Promise<void> {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || !(await DriverService.delete(id))) {
        res.status(404).json({ error: 'Driver not found' });
        return;
      }
      res.json({ message: 'Driver removed' });
    } catch (error) {
      fail(res, error, 'remove driver');
    }
  },
};
