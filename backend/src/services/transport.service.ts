import { AppDataSource } from '../config/database';
import { VehicleType } from '../entities/VehicleType';
import { Driver } from '../entities/Driver';

const vehicleTypeRepository = () => AppDataSource.getRepository(VehicleType);
const driverRepository = () => AppDataSource.getRepository(Driver);

// Thrown for bad input, so controllers can answer 400 with the message
export class TransportInputError extends Error {}

// The fare for a vehicle over a distance: the base fare covers the first baseKm, then every started km after that is
// charged at perKmRate (4.2 km past the base counts as 5). Whole rupees.
export function fareFor(vehicle: Pick<VehicleType, 'baseFare' | 'baseKm' | 'perKmRate'>, distanceKm: number): number {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) throw new TransportInputError('Distance must be 0 km or more');
  const extraKm = Math.max(0, Math.ceil(Math.round((distanceKm - vehicle.baseKm) * 100) / 100));
  return Math.round(vehicle.baseFare + extraKm * vehicle.perKmRate);
}

// Reads a money or distance field: a number of 0 or more, or undefined when not sent
function amount(data: Record<string, unknown>, field: string, label: string, max: number): number | undefined {
  if (data[field] === undefined) return undefined;
  const value = typeof data[field] === 'string' ? Number(data[field]) : data[field];
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max) {
    throw new TransportInputError(`${label} must be a number from 0 to ${max}`);
  }
  return Math.round(value * 100) / 100;
}

export function text(data: Record<string, unknown>, field: string, label: string, maxLength: number, required: boolean): string | null | undefined {
  if (data[field] === undefined) {
    if (required) throw new TransportInputError(`${label} is required`);
    return undefined;
  }
  const value = data[field] === null ? '' : String(data[field]).trim().replace(/\s+/g, ' ');
  if (!value) {
    if (required) throw new TransportInputError(`${label} is required`);
    return null;
  }
  if (value.length > maxLength) throw new TransportInputError(`${label} must be at most ${maxLength} characters`);
  return value;
}

function vehicleFields(data: Record<string, unknown>, creating: boolean): Partial<VehicleType> {
  const fields: Partial<VehicleType> = {};
  const name = text(data, 'name', 'Name', 100, creating);
  if (name !== undefined) {
    if (name === null) throw new TransportInputError('Name is required');
    fields.name = name;
  }
  const capacity = text(data, 'capacity', 'What it carries', 200, false);
  if (capacity !== undefined) fields.capacity = capacity;
  const maxWeightKg = amount(data, 'maxWeightKg', 'Maximum weight', 100000);
  if (maxWeightKg !== undefined) fields.maxWeightKg = Math.round(maxWeightKg);
  const baseFare = amount(data, 'baseFare', 'Base fare', 100000);
  if (baseFare !== undefined) fields.baseFare = baseFare;
  const baseKm = amount(data, 'baseKm', 'Km included in the base fare', 1000);
  if (baseKm !== undefined) fields.baseKm = baseKm;
  const perKmRate = amount(data, 'perKmRate', 'Rate per km', 10000);
  if (perKmRate !== undefined) fields.perKmRate = perKmRate;
  if (data.isActive !== undefined) fields.isActive = data.isActive === true;
  if (creating && (fields.baseFare === undefined || fields.perKmRate === undefined)) {
    throw new TransportInputError('Base fare and rate per km are required');
  }
  return fields;
}

// "Pickup 8 ft" -> "pickup-8-ft"
function slug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'vehicle';
}

// Indian mobile numbers: 10 digits starting 6 to 9; spaces, dashes and a leading +91 or 0 are dropped
export function mobileNumber(value: unknown): string {
  const digits = String(value ?? '').replace(/[\s-]/g, '').replace(/^(\+91|91(?=\d{10}$)|0(?=\d{10}$))/, '');
  if (!/^[6-9]\d{9}$/.test(digits)) throw new TransportInputError('Enter a 10-digit mobile number');
  return digits;
}

export const VehicleTypeService = {
  // What customers see: switched-off vehicles and admin-only details left out
  async findActiveForApp() {
    const vehicles = await vehicleTypeRepository().find({ where: { isActive: true }, order: { sortOrder: 'ASC', name: 'ASC' } });
    return vehicles.map(({ id, name, capacity, maxWeightKg, baseFare, baseKm, perKmRate }) => ({ id, name, capacity, maxWeightKg, baseFare, baseKm, perKmRate }));
  },

  async findAll(): Promise<VehicleType[]> {
    return vehicleTypeRepository().find({ order: { sortOrder: 'ASC', name: 'ASC' } });
  },

  async create(data: Record<string, unknown>): Promise<VehicleType> {
    const fields = vehicleFields(data, true);
    let id = slug(fields.name!);
    for (let n = 2; await vehicleTypeRepository().existsBy({ id }); n++) id = `${slug(fields.name!)}-${n}`;
    const last = await vehicleTypeRepository().findOne({ where: {}, order: { sortOrder: 'DESC' } });
    return vehicleTypeRepository().save(vehicleTypeRepository().create({ ...fields, id, sortOrder: (last?.sortOrder ?? 0) + 1 }));
  },

  async update(id: string, data: Record<string, unknown>): Promise<VehicleType | null> {
    const vehicle = await vehicleTypeRepository().findOneBy({ id });
    if (!vehicle) return null;
    Object.assign(vehicle, vehicleFields(data, false));
    return vehicleTypeRepository().save(vehicle);
  },
};

async function driverFields(data: Record<string, unknown>, creating: boolean): Promise<Partial<Driver>> {
  const fields: Partial<Driver> = {};
  const name = text(data, 'name', 'Name', 200, creating);
  if (name !== undefined) {
    if (name === null) throw new TransportInputError('Name is required');
    fields.name = name;
  }
  if (creating || data.mobile !== undefined) fields.mobile = mobileNumber(data.mobile);
  if (creating || data.vehicleTypeId !== undefined) {
    if (typeof data.vehicleTypeId !== 'string' || !(await vehicleTypeRepository().existsBy({ id: data.vehicleTypeId }))) {
      throw new TransportInputError('Choose a vehicle type');
    }
    fields.vehicleTypeId = data.vehicleTypeId;
  }
  const vehicleNumber = text(data, 'vehicleNumber', 'Vehicle number', 20, creating);
  if (vehicleNumber !== undefined) {
    if (vehicleNumber === null) throw new TransportInputError('Vehicle number is required');
    fields.vehicleNumber = vehicleNumber.toUpperCase();
  }
  const notes = text(data, 'notes', 'Notes', 1000, false);
  if (notes !== undefined) fields.notes = notes;
  if (data.isActive !== undefined) fields.isActive = data.isActive === true;
  return fields;
}

async function assertMobileFree(mobile: string | undefined, exceptId?: number): Promise<void> {
  if (!mobile) return;
  const other = await driverRepository().findOneBy({ mobile });
  if (other && other.id !== exceptId) throw new TransportInputError(`${other.name} already has this mobile number`);
}

export const DriverService = {
  // Active drivers first, then by name
  async findAll(): Promise<Driver[]> {
    return driverRepository().find({ relations: { vehicleType: true }, order: { isActive: 'DESC', name: 'ASC' } });
  },

  async create(data: Record<string, unknown>): Promise<Driver> {
    const fields = await driverFields(data, true);
    await assertMobileFree(fields.mobile);
    const saved = await driverRepository().save(driverRepository().create(fields));
    return driverRepository().findOneOrFail({ where: { id: saved.id }, relations: { vehicleType: true } });
  },

  async update(id: number, data: Record<string, unknown>): Promise<Driver | null> {
    const driver = await driverRepository().findOneBy({ id });
    if (!driver) return null;
    const fields = await driverFields(data, false);
    await assertMobileFree(fields.mobile, id);
    Object.assign(driver, fields);
    // Saved without the loaded relation, so a changed vehicleTypeId is what gets written
    await driverRepository().save(driver);
    return driverRepository().findOne({ where: { id }, relations: { vehicleType: true } });
  },

  // A driver who has trips or orders on record can't be removed (they'd vanish from those trips); switch them off instead
  async delete(id: number): Promise<boolean> {
    const [{ count }] = await AppDataSource.query('SELECT (SELECT count(*) FROM trips WHERE driver_id = $1) + (SELECT count(*) FROM orders WHERE driver_id = $1) AS count', [id]);
    if (Number(count) > 0) throw new TransportInputError('This driver has trips or orders on record. Switch them off instead of removing them.');
    const result = await driverRepository().delete(id);
    return (result.affected ?? 0) > 0;
  },
};
