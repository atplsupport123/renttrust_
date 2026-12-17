# Renttrust

One platform with Landlord, Tenant, Admin and Staff accounts, built from the Renttrust web-view design.

| Part | Stack |
| --- | --- |
| `frontend/` | React 18 + TypeScript + Tailwind CSS (Vite) |
| `backend/` | Node.js + Express + TypeScript, PostgreSQL (`pg`), JWT auth |
| Mobile (later) | Flutter (iOS + Android) will consume the same `/api` |

## Run it

```bash
# 1. Database
docker compose up -d

# 2. Backend (http://localhost:4000)
cd backend
cp .env.example .env
npm install
npm run db:migrate
npm run db:seed        # demo data
# Existing database: run `npm run db:migrate` then `npm run db:seed:staff` to add Staff without resetting demo data
npm run dev

# 3. Frontend (http://localhost:5173)
cd ../frontend
npm install
npm run dev
```

## Build Android APK

The Android app wraps the web frontend with Capacitor. With Java and the Android SDK installed, run:

```bash
cd frontend
npm run apk:debug
```

The debug APK is written to `frontend/android/app/build/outputs/apk/debug/app-debug.apk`. The checked-in Android build configuration targets the Android emulator API at `http://10.0.2.2:4000/api`; for a physical device or deployment, set `VITE_API_URL` in `frontend/.env.android` to a reachable HTTPS API URL before building.

## Deploy the full website on Render

The root `render.yaml` defines one Node web service, a PostgreSQL database, database migrations, and persistent storage for uploads. The web service serves both the built frontend and `/api`, so the public website uses one URL. In Render, create a Blueprint from this repository and review the paid service and database plans before confirming; the persistent upload disk also has a monthly charge.

During initial setup, provide a private `OWNER_INVITE_CODE` and working SMTP settings. Registration verification and password reset require email delivery in production. After deployment, register the first platform owner with that invite code. Do not run `db:seed` on production; it creates accounts with publicly documented demo passwords and truncates user data.

## Demo logins (password `Password@123`)

| Role | Email |
| --- | --- |
| Landlord | rahul@renttrust.com |
| Tenant | ananya@gmail.com |
| Admin | owner@renttrust.com (invite code for registering: `RT-OWNER-2026`) |
| Staff | staff@renttrust.com (login only; no registration) |

New registrations require a one-time code sent to the email or phone selected during signup. In local development, if delivery is not configured, the code is printed in the backend terminal. For production email delivery, configure the SMTP variables in `backend/.env`; for SMS delivery, configure `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_FROM`. After verifying the selected contact, users can sign in with that email or phone number.

Password reset links use the SMTP settings in `backend/.env` (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM`). Without SMTP configured, development mode prints reset links in the backend terminal; production requires SMTP configuration.

## API overview

All routes are under `/api`. Send `Authorization: Bearer <token>`.

- `POST /auth/register`, `POST /auth/login`, `GET|PUT /auth/me`
- `/landlord/*`: dashboard, live toggle, portfolio, property-profile, bookings, check-ins, available, tenants, issues, notices, checkouts, payments, payment-approvals, expenses, bills, electricity, trust-check, packages, reviews
- `/tenant/*`: dashboard, auto-pay, rooms, saved, payments, trust-score
- `/owner/*`: dashboard, users, landlords, pending-changes, portfolio, revenue, payments, refunds, coupons, invoices, blogs, chats
- `/staff/*`: read-only platform pages and approval-only actions; staff cannot add, edit or delete records
- `/messages/*`: conversations, thread, send (landlord and tenant)
- `/uploads`: `POST /uploads?purpose=payment-screenshot|kyc-document|kyc-selfie|document|property-image&name=file.jpg` with the file as the raw body (PDF/JPG/PNG/WebP, max `UPLOAD_MAX_MB`); `GET /uploads/:id` (Bearer) or `GET /uploads/:id/link` for a 10-minute signed URL usable in `<img>`
- `/payments/razorpay/*`: `config`, `order` (tenant, `{ paymentId }`), `verify` (Checkout success handler), `failed`, `orders`, and `webhook` (set it in Razorpay Dashboard to `<PUBLIC_API_URL>/api/payments/razorpay/webhook`, events `payment.captured`, `order.paid`, `payment.failed`)
- `/auth/{google|facebook|apple}/start?role=tenant|landlord` → provider → `/auth/{provider}/callback` → `FRONTEND_URL/auth/social#token=…`; `GET /auth/social/providers` says which buttons to show
- `/kyc/*`: `me`, `POST /kyc` (tenant/landlord), `requests`, `requests/:id/approve|reject` (admin/staff), `webhook` (HMAC `X-KYC-Signature` with `KYC_WEBHOOK_SECRET`)
- Rent reminders: sent automatically over WhatsApp 3 days before, on, and every 3 days after the due date; `POST /landlord/payments/:id/remind`, `GET /landlord/reminders`, `POST /owner/reminders/run`, `GET /owner/reminders`

## Notes

- Schema: `backend/src/db/schema.sql`. Seed: `backend/src/db/seed.ts`.
- Table screens on the frontend are driven by `frontend/src/config/portal.ts`. Add a column or a page there.
- Razorpay keys come from the admin's Payment Gateway settings, or `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` in `.env`. Social login keys come from Third-party settings. Both need `PAYMENT_SETTINGS_ENCRYPTION_KEY`.
- WhatsApp uses Twilio: set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM` (or the `whatsapp` third-party setting). Outside Twilio's sandbox, WhatsApp requires an approved template: set its Content SID as `contentSid` (variables 1 name, 2 amount, 3 label, 4 due date). Without configuration, development prints reminders in the terminal.
- KYC is reviewed by admin/staff; a provider can post results to the KYC webhook. Only the last 4 characters and a hash of the ID number are stored.
- Uploaded files are stored on disk in `UPLOAD_DIR`; use a persistent volume in production.
- Screens: tenants pay from the dashboard's **Pay rent** dialog (Razorpay or UPI + screenshot); tenants and landlords verify ID at **KYC verification**; admin and staff review at **KYC review**; landlords send reminders from **Payment Management → Remind**; admin sees **Rent reminders** and sets up WhatsApp under **3rd Party → WhatsApp Reminders**. Social buttons appear on tenant/landlord sign-in once a provider is enabled.
