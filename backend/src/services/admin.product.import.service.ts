import { AppDataSource } from '../config/database';
import { Category } from '../entities/Category';
import { Product } from '../entities/Product';
import { normaliseBrand, normaliseSpecifications, Specification } from './productSpecs';

// Bulk upload of products from a sheet. The dashboard reads the CSV file and sends one object per row; each row either
// adds a new product or, when its ID (or its name turned into an ID) already exists, updates that product. In an
// update, an empty cell keeps what the product already has.

export const MAX_IMPORT_ROWS = 2000;

export type ImportRow = {
  id?: string;
  name?: string;
  category?: string;
  price?: string | number;
  unit?: string;
  brand?: string;
  discount?: string | number;
  stock?: string | number;
  description?: string;
  imageUrl?: string;
  // "Size: 1 kg | 5 kg; Colour: Red | Blue"
  variants?: string;
  specifications?: Specification[];
};

export type ImportResult = {
  row: number;
  id: string;
  name: string;
  action: 'create' | 'update' | 'error';
  errors: string[];
};

const blank = (value: unknown) => value === undefined || value === null || String(value).trim() === '';
const text = (value: unknown) => (blank(value) ? undefined : String(value).trim());

export const productIdFrom = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50).replace(/-$/, '');

// "Size: 1 kg | 5 kg; Colour: Red" → {"Size":["1 kg","5 kg"],"Colour":["Red"]}
export function parseVariants(input: string): string {
  const groups: Record<string, string[]> = {};
  for (const part of input.split(';')) {
    if (!part.trim()) continue;
    const colon = part.indexOf(':');
    if (colon < 1) throw new Error(`Variants "${part.trim()}" should look like "Size: 1 kg | 5 kg"`);
    const name = part.slice(0, colon).trim();
    const options = part.slice(colon + 1).split('|').map((option) => option.trim()).filter(Boolean);
    if (!options.length) throw new Error(`Variant "${name}" has no options`);
    groups[name] = options;
  }
  return JSON.stringify(groups);
}

function readNumber(value: unknown, label: string, errors: string[], options: { min: number; max?: number; whole?: boolean }) {
  if (blank(value)) return undefined;
  // Allow "₹1,250" and "1,250.50" as typed in a sheet
  const number = Number(String(value).replace(/[₹,\s]/g, '').replace(/^rs\.?/i, ''));
  if (!Number.isFinite(number)) {
    errors.push(`${label} "${value}" is not a number`);
    return undefined;
  }
  if (options.whole && !Number.isInteger(number)) errors.push(`${label} must be a whole number`);
  else if (number < options.min || (options.max !== undefined && number > options.max)) {
    errors.push(options.max !== undefined ? `${label} must be between ${options.min} and ${options.max}` : `${label} cannot be below ${options.min}`);
  } else return number;
  return undefined;
}

export const AdminProductImportService = {
  async run(rows: ImportRow[], dryRun: boolean) {
    if (!Array.isArray(rows) || rows.length === 0) throw new Error('The sheet has no product rows');
    if (rows.length > MAX_IMPORT_ROWS) throw new Error(`At most ${MAX_IMPORT_ROWS} products per upload; split the sheet into parts`);

    // Products go into a subcategory (the ones shown under the four headings), found by its ID or its name
    const categories = await AppDataSource.getRepository(Category).find();
    const subcategories = categories.filter((category) => category.parentId);
    const findCategory = (value: string) => {
      const wanted = value.trim().toLowerCase();
      return subcategories.find((category) => category.id.toLowerCase() === wanted || category.name.toLowerCase() === wanted);
    };

    const productRepo = AppDataSource.getRepository(Product);
    const existingIds = new Set((await productRepo.find({ select: { id: true } })).map((product) => product.id));
    const seenInSheet = new Map<string, number>();

    const results: ImportResult[] = [];
    const toSave: { isNew: boolean; data: Partial<Product> & { id: string } }[] = [];

    rows.forEach((row, index) => {
      // Row 1 of the sheet is the heading, so the first product is on row 2
      const rowNumber = index + 2;
      const errors: string[] = [];
      const name = text(row.name);
      const id = text(row.id)?.toLowerCase() ?? (name ? productIdFrom(name) : '');
      const isNew = !existingIds.has(id);

      if (!id) errors.push('Name is missing');
      else if (!/^[a-z0-9][a-z0-9-]{0,49}$/.test(id)) errors.push(`ID "${id}" may only have small letters, numbers and dashes (at most 50)`);
      if (id && seenInSheet.has(id)) errors.push(`Same product as row ${seenInSheet.get(id)} (ID "${id}")`);
      if (id) seenInSheet.set(id, rowNumber);

      const data: Partial<Product> & { id: string } = { id };
      if (name) {
        if (name.length > 200) errors.push('Name is longer than 200 letters');
        data.name = name;
      }

      const categoryText = text(row.category);
      if (categoryText) {
        const category = findCategory(categoryText);
        if (category) {
          data.categoryId = category.id;
          // Shown on the card until the product has a photo, as for products added one by one
          if (isNew) data.emoji = category.icon ?? undefined;
        }
        else errors.push(`No subcategory called "${categoryText}"`);
      }

      const price = readNumber(row.price, 'Price', errors, { min: 0 });
      if (price !== undefined) data.price = price;
      const discount = readNumber(row.discount, 'Discount', errors, { min: 0, max: 90, whole: true });
      if (discount !== undefined) data.discount = discount;
      const stock = readNumber(row.stock, 'Stock', errors, { min: 0, whole: true });
      if (stock !== undefined) data.stock = stock;

      const unit = text(row.unit);
      if (unit) {
        if (unit.length > 100) errors.push('Unit is longer than 100 letters');
        data.unit = unit;
      }
      const description = text(row.description);
      if (description) data.description = description;

      const imageUrl = text(row.imageUrl);
      if (imageUrl) {
        if (!/^https:\/\/\S+$/i.test(imageUrl)) errors.push('Photo link must start with https://');
        else if (imageUrl.length > 500) errors.push('Photo link is longer than 500 letters');
        else data.imageUrl = imageUrl;
      }

      try {
        const brand = normaliseBrand(row.brand);
        if (brand) data.brand = brand;
        const specifications = normaliseSpecifications(row.specifications ?? null);
        if (specifications) data.specifications = specifications;
        const variants = text(row.variants);
        if (variants) data.variants = parseVariants(variants);
      } catch (error) {
        errors.push((error as Error).message);
      }

      // A new product needs the basics; an update can change just one column
      if (isNew) {
        if (!name && id) errors.push('Name is missing');
        if (!data.categoryId && !categoryText) errors.push('Category is missing');
        if (data.price === undefined && blank(row.price)) errors.push('Price is missing');
      }

      results.push({ row: rowNumber, id, name: name ?? id, action: errors.length ? 'error' : isNew ? 'create' : 'update', errors });
      if (!errors.length) toSave.push({ isNew, data });
    });

    if (!dryRun && toSave.length) {
      // All good rows go in together, or none do if the database refuses one
      await AppDataSource.transaction(async (manager) => {
        const repo = manager.getRepository(Product);
        for (const { isNew, data } of toSave) {
          if (isNew) await repo.insert(repo.create({ stock: 0, discount: 0, rating: 0, color: '#FFFFFF', ...data }));
          else {
            const { id, ...changes } = data;
            if (Object.keys(changes).length) await repo.update(id, changes);
          }
        }
      });
    }

    return {
      dryRun,
      created: results.filter((result) => result.action === 'create').length,
      updated: results.filter((result) => result.action === 'update').length,
      failed: results.filter((result) => result.action === 'error').length,
      results,
    };
  },
};
