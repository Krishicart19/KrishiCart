// Headed sections at the top of the Home page. Front page only: each tile opens an existing subcategory, shown here
// under its own front-page name; the Categories page and the dashboard keep the names and groups from the database.
// Only these sections show on Home; the main categories from the database are listed on the Categories page.

export type HomeSection = {
  title: string;
  // categoryId: the subcategory the tile opens; name: what the tile says on Home
  tiles: { categoryId: string; name: string }[];
};

export const HOME_SECTIONS: HomeSection[] = [
  {
    title: 'Civil & Interiors',
    tiles: [
      { categoryId: 'cement', name: 'Cement & Work Tools' },
      { categoryId: 'waterproofing', name: 'Waterproofing & Repairing' },
      { categoryId: 'tiling', name: 'Tile & Stone Installation' },
      { categoryId: 'painting', name: 'Paint & Tools' },
      { categoryId: 'plywood', name: 'Plywood & Boards' },
      { categoryId: 'adhesive', name: 'Adhesives & Sealants' },
      { categoryId: 'tools', name: 'Power & Hand Tools' },
      // Added by migration 1726600000029 and starts without products
      { categoryId: 'safety-workwear', name: 'Safety & Workwear' },
    ],
  },
  {
    title: 'Electrical, Lighting & Appliances',
    tiles: [
      { categoryId: 'wires', name: 'Wires, MCB & Electrical Supplies' },
      // These two were added by migration 1726600000029 and start without products
      { categoryId: 'switches-sockets', name: 'Switches & Sockets' },
      { categoryId: 'conduits', name: 'Electrical Conduits & Accessories' },
      { categoryId: 'lighting', name: 'Lighting' },
      // These two were added by migration 1726600000020 and start without products
      { categoryId: 'cctv-networking', name: 'CCTV & Networking' },
      { categoryId: 'home-appliances', name: 'Home Appliances' },
    ],
  },
  {
    title: 'Hardware & Fittings',
    tiles: [
      { categoryId: 'door-locks', name: 'Door Hardware & Locks' },
      { categoryId: 'wardrobe-fittings', name: 'Furniture, Wardrobe & Bed Hardware' },
      { categoryId: 'kitchen-systems', name: 'Modular Kitchen System & Fittings' },
      // Hinges, Channels & Handles in the database
      { categoryId: 'hinges', name: 'General Hardware & Storage' },
    ],
  },
  {
    title: 'Plumbing & Sanitary',
    tiles: [
      { categoryId: 'cpvc', name: 'CPVC Pipes & Fittings' },
      { categoryId: 'apvc', name: 'APVC Pipes & Fittings' },
      { categoryId: 'pvc', name: 'PVC Pipes & Fittings' },
      { categoryId: 'overhead-tanks', name: 'Water Tanks' },
      { categoryId: 'sanitary', name: 'Sanitary & Bath Fittings' },
      // Added by migration 1726600000021 and starts without products
      { categoryId: 'kitchen-sinks', name: 'Kitchen Sinks & Faucets' },
    ],
  },
];
