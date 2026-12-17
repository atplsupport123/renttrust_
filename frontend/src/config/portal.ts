import { Role } from '../types';

export type ColType = 'text' | 'money' | 'percent' | 'date' | 'badge' | 'stars' | 'ago' | 'number' | 'file' | 'image';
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
  secondaryAction?: RowAction;
  steps?: { title: string; text: string }[];
  /** A log or report: no edit or delete buttons. */
  readOnly?: boolean;
}
export interface NavItem { to: string; label: string; icon: string }
export interface NavGroup { title: string; items: NavItem[] }

const nav = (to: string, label: string, icon: string): NavItem => ({ to, label, icon });

export const NAV: Record<Role, NavGroup[]> = {
  landlord: [
    { title: 'Overview', items: [nav('', 'Dashboard', '▦'), nav('portfolio', 'Portfolio', '◈'), nav('property-profile', 'Property profile', '⌂'), nav('floor-management', 'Floor Management', '▤')] },
    { title: 'Occupancy & stay', items: [nav('bookings', 'Booking', '📅'), nav('check-ins', 'Check-in', '🔑'), nav('available', 'Available Rooms', '🛏')] },
    { title: 'Tenants & services', items: [nav('tenants', 'Tenants', '👥'), nav('documents', 'Tenant Documents', '📄'), nav('issues', 'Issues', '🛠'), nav('notices', 'Notices', '📢'), nav('checkouts', 'Checkout dates', '🚪')] },
    { title: 'Payments', items: [nav('payments', 'Payment Management', '₹'), nav('payment-approvals', 'Payment approvals', '✔'), nav('payment-method', 'Payment Method', '💳'), nav('invoices', 'Invoices', '🧾')] },
    { title: 'Expenses & bills', items: [nav('expenses', 'Expenses', '📉'), nav('bills', 'Bills', '🧾'), nav('electricity', 'Electricity bill', '⚡')] },
    { title: 'Grow', items: [nav('trust-check', 'Trust score check', '🛡'), nav('packages', 'Packages & services', '💎'), nav('reviews', 'Reviews', '⭐')] },
    { title: 'Account', items: [nav('kyc', 'KYC verification', '🪪'), nav('messages', 'Messages', '💬'), nav('profile', 'My profile', '👤')] },
  ],
  tenant: [
    { title: 'My stay', items: [nav('', 'Dashboard', '▦'), nav('rooms', 'My rooms', '🛏'), nav('saved', 'Saved properties', '♥')] },
    { title: 'Money & trust', items: [nav('payments', 'Payment history', '₹'), nav('bills', 'Bills', '🧾'), nav('invoices', 'Invoices', '🧾'), nav('trust-score', 'My trust score', '🛡')] },
    { title: 'Account', items: [nav('issues', 'My issues', '🛠'), nav('notices', 'Notices', '📢'), nav('documents', 'My Documents', '📄'), nav('kyc', 'KYC verification', '🪪'), nav('messages', 'Messages', '💬'), nav('profile', 'My profile', '👤')] },
  ],
  owner: [
    { title: 'Platform', items: [nav('', 'Dashboard', '▦'), nav('users', 'User', '👥'), nav('landlords', 'Landlord', '🏠'), nav('landlord-properties', 'Landlord Properties', '⌂'), nav('pending-changes', 'Pending changes', '⏳'), nav('kyc', 'KYC review', '🪪'), nav('portfolio', 'Portfolio', '◈')] },
    { title: 'Finance', items: [nav('revenue', 'Revenue', '📈'), nav('payments', 'Payment', '₹'), nav('payment-gateway', 'Payment Gateway', '💳'), nav('subscriptions', 'Subscriptions', '📃'), nav('refunds', 'Refund', '↩'), nav('coupons', 'Coupons', '🏷'), nav('invoices', 'Invoice', '🧾')] },
    { title: 'Integrations', items: [nav('third-party', '3rd Party', '🔌'), nav('reminders', 'Rent reminders', '🔔')] },
    { title: 'Business Setup', items: [nav('business-settings', 'Business Settings', '⚙')] },
    { title: 'Content & support', items: [nav('issues', 'Tenant issues', '🛠'), nav('blogs', 'Blogs', '✎'), nav('chats', 'Chats', '💬')] },
  ],
  staff: [
    { title: 'Platform', items: [nav('', 'Dashboard', '▦'), nav('users', 'User', '👥'), nav('landlords', 'Landlord', '🏠'), nav('pending-changes', 'Pending Changes', '⏳'), nav('kyc', 'My KYC documents', '🪪'), nav('portfolio', 'Portfolio', '◈')] },
    { title: 'Finance', items: [nav('payments', 'Payment', '₹'), nav('refunds', 'Refund', '↩'), nav('coupons', 'Coupons', '🏷'), nav('invoices', 'Invoice', '🧾')] },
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
      columns: [{ key: 'listing', label: 'Listing' }, { key: 'city', label: 'City' }, { key: 'type', label: 'Type' }, { key: 'units', label: 'Rooms', type: 'number' }, { key: 'available', label: 'Available', type: 'number' }, { key: 'occupancy', label: 'Occupancy', type: 'percent' }, { key: 'live', label: 'Listing status', type: 'badge' }] },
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
    { path: 'available', title: 'Room Availability Management', subtitle: 'Manage room availability and track available and occupied rooms', endpoint: '/landlord/available',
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
    { path: 'payments', title: 'Payment Management', subtitle: 'Review payments, wallet totals, and remove incorrect records', endpoint: '/landlord/payments',
      columns: [{ key: 'tenant', label: 'Tenant' }, { key: 'for', label: 'For' }, { key: 'amount', label: 'Amount', type: 'money' }, { key: 'late_fee', label: 'Late fee', type: 'money' }, { key: 'late_fee_date', label: 'Fine starts', type: 'date' }, { key: 'total_due', label: 'Total due', type: 'money' }, { key: 'date', label: 'Date', type: 'date' }, { key: 'status', label: 'Status', type: 'badge' }],
      action: { label: 'Remind', method: 'POST', url: (r) => `/landlord/payments/${r.id}/remind`, when: (r) => ['overdue', 'upcoming', 'pending'].includes(r.status) } },
    { path: 'payment-approvals', title: 'Payment approvals', subtitle: 'Manage and track payment approvals', endpoint: '/landlord/payment-approvals',
      columns: [{ key: 'tenant', label: 'Tenant' }, { key: 'amount', label: 'Amount', type: 'money' }, { key: 'mode', label: 'Mode' }, { key: 'screenshot', label: 'Screenshot', type: 'file' }],
      action: { label: 'Approve', method: 'POST', url: (r) => `/landlord/payment-approvals/${r.id}/approve` } },
    { path: 'invoices', title: 'Invoices', subtitle: 'Manage and track invoices', endpoint: '/landlord/invoices',
      columns: [{ key: 'invoice', label: 'Invoice' }, { key: 'details', label: 'Details' }, { key: 'amount', label: 'Amount' }, { key: 'date', label: 'Date', type: 'date' }, { key: 'status', label: 'Status', type: 'badge' }] },
    { path: 'expenses', title: 'Expenses', subtitle: 'Manage and track expenses', endpoint: '/landlord/expenses',
      columns: [{ key: 'category', label: 'Category' }, { key: 'property', label: 'Property' }, { key: 'amount', label: 'Amount', type: 'money' }, { key: 'date', label: 'Date', type: 'date' }] },
    { path: 'bills', title: 'Bills', subtitle: 'Manage and track bills', endpoint: '/landlord/bills',
      columns: [{ key: 'bill', label: 'Bill' }, { key: 'tenant', label: 'Tenant' }, { key: 'property', label: 'Property' }, { key: 'amount', label: 'Amount', type: 'money' }, { key: 'due', label: 'Due', type: 'date' }, { key: 'status', label: 'Status', type: 'badge' }] },
    { path: 'electricity', title: 'Electricity bill', subtitle: 'Manage and track electricity bill', endpoint: '/landlord/electricity',
      columns: [{ key: 'unit', label: 'Unit' }, { key: 'previous', label: 'Previous', type: 'number' }, { key: 'current', label: 'Current', type: 'number' }, { key: 'units', label: 'Units', type: 'number' }, { key: 'amount', label: 'Amount', type: 'money' }] },
    { path: 'reviews', title: 'Reviews', subtitle: 'Manage and track reviews', endpoint: '/landlord/reviews',
      columns: [{ key: 'tenant', label: 'Tenant' }, { key: 'property', label: 'Property' }, { key: 'rating', label: 'Rating', type: 'stars' }, { key: 'comment', label: 'Comment' }] },
  ],
  tenant: [
    { path: 'rooms', title: 'My rooms', subtitle: 'Manage and track my rooms', endpoint: '/tenant/rooms',
      columns: [{ key: 'room', label: 'Room' }, { key: 'property', label: 'Property' }, { key: 'rent', label: 'Rent', type: 'money' }, { key: 'agreement', label: 'Agreement', type: 'badge' }, { key: 'move_in', label: 'Move-in', type: 'date' }] },
    { path: 'saved', title: 'Saved properties', subtitle: 'Manage and track saved properties', endpoint: '/tenant/saved',
      columns: [{ key: 'images', label: 'Photo', type: 'image' }, { key: 'property', label: 'Property' }, { key: 'type', label: 'Type' }, { key: 'city', label: 'City' }, { key: 'rent', label: 'Rent', type: 'money' }] },
    { path: 'issues', title: 'My issues', subtitle: 'Report a problem to your landlord and follow its status', endpoint: '/tenant/issues', columns: [{ key: 'issue', label: 'Issue' }, { key: 'priority', label: 'Priority', type: 'badge' }, { key: 'raised', label: 'Raised', type: 'date' }, { key: 'status', label: 'Status', type: 'badge' }, { key: 'estimated_resolution_days', label: 'Estimated days', type: 'number' }, { key: 'resolution_note', label: 'Landlord update' }] },
    { path: 'notices', title: 'Notices', subtitle: 'Notices from your landlord', endpoint: '/tenant/notices', readOnly: true, columns: [{ key: 'notice', label: 'Notice' }, { key: 'date', label: 'Date', type: 'date' }, { key: 'status', label: 'Status', type: 'badge' }] },
    { path: 'payments', title: 'Payment history', subtitle: 'Manage and track payment history', endpoint: '/tenant/payments',
      columns: [{ key: 'month', label: 'Month' }, { key: 'amount', label: 'Amount', type: 'money' }, { key: 'late_fee', label: 'Late fee', type: 'money' }, { key: 'total_due', label: 'Total due', type: 'money' }, { key: 'mode', label: 'Mode' }, { key: 'receipt', label: 'Receipt' }, { key: 'status', label: 'Status', type: 'badge' }] },
    { path: 'invoices', title: 'Invoices', subtitle: 'Manage and track invoices', endpoint: '/tenant/invoices',
      columns: [{ key: 'invoice', label: 'Invoice' }, { key: 'details', label: 'Details' }, { key: 'amount', label: 'Amount', type: 'money' }, { key: 'date', label: 'Date', type: 'date' }, { key: 'status', label: 'Status', type: 'badge' }] },
  ],
  owner: [
    { path: 'users', title: 'User', subtitle: 'Manage and track user', endpoint: '/owner/users',
      columns: [{ key: 'name', label: 'Name' }, { key: 'email', label: 'Email' }, { key: 'joined', label: 'Joined', type: 'date' }, { key: 'documents', label: 'Documents', type: 'number' }, { key: 'verification', label: 'Verification', type: 'badge' }, { key: 'status', label: 'Status', type: 'badge' }] },
    { path: 'landlords', title: 'Landlord', subtitle: 'Manage and track landlord', endpoint: '/owner/landlords',
      columns: [{ key: 'landlord', label: 'Landlord' }, { key: 'properties', label: 'Properties', type: 'number' }, { key: 'documents', label: 'Documents', type: 'number' }, { key: 'plan', label: 'Plan' }, { key: 'onboarding', label: 'Onboarding', type: 'badge' }] },
    { path: 'landlord-properties', title: 'Landlord Properties & Details', subtitle: 'Manage listings. Set Homepage visibility to Live to publish an approved property on the public homepage.', endpoint: '/owner/landlord-properties',
      columns: [{ key: 'landlord', label: 'Landlord' }, { key: 'name', label: 'Property' }, { key: 'type', label: 'Type' }, { key: 'city', label: 'City' }, { key: 'base_rent', label: 'Monthly rent', type: 'money' }, { key: 'promotion_type', label: 'Promotion type' }, { key: 'promotion_value', label: 'Promotion value', type: 'number' }, { key: 'unit_count', label: 'Units', type: 'number' }, { key: 'live', label: 'Homepage visibility', type: 'badge' }] },
    { path: 'pending-changes', title: 'Pending changes', subtitle: 'Manage and track pending changes', endpoint: '/owner/pending-changes',
      columns: [{ key: 'request', label: 'Request' }, { key: 'by_name', label: 'By' }, { key: 'type', label: 'Type' }, { key: 'submitted', label: 'Submitted', type: 'ago' }],
      action: { label: 'Approve', method: 'POST', url: (r) => `/owner/pending-changes/${r.id}/approve` },
      secondaryAction: { label: 'Cancel', method: 'POST', url: (r) => `/owner/pending-changes/${r.id}/cancel` } },
    { path: 'portfolio', title: 'Portfolio', subtitle: 'Total assets, units and occupancy', endpoint: '/owner/portfolio', columns: portfolioCols },
    { path: 'revenue', title: 'Revenue', subtitle: 'Manage and track revenue', endpoint: '/owner/revenue',
      columns: [{ key: 'source', label: 'Source' }, { key: 'this_month', label: 'This month', type: 'money' }, { key: 'last_month', label: 'Last month', type: 'money' }, { key: 'growth', label: 'Growth', type: 'percent' }] },
    { path: 'subscriptions', title: 'Landlord Subscriptions', subtitle: 'Plans, renewal dates and billing preferences for landlord accounts', endpoint: '/owner/subscriptions',
      columns: [{ key: 'landlord', label: 'Landlord' }, { key: 'email', label: 'Email' }, { key: 'phone', label: 'Phone' }, { key: 'plan', label: 'Plan' }, { key: 'renews_on', label: 'Renews on', type: 'date' }, { key: 'auto_pay', label: 'Auto pay', type: 'badge' }, { key: 'active', label: 'Status', type: 'badge' }] },
    { path: 'payments', title: 'Payment', subtitle: 'Manage and track payment', endpoint: '/owner/payments',
      columns: [{ key: 'txn_id', label: 'Txn ID' }, { key: 'gateway', label: 'Gateway' }, { key: 'amount', label: 'Amount', type: 'money' }, { key: 'time', label: 'Time' }, { key: 'status', label: 'Status', type: 'badge' }] },
    { path: 'refunds', title: 'Refund', subtitle: 'Manage and track refund', endpoint: '/owner/refunds',
      columns: [{ key: 'request', label: 'Request' }, { key: 'user', label: 'User' }, { key: 'amount', label: 'Amount', type: 'money' }, { key: 'reason', label: 'Reason' }],
      action: { label: 'Approve', method: 'POST', url: (r) => `/owner/refunds/${r.id}/approve` },
      secondaryAction: { label: 'Cancel', method: 'POST', url: (r) => `/owner/refunds/${r.id}/cancel` } },
    { path: 'coupons', title: 'Coupons', subtitle: 'Manage and track coupons', endpoint: '/owner/coupons',
      columns: [{ key: 'code', label: 'Code' }, { key: 'description', label: 'Description' }, { key: 'discount_type', label: 'Discount type' }, { key: 'discount_value', label: 'Value', type: 'number' }, { key: 'minimum_purchase_amount', label: 'Minimum purchase', type: 'money' }, { key: 'used', label: 'Used', type: 'number' }, { key: 'usage_limit', label: 'Global limit (0 = unlimited)', type: 'number' }, { key: 'per_user_limit', label: 'Per user limit', type: 'number' }, { key: 'expires', label: 'Expires', type: 'date' }, { key: 'status', label: 'Status', type: 'badge' }] },
    { path: 'invoices', title: 'GST Invoices', subtitle: 'Generate and download landlord subscription tax invoices', endpoint: '/owner/invoices',
      columns: [{ key: 'invoice', label: 'Invoice' }, { key: 'landlord', label: 'Landlord' }, { key: 'amount', label: 'Taxable value', type: 'money' }, { key: 'gst_pct', label: 'GST rate', type: 'percent' }, { key: 'date', label: 'Issue date', type: 'date' }, { key: 'status', label: 'Status', type: 'badge' }] },
    { path: 'reminders', title: 'Rent reminders', subtitle: 'WhatsApp reminders sent to tenants before and after rent is due', endpoint: '/owner/reminders', readOnly: true,
      columns: [{ key: 'tenant', label: 'Tenant' }, { key: 'for_label', label: 'For' }, { key: 'amount', label: 'Amount', type: 'money' }, { key: 'kind', label: 'Reminder', type: 'badge' }, { key: 'status', label: 'Delivery', type: 'badge' }, { key: 'error', label: 'Error' }, { key: 'sent_at', label: 'Sent', type: 'ago' }] },
    { path: 'issues', title: 'Tenant issues', subtitle: 'Issues raised by tenants across the platform', endpoint: '/owner/issues', readOnly: true,
      columns: [{ key: 'issue', label: 'Issue' }, { key: 'tenant', label: 'Tenant' }, { key: 'landlord', label: 'Landlord' }, { key: 'priority', label: 'Priority', type: 'badge' }, { key: 'raised', label: 'Raised', type: 'date' }, { key: 'status', label: 'Status', type: 'badge' }, { key: 'estimated_resolution_days', label: 'Estimated days', type: 'number' }, { key: 'resolution_note', label: 'Landlord update' }] },
    { path: 'blogs', title: 'Blogs', subtitle: 'Manage and track blogs', endpoint: '/owner/blogs',
      columns: [{ key: 'title', label: 'Title' }, { key: 'author', label: 'Author' }, { key: 'published', label: 'Published', type: 'date' }, { key: 'status', label: 'Status', type: 'badge' }, { key: 'locked', label: 'Lock', type: 'badge' }] },
    { path: 'chats', title: 'Chats', subtitle: 'Manage and track chats', endpoint: '/owner/chats',
      columns: [{ key: 'user', label: 'User' }, { key: 'last_message', label: 'Last message' }, { key: 'time', label: 'Time', type: 'ago' }, { key: 'status', label: 'Status', type: 'badge' }] },
  ],
  staff: [], // filled in below from the admin pages
};

RESOURCES.staff = RESOURCES.owner.filter((def) => !['landlord-properties', 'subscriptions', 'revenue', 'reminders'].includes(def.path)).map((def) => ({
  ...def,
  ...(def.path === 'portfolio' ? { columns: def.columns.filter((column) => column.key !== 'revenue') } : {}),
  endpoint: def.endpoint.replace('/owner/', '/staff/'),
  secondaryAction: undefined,
  action: def.action ? { ...def.action, url: (row: any) => def.action!.url(row).replace('/owner/', '/staff/') } : undefined,
}));
