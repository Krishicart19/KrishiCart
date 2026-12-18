// Product specifications are stored as a JSON list of { label, value } pairs. These helpers accept what the
// dashboard or a sheet sends (a list, a JSON string, or nothing) and give back the stored form or an error message.

export type Specification = { label: string; value: string };

export const MAX_SPECIFICATIONS = 40;
const MAX_LABEL = 60;
const MAX_VALUE = 300;

// Returns the JSON to store (null when there are none), or throws with a message an admin can act on
export function normaliseSpecifications(input: unknown): string | null {
  if (input === undefined || input === null || input === '') return null;

  let list: unknown = input;
  if (typeof input === 'string') {
    try {
      list = JSON.parse(input);
    } catch {
      throw new Error('Specifications must be a list of label and value pairs');
    }
  }
  if (!Array.isArray(list)) throw new Error('Specifications must be a list of label and value pairs');

  const cleaned: Specification[] = [];
  for (const item of list) {
    const label = String((item as Specification)?.label ?? '').trim();
    const value = String((item as Specification)?.value ?? '').trim();
    // A row with only one half filled in is a mistake worth pointing out; a fully empty row is just skipped
    if (!label && !value) continue;
    if (!label) throw new Error(`Specification "${value}" has no name`);
    if (!value) throw new Error(`Specification "${label}" has no value`);
    if (label.length > MAX_LABEL) throw new Error(`Specification name "${label.slice(0, 20)}…" is longer than ${MAX_LABEL} letters`);
    if (value.length > MAX_VALUE) throw new Error(`Specification "${label}" is longer than ${MAX_VALUE} letters`);
    cleaned.push({ label, value });
  }
  if (cleaned.length > MAX_SPECIFICATIONS) throw new Error(`At most ${MAX_SPECIFICATIONS} specifications per product`);
  return cleaned.length ? JSON.stringify(cleaned) : null;
}

export function normaliseBrand(input: unknown): string | null {
  if (input === undefined || input === null) return null;
  const brand = String(input).trim();
  if (brand.length > 100) throw new Error('Brand is longer than 100 letters');
  return brand || null;
}
