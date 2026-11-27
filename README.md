# Renttrust

One platform, three logins (Landlord, Tenant, Admin), built from the Renttrust web-view design.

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

## Demo logins (password `Password@123`)

| Role | Email |
| --- | --- |
| Landlord | rahul@renttrust.com |
| Tenant | ananya@gmail.com |
| Admin | owner@renttrust.com (invite code for registering: `RT-OWNER-2026`) |

Password reset links use the SMTP settings in `backend/.env` (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM`). Without SMTP configured, development mode prints reset links in the backend terminal; production requires SMTP configuration.

## API overview

All routes are under `/api`. Send `Authorization: Bearer <token>`.

- `POST /auth/register`, `POST /auth/login`, `GET|PUT /auth/me`
- `/landlord/*`: dashboard, live toggle, portfolio, property-profile, bookings, check-ins, available, tenants, issues, notices, checkouts, payments, payment-approvals, expenses, bills, electricity, trust-check, packages, reviews
- `/tenant/*`: dashboard, auto-pay, rooms, saved, payments, trust-score
- `/owner/*`: dashboard, users, landlords, pending-changes, portfolio, revenue, payments, refunds, coupons, invoices, blogs, chats
- `/messages/*`: conversations, thread, send (landlord and tenant)

## Notes

- Schema: `backend/src/db/schema.sql`. Seed: `backend/src/db/seed.ts`.
- Table screens on the frontend are driven by `frontend/src/config/portal.ts`. Add a column or a page there.
- Not built yet: real payment gateway (Razorpay), WhatsApp reminders, KYC provider, file upload for screenshots, add/edit forms for properties.
