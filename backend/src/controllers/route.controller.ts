import { Request, Response } from 'express';
import { TransportInputError } from '../services/transport.service';
import { GeoService } from '../services/geo.service';
import { PlaceService } from '../services/place.service';
import { ROUTE_KINDS, RouteKind, RouteService } from '../services/route.service';

function fail(res: Response, error: unknown, what: string): void {
  if (error instanceof TransportInputError) {
    res.status(400).json({ error: error.message });
    return;
  }
  console.error(`Failed to ${what}:`, error);
  res.status(500).json({ error: `Failed to ${what}` });
}

// Customers and admin: find a place by name or address, to pin it on the map
export const PlaceSearchController = {
  async search(req: Request, res: Response): Promise<void> {
    try {
      res.json(await GeoService.search(String(req.query.q ?? '')));
    } catch (error) {
      if (error instanceof TransportInputError) {
        fail(res, error, 'search');
        return;
      }
      console.warn('Place search failed:', error instanceof Error ? error.message : error);
      res.status(502).json({ error: 'The map search is not answering. Try again, or use your current location.' });
    }
  },
};

// Admin: the shop and other pickup places
export const AdminPlaceController = {
  async getAll(req: Request, res: Response): Promise<void> {
    try {
      res.json(await PlaceService.findAll());
    } catch (error) {
      fail(res, error, 'fetch places');
    }
  },

  async create(req: Request, res: Response): Promise<void> {
    try {
      res.status(201).json(await PlaceService.create(req.body ?? {}));
    } catch (error) {
      fail(res, error, 'add the place');
    }
  },

  async update(req: Request, res: Response): Promise<void> {
    try {
      const id = Number(req.params.id);
      const place = Number.isInteger(id) ? await PlaceService.update(id, req.body ?? {}) : null;
      if (!place) {
        res.status(404).json({ error: 'Place not found' });
        return;
      }
      res.json(place);
    } catch (error) {
      fail(res, error, 'update the place');
    }
  },

  async delete(req: Request, res: Response): Promise<void> {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || !(await PlaceService.delete(id))) {
        res.status(404).json({ error: 'Place not found' });
        return;
      }
      res.json({ message: 'Place removed' });
    } catch (error) {
      fail(res, error, 'remove the place');
    }
  },
};

// Admin: the route of a trip (/routes/trip/7) or a shop order (/routes/order/7)
function target(req: Request): { kind: RouteKind; id: number } | null {
  const kind = req.params.kind as RouteKind;
  const id = Number(req.params.id);
  return ROUTE_KINDS.includes(kind) && Number.isInteger(id) ? { kind, id } : null;
}

function routeAction(what: string, run: (kind: RouteKind, id: number, body: Record<string, unknown>) => Promise<unknown>) {
  return async (req: Request, res: Response): Promise<void> => {
    try {
      const found = target(req);
      const route = found ? await run(found.kind, found.id, req.body ?? {}) : null;
      if (!route) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.json(route);
    } catch (error) {
      fail(res, error, what);
    }
  };
}

export const AdminRouteController = {
  get: routeAction('fetch the route', (kind, id) => RouteService.get(kind, id)),
  save: routeAction('save the route', (kind, id, body) => RouteService.save(kind, id, body)),
  shortest: routeAction('find the shortest order', (kind, id) => RouteService.shortestOrder(kind, id)),
  check: routeAction('tick the item', (kind, id, body) => RouteService.check(kind, id, body)),
};
