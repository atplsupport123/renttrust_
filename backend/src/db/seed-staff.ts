import bcrypt from 'bcryptjs';
import { pool, query } from './pool';

async function main() {
  const password = 'Password@123';
  const hash = await bcrypt.hash(password, 10);
  await query(
    `INSERT INTO users (role,full_name,phone,email,email_verified,phone_verified,password_hash,city,verification,onboarding)
     VALUES ('staff','Renttrust Staff','9000000011','staff@renttrust.com',true,true,$1,'Pune','verified','approved')
     ON CONFLICT (email) DO UPDATE SET role='staff', full_name='Renttrust Staff', phone='9000000011',
       email_verified=true, phone_verified=true, password_hash=EXCLUDED.password_hash, status='active'`,
    [hash],
  );
  console.log(`Staff login ready: staff@renttrust.com / ${password}`);
  await pool.end();
}

main().catch(async (error) => {
  console.error(error);
  await pool.end();
  process.exit(1);
});
