export type Role = 'landlord' | 'tenant' | 'owner' | 'staff';

export interface User { id: string; role: Role; fullName: string; email: string; phone: string; city?: string; profileImage?: string }

export const ROLE_META: Record<Role, { label: string; icon: string; blurb: string; accent: string }> = {
  landlord: { label: 'Landlord', icon: '🏠', blurb: 'Properties, tenants, rent & bills', accent: 'bg-brand' },
  tenant: { label: 'Tenant', icon: '🧑‍🎓', blurb: 'Your stay, rent & trust score', accent: 'bg-tenant' },
  owner: { label: 'Admin', icon: '🛡️', blurb: 'Platform control & revenue', accent: 'bg-owner' },
  staff: { label: 'Staff', icon: '🧑‍💼', blurb: 'Review requests & platform records', accent: 'bg-owner' },
};

export const PROPERTY_TYPES = ['PG', 'Hostel', 'Rooms', 'Apartment', 'Co-living', 'Studio', 'RK', 'Co-work'];
