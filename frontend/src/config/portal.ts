import { Role } from '../types';

export type ColType = 'text' | 'money' | 'percent' | 'date' | 'badge' | 'stars' | 'ago' | 'number';
export interface Column { key: string; label: string; type?: ColType }
export interface RowAction {
  label: string;
  method: 'POST' | 'PATCH';
  url: (row: any) => string;
  body?: unknown;
  when?: (row: any) => boolean;
}
export interface ResourceDef {
  path: string;
  title: string;
  subtitle: string;
  endpoint: string;
  columns: Column[];
  action?: RowAction;
  steps?: { title: string; text: string }[];
}
export interface NavItem { to: string; label: string; icon: string }
export interface NavGroup { title: string; items: NavItem[] }

const nav = (to: string, label: string, icon: string): NavItem => ({ to, label, icon });

export const NAV: Record<Role, NavGroup[]> = {
  landlord: [
    { title: 'Overview', items: [nav('', 'Dashboard', '▦'), nav('portfolio', 'Portfolio', '◈'), nav('property-profile', 'Property profile', '⌂')] },
    { title: 'Occupancy & stay', items: [nav('bookings', 'Booking', '📅'), nav('check-ins', 'Check-in', '🔑'), nav('available', 'Available', '🛏')] },
    { title: 'Tenants & services', items: [nav('tenants', 'Tenants', '👥'), nav('issues', 'Issues', '🛠'), nav('notices', 'Notices', '📢'), nav('checkouts', 'Checkout dates', '🚪')] },
    { title: 'Payments', items: [nav('payments', 'Payments', '₹'), nav('payment-approvals', 'Payment approvals', '✔')] },
    { title: 'Expenses & bills', items: [nav('expenses', 'Expenses', '📉'), nav('bills', 'Bills', '🧾'), nav('electricity', 'Electricity bill', '⚡')] },
    { title: 'Grow', items: [nav('trust-check', 'Trust score check', '🛡'), nav('packages', 'Packages & services', '💎'), nav('reviews', 'Reviews', '⭐')] },
    { title: 'Account', items: [nav('messages', 'Messages', '💬'), nav('profile', 'My profile', '👤')] },
  ],
  tenant: [
    { title: 'My stay', items: [nav('', 'Dashboard', '▦'), nav('rooms', 'My rooms', '🛏'), nav('saved', 'Saved properties', '♥')] },
    { title: 'Money & trust', items: [nav('payments', 'Payment history', '₹'), nav('trust-score', 'My trust score', '🛡')] },
    { title: 'Account', items: [nav('messages', 'Messages', '💬'), nav('profile', 'My profile', '👤')] },
  ],
  owner: [
    { title: 'Platform', items: [nav('', 'Dashboard', '▦'), nav('users', 'User', '👥'), nav('landlords', 'Landlord', '🏠'), nav('pending-changes', 'Pending changes', '⏳'), nav('portfolio', 'Portfolio', '◈')] },
    { title: 'Finance', items: [nav('revenue', 'Revenue', '📈'), nav('payments', 'Payment', '₹'), nav('refunds', 'Refund', '↩'), nav('coupons', 'Coupons', '🏷'), nav('invoices', 'Invoice', '🧾')] },
    { title: 'Content & support', items: [nav('blogs', 'Blogs', '✎'), nav('chats', 'Chats', '💬')] },
  ],
};

const portfolioCols: Column[] = [
  { key: 'property', label: 'Property' }, { key: 'type', label: 'Type' }, { key: 'units', label: 'Units' },
  { key: 'occupancy', label: 'Occupancy', type: 'percent' }, { key: 'revenue', label: 'Revenue', type: 'money' },
];

export const RESOURCES: Record<Role, ResourceDef[]> = {
  landlord: [
    { path: 'portfolio', title: 'Portfolio', subtitle: 'Total assets, units and occupancy', endpoint: '/landlord/portfolio', columns: portfolioCols },
    { path: 'property-profile', title: 'Property profile', subtitle: 'Rooms, apartment, PG & hostel listing details', endpoint: '/landlord/property-profile',
      columns: [{ key: 'listing', label: 'Listing' }, { key: 'city', label: 'City' }, { key: 'type', label: 'Type' }, { key: 'live', label: 'Live', type: 'badge' }, { key: 'rating', label: 'Rating', type: 'stars' }] },
    { path: 'bookings', title: 'Booking', subtitle: 'Track every booking from entry to final approval', endpoint: '/landlord/bookings',
      steps: [
        { title: 'Property & customer entry', text: 'Add property and register customer' },
        { title: 'Landlord approval', text: 'Submit request for approval' },
        { title: 'Booking dates', text: 'Rental duration & move-in' },
        { title: 'Payment & final approval', text: 'Advance/full payment + screenshot' },
      ],
      columns: [{ key: 'guest', label: 'Guest' }, { key: 'property', label: 'Property' }, { key: 'move_in', label: 'Move-in', type: 'date' }, { key: 'amount', label: 'Amount', type: 'money' }, { key: 'status', label: 'Status', type: 'badge' }],
      action: { label: 'Approve', method: 'PATCH', url: (r) => `/landlord/bookings/${r.id}/approve`, when: (r) => r.status === 'pending' } },
    { path: 'check-ins', title: 'Check-in', subtitle: 'Manage and track check-in', endpoint: '/landlord/check-ins',
      columns: [{ key: 'tenant', label: 'Tenant' }, { key: 'room', label: 'Room' }, { key: 'check_in', label: 'Check-in', type: 'date' }, { key: 'kyc', label: 'KYC', type: 'badge' }, { key: 'agreement', label: 'Agreement', type: 'badge' }] },
    { path: 'available', title: 'Available', subtitle: 'Units open for new tenants', endpoint: '/landlord/available',
      columns: [{ key: 'property', label: 'Property' }, { key: 'type', label: 'Type' }, { key: 'unit', label: 'Unit' }, { key: 'rent', label: 'Rent', type: 'money' }, { key: 'status', label: 'Status', type: 'badge' }] },
    { path: 'tenants', title: 'Tenants', subtitle: 'Manage and track tenants', endpoint: '/landlord/tenants',
      columns: [{ key: 'name', label: 'Name' }, { key: 'property', label: 'Property' }, { key: 'rent', label: 'Rent', type: 'money' }, { key: 'trust', label: 'Trust' }, { key: 'status', label: 'Status', type: 'badge' }] },
    { path: 'issues', title: 'Issues', subtitle: 'Manage and track issues', endpoint: '/landlord/issues',
      columns: [{ key: 'issue', label: 'Issue' }, { key: 'tenant', label: 'Tenant' }, { key: 'priority', label: 'Priority', type: 'badge' }, { key: 'raised', label: 'Raised', type: 'ago' }, { key: 'status', label: 'Status', type: 'badge' }],
      action: { label: 'Resolve', method: 'PATCH', url: (r) => `/landlord/issues/${r.id}`, body: { status: 'resolved' }, when: (r) => r.status !== 'resolved' } },
    { path: 'notices', title: 'Notices', subtitle: 'Manage and track notices', endpoint: '/landlord/notices',
      columns: [{ key: 'notice', label: 'Notice' }, { key: 'audience', label: 'Audience' }, { key: 'date', label: 'Date', type: 'date' }, { key: 'status', label: 'Status', type: 'badge' }] },
    { path: 'checkouts', title: 'Checkout dates', subtitle: 'Manage and track checkout dates', endpoint: '/landlord/checkouts',
      columns: [{ key: 'tenant', label: 'Tenant' }, { key: 'room', label: 'Room' }, { key: 'notice_given', label: 'Notice given', type: 'date' }, { key: 'checkout', label: 'Checkout', type: 'date' }, { key: 'status', label: 'Status', type: 'badge' }] },
    { path: 'payments', title: 'Payments', subtitle: 'Manage and track payments', endpoint: '/landlord/payments',
      columns: [{ key: 'tenant', label: 'Tenant' }, { key: 'for', label: 'For' }, { key: 'amount', label: 'Amount', type: 'money' }, { key: 'date', label: 'Date', type: 'date' }, { key: 'status', label: 'Status', type: 'badge' }] },
    { path: 'payment-approvals', title: 'Payment approvals', subtitle: 'Manage and track payment approvals', endpoint: '/landlord/payment-approvals',
      columns: [{ key: 'tenant', label: 'Tenant' }, { key: 'amount', label: 'Amount', type: 'money' }, { key: 'mode', label: 'Mode' }, { key: 'screenshot', label: 'Screenshot' }],
      action: { label: 'Approve', method: 'POST', url: (r) => `/landlord/payment-approvals/${r.id}/approve` } },
    { path: 'expenses', title: 'Expenses', subtitle: 'Manage and track expenses', endpoint: '/landlord/expenses',
      columns: [{ key: 'category', label: 'Category' }, { key: 'property', label: 'Property' }, { key: 'amount', label: 'Amount', type: 'money' }, { key: 'date', label: 'Date', type: 'date' }] },
    { path: 'bills', title: 'Bills', subtitle: 'Manage and track bills', endpoint: '/landlord/bills',
      columns: [{ key: 'bill', label: 'Bill' }, { key: 'property', label: 'Property' }, { key: 'amount', label: 'Amount', type: 'money' }, { key: 'due', label: 'Due', type: 'date' }, { key: 'status', label: 'Status', type: 'badge' }] },
    { path: 'electricity', title: 'Electricity bill', subtitle: 'Manage and track electricity bill', endpoint: '/landlord/electricity',
      columns: [{ key: 'unit', label: 'Unit' }, { key: 'previous', label: 'Previous', type: 'number' }, { key: 'current', label: 'Current', type: 'number' }, { key: 'units', label: 'Units', type: 'number' }, { key: 'amount', label: 'Amount', type: 'money' }] },
    { path: 'reviews', title: 'Reviews', subtitle: 'Manage and track reviews', endpoint: '/landlord/reviews',
      columns: [{ key: 'tenant', label: 'Tenant' }, { key: 'property', label: 'Property' }, { key: 'rating', label: 'Rating', type: 'stars' }, { key: 'comment', label: 'Comment' }] },
  ],
  tenant: [
    { path: 'rooms', title: 'My rooms', subtitle: 'Manage and track my rooms', endpoint: '/tenant/rooms',
      columns: [{ key: 'room', label: 'Room' }, { key: 'property', label: 'Property' }, { key: 'rent', label: 'Rent', type: 'money' }, { key: 'agreement', label: 'Agreement', type: 'badge' }, { key: 'move_in', label: 'Move-in', type: 'date' }] },
    { path: 'saved', title: 'Saved properties', subtitle: 'Manage and track saved properties', endpoint: '/tenant/saved',
      columns: [{ key: 'property', label: 'Property' }, { key: 'type', label: 'Type' }, { key: 'city', label: 'City' }, { key: 'rent', label: 'Rent', type: 'money' }] },
    { path: 'payments', title: 'Payment history', subtitle: 'Manage and track payment history', endpoint: '/tenant/payments',
      columns: [{ key: 'month', label: 'Month' }, { key: 'amount', label: 'Amount', type: 'money' }, { key: 'mode', label: 'Mode' }, { key: 'receipt', label: 'Receipt' }, { key: 'status', label: 'Status', type: 'badge' }] },
  ],
  owner: [
    { path: 'users', title: 'User', subtitle: 'Manage and track user', endpoint: '/owner/users',
      columns: [{ key: 'name', label: 'Name' }, { key: 'email', label: 'Email' }, { key: 'joined', label: 'Joined', type: 'date' }, { key: 'verification', label: 'Verification', type: 'badge' }, { key: 'status', label: 'Status', type: 'badge' }] },
    { path: 'landlords', title: 'Landlord', subtitle: 'Manage and track landlord', endpoint: '/owner/landlords',
      columns: [{ key: 'landlord', label: 'Landlord' }, { key: 'properties', label: 'Properties', type: 'number' }, { key: 'plan', label: 'Plan' }, { key: 'onboarding', label: 'Onboarding', type: 'badge' }],
      action: { label: 'Approve', method: 'POST', url: (r) => `/owner/landlords/${r.id}/approve`, when: (r) => r.onboarding === 'pending' } },
    { path: 'pending-changes', title: 'Pending changes', subtitle: 'Manage and track pending changes', endpoint: '/owner/pending-changes',
      columns: [{ key: 'request', label: 'Request' }, { key: 'by_name', label: 'By' }, { key: 'type', label: 'Type' }, { key: 'submitted', label: 'Submitted', type: 'ago' }],
      action: { label: 'Approve', method: 'POST', url: (r) => `/owner/pending-changes/${r.id}/approve` } },
    { path: 'portfolio', title: 'Portfolio', subtitle: 'Total assets, units and occupancy', endpoint: '/owner/portfolio', columns: portfolioCols },
    { path: 'revenue', title: 'Revenue', subtitle: 'Manage and track revenue', endpoint: '/owner/revenue',
      columns: [{ key: 'source', label: 'Source' }, { key: 'this_month', label: 'This month', type: 'money' }, { key: 'last_month', label: 'Last month', type: 'money' }, { key: 'growth', label: 'Growth', type: 'percent' }] },
    { path: 'payments', title: 'Payment', subtitle: 'Manage and track payment', endpoint: '/owner/payments',
      columns: [{ key: 'txn_id', label: 'Txn ID' }, { key: 'gateway', label: 'Gateway' }, { key: 'amount', label: 'Amount', type: 'money' }, { key: 'time', label: 'Time' }, { key: 'status', label: 'Status', type: 'badge' }] },
    { path: 'refunds', title: 'Refund', subtitle: 'Manage and track refund', endpoint: '/owner/refunds',
      columns: [{ key: 'request', label: 'Request' }, { key: 'user', label: 'User' }, { key: 'amount', label: 'Amount', type: 'money' }, { key: 'reason', label: 'Reason' }],
      action: { label: 'Approve', method: 'POST', url: (r) => `/owner/refunds/${r.id}/approve` } },
    { path: 'coupons', title: 'Coupons', subtitle: 'Manage and track coupons', endpoint: '/owner/coupons',
      columns: [{ key: 'code', label: 'Code' }, { key: 'offer', label: 'Offer' }, { key: 'used', label: 'Used', type: 'number' }, { key: 'expires', label: 'Expires', type: 'date' }, { key: 'status', label: 'Status', type: 'badge' }] },
    { path: 'invoices', title: 'Invoice', subtitle: 'Manage and track invoice', endpoint: '/owner/invoices',
      columns: [{ key: 'invoice', label: 'Invoice' }, { key: 'landlord', label: 'Landlord' }, { key: 'amount', label: 'Amount + GST', type: 'money' }, { key: 'date', label: 'Date', type: 'date' }, { key: 'status', label: 'Status', type: 'badge' }] },
    { path: 'blogs', title: 'Blogs', subtitle: 'Manage and track blogs', endpoint: '/owner/blogs',
      columns: [{ key: 'title', label: 'Title' }, { key: 'author', label: 'Author' }, { key: 'published', label: 'Published', type: 'date' }, { key: 'status', label: 'Status', type: 'badge' }] },
    { path: 'chats', title: 'Chats', subtitle: 'Manage and track chats', endpoint: '/owner/chats',
      columns: [{ key: 'user', label: 'User' }, { key: 'last_message', label: 'Last message' }, { key: 'time', label: 'Time', type: 'ago' }, { key: 'status', label: 'Status', type: 'badge' }] },
  ],
};
