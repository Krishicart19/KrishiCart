type Tint = { backgroundColor: string; borderColor: string };

// Soft tile colour of each main category; its subcategories share it
const MAIN_CATEGORY_TINTS: Record<string, Tint> = {
  'main-agriculture': { backgroundColor: '#E6F5E1', borderColor: '#C9E6C0' },
  'main-building': { backgroundColor: '#FFE9DC', borderColor: '#F8D0B8' },
  'main-electrical': { backgroundColor: '#FFF6D1', borderColor: '#F3E3A0' },
  'main-hardware': { backgroundColor: '#E9EDF2', borderColor: '#D0D8E1' },
  'main-interiors': { backgroundColor: '#F5EBDF', borderColor: '#E6D3BC' },
  'main-paint': { backgroundColor: '#F3E8FA', borderColor: '#DFCBEE' },
  'main-plumbing': { backgroundColor: '#E0F2FC', borderColor: '#BFE1F4' },
};
const TINTS = Object.values(MAIN_CATEGORY_TINTS);

// Main categories added later in the dashboard get one of the same colours, always the same one for the same id
export function categoryTint(mainCategoryId: string): Tint {
  const known = MAIN_CATEGORY_TINTS[mainCategoryId];
  if (known) return known;
  const sum = [...mainCategoryId].reduce((total, letter) => total + letter.charCodeAt(0), 0);
  return TINTS[sum % TINTS.length];
}
