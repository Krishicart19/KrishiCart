// Which details to collect for each kind of product. These are only the names of the rows (the shop fills in its own
// values from the pack, the brand's catalogue or its supplier), used as suggestions in the product form and as extra
// columns in the bulk upload sheet. Keyed by subcategory ID; a subcategory missing here gets DEFAULT_SPECS.

export const DEFAULT_SPECS = ['Type', 'Size', 'Material', 'Warranty'];

export const SPEC_TEMPLATES: Record<string, string[]> = {
  // Civil & Interiors
  cement: ['Type', 'Grade', 'Bag weight', 'IS standard', 'Setting time'],
  waterproofing: ['Type', 'Use for', 'Coverage', 'Pack size', 'Drying time'],
  tiling: ['Type', 'Tile size', 'Coverage', 'Colour', 'Pack size'],
  painting: ['Type', 'Finish', 'Surface', 'Coverage', 'Pack size', 'Colour'],
  plywood: ['Grade', 'Thickness', 'Sheet size', 'Core', 'Warranty'],
  adhesive: ['Type', 'Use for', 'Pack size', 'Drying time'],
  tools: ['Type', 'Power', 'Voltage', 'Speed (rpm)', 'Warranty'],
  'safety-workwear': ['Type', 'Size', 'Material', 'Standard'],

  // Electrical, Lighting & Appliances
  wires: ['Type', 'Size (sq mm)', 'Length', 'Conductor', 'Insulation', 'Current rating'],
  'switches-sockets': ['Type', 'Current rating', 'Module size', 'Colour', 'Series'],
  conduits: ['Type', 'Diameter', 'Length', 'Material', 'Grade'],
  lighting: ['Type', 'Wattage', 'Colour temperature', 'Lumens', 'Fitting', 'Warranty'],
  'cctv-networking': ['Type', 'Resolution', 'Channels', 'Night vision', 'Storage', 'Warranty'],
  'home-appliances': ['Type', 'Capacity', 'Power', 'Star rating', 'Warranty'],

  // Hardware & Fittings
  'door-locks': ['Type', 'Material', 'Finish', 'Keys included', 'Size'],
  'wardrobe-fittings': ['Type', 'Length', 'Material', 'Load capacity', 'Finish'],
  'kitchen-systems': ['Type', 'Cabinet width', 'Material', 'Finish', 'Load capacity'],
  hinges: ['Type', 'Size', 'Material', 'Finish', 'Pieces in pack'],

  // Plumbing & Sanitary
  cpvc: ['Type', 'Diameter', 'Length', 'Pressure class (SDR)', 'IS standard'],
  apvc: ['Type', 'Diameter', 'Length', 'Pressure class', 'Colour'],
  pvc: ['Type', 'Diameter', 'Length', 'Pressure class', 'IS standard'],
  'overhead-tanks': ['Capacity (litres)', 'Layers', 'Material', 'Colour', 'Warranty'],
  sanitary: ['Type', 'Material', 'Finish', 'Mounting', 'Warranty'],
  'kitchen-sinks': ['Type', 'Size', 'Bowls', 'Material', 'Finish', 'Warranty'],
};

export const specsFor = (categoryId: string) => SPEC_TEMPLATES[categoryId] ?? DEFAULT_SPECS;
