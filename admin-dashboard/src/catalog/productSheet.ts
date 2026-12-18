// Reading and writing the product sheet used for bulk upload. The sheet is a CSV file, which Excel and Google Sheets
// open and save (in Excel: File → Save As → "CSV UTF-8"). Each row is one product; a column called "Spec: <name>"
// becomes a row of that product's Specifications table.

import type { Category, Product } from '../api/adminApi';
import { specsFor } from './specTemplates';

export type SheetRow = {
  id?: string;
  name?: string;
  category?: string;
  price?: string;
  unit?: string;
  brand?: string;
  discount?: string;
  stock?: string;
  description?: string;
  imageUrl?: string;
  variants?: string;
  specifications?: { label: string; value: string }[];
};

type Field = Exclude<keyof SheetRow, 'specifications'>;

// The headings written in the template, in order, with the other spellings accepted when reading a sheet
const COLUMNS: { field: Field; heading: string; also: string[] }[] = [
  { field: 'id', heading: 'Product ID', also: ['id'] },
  { field: 'name', heading: 'Name', also: ['product name', 'product'] },
  { field: 'category', heading: 'Category', also: ['subcategory', 'category id'] },
  { field: 'brand', heading: 'Brand', also: [] },
  { field: 'price', heading: 'Price', also: ['price (rs)', 'mrp', 'price rs', 'rate'] },
  { field: 'unit', heading: 'Unit', also: ['pack', 'pack size'] },
  { field: 'discount', heading: 'Discount %', also: ['discount', 'discount (%)'] },
  { field: 'stock', heading: 'Stock', also: ['quantity', 'qty'] },
  { field: 'imageUrl', heading: 'Photo link', also: ['image', 'image url', 'image_url', 'photo', 'photo url'] },
  { field: 'variants', heading: 'Variants', also: ['options'] },
  { field: 'description', heading: 'Description', also: ['details', 'about'] },
];

const SPEC_PREFIX = /^spec\s*[:\-–]\s*/i;

const simplify = (heading: string) => heading.trim().toLowerCase().replace(/\s+/g, ' ');

// Reads CSV text: commas (or semicolons or tabs, whichever the heading row uses), "quoted" cells that may hold commas,
// line breaks and "" for a quote mark. Fully empty lines are dropped
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '');
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const count = (mark: string) => firstLine.split(mark).length - 1;
  const delimiter = [',', ';', '\t'].reduce((best, mark) => (count(mark) > count(best) ? mark : best), ',');

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell === '') quoted = true;
    else if (char === delimiter) { row.push(cell); cell = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += char;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((cells) => cells.some((value) => value.trim() !== ''));
}

// Turns the parsed sheet into product rows. Columns it does not know are listed so the page can mention them
export function readSheet(text: string): { rows: SheetRow[]; ignoredColumns: string[]; error?: string } {
  const [headings, ...lines] = parseCsv(text);
  if (!headings) return { rows: [], ignoredColumns: [], error: 'The file is empty' };

  const ignoredColumns: string[] = [];
  const readers = headings.map((heading) => {
    const name = simplify(heading);
    if (SPEC_PREFIX.test(heading.trim())) return { spec: heading.trim().replace(SPEC_PREFIX, '').trim() };
    const column = COLUMNS.find((col) => simplify(col.heading) === name || col.also.includes(name) || col.field.toLowerCase() === name);
    if (column) return { field: column.field };
    if (name) ignoredColumns.push(heading.trim());
    return {};
  });

  if (!readers.some((reader) => 'field' in reader && reader.field === 'name') && !readers.some((reader) => 'field' in reader && reader.field === 'id')) {
    return { rows: [], ignoredColumns, error: 'The first row must be the headings, with at least a "Name" or "Product ID" column. Start from the template.' };
  }

  const rows = lines.map((cells) => {
    const row: SheetRow = {};
    const specifications: { label: string; value: string }[] = [];
    readers.forEach((reader, index) => {
      const value = (cells[index] ?? '').trim();
      if ('field' in reader && reader.field) row[reader.field] = value;
      else if ('spec' in reader && reader.spec && value) specifications.push({ label: reader.spec, value });
    });
    if (specifications.length) row.specifications = specifications;
    return row;
  });
  return { rows, ignoredColumns };
}

const csvCell = (value: unknown) => {
  const text = value === undefined || value === null ? '' : String(value);
  return /[",\r\n]/.test(text) || /^\s|\s$/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export const toCsv = (rows: unknown[][]) => rows.map((row) => row.map(csvCell).join(',')).join('\r\n');

// {"Size":["1 kg","5 kg"]} → "Size: 1 kg | 5 kg", the way the sheet writes variants
export function variantsToText(json?: string | null): string {
  if (!json) return '';
  try {
    return Object.entries(JSON.parse(json) as Record<string, string[]>)
      .map(([name, options]) => `${name}: ${options.join(' | ')}`)
      .join('; ');
  } catch {
    return '';
  }
}

export function parseSpecs(json?: string | null): { label: string; value: string }[] {
  if (!json) return [];
  try {
    const list = JSON.parse(json);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

// An empty sheet with the usual columns plus the suggested specification columns for the chosen subcategories
export function templateCsv(categoryIds: string[]): string {
  const specColumns = [...new Set(categoryIds.flatMap((id) => specsFor(id)))];
  return toCsv([[...COLUMNS.map((col) => col.heading), ...specColumns.map((label) => `Spec: ${label}`)]]);
}

// Every product in the sheet's layout, so prices or stock can be changed in Excel and uploaded again
export function productsCsv(products: Product[], categories: Category[]): string {
  const categoryName = (id: string) => categories.find((category) => category.id === id)?.name ?? id;
  const specLabels: string[] = [];
  for (const product of products) {
    for (const spec of parseSpecs(product.specifications)) {
      if (!specLabels.includes(spec.label)) specLabels.push(spec.label);
    }
  }
  const lines = products.map((product) => {
    const specs = parseSpecs(product.specifications);
    const values: Record<Field, unknown> = {
      id: product.id,
      name: product.name,
      category: categoryName(product.categoryId),
      brand: product.brand,
      price: Number(product.price),
      unit: product.unit,
      discount: product.discount ?? 0,
      stock: product.stock ?? 0,
      imageUrl: product.imageUrl,
      variants: variantsToText(product.variants),
      description: product.description,
    };
    return [
      ...COLUMNS.map((col) => values[col.field]),
      ...specLabels.map((label) => specs.find((spec) => spec.label === label)?.value ?? ''),
    ];
  });
  return toCsv([[...COLUMNS.map((col) => col.heading), ...specLabels.map((label) => `Spec: ${label}`)], ...lines]);
}

// Saves text as a file in the browser's downloads. The BOM makes Excel read ₹ and other non-English letters correctly
export function downloadCsv(fileName: string, csv: string) {
  const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
