export type Category = {
  id: string;
  name: string;
  icon: string;
  imageUrl?: string | null;
  parentId?: string | null;
};

export type ProductImage = {
  id: number;
  productId: string;
  imageUrl: string;
  isPrimary: boolean;
  sortOrder: number;
};

export type Product = {
  id: string;
  categoryId: string;
  name: string;
  unit: string;
  price: number;
  rating: number;
  emoji: string;
  color: string;
  description: string;
  discount?: number;
  imageUrl?: string;
  images?: ProductImage[];
  variants?: string;
  // Units in stock as entered in the dashboard; 0 also means "not tracked", which is how every product starts
  stock?: number;
  // Number of customer reviews; when above 0, `rating` is their average
  reviewCount?: number;
  brand?: string;
  specifications?: ProductSpecification[];
};

// One row of the product page's Specifications table, e.g. Grade: OPC 53
export type ProductSpecification = {
  label: string;
  value: string;
};

export type CartItem = Product & {
  quantity: number;
};

