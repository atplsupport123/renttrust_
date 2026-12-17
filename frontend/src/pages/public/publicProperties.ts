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
  sample?: boolean;
};

export const SAMPLE_PROPERTIES: PublicProperty[] = [
  { id: 'sample-chandigarh', name: 'The Garden House', type: 'PG', city: 'Chandigarh', description: 'Bright, comfortable rooms in a well-connected neighbourhood.', image: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=85', base_rent: 12500, available_units: 3, amenities: ['Wi-Fi', 'Housekeeping', '24/7 security'], facilities: ['Furnished rooms', 'Common lounge'], sample: true },
  { id: 'sample-mohali', name: 'Olive Grove Living', type: 'Co-living', city: 'Mohali', description: 'Thoughtfully furnished spaces with room to settle in.', image: 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1200&q=85', base_rent: 14500, available_units: 2, amenities: ['Wi-Fi', 'Furnished rooms', 'Power backup'], facilities: ['Shared kitchen', 'Lounge'], sample: true },
  { id: 'sample-delhi', name: 'Maple Residency', type: 'Rooms', city: 'Delhi NCR', description: 'A welcoming home base close to everyday essentials.', image: 'https://images.unsplash.com/photo-1600566753086-00f18fb6b3ea?auto=format&fit=crop&w=1200&q=85', base_rent: 18000, available_units: 4, amenities: ['Wi-Fi', 'Lift', 'Security'], facilities: ['Furnished rooms', 'Parking'], sample: true },
  { id: 'sample-bengaluru', name: 'Indiranagar Nest', type: 'Apartment', city: 'Bengaluru', description: 'Modern, light-filled living in a lively part of the city.', image: 'https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=1200&q=85', base_rent: 22000, available_units: 1, amenities: ['Wi-Fi', 'Balcony', 'Security'], facilities: ['Furnished kitchen', 'Dedicated parking'], sample: true },
  { id: 'sample-mumbai', name: 'Harbour View Homes', type: 'Apartment', city: 'Mumbai', description: 'A calm, sunlit apartment with the city close by.', image: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=85&sat=-15', base_rent: 28500, available_units: 2, amenities: ['Wi-Fi', 'Lift', 'Power backup'], facilities: ['Balcony', 'Security'], sample: true },
  { id: 'sample-pune', name: 'Lakeside Commons', type: 'Co-living', city: 'Pune', description: 'Easy, comfortable shared living in a leafy setting.', image: 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1200&q=85&sat=-10', base_rent: 15500, available_units: 3, amenities: ['Wi-Fi', 'Housekeeping', 'Laundry'], facilities: ['Shared kitchen', 'Garden'], sample: true },
  { id: 'sample-hyderabad', name: 'Olive Court', type: 'PG', city: 'Hyderabad', description: 'A welcoming stay with bright rooms and thoughtful details.', image: 'https://images.unsplash.com/photo-1600566753086-00f18fb6b3ea?auto=format&fit=crop&w=1200&q=85&sat=-10', base_rent: 13500, available_units: 2, amenities: ['Wi-Fi', 'Meals available', 'Security'], facilities: ['Furnished rooms', 'Common area'], sample: true },
  { id: 'sample-jaipur', name: 'Pink City Retreat', type: 'Rooms', city: 'Jaipur', description: 'Relaxed, well-kept rooms in a friendly neighbourhood.', image: 'https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=1200&q=85&sat=-15', base_rent: 11000, available_units: 2, amenities: ['Wi-Fi', 'Housekeeping', 'Security'], facilities: ['Furnished rooms', 'Shared terrace'], sample: true },
];
