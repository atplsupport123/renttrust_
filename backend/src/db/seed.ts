import bcrypt from 'bcryptjs';
import { pool, query } from './pool';

const PASSWORD = 'Password@123';
const DEMO_PHONES: Record<string, string> = {
  'owner@renttrust.com': '9000000001', 'staff@renttrust.com': '9000000011', 'rahul@renttrust.com': '9000000002',
  'meera@renttrust.com': '9000000003', 'vikas@renttrust.com': '9000000004',
  'ananya@gmail.com': '9000000005', 'aman@gmail.com': '9000000006',
  'priya@gmail.com': '9000000007', 'karan@gmail.com': '9000000008',
  'divya@gmail.com': '9000000009', 'sneha@mail.com': '9000000010',
};

async function user(role: string, name: string, email: string, extra: Record<string, unknown> = {}) {
  const hash = await bcrypt.hash(PASSWORD, 10);
  const [u] = await query(
    `INSERT INTO users (role, full_name, phone, email, email_verified, phone_verified, password_hash, city, verification, onboarding, trust_score)
     VALUES ($1,$2,$3,$4,true,true,$5,$6,$7,$8,$9)
     ON CONFLICT (email) DO UPDATE SET full_name=EXCLUDED.full_name, phone=EXCLUDED.phone,
       email_verified=true, phone_verified=true RETURNING id`,
    [role, name, DEMO_PHONES[email] ?? '9000000099', email, hash, extra.city ?? 'Pune', extra.verification ?? 'verified', extra.onboarding ?? 'approved', extra.trust ?? 70]);
  return u.id as string;
}

async function main() {
  await pool.query(`TRUNCATE users, platform_revenue, coupons, blogs RESTART IDENTITY CASCADE`);

  const owner = await user('owner', 'Platform Admin', 'owner@renttrust.com');
  await user('staff', 'Renttrust Staff', 'staff@renttrust.com');
  const rahul = await user('landlord', 'Rahul Sharma', 'rahul@renttrust.com');
  const meera = await user('landlord', 'Meera Joshi', 'meera@renttrust.com', { onboarding: 'pending' });
  await user('landlord', 'Vikas Rana', 'vikas@renttrust.com');
  const ananya = await user('tenant', 'Ananya Verma', 'ananya@gmail.com', { trust: 86 });
  const aman = await user('tenant', 'Aman Gupta', 'aman@gmail.com', { trust: 86 });
  const priya = await user('tenant', 'Priya Nair', 'priya@gmail.com', { trust: 92 });
  const karan = await user('tenant', 'Karan Mehta', 'karan@gmail.com', { trust: 64 });
  const divya = await user('tenant', 'Divya Singh', 'divya@gmail.com', { trust: 78 });
  const sneha = await user('tenant', 'Sneha Rao', 'sneha@mail.com', { verification: 'pending', trust: 70 });

  const prop = async (name: string, type: string, live: boolean, rating: number, rent: number) =>
    (await query(`INSERT INTO properties (landlord_id,name,type,city,is_live,rating,base_rent) VALUES ($1,$2,$3,'Pune',$4,$5,$6) RETURNING id`,
      [rahul, name, type, live, rating, rent]))[0].id as string;
  const greenNest = await prop('Green Nest PG', 'PG', true, 4.7, 8500);
  const campus = await prop('Campus Hostel', 'Hostel', true, 4.5, 6200);
  const skyline = await prop('Skyline Apt', 'Apartment', true, 4.6, 21000);
  const lotus = await prop('Lotus Rooms', 'Rooms', true, 4.2, 7000);

  const unit = async (p: string, label: string, rent: number, status: string, floor: number, roomType: string, beds: string[]) =>
    (await query('INSERT INTO units (property_id,label,rent,status,floor,room_type,bed_statuses) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id', [p,label,rent,status,floor,roomType,beds]))[0].id as string;
  const u101 = await unit(greenNest, 'Room 101', 8500, 'occupied', 1, 'Double', ['occupied','available']);
  const u102 = await unit(greenNest, 'Room 102', 8500, 'occupied', 1, 'Triple', ['occupied','occupied','booked']);
  const u103 = await unit(campus, 'Room 103', 6200, 'available', 1, 'Single', ['available']);
  const u104 = await unit(campus, 'Room 104', 6200, 'available', 1, 'Double', ['booked','booked']);
  const u201 = await unit(skyline, 'Room 201', 21000, 'occupied', 2, 'Four sharing AC', ['occupied','occupied','available','booked']);
  await unit(skyline, 'Room 202', 21000, 'available', 2, 'Double', ['available','available']);
  const u203 = await unit(lotus, 'Room 203', 7000, 'occupied', 2, 'Single', ['occupied']);
  const ten = async (t: string, p: string, un: string, rent: number, status: string, moveIn: string, extra = '') =>
    (await query(
      `INSERT INTO tenancies (tenant_id,landlord_id,property_id,unit_id,rent,move_in,kyc_status,agreement,status,auto_pay,notice_given,checkout_date)
       VALUES ($1,$2,$3,$4,$5,$6,'verified','signed',$7,$8,${extra ? "CURRENT_DATE - 25, CURRENT_DATE + 4" : 'NULL, NULL'}) RETURNING id`,
      [t, rahul, p, un, rent, moveIn, status, t === ananya]))[0].id as string;
  const tAnanya = await ten(ananya, greenNest, u101, 8500, 'active', '2026-06-01');
  await ten(karan, greenNest, u102, 8500, 'overdue', '2026-03-01', 'notice');
  await ten(divya, greenNest, u102, 8500, 'active', '2026-04-01');
  await ten(priya, skyline, u201, 21000, 'active', '2026-02-01');
  await ten(aman, skyline, u201, 21000, 'active', '2026-05-01');
  await ten(sneha, lotus, u203, 7000, 'active', '2026-07-01');

  // Sample tenant-side uploads so Landlord > Tenant Documents has demo records.
  const samplePdf = 'data:application/pdf;base64,JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgMiAwIFIgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL1R5cGUgL1BhZ2VzIC9LaWRzIFszIDAgUl0gL0NvdW50IDEgPj4KZW5kb2JqCjMgMCBvYmoKPDwgL1R5cGUgL1BhZ2UgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCAzMDAgMTYwXSAvUmVzb3VyY2VzIDw8IC9Gb250IDw8IC9GMSA1IDAgUiA+PiA+PiAvQ29udGVudHMgNCAwIFIgPj4KZW5kb2JqCjQgMCBvYmoKPDwgL0xlbmd0aCAxMjggPj4Kc3RyZWFtCkJUIC9GMSAxNCBUZiAyNSAxMTAgVGQgKFJlbnR0cnVzdCBkZW1vIHRlbmFudCBkb2N1bWVudCkgVGogMCAtMjUgVGQgL0YxIDEwIFRmIChTYW1wbGUgb25seSAtIG5vdCBhIHJlYWwgaWRlbnRpdHkgZG9jdW1lbnQpIFRqIEVUCmVuZHN0cmVhbQplbmRvYmoKNSAwIG9iago8PCAvVHlwZSAvRm9udCAvU3VidHlwZSAvVHlwZTEgL0Jhc2VGb250IC9IZWx2ZXRpY2EgPj4KZW5kb2JqCnhyZWYKMCA2CjAwMDAwMDAwMDAgNjU1MzUgZiAKMDAwMDAwMDAwOSAwMDAwMCBuIAowMDAwMDAwMDU4IDAwMDAwIG4gCjAwMDAwMDAxMTUgMDAwMDAgbiAKMDAwMDAwMDI0MSAwMDAwMCBuIAowMDAwMDAwNDIwIDAwMDAwIG4gCnRyYWlsZXIKPDwgL1NpemUgNiAvUm9vdCAxIDAgUiA+PgpzdGFydHhyZWYKNDkwCiUlRU9G';
  await query(`INSERT INTO tenant_documents(tenancy_id,tenant_id,name,document_type,mime_type,data_url) VALUES
    ($1,$2,'Sample identity document (demo)','Identity proof','application/pdf',$3),
    ($1,$2,'Sample address proof (demo)','Address proof','application/pdf',$3)`,[tAnanya,ananya,samplePdf]);

  // Payment history: Ananya has paid Aug-Nov; others paid this month except Karan.
  const pay = (tenancy: string | null, tenant: string, label: string, amt: number, mode: string, monthsAgo: number, status: string, rc?: string) =>
    query(`INSERT INTO payments (tenancy_id,tenant_id,landlord_id,for_label,amount,mode,paid_on,status,receipt_no,created_at)
           VALUES ($1,$2,$3,$4,$5,$6, CASE WHEN $7::text='paid' THEN date_trunc('month',CURRENT_DATE) - ($8::text || ' months')::interval + interval '4 days' END, $7, $9,
                   date_trunc('month',CURRENT_DATE) - ($8::text || ' months')::interval + interval '4 days')`,
      [tenancy, tenant, rahul, label, amt, mode, status, String(monthsAgo), rc ?? null]);
  for (let i = 3; i >= 0; i--) {
    await pay(tAnanya, ananya, `Rent ${['Aug', 'Sep', 'Oct', 'Nov'][3 - i]}`, 8500, i % 2 ? 'UPI' : 'Auto Pay', i, 'paid', `RC-${1042 - i * 50}`);
  }
  await pay(null, priya, 'Rent Nov', 21000, 'UPI', 0, 'paid', 'RC-1043');
  await pay(null, divya, 'Rent Nov', 7000, 'UPI', 0, 'paid', 'RC-1044');
  await pay(null, karan, 'Rent Nov', 6200, 'UPI', 0, 'overdue');
  for (let m = 1; m <= 5; m++) await pay(null, priya, 'Rent', 21000 * (0.9 + m / 20) | 0, 'UPI', m, 'paid');
  await query(`INSERT INTO payments (tenant_id,landlord_id,guest_name,for_label,amount,mode,screenshot,status)
               VALUES ($1,$2,'Sneha Rao','Advance',6200,'UPI','payment.png','awaiting_approval'),
                      (NULL,$2,'Rohit Jain','Advance',21000,'Bank transfer','utr_8841.png','awaiting_approval'),
                      (NULL,$2,'Isha Patel','Advance',7000,'UPI','upi_shot.png','awaiting_approval')`, [sneha, rahul]);
  // Platform gateway transactions for the owner payments page.
  await query(`INSERT INTO payments (landlord_id,for_label,amount,gateway,txn_id,status,created_at) VALUES
    ($1,'Rent Nov',8500,'Razorpay','TXN-88412','paid',now()),($1,'Rent Nov',21000,'Razorpay','TXN-88413','paid',now()),
    ($1,'Advance',6200,'UPI','TXN-88414','pending',now()),($1,'Advance',7000,'Razorpay','TXN-88415','failed',now())`, [rahul]);

  await query(`INSERT INTO bookings (landlord_id,property_id,guest_name,move_in,amount,status) VALUES
    ($1,$2,'Aman Gupta',CURRENT_DATE+5,8500,'approved'),($1,$3,'Sneha Rao',CURRENT_DATE+9,6200,'pending'),
    ($1,$4,'Rohit Jain',CURRENT_DATE+14,21000,'pending'),($1,$5,'Isha Patel',CURRENT_DATE+19,7000,'approved')`,
    [rahul, greenNest, campus, skyline, lotus]);
  await query(`INSERT INTO issues (landlord_id,tenant_id,title,priority,status,created_at) VALUES
    ($1,$2,'Water leakage in bathroom','high','open',now()-interval '2 hours'),
    ($1,$3,'WiFi not working','low','pending',now()-interval '1 day'),
    ($1,$4,'Fan repair','low','resolved',now()-interval '3 days')`, [rahul, ananya, priya, divya]);
  await query(`INSERT INTO notices (landlord_id,title,audience,notice_date,status) VALUES
    ($1,'Water supply off 10am-1pm','All tenants',CURRENT_DATE-1,'sent'),
    ($1,'Rent due reminder','Overdue tenants',CURRENT_DATE+2,'scheduled'),
    ($1,'Fire safety drill','Hostel',CURRENT_DATE+6,'draft')`, [rahul]);
  await query(`INSERT INTO expenses (landlord_id,property_id,category,amount,spent_on) VALUES
    ($1,$2,'Plumbing',2400,CURRENT_DATE-6),($1,$3,'Cleaning staff',9000,CURRENT_DATE-25),($1,$3,'Groceries (mess)',14800,CURRENT_DATE-11)`, [rahul, greenNest, campus]);
  await query(`INSERT INTO bills (landlord_id,property_id,bill,amount,due_on,status) VALUES
    ($1,$2,'Water',1200,CURRENT_DATE+4,'paid'),($1,$3,'Internet',1499,CURRENT_DATE+6,'pending'),($1,$4,'Maintenance',3000,CURRENT_DATE+9,'pending')`,
    [rahul, greenNest, skyline, lotus]);
  await query(`INSERT INTO electricity_readings (landlord_id,unit_label,previous,current) VALUES
    ($1,'Room 204',1240,1318),($1,'Room 101',980,1041),($1,'Apt 3B',2210,2390)`, [rahul]);
  await query(`INSERT INTO reviews (landlord_id,tenant_id,property_id,rating,comment) VALUES
    ($1,$2,$5,5,'Clean rooms, quick support'),($1,$3,$6,4,'Good value, quiet area'),($1,$4,$7,5,'Smooth digital agreement')`,
    [rahul, aman, divya, priya, greenNest, lotus, skyline]);
  await query(`INSERT INTO subscriptions (landlord_id,plan,renews_on) VALUES ($1,'Gold','2026-12-12')`, [rahul]);
  await query(`INSERT INTO saved_properties (tenant_id,property_id) SELECT $1, id FROM properties LIMIT 3`, [ananya]);
  await query(`INSERT INTO messages (sender_id,receiver_id,body,created_at) VALUES
    ($1,$2,'Hi, payment will be done today.',now()-interval '1 hour'),($2,$1,'Thanks! Please upload the screenshot.',now()-interval '50 minutes'),
    ($3,$2,'Thanks!',now()-interval '1 day'),
    ($4,$2,'Hi Rahul, could you please share the latest electricity bill?',now()-interval '35 minutes'),
    ($2,$4,'Sure, I will upload it here shortly.',now()-interval '20 minutes')`, [karan, rahul, priya, ananya]);

  // Owner-side data
  await query(`INSERT INTO coupons (code,offer,discount_type,discount_value,used,usage_limit,expires_on,is_active) VALUES
    ('WELCOME10','10% off first month','percentage',10,182,500,'2026-12-31',false),
    ('TRUST200','₹200 off for score 80+','fixed',200,64,250,'2027-01-15',false),
    ('FEST50','₹50 off','fixed',50,300,500,'2026-11-10',false)`);
  await query(`INSERT INTO refunds (ref_no,user_id,amount,reason) VALUES ('RF-210',$1,2000,'Booking cancelled'),('RF-211',$2,5000,'Duplicate payment')`, [sneha, aman]);
  await query(`INSERT INTO invoices (invoice_no,landlord_id,amount,issued_on,status) VALUES
    ('INV-2026-401',$1,4999,'2026-11-01','paid'),('INV-2026-402',$2,2999,'2026-11-03','pending')`, [rahul, meera]);
  await query(`INSERT INTO blogs (title,published_on,status) VALUES
    ('How to verify a tenant in 5 minutes','2026-11-20','published'),('PG rent agreement guide',NULL,'draft'),('Smart autopay for landlords',NULL,'draft')`);
  await query(`INSERT INTO support_chats (user_id,last_message,updated_at,status) VALUES
    ($1,'Payment not reflecting',now()-interval '5 minutes','open'),($2,'Need help with listing',now()-interval '1 hour','open'),($3,'Thanks!',now()-interval '1 day','closed')`,
    [karan, meera, priya]);
  await query(`INSERT INTO pending_changes (requested_by,request,type) VALUES
    ($1,'Rent change ₹8,500 → ₹9,000','Property'),($2,'New listing: Sky Heights','Listing'),($1,'Photo update','Property')`, [rahul, meera]);
  const base = { 'Landlord subscriptions': 920000, 'Top listing ads': 410000, Commissions: 530000 } as Record<string, number>;
  for (const [src, amt] of Object.entries(base)) {
    for (let m = 0; m < 6; m++) {
      const factor = 1 - m * 0.09;
      await query(`INSERT INTO platform_revenue (source,month,amount) VALUES ($1, date_trunc('month',CURRENT_DATE) - ($2::text||' months')::interval, $3)`,
        [src, String(m), Math.round(amt * factor / 1000) * 1000]);
    }
  }

  console.log(`Seeded. Demo logins (password ${PASSWORD}):\n  landlord rahul@renttrust.com\n  tenant   ananya@gmail.com\n  owner    owner@renttrust.com\n  staff    staff@renttrust.com`);
  await pool.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
