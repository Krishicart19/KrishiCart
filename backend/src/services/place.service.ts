import { AppDataSource } from '../config/database';
import { Place } from '../entities/Place';
import { TransportInputError, text } from './transport.service';
import { pointFrom } from './geo.service';

const placeRepository = () => AppDataSource.getRepository(Place);

function placeFields(data: Record<string, unknown>, creating: boolean): Partial<Place> {
  const fields: Partial<Place> = {};
  const name = text(data, 'name', 'Name', 100, creating);
  if (name !== undefined) {
    if (name === null) throw new TransportInputError('Name is required');
    fields.name = name;
  }
  const address = text(data, 'address', 'Address', 500, false);
  if (address !== undefined) fields.address = address;
  const point = pointFrom(data.lat, data.lng, fields.name ?? 'Place');
  if (point) Object.assign(fields, point);
  else if (creating) throw new TransportInputError('Set the place on the map');
  if (data.isShop !== undefined) fields.isShop = data.isShop === true;
  return fields;
}

// The shop and the other places goods are picked up from
export const PlaceService = {
  // The shop first, then by name
  async findAll(): Promise<Place[]> {
    return placeRepository().find({ order: { isShop: 'DESC', name: 'ASC' } });
  },

  // Where shop orders start; null until admin has set it
  async shop(): Promise<Place | null> {
    return placeRepository().findOneBy({ isShop: true });
  },

  async create(data: Record<string, unknown>): Promise<Place> {
    const fields = placeFields(data, true);
    return AppDataSource.transaction(async (manager) => {
      // Only one shop: making this one the shop makes the old one an ordinary place
      if (fields.isShop) await manager.update(Place, { isShop: true }, { isShop: false });
      return manager.save(manager.create(Place, fields));
    });
  },

  async update(id: number, data: Record<string, unknown>): Promise<Place | null> {
    const fields = placeFields(data, false);
    return AppDataSource.transaction(async (manager) => {
      const place = await manager.findOneBy(Place, { id });
      if (!place) return null;
      if (fields.isShop && !place.isShop) await manager.update(Place, { isShop: true }, { isShop: false });
      Object.assign(place, fields);
      return manager.save(place);
    });
  },

  // Routes keep their own copy of a stop, so removing a place doesn't change routes already planned
  async delete(id: number): Promise<boolean> {
    const result = await placeRepository().delete(id);
    return (result.affected ?? 0) > 0;
  },
};
