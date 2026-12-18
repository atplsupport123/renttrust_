export type PublicProperty = {
  id: string;
  name: string;
  type: string;
  city: string;
  description?: string;
  image?: string;
  images?: string[];
  base_rent?: number;
  rating?: number;
  available_units: number;
  amenities?: string[];
  facilities?: string[];
};
