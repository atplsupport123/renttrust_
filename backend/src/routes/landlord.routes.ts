import { Router } from 'express';
import { createCipheriv, randomBytes } from 'crypto';
import { z } from 'zod';
import { pool, query } from '../db/pool';
import { requireAuth, requireRole, wrap } from '../middleware/auth';
import { config, paymentEncryptionKey } from '../config';
import { awardRewardPoints } from '../services/rewards';
import { sendManualReminder } from '../services/reminders';
import { ownedUpload } from '../services/uploads';

const r = Router();
r.use(requireAuth, requireRole('landlord'));

/** Registers a GET endpoint whose SQL takes the landlord id as $1. */
const list = (path: string, sql: string) =>
  r.get(path, wrap(async (req, res) => res.json(await query(sql, [req.user!.id]))));

const propertyImagesSchema = z.array(z.string().regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/)).max(4)
  .refine((images) => images.reduce((total, image) => total + image.length, 0) <= 700_000, 'Property images exceed the upload limit.').optional();
const propertyLogoSchema = z.string().max(220_000).regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/).or(z.literal('')).optional();
const foodMenuSchema = z.string().max(360_000).regex(/^(data:application\/pdf;base64,[A-Za-z0-9+/=]+|data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+)$/).or(z.literal('')).optional();

const encryptGatewayCredential = (value: string) => {
  const key = paymentEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return `${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${encrypted.toString('hex')}`;
};

const publicGatewaySettings = (row: any) => ({
  enabled: !!row?.enabled, mode: row?.mode ?? 'test', title: row?.title ?? 'Razorpay',
  hasApiKey: !!row?.api_key_encrypted, hasApiSecret: !!row?.api_secret_encrypted,
  logoDataUrl: row?.logo_data_url ?? '', updatedAt: row?.updated_at ?? null,
});

r.get('/payment-gateway/razorpay', wrap(async (req, res) => {
  const settingId = `landlord-razorpay:${req.user!.id}`;
  const [settings] = await query('SELECT enabled,mode,title,api_key_encrypted,api_secret_encrypted,logo_data_url,updated_at FROM payment_gateway_settings WHERE id=$1', [settingId]);
  res.json(publicGatewaySettings(settings));
}));

r.put('/payment-gateway/razorpay', wrap(async (req, res) => {
  const d = z.object({
    enabled: z.boolean(), mode: z.enum(['test','live']), title: z.string().trim().min(2).max(80),
    apiKey: z.string().max(200).optional().default(''), apiSecret: z.string().max(300).optional().default(''),
    logoDataUrl: z.string().max(750_000).optional().default(''), removeLogo: z.boolean().optional().default(false),
  }).parse(req.body);
  if (d.logoDataUrl && !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(d.logoDataUrl)) return res.status(400).json({ error: 'Choose a PNG, JPG or WebP logo image.' });
  const settingId = `landlord-razorpay:${req.user!.id}`;
  const [existing] = await query('SELECT api_key_encrypted,api_secret_encrypted,logo_data_url FROM payment_gateway_settings WHERE id=$1', [settingId]);
  let apiKeyEncrypted = existing?.api_key_encrypted ?? null;
  let apiSecretEncrypted = existing?.api_secret_encrypted ?? null;
  try {
    if (d.apiKey) apiKeyEncrypted = encryptGatewayCredential(d.apiKey);
    if (d.apiSecret) apiSecretEncrypted = encryptGatewayCredential(d.apiSecret);
  } catch (error: any) { return res.status(500).json({ error: error.message }); }
  if (d.enabled && (!apiKeyEncrypted || !apiSecretEncrypted)) return res.status(400).json({ error: 'Enter both the Razorpay API key and API secret before enabling the gateway.' });
  const logo = d.removeLogo ? null : d.logoDataUrl || existing?.logo_data_url || null;
  const [saved] = await query(
    `INSERT INTO payment_gateway_settings (id,enabled,mode,title,api_key_encrypted,api_secret_encrypted,logo_data_url,updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,now())
     ON CONFLICT (id) DO UPDATE SET enabled=EXCLUDED.enabled,mode=EXCLUDED.mode,title=EXCLUDED.title,
       api_key_encrypted=EXCLUDED.api_key_encrypted,api_secret_encrypted=EXCLUDED.api_secret_encrypted,
       logo_data_url=EXCLUDED.logo_data_url,updated_at=now()
     RETURNING enabled,mode,title,api_key_encrypted,api_secret_encrypted,logo_data_url,updated_at`,
    [settingId,d.enabled,d.mode,d.title,apiKeyEncrypted,apiSecretEncrypted,logo]);
  res.json(publicGatewaySettings(saved));
}));

r.get('/dashboard', wrap(async (req, res) => {
  const id = req.user!.id;
  const [occ] = await query(
    `SELECT COALESCE(ROUND(100.0 * COUNT(*) FILTER (WHERE u.status='occupied') / NULLIF(COUNT(*),0)),0)::int AS occupancy
       FROM units u JOIN properties p ON p.id = u.property_id WHERE p.landlord_id = $1`, [id]);
  const [rev] = await query(
    `SELECT COALESCE(SUM(amount),0)::int AS revenue FROM payments
      WHERE landlord_id=$1 AND removed_at IS NULL AND status='paid' AND date_trunc('month',paid_on)=date_trunc('month',CURRENT_DATE)`, [id]);
  const [pending] = await query(
    `SELECT (SELECT COUNT(*) FROM payments WHERE landlord_id=$1 AND removed_at IS NULL AND status='awaiting_approval')::int
          + (SELECT COUNT(*) FROM bookings WHERE landlord_id=$1 AND status='pending')::int AS pending`, [id]);
  const [issues] = await query(
    `SELECT COUNT(*)::int AS open, COUNT(*) FILTER (WHERE priority='high')::int AS high
       FROM issues WHERE landlord_id=$1 AND status <> 'resolved'`, [id]);
  const chart = await query(
    `SELECT to_char(m,'Mon') AS label, COALESCE(SUM(p.amount),0)::int AS value
       FROM generate_series(date_trunc('month',CURRENT_DATE) - interval '5 months', date_trunc('month',CURRENT_DATE), interval '1 month') m
       LEFT JOIN payments p ON p.landlord_id=$1 AND p.removed_at IS NULL AND p.status='paid' AND date_trunc('month',p.paid_on)=m
      GROUP BY m ORDER BY m`, [id]);
  const collectionTrend = await query(
    `SELECT to_char(months.m,'Mon') AS label,
            COALESCE(SUM(p.amount) FILTER (WHERE p.status='paid'),0)::int AS collected,
            COALESCE(SUM(p.amount) FILTER (WHERE p.status IN ('awaiting_approval','upcoming','pending','overdue')),0)::int AS pending
       FROM generate_series(date_trunc('month',CURRENT_DATE) - interval '5 months', date_trunc('month',CURRENT_DATE), interval '1 month') AS months(m)
       LEFT JOIN payments p ON p.landlord_id=$1
        AND p.removed_at IS NULL AND date_trunc('month',COALESCE(p.paid_on::timestamp,p.created_at))=months.m
      GROUP BY months.m ORDER BY months.m`, [id]);
  const recent = await query(
    `SELECT COALESCE(u.full_name, p.guest_name) AS name, p.amount, p.status
       FROM payments p LEFT JOIN users u ON u.id = p.tenant_id
      WHERE p.landlord_id=$1 AND p.removed_at IS NULL ORDER BY p.created_at DESC LIMIT 5`, [id]);
  const [sub] = await query('SELECT plan, renews_on, active, auto_pay FROM subscriptions WHERE landlord_id=$1', [id]);
  const [live] = await query('SELECT COALESCE(bool_or(is_live), false) AS live FROM properties WHERE landlord_id=$1', [id]);
  const [properties] = await query('SELECT COUNT(*)::int AS total FROM properties WHERE landlord_id=$1', [id]);
  res.json({
    occupancy: occ.occupancy, revenue: rev.revenue, pendingApprovals: pending.pending,
    openIssues: issues.open, highPriority: issues.high, chart, collectionTrend, recent, subscription: sub ?? null, live: live.live,
    propertyCount: properties.total,
  });
}));

// Live On / Live Off. Listings can only go live while a subscription is active.
r.patch('/live', wrap(async (req, res) => {
  const { live } = z.object({ live: z.boolean() }).parse(req.body);
  const [sub] = await query('SELECT active FROM subscriptions WHERE landlord_id=$1', [req.user!.id]);
  if (live && !sub?.active) return res.status(402).json({ error: 'Choose a package to take your listings live.' });
  await query('UPDATE properties SET is_live=$2 WHERE landlord_id=$1', [req.user!.id, live]);
  res.json({ live });
}));

list('/portfolio', `
  SELECT p.id, p.name AS property, p.type, COUNT(u.id)::int AS units,
         COALESCE(ROUND(100.0*COUNT(*) FILTER (WHERE u.status='occupied')/NULLIF(COUNT(u.id),0)),0)::int AS occupancy,
         COALESCE(SUM(u.rent) FILTER (WHERE u.status='occupied'),0)::int AS revenue
    FROM properties p LEFT JOIN units u ON u.property_id = p.id
   WHERE p.landlord_id = $1 GROUP BY p.id ORDER BY p.name`);

r.post('/properties', wrap(async (req, res) => {
  const d = z.object({
    name: z.string().min(2),
    type: z.enum(['PG', 'Hostel', 'Rooms', 'Apartment', 'Co-living', 'Studio', 'RK', 'Co-work']),
    city: z.string().min(2),
    address: z.string().optional(), amenities: z.array(z.string()).optional(), facilities: z.array(z.string()).max(30).optional(), description: z.string().optional(),
    images: propertyImagesSchema,
    email: z.string().trim().email().optional(), phone: z.string().regex(/^\d{10}$/).optional(),
    yearsOld: z.number().int().min(0).max(150).optional(), socialLink: z.string().trim().url().or(z.literal('')).optional(),
    pincode: z.string().regex(/^\d{6}$/).or(z.literal('')).optional(), logoData: propertyLogoSchema,
    gateOpen: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).or(z.literal('')).optional(), gateClose: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).or(z.literal('')).optional(),
    foodMenuData: foodMenuSchema, foodMenuName: z.string().max(160).optional(),
    unitCount: z.number().int().min(1).max(500),
    rent: z.number().int().positive(),
  }).parse(req.body);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const [owner] = (await client.query('SELECT email,phone FROM users WHERE id=$1 FOR UPDATE', [req.user!.id])).rows;
    if (!owner) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Landlord account not found.' }); }
    const email = d.email?.toLowerCase() ?? owner.email;
    const phone = d.phone ?? owner.phone;
    const mediaSize = (d.images ?? []).reduce((sum, item) => sum + item.length, 0) + (d.logoData ?? '').length + (d.foodMenuData ?? '').length;
    if (mediaSize > 850_000) { await client.query('ROLLBACK'); return res.status(413).json({ error: 'Property photos, logo and food menu exceed the combined upload limit.' }); }
    const [property] = (await client.query(
      `INSERT INTO properties (landlord_id,name,type,city,address,amenities,description,images,base_rent,years_old,contact_phone,contact_email,social_link,pincode,logo_data,gate_open,gate_close,food_menu_data,food_menu_name,facilities)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,NULLIF($13,''),NULLIF($14,''),NULLIF($15,''),NULLIF($16,'')::time,NULLIF($17,'')::time,NULLIF($18,''),NULLIF($19,''),$20) RETURNING id,name,type,city`,
      [req.user!.id, d.name, d.type, d.city, d.address ?? null, d.amenities ?? [], d.description ?? null, d.images ?? [], d.rent, d.yearsOld ?? null, phone, email, d.socialLink ?? '', d.pincode ?? '', d.logoData ?? '', d.gateOpen ?? '', d.gateClose ?? '', d.foodMenuData ?? '', d.foodMenuName ?? '', d.facilities ?? []])).rows;
    for (let i = 1; i <= d.unitCount; i++) await client.query('INSERT INTO units (property_id,label,rent) VALUES ($1,$2,$3)', [property.id, `Unit ${i}`, d.rent]);
    await client.query('COMMIT');
    res.status(201).json({ ...property, unitsCreated: d.unitCount });
  } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
}));

r.put('/properties/:id', wrap(async (req, res) => {
  const d = z.object({
    name: z.string().min(2), type: z.enum(['PG', 'Hostel', 'Rooms', 'Apartment', 'Co-living', 'Studio', 'RK', 'Co-work']),
    city: z.string().min(2), address: z.string().optional(), amenities: z.array(z.string()).optional(), facilities: z.array(z.string()).max(30).optional(),
    images: propertyImagesSchema,
    email: z.string().trim().email().optional(), phone: z.string().regex(/^\d{10}$/).optional(),
    yearsOld: z.number().int().min(0).max(150).optional(), socialLink: z.string().trim().url().or(z.literal('')).optional(),
    pincode: z.string().regex(/^\d{6}$/).or(z.literal('')).optional(), logoData: propertyLogoSchema,
    gateOpen: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).or(z.literal('')).optional(), gateClose: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).or(z.literal('')).optional(),
    foodMenuData: foodMenuSchema, foodMenuName: z.string().max(160).optional(),
    description: z.string().optional(), unitCount: z.number().int().min(1).max(500), rent: z.number().int().positive(),
  }).parse(req.body);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const [property] = (await client.query('SELECT id FROM properties WHERE id=$1 AND landlord_id=$2 FOR UPDATE', [req.params.id, req.user!.id])).rows;
    if (!property) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Property not found.' }); }
    const [owner] = (await client.query('SELECT email,phone FROM users WHERE id=$1', [req.user!.id])).rows;
    const email = d.email?.toLowerCase() ?? owner.email;
    const phone = d.phone ?? owner.phone;
    const mediaSize = (d.images ?? []).reduce((sum, item) => sum + item.length, 0) + (d.logoData ?? '').length + (d.foodMenuData ?? '').length;
    if (mediaSize > 850_000) { await client.query('ROLLBACK'); return res.status(413).json({ error: 'Property photos, logo and food menu exceed the combined upload limit.' }); }
    await client.query(
      `UPDATE properties SET name=$1,type=$2,city=$3,address=$4,amenities=$5,description=$6,images=COALESCE($7,images),base_rent=$8,
              years_old=$9,contact_phone=$10,contact_email=$11,social_link=NULLIF($12,''),pincode=NULLIF($13,''),logo_data=NULLIF($14,''),
              gate_open=NULLIF($15,'')::time,gate_close=NULLIF($16,'')::time,food_menu_data=NULLIF($17,''),food_menu_name=NULLIF($18,''),facilities=$19
        WHERE id=$20 AND landlord_id=$21`,
      [d.name,d.type,d.city,d.address ?? null,d.amenities ?? [],d.description ?? null,d.images ?? null,d.rent,d.yearsOld ?? null,phone,email,d.socialLink ?? '',d.pincode ?? '',d.logoData ?? '',d.gateOpen ?? '',d.gateClose ?? '',d.foodMenuData ?? '',d.foodMenuName ?? '',d.facilities ?? [],req.params.id,req.user!.id]);
    const [count] = (await client.query('SELECT COUNT(*)::int AS n FROM units WHERE property_id=$1', [property.id])).rows;
    for (let i = count.n + 1; i <= d.unitCount; i++) await client.query('INSERT INTO units (property_id,label,rent) VALUES ($1,$2,$3)', [property.id,`Unit ${i}`,d.rent]);
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
}));

list('/property-profile', `
  SELECT p.id, p.name AS listing, p.city, p.type, p.address, p.pincode, p.years_old, p.amenities, p.facilities, p.description, p.images, p.logo_data, p.base_rent,
         p.social_link, p.gate_open, p.gate_close, p.food_menu_data, p.food_menu_name,
         COALESCE(p.contact_email,owner.email) AS email, COALESCE(p.contact_phone,owner.phone) AS phone,
         CASE WHEN p.is_live THEN 'live on' ELSE 'live off' END AS live,
         p.rating, COUNT(u.id)::int AS units,
         COUNT(u.id) FILTER (WHERE u.status='available')::int AS available,
         COUNT(u.id) FILTER (WHERE u.status='occupied')::int AS occupied,
         COALESCE(ROUND(100.0*COUNT(u.id) FILTER (WHERE u.status='occupied')/NULLIF(COUNT(u.id),0)),0)::int AS occupancy,
         COALESCE(SUM(u.rent) FILTER (WHERE u.status='occupied'),0)::int AS revenue
    FROM properties p JOIN users owner ON owner.id=p.landlord_id LEFT JOIN units u ON u.property_id=p.id
   WHERE p.landlord_id=$1 GROUP BY p.id,owner.id ORDER BY p.name`);

r.get('/floor-management', wrap(async (req, res) => {
  const landlordId = req.user!.id;
  const [properties, floors, unassignedRooms] = await Promise.all([
    query('SELECT id,name FROM properties WHERE landlord_id=$1 ORDER BY name', [landlordId]),
    query(`SELECT f.id, f.property_id, p.name AS property, f.name, f.floor_number,
                  COUNT(u.id)::int AS room_count,
                  COALESCE(json_agg(json_build_object(
                    'id',u.id,'label',u.label,'rent',u.rent,'room_type',u.room_type,'status',u.status,
                    'booking_status',b.status,'booking_guest',b.guest_name,'booking_move_in',b.move_in
                  ) ORDER BY u.label) FILTER (WHERE u.id IS NOT NULL),'[]'::json) AS rooms
             FROM property_floors f JOIN properties p ON p.id=f.property_id
             LEFT JOIN units u ON u.floor_id=f.id
             LEFT JOIN LATERAL (SELECT status,guest_name,move_in FROM bookings WHERE unit_id=u.id AND status IN ('pending','approved') ORDER BY move_in LIMIT 1) b ON true
            WHERE p.landlord_id=$1 GROUP BY f.id,p.id ORDER BY p.name,f.floor_number`, [landlordId]),
    query(`SELECT u.id,u.property_id,p.name AS property,u.label,u.rent,u.floor,u.room_type,u.status,
                  b.status AS booking_status,b.guest_name AS booking_guest,b.move_in AS booking_move_in
             FROM units u JOIN properties p ON p.id=u.property_id
             LEFT JOIN LATERAL (SELECT status,guest_name,move_in FROM bookings WHERE unit_id=u.id AND status IN ('pending','approved') ORDER BY move_in LIMIT 1) b ON true
            WHERE p.landlord_id=$1 AND u.floor_id IS NULL ORDER BY p.name,u.label`, [landlordId]),
  ]);
  res.json({ properties, floors, unassignedRooms });
}));

r.post('/floors', wrap(async (req, res) => {
  const d = z.object({ propertyId: z.string().uuid(), floorNumber: z.number().int().min(-10).max(200), name: z.string().trim().min(2).max(60) }).parse(req.body);
  const [property] = await query('SELECT id FROM properties WHERE id=$1 AND landlord_id=$2', [d.propertyId, req.user!.id]);
  if (!property) return res.status(404).json({ error: 'Property not found.' });
  const [existing] = await query('SELECT id FROM property_floors WHERE property_id=$1 AND floor_number=$2', [d.propertyId, d.floorNumber]);
  if (existing) return res.status(409).json({ error: 'This floor number already exists for the property.' });
  const [floor] = await query('INSERT INTO property_floors (property_id,floor_number,name) VALUES ($1,$2,$3) RETURNING id,property_id,floor_number,name', [d.propertyId,d.floorNumber,d.name]);
  res.status(201).json(floor);
}));

r.post('/floors/:floorId/rooms', wrap(async (req, res) => {
  const d = z.object({ label: z.string().trim().min(1).max(80), rent: z.number().int().positive(), roomType: z.string().trim().max(40).optional().default('') }).parse(req.body);
  const [floor] = await query(`SELECT f.id,f.property_id,f.floor_number FROM property_floors f JOIN properties p ON p.id=f.property_id WHERE f.id=$1 AND p.landlord_id=$2`, [req.params.floorId,req.user!.id]);
  if (!floor) return res.status(404).json({ error: 'Floor not found.' });
  const [duplicate] = await query('SELECT id FROM units WHERE property_id=$1 AND lower(label)=lower($2)', [floor.property_id,d.label]);
  if (duplicate) return res.status(409).json({ error: 'A room with this name already exists in the property.' });
  const [room] = await query(`INSERT INTO units (property_id,floor_id,floor,label,rent,room_type) VALUES ($1,$2,$3,$4,$5,NULLIF($6,'')) RETURNING id,label,rent,room_type,status`, [floor.property_id,floor.id,floor.floor_number,d.label,d.rent,d.roomType]);
  res.status(201).json(room);
}));

r.patch('/rooms/:roomId/floor', wrap(async (req, res) => {
  const { floorId } = z.object({ floorId: z.string().uuid() }).parse(req.body);
  const [room] = await query('SELECT u.id,u.property_id FROM units u JOIN properties p ON p.id=u.property_id WHERE u.id=$1 AND p.landlord_id=$2', [req.params.roomId,req.user!.id]);
  if (!room) return res.status(404).json({ error: 'Room not found.' });
  const [floor] = await query('SELECT id,floor_number FROM property_floors WHERE id=$1 AND property_id=$2', [floorId,room.property_id]);
  if (!floor) return res.status(400).json({ error: 'Choose a floor from the same property.' });
  await query('UPDATE units SET floor_id=$1,floor=$2 WHERE id=$3', [floor.id,floor.floor_number,room.id]);
  res.json({ ok: true });
}));

r.patch('/rooms/:roomId', wrap(async (req, res) => {
  const d = z.object({ label: z.string().trim().min(1).max(80), rent: z.number().int().positive(), roomType: z.string().trim().max(40).optional().default('') }).parse(req.body);
  const [room] = await query('SELECT u.id,u.property_id FROM units u JOIN properties p ON p.id=u.property_id WHERE u.id=$1 AND p.landlord_id=$2', [req.params.roomId,req.user!.id]);
  if (!room) return res.status(404).json({ error: 'Room not found.' });
  const [duplicate] = await query('SELECT id FROM units WHERE property_id=$1 AND lower(label)=lower($2) AND id<>$3', [room.property_id,d.label,room.id]);
  if (duplicate) return res.status(409).json({ error: 'A room with this name already exists in the property.' });
  await query("UPDATE units SET label=$1,rent=$2,room_type=NULLIF($3,'') WHERE id=$4", [d.label,d.rent,d.roomType,room.id]);
  res.json({ ok: true });
}));

list('/bookings', `
  SELECT b.id, b.guest_name AS guest, p.name AS property, b.move_in, b.amount, b.status
    FROM bookings b JOIN properties p ON p.id=b.property_id WHERE b.landlord_id=$1 ORDER BY b.move_in`);

r.post('/bookings', wrap(async (req, res) => {
  const d = z.object({
    guestName: z.string().min(2), propertyId: z.string().uuid(),
    unitId: z.string().uuid().optional(), moveIn: z.string(), amount: z.number().int().positive(),
  }).parse(req.body);
  const [property] = await query('SELECT id FROM properties WHERE id=$1 AND landlord_id=$2', [d.propertyId, req.user!.id]);
  if (!property) return res.status(404).json({ error: 'Property not found.' });
  const [booking] = await query(
    `INSERT INTO bookings (landlord_id,property_id,unit_id,guest_name,move_in,amount)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING id,guest_name,move_in,amount,status`,
    [req.user!.id, d.propertyId, d.unitId ?? null, d.guestName, d.moveIn, d.amount]);
  res.status(201).json(booking);
}));

r.patch('/bookings/:id/approve', wrap(async (req, res) => {
  const [b] = await query(`UPDATE bookings SET status='approved' WHERE id=$1 AND landlord_id=$2 RETURNING id`, [req.params.id, req.user!.id]);
  b ? res.json(b) : res.status(404).json({ error: 'Booking not found.' });
}));

list('/check-ins', `
  SELECT t.id, u.full_name AS tenant, un.label AS room, t.move_in AS check_in, t.kyc_status AS kyc, t.agreement
    FROM tenancies t JOIN users u ON u.id=t.tenant_id JOIN units un ON un.id=t.unit_id
   WHERE t.landlord_id=$1 ORDER BY t.move_in DESC`);

list('/available', `
  SELECT un.id, p.name AS property, p.type, un.label AS unit, un.rent, un.floor, un.room_type, un.bed_statuses,
         un.status AS unit_status,
         CASE WHEN t.status IN ('active','overdue') THEN 'occupied' WHEN t.status='notice' THEN 'notice'
              WHEN b.status='pending' THEN 'request pending' WHEN b.status='approved' THEN 'booked' ELSE un.status END AS status,
         b.status AS booking_status, b.guest_name AS booking_guest, b.move_in AS booking_move_in,
         t.status AS tenancy_status
    FROM units un JOIN properties p ON p.id=un.property_id
    LEFT JOIN LATERAL (SELECT status,guest_name,move_in FROM bookings WHERE unit_id=un.id AND status IN ('pending','approved') ORDER BY move_in LIMIT 1) b ON true
    LEFT JOIN LATERAL (SELECT status FROM tenancies WHERE unit_id=un.id AND status<>'ended' ORDER BY move_in DESC LIMIT 1) t ON true
   WHERE p.landlord_id=$1 ORDER BY p.name, un.label`);

r.patch('/units/:unitId/availability', wrap(async (req, res) => {
  const { status } = z.object({ status: z.enum(['available','occupied','notice','blocked']) }).parse(req.body);
  const [unit] = await query('SELECT un.id FROM units un JOIN properties p ON p.id=un.property_id WHERE un.id=$1 AND p.landlord_id=$2', [req.params.unitId,req.user!.id]);
  if (!unit) return res.status(404).json({ error: 'Room not found.' });
  const [booking] = await query("SELECT id FROM bookings WHERE unit_id=$1 AND status IN ('pending','approved') LIMIT 1", [unit.id]);
  if (booking) return res.status(409).json({ error: 'This room has an active booking. Update or cancel the booking before changing availability.' });
  const [tenancy] = await query("SELECT status FROM tenancies WHERE unit_id=$1 AND status<>'ended' ORDER BY move_in DESC LIMIT 1", [unit.id]);
  if (tenancy && !['occupied','notice'].includes(status)) return res.status(409).json({ error: 'This room has an active tenancy and cannot be marked available or blocked.' });
  await query(`UPDATE units SET status=$1,
                      bed_statuses=CASE WHEN cardinality(bed_statuses)>0 THEN array_fill($1::text,ARRAY[cardinality(bed_statuses)]) ELSE ARRAY[$1]::text[] END
                WHERE id=$2`, [status,unit.id]);
  res.json({ ok: true, status });
}));

list('/tenants', `
  SELECT t.id, u.full_name AS name, u.phone, u.email, p.name AS property, un.label AS room,
         t.rent, u.trust_score AS trust, t.status, t.move_in AS joined,
         t.agreement, t.kyc_status AS kyc,
         COALESCE((SELECT string_agg(x.payment_label, ' · ' ORDER BY x.created_at DESC) FROM
                    (SELECT to_char(COALESCE(pay.paid_on,pay.created_at::date),'Mon') || ' ' || initcap(pay.status) AS payment_label, pay.created_at
                       FROM payments pay WHERE pay.tenancy_id=t.id AND pay.removed_at IS NULL ORDER BY pay.created_at DESC LIMIT 3) x), 'No payments yet') AS recent_payments
    FROM tenancies t JOIN users u ON u.id=t.tenant_id JOIN properties p ON p.id=t.property_id JOIN units un ON un.id=t.unit_id
   WHERE t.landlord_id=$1 AND t.status <> 'ended' ORDER BY u.full_name`);

list('/documents', `
  SELECT d.id, d.name, d.document_type, d.mime_type, d.data_url, d.created_at,
         u.full_name AS tenant, u.email, p.name AS property, un.label AS room
    FROM tenant_documents d
    JOIN tenancies t ON t.id=d.tenancy_id
    JOIN users u ON u.id=d.tenant_id
    JOIN properties p ON p.id=t.property_id
    JOIN units un ON un.id=t.unit_id
   WHERE t.landlord_id=$1
   ORDER BY d.created_at DESC`);

r.get('/documents/mine', wrap(async (req, res) => {
  res.json(await query(`
    SELECT id, original_name AS name, 'Document' AS document_type, purpose, mime_type, created_at, '/api/uploads/' || id AS data_url
      FROM uploads
     WHERE owner_id=$1 AND purpose='document'
     ORDER BY created_at DESC`, [req.user!.id]));
}));

r.post('/documents', wrap(async (req, res) => {
  const d = z.object({
    uploadId: z.string().uuid(),
    name: z.string().trim().min(1).max(160),
    documentType: z.string().trim().min(2).max(60),
  }).parse(req.body);
  if (!(await ownedUpload(d.uploadId, req.user!.id, ['document']))) {
    return res.status(400).json({ error: 'Upload the document again.' });
  }
  res.status(201).json({
    id: d.uploadId,
    name: d.name,
    document_type: d.documentType,
  });
}));

list('/issues', `
  SELECT i.id, i.title AS issue, i.description, u.full_name AS tenant, i.priority, i.created_at AS raised, i.status,
         i.resolution_note, i.estimated_resolution_days
    FROM issues i JOIN users u ON u.id=i.tenant_id WHERE i.landlord_id=$1 ORDER BY i.created_at DESC`);

r.patch('/issues/:id', wrap(async (req, res) => {
  const d = z.object({
    status: z.enum(['open', 'pending', 'resolved']),
    resolutionNote: z.string().trim().max(1000).default(''),
    estimatedResolutionDays: z.number().int().min(1).max(365).nullable().default(null),
  }).parse(req.body);
  const [i] = await query(
    `UPDATE issues SET status=$1,resolution_note=$2,estimated_resolution_days=$3
      WHERE id=$4 AND landlord_id=$5 RETURNING id,status,resolution_note,estimated_resolution_days`,
    [d.status, d.resolutionNote, d.status === 'resolved' ? null : d.estimatedResolutionDays, req.params.id, req.user!.id]);
  i ? res.json(i) : res.status(404).json({ error: 'Issue not found.' });
}));

list('/notices', `SELECT id, title, title AS notice, audience, notice_date AS date, status FROM notices WHERE landlord_id=$1 ORDER BY notice_date DESC`);

r.post('/notices', wrap(async (req, res) => {
  const d = z.object({
    title: z.string().min(3), audience: z.string().default('All tenants'),
    status: z.enum(['draft', 'scheduled', 'sent']).default('sent'), date: z.string().optional(),
  }).parse(req.body);
  const [n] = await query(
    `INSERT INTO notices (landlord_id,title,audience,status,notice_date) VALUES ($1,$2,$3,$4,COALESCE($5::date,CURRENT_DATE)) RETURNING *`,
    [req.user!.id, d.title, d.audience, d.status, d.date ?? null]);
  res.status(201).json(n);
}));

r.patch('/notices/:id', wrap(async (req,res) => {
  const d=z.object({title:z.string().trim().min(3).max(160),audience:z.string().trim().min(1).max(120),date:z.string().min(1),status:z.enum(['draft','scheduled','sent'])}).parse(req.body);
  const [notice]=await query(`UPDATE notices SET title=$1,audience=$2,notice_date=$3::date,status=$4 WHERE id=$5 AND landlord_id=$6 RETURNING id`,[d.title,d.audience,d.date,d.status,req.params.id,req.user!.id]);
  notice ? res.json(notice) : res.status(404).json({error:'Notice not found.'});
}));

r.delete('/notices/:id', wrap(async (req,res) => {
  const [notice]=await query(`DELETE FROM notices WHERE id=$1 AND landlord_id=$2 RETURNING id`,[req.params.id,req.user!.id]);
  notice ? res.json({ok:true}) : res.status(404).json({error:'Notice not found.'});
}));

list('/checkouts', `
  SELECT t.id, u.full_name AS tenant, un.label AS room, t.notice_given, t.checkout_date AS checkout, 'pending' AS status
    FROM tenancies t JOIN users u ON u.id=t.tenant_id JOIN units un ON un.id=t.unit_id
   WHERE t.landlord_id=$1 AND t.checkout_date IS NOT NULL ORDER BY t.checkout_date`);

list('/payments', `
  SELECT p.id, COALESCE(u.full_name, p.guest_name) AS tenant, p.for_label AS "for", p.amount, p.paid_on AS date, p.due_on, p.status, p.late_fee_override,
         COALESCE(p.late_fee_override, CASE WHEN p.status='overdue' AND CURRENT_DATE > COALESCE(p.due_on,p.created_at::date)+COALESCE(policy.grace_days,0) THEN COALESCE(policy.late_fee,0) ELSE 0 END) AS late_fee,
         CASE WHEN p.late_fee_override IS NOT NULL THEN p.late_fee_applied_on
              WHEN policy.late_fee > 0 AND p.status IN ('upcoming','pending','overdue')
              THEN COALESCE(p.due_on,p.created_at::date)+COALESCE(policy.grace_days,0)+1 ELSE NULL END AS late_fee_date,
         p.amount + COALESCE(p.late_fee_override, CASE WHEN p.status='overdue' AND CURRENT_DATE > COALESCE(p.due_on,p.created_at::date)+COALESCE(policy.grace_days,0) THEN COALESCE(policy.late_fee,0) ELSE 0 END) AS total_due
    FROM payments p LEFT JOIN users u ON u.id=p.tenant_id LEFT JOIN landlord_payment_policies policy ON policy.landlord_id=p.landlord_id
   WHERE p.landlord_id=$1 AND p.removed_at IS NULL ORDER BY p.created_at DESC`);

r.get('/late-fee-policy', wrap(async (req, res) => {
  const [policy] = await query('SELECT late_fee,grace_days FROM landlord_payment_policies WHERE landlord_id=$1', [req.user!.id]);
  res.json(policy ?? { late_fee: 0, grace_days: 0 });
}));

r.put('/late-fee-policy', wrap(async (req, res) => {
  const d = z.object({ lateFee: z.number().int().min(0).max(100000), graceDays: z.number().int().min(0).max(90) }).parse(req.body);
  const [policy] = await query(
    `INSERT INTO landlord_payment_policies (landlord_id,late_fee,grace_days,updated_at) VALUES ($1,$2,$3,now())
     ON CONFLICT (landlord_id) DO UPDATE SET late_fee=EXCLUDED.late_fee,grace_days=EXCLUDED.grace_days,updated_at=now()
     RETURNING late_fee,grace_days`, [req.user!.id,d.lateFee,d.graceDays]);
  res.json(policy);
}));

r.get('/wallet', wrap(async (req, res) => {
  const [wallet] = await query(
    `SELECT COALESCE(SUM(amount) FILTER (WHERE status='paid'),0)::int AS collected,
            COALESCE(SUM(amount) FILTER (WHERE status='awaiting_approval'),0)::int AS awaiting_approval,
            COUNT(*) FILTER (WHERE status='paid')::int AS paid_count
       FROM payments WHERE landlord_id=$1 AND removed_at IS NULL`, [req.user!.id]);
  res.json(wallet);
}));

r.delete('/payments/:id', wrap(async (req, res) => {
  const [payment] = await query(
    `UPDATE payments SET removed_at=now()
      WHERE id=$1 AND landlord_id=$2 AND removed_at IS NULL RETURNING id`, [req.params.id,req.user!.id]);
  payment ? res.json({ ok: true }) : res.status(404).json({ error: 'Payment not found or already removed.' });
}));

r.put('/payments/:id/late-fee', wrap(async (req, res) => {
  const id = z.string().uuid().parse(req.params.id);
  const { amount } = z.object({ amount: z.number().int().min(0).max(100000).nullable() }).parse(req.body);
  const [payment] = await query(
    `UPDATE payments SET late_fee_override=$3::int,
       late_fee_applied_on=CASE WHEN $3::int IS NULL OR $3::int=0 THEN NULL ELSE CURRENT_DATE END
      WHERE id=$1 AND landlord_id=$2 AND removed_at IS NULL AND status IN ('upcoming','pending','overdue')
      RETURNING id,late_fee_override,late_fee_applied_on`, [id,req.user!.id,amount]);
  payment ? res.json(payment) : res.status(404).json({ error: 'Unpaid payment not found.' });
}));

list('/invoices', `
  SELECT i.id, i.invoice_no AS invoice, i.service_description AS details, i.amount, i.gst_pct,
         i.issued_on AS date, i.status, i.supplier_name, i.supplier_address, i.supplier_gstin, i.supplier_state,
         i.supplier_state_code, i.recipient_address, i.recipient_gstin, i.recipient_state, i.recipient_state_code,
         i.service_description, i.sac_code, u.full_name AS landlord, u.email, u.phone
    FROM invoices i JOIN users u ON u.id=i.landlord_id WHERE i.landlord_id=$1 ORDER BY i.issued_on DESC`);

list('/payment-approvals', `
  SELECT p.id, COALESCE(u.full_name, p.guest_name) AS tenant, p.amount, p.mode, p.screenshot
    FROM payments p LEFT JOIN users u ON u.id=p.tenant_id
   WHERE p.landlord_id=$1 AND p.removed_at IS NULL AND p.status='awaiting_approval' ORDER BY p.created_at`);

r.post('/payment-approvals/:id/approve', wrap(async (req, res) => {
  const [p] = await query(
    `UPDATE payments SET status='paid', paid_on=CURRENT_DATE,
            receipt_no='RC-' || lpad((floor(random()*9000)+1000)::int::text,4,'0')
      WHERE id=$1 AND landlord_id=$2 AND removed_at IS NULL AND status='awaiting_approval'
      RETURNING id,receipt_no,tenancy_id,tenant_id,
                created_at::date <= COALESCE(due_on,created_at::date) AS on_time`,
    [req.params.id, req.user!.id]);
  if (!p) return res.status(404).json({ error: 'Payment not found or already approved.' });
  if (p.tenancy_id) await query(`UPDATE tenancies SET status='active' WHERE id=$1 AND status='overdue'`, [p.tenancy_id]);
  if (p.tenant_id) await awardRewardPoints(p.tenant_id,'payment',p.id,p.on_time ? 10 : -10);
  res.json(p);
}));

// Send the tenant a WhatsApp reminder for one unpaid payment.
r.post('/payments/:id/remind', wrap(async (req, res) => {
  const id = z.string().uuid().parse(req.params.id);
  const result = await sendManualReminder(id, req.user!.id);
  if ('error' in result) return res.status(result.status).json({ error: result.error });
  res.json({ ok: true });
}));

list('/reminders', `
  SELECT r.id, u.full_name AS tenant, p.for_label, p.amount, r.kind, r.status, r.sent_at
    FROM payment_reminders r JOIN payments p ON p.id=r.payment_id LEFT JOIN users u ON u.id=p.tenant_id
   WHERE p.landlord_id=$1 ORDER BY r.sent_at DESC LIMIT 200`);

list('/expenses', `
  SELECT e.id, e.property_id, e.category, p.name AS property, e.amount, e.spent_on AS date
    FROM expenses e JOIN properties p ON p.id=e.property_id WHERE e.landlord_id=$1 ORDER BY e.spent_on DESC`);

r.post('/expenses', wrap(async (req, res) => {
  const d = z.object({ propertyId: z.string().uuid(), category: z.string().min(2), amount: z.number().int().positive(), date: z.string().optional() }).parse(req.body);
  const [e] = await query(
    `INSERT INTO expenses (landlord_id,property_id,category,amount,spent_on) VALUES ($1,$2,$3,$4,COALESCE($5::date,CURRENT_DATE)) RETURNING *`,
    [req.user!.id, d.propertyId, d.category, d.amount,d.date ?? null]);
  res.status(201).json(e);
}));

r.put('/expenses/:id', wrap(async (req,res) => {
  const d=z.object({propertyId:z.string().uuid(),category:z.string().trim().min(2),amount:z.number().int().positive(),date:z.string()}).parse(req.body);
  const [e]=await query(`UPDATE expenses SET property_id=$1,category=$2,amount=$3,spent_on=$4 WHERE id=$5 AND landlord_id=$6 RETURNING id`,[d.propertyId,d.category,d.amount,d.date,req.params.id,req.user!.id]);
  e ? res.json(e) : res.status(404).json({error:'Expense not found.'});
}));

list('/bills', `
  SELECT b.id, b.bill, p.name AS property, u.full_name AS tenant, b.amount, b.due_on AS due, b.status
    FROM bills b JOIN properties p ON p.id=b.property_id LEFT JOIN users u ON u.id=b.tenant_id WHERE b.landlord_id=$1 ORDER BY b.due_on`);

r.get('/bill-uploads',wrap(async(req,res)=>res.json(await query(`SELECT x.id,x.bill_type,'/api/uploads/'||x.upload_id AS file,x.created_at AS uploaded,u.full_name AS tenant,p.name AS property FROM tenant_bill_uploads x JOIN users u ON u.id=x.tenant_id JOIN tenancies t ON t.id=x.tenancy_id JOIN properties p ON p.id=t.property_id WHERE x.landlord_id=$1 ORDER BY x.created_at DESC`,[req.user!.id]))));
r.post('/bills',wrap(async(req,res)=>{
  const d=z.object({tenantId:z.string().uuid(),bill:z.string().trim().min(2).max(120),amount:z.number().int().positive(),due:z.string(),uploadedBillId:z.string().uuid().optional()}).parse(req.body);
  const [stay]=await query(`SELECT id,property_id FROM tenancies WHERE tenant_id=$1 AND landlord_id=$2 AND status<>'ended' ORDER BY move_in DESC LIMIT 1`,[d.tenantId,req.user!.id]);
  if(!stay) return res.status(404).json({error:'Active tenant not found.'});
  if(d.uploadedBillId){const [upload]=await query(`SELECT id FROM tenant_bill_uploads WHERE id=$1 AND tenant_id=$2 AND landlord_id=$3`,[d.uploadedBillId,d.tenantId,req.user!.id]);if(!upload)return res.status(404).json({error:'Tenant bill upload not found.'});}
  const [bill]=await query(`INSERT INTO bills(landlord_id,property_id,tenant_id,uploaded_bill_id,bill,amount,due_on,status) VALUES($1,$2,$3,$4,$5,$6,$7,'pending') RETURNING id,bill,amount,due_on AS due,status`,[req.user!.id,stay.property_id,d.tenantId,d.uploadedBillId??null,d.bill,d.amount,d.due]);
  res.status(201).json(bill);
}));

list('/electricity', `
  SELECT id, unit_label AS unit, previous, current, (current-previous) AS units, ((current-previous)*rate) AS amount
    FROM electricity_readings WHERE landlord_id=$1 ORDER BY read_on DESC`);

r.post('/electricity', wrap(async (req, res) => {
  const d = z.object({ unitId: z.string().uuid(), previous: z.number().int().min(0), current: z.number().int().min(1), rate: z.number().int().positive() }).parse(req.body);
  if (d.current < d.previous) return res.status(400).json({ error: 'Current meter reading must be at least the previous reading.' });
  const [room] = await query(`SELECT un.label FROM units un JOIN properties p ON p.id=un.property_id WHERE un.id=$1 AND p.landlord_id=$2`, [d.unitId,req.user!.id]);
  if (!room) return res.status(404).json({ error: 'Room not found in your properties.' });
  const [reading] = await query(
    `INSERT INTO electricity_readings (landlord_id,unit_label,previous,current,rate)
     VALUES ($1,$2,$3,$4,$5) RETURNING id,unit_label AS unit,previous,current,(current-previous) AS units,((current-previous)*rate) AS amount,read_on`,
    [req.user!.id,room.label,d.previous,d.current,d.rate]);
  res.status(201).json(reading);
}));

// Trust score lookup: any tenant on the platform, limited to non-sensitive fields.
r.get('/trust-check', wrap(async (req, res) => {
  const q = String(req.query.q ?? '').trim();
  const rows = await query(
    `SELECT u.id, u.full_name AS name, COALESCE(p.name,'Not currently renting') AS property,
            t.rent, u.trust_score AS trust, COALESCE(t.status,'active') AS status
       FROM users u
       LEFT JOIN LATERAL (SELECT * FROM tenancies WHERE tenant_id=u.id AND status<>'ended' ORDER BY move_in DESC LIMIT 1) t ON true
       LEFT JOIN properties p ON p.id=t.property_id
      WHERE u.role='tenant' AND ($1 = '' OR u.full_name ILIKE '%'||$1||'%' OR u.phone = $1 OR u.email ILIKE $1)
      ORDER BY u.full_name LIMIT 25`, [q]);
  res.json(rows);
}));

r.get('/packages', wrap(async (req, res) => {
  const [sub] = await query('SELECT plan, auto_pay, renews_on, active FROM subscriptions WHERE landlord_id=$1', [req.user!.id]);
  res.json({
    current: sub ?? null,
    plans: [
      { name: 'Silver', price: 2999, features: ['1 property', 'Rent tracking', 'Digital agreements'] },
      { name: 'Gold', price: 4999, features: ['5 properties', 'Auto payment reminders', 'Trust score reports', 'GST invoices'], popular: true },
      { name: 'Platinum', price: 9999, features: ['Unlimited properties', 'Top property listing', 'Priority support'] },
    ],
  });
}));

r.get('/packages/coupons', wrap(async (_req,res) => {
  const coupons=await query(`SELECT code,description,discount_type,discount_value,expires_on,is_active,CASE WHEN NOT is_active THEN 'locked' WHEN expires_on < CURRENT_DATE THEN 'expired' WHEN usage_limit>0 AND used>=usage_limit THEN 'used up' ELSE 'available' END AS status FROM coupons ORDER BY code`);
  res.json(coupons);
}));

r.post('/packages/coupons/validate', wrap(async (req, res) => {
  const d = z.object({ code: z.string().trim().min(3) }).parse(req.body);
  const [coupon] = await query(
    `SELECT code, offer, discount_type, discount_value, usage_limit, used, per_user_limit,
            is_active, expires_on IS NULL OR expires_on >= CURRENT_DATE AS not_expired,
            usage_limit=0 OR used < usage_limit AS has_uses
       FROM coupons WHERE code=upper($1)`, [d.code]);
  if (!coupon) return res.status(404).json({ error: 'Coupon code was not found.' });
  if (!coupon.is_active) return res.status(400).json({ error: 'This coupon is inactive.' });
  if (!coupon.not_expired) return res.status(400).json({ error: 'This coupon has expired.' });
  if (!coupon.has_uses) return res.status(400).json({ error: 'This coupon has reached its usage limit.' });
  if (Number(coupon.per_user_limit) > 0) {
    const [redemption] = await query('SELECT used_count FROM coupon_redemptions WHERE coupon_id=(SELECT id FROM coupons WHERE code=upper($1)) AND user_id=$2', [d.code, req.user!.id]);
    if (Number(redemption?.used_count ?? 0) >= Number(coupon.per_user_limit)) return res.status(400).json({ error: 'You have reached this coupon’s per-user usage limit.' });
  }
  res.json({ code: coupon.code, offer: coupon.offer, discountType: coupon.discount_type, discountValue: coupon.discount_value });
}));

r.post('/packages', wrap(async (req, res) => {
  const d = z.object({
    plan: z.enum(['Silver', 'Gold', 'Platinum']), couponCode: z.string().trim().min(3).optional(),
  }).parse(req.body);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let coupon: any = null;
    if (d.couponCode) {
      const result = await client.query(
        `SELECT id, code, discount_type, discount_value, usage_limit, used, per_user_limit,
                minimum_purchase_amount, is_active,
                expires_on IS NULL OR expires_on >= CURRENT_DATE AS not_expired
           FROM coupons WHERE code=upper($1) FOR UPDATE`, [d.couponCode]);
      coupon = result.rows[0];
      if (!coupon) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Coupon code was not found.' }); }
      if (!coupon.is_active) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'This coupon is inactive.' }); }
      if (!coupon.not_expired) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'This coupon has expired.' }); }
      if (Number(coupon.usage_limit) > 0 && coupon.used >= coupon.usage_limit) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'This coupon has reached its usage limit.' }); }
      const currentUse = await client.query('SELECT used_count FROM coupon_redemptions WHERE coupon_id=$1 AND user_id=$2 FOR UPDATE', [coupon.id, req.user!.id]);
      if (Number(coupon.per_user_limit) > 0 && Number(currentUse.rows[0]?.used_count ?? 0) >= Number(coupon.per_user_limit)) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'You have reached this coupon’s per-user usage limit.' }); }
      await client.query(`INSERT INTO coupon_redemptions (coupon_id,user_id,used_count,last_used_at) VALUES ($1,$2,1,now())
        ON CONFLICT (coupon_id,user_id) DO UPDATE SET used_count=coupon_redemptions.used_count+1,last_used_at=now()`, [coupon.id, req.user!.id]);
      await client.query('UPDATE coupons SET used=used+1 WHERE id=$1', [coupon.id]);
    }
    const prices: Record<string, number> = { Silver: 2999, Gold: 4999, Platinum: 9999 };
    const price = prices[d.plan];
    if (coupon && price < Number(coupon.minimum_purchase_amount)) { await client.query('ROLLBACK'); return res.status(400).json({ error: `This coupon requires a minimum purchase of ₹${coupon.minimum_purchase_amount}.` }); }
    const discount = coupon
      ? coupon.discount_type === 'percentage' ? Math.round(price * coupon.discount_value / 100) : Math.min(price, coupon.discount_value)
      : 0;
    const result = await client.query(
      `INSERT INTO subscriptions (landlord_id, plan, renews_on, active)
       VALUES ($1,$2,CURRENT_DATE + 30,true)
       ON CONFLICT (landlord_id) DO UPDATE SET plan=$2, renews_on=CURRENT_DATE + 30, active=true RETURNING *`,
      [req.user!.id, d.plan]);
    await client.query('COMMIT');
    res.json({ ...result.rows[0], originalPrice: price, discount, finalPrice: price - discount, couponCode: coupon?.code ?? null });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}));

list('/reviews', `
  SELECT rv.id, u.full_name AS tenant, p.name AS property, rv.rating, rv.comment
    FROM reviews rv JOIN users u ON u.id=rv.tenant_id JOIN properties p ON p.id=rv.property_id
   WHERE rv.landlord_id=$1 ORDER BY rv.id`);

r.get('/reviews/options', wrap(async (req, res) => {
  res.json(await query(`
    SELECT DISTINCT t.tenant_id, u.full_name AS tenant, t.property_id, p.name AS property
      FROM tenancies t
      JOIN users u ON u.id=t.tenant_id
      JOIN properties p ON p.id=t.property_id
     WHERE t.landlord_id=$1
     ORDER BY u.full_name,p.name`, [req.user!.id]));
}));

r.post('/reviews', wrap(async (req, res) => {
  const d = z.object({
    tenantId: z.string().uuid(),
    propertyId: z.string().uuid(),
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().max(1000).optional().default(''),
  }).parse(req.body);

  const [tenancy] = await query(
    'SELECT id FROM tenancies WHERE landlord_id=$1 AND tenant_id=$2 AND property_id=$3 LIMIT 1',
    [req.user!.id, d.tenantId, d.propertyId],
  );
  if (!tenancy) return res.status(403).json({ error: 'You can only review tenants who stayed at your property.' });

  const [existing] = await query(
    'SELECT id FROM reviews WHERE landlord_id=$1 AND tenant_id=$2 AND property_id=$3 LIMIT 1',
    [req.user!.id, d.tenantId, d.propertyId],
  );
  if (existing) return res.status(409).json({ error: 'You have already reviewed this tenant for this property.' });

  const [review] = await query(
    `INSERT INTO reviews (landlord_id,tenant_id,property_id,rating,comment)
     VALUES ($1,$2,$3,$4,NULLIF($5,'')) RETURNING id,rating,comment`,
    [req.user!.id, d.tenantId, d.propertyId, d.rating, d.comment],
  );
  res.status(201).json(review);
}));

export default r;
