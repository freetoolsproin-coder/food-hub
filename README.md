# FoodHub — food ordering marketplace starter

A cross-platform MVP starter with:
- `web/`: React + Vite responsive marketplace/PWA with customer and admin views.
- `mobile/`: Expo React Native mobile app starter.
- `server/`: Express API with demo in-memory data and integration-ready routes.
- `shared/`: shared catalogue and types.

## Requirements
- Node.js 20+
- npm
- Expo Go for mobile preview (or Android Studio / Xcode for native builds)

## Run the API
```bash
cd server
npm install
npm run dev
```
API runs at http://localhost:4000.

## Run the web app
```bash
cd web
npm install
npm run dev
```
Open http://localhost:5173. The API must be running for registration and orders. Set `VITE_API_URL=http://localhost:4000` in `web/.env` if needed.

## Run the mobile app
```bash
cd mobile
npm install
npx expo start
```
The Android emulator uses `http://10.0.2.2:4000` by default. For a physical phone, set `EXPO_PUBLIC_API_URL` to your computer's LAN URL, e.g. `http://192.168.1.10:4000`, and restart Expo. Ensure the phone can reach that address and the API server is running.

## Demo behaviour
- Catalogue and restaurant data are seeded.
- Cart and favourites persist in browser localStorage on web; demo orders are held in API process memory.
- Checkout creates a demo order; it does not charge a payment method.
- Web and mobile users must sign up or sign in before checkout. The authentication API hashes passwords with Node.js scrypt and requires a bearer session for order creation and order history. Demo users, sessions and orders are held in memory and are cleared when the API restarts; this is not production-ready storage.
- Forgot password is a development-only demo flow: the API returns a short-lived reset token for display in the app, and does not send email. Production password recovery requires a configured email provider and verified delivery.
- The web app can use browser location to find your city. Reverse geocoding uses the free OpenStreetMap Nominatim service through the API; location is only requested when you select the location control, and requires browser permission and a secure context (HTTPS or localhost). The API identifies its requests and spaces reverse lookups at least one second apart to respect Nominatim's usage policy.
- Admin dashboard is a demo management interface. This starter intentionally has no production authentication.

## Production checklist
1. Replace in-memory server data and demo authentication with PostgreSQL + Prisma migrations and production-ready account/session storage.
2. Configure email verification and a password-reset email provider; add production-grade session revocation and rate limiting.
3. Integrate Razorpay using server-side order creation, signature verification and webhooks.
4. Add address validation, taxes, delivery fees, refunds and order state machine.
5. Implement restaurant onboarding, KYC, menu approval and settlement ledger.
6. Use approved Swiggy/Zomato partner APIs or aggregator integrations only after onboarding/contract approval. Do not scrape consumer apps.
7. Add push notifications, observability, audit logs and privacy/security reviews.

## API endpoints
- `GET /api/health`
- `GET /api/location/reverse?lat=&lon=` — reverse-geocodes coordinates with OpenStreetMap Nominatim.
- `POST /api/auth/signup`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`
- `POST /api/auth/forgot-password`, `POST /api/auth/reset-password` — demo-only reset token; no email is sent.
- `GET /api/restaurants`
- `GET /api/foods?restaurantId=&category=&q=`
- `POST /api/orders` — requires `Authorization: Bearer <token>`.
- `GET /api/orders` — requires a bearer token; returns only that user's orders.
- `GET /api/admin/summary`
- `PATCH /api/admin/orders/:id/status`
- `GET /api/integrations/status`

The integrations status route is a placeholder showing future connection readiness, not a live Swiggy/Zomato connection.

## Admin dashboard & menu management
- Admin login comes from `server/.env` (`ADMIN_EMAIL`, `ADMIN_PASSWORD`, 12+ characters). The account is created/updated every time the API starts, so edit `.env` and restart to change it. See `server/.env.example`.
- In the web app click **Admin**, sign in with the admin account, then add dishes, change prices (type a price and press Enter), hide/show, edit or delete dishes, and update order status.
- Customers who click **Admin** are refused; every `/api/admin/*` route requires an admin session.
- Data (users, sessions, menu, orders) is saved to `server/data/db.json`, so it survives restarts. Delete that file to reset to the sample catalogue.
- Sign-in is limited to 5 failed attempts per 15 minutes; passwords are hashed with scrypt; only hashes of session tokens are stored.
- Admin API: `GET/POST /api/admin/foods`, `PATCH/DELETE /api/admin/foods/:id`, `GET /api/admin/orders`, `PATCH /api/admin/orders/:id/status`, `GET /api/admin/summary`.

## Sign-up and sign-in validation
Rules live in `shared/validation.js` and are used by both the web app and the API, so they always agree:
- Name: 2-100 characters, must contain letters; only letters, spaces, `.`, `'` and `-`.
- Email: a real-looking address (no `..`, a domain with a dot and a 2+ letter ending); stored lower-case and trimmed.
- New password (sign-up and reset): 8-128 characters, at least one letter and one number, no leading/trailing spaces, not one repeated character, not containing the email name, not a very common password. Sign-up and reset also ask to confirm the password.
- Sign-in only checks that an email and password were entered, so older accounts still work. Failed sign-ins are limited to 5 per email and 30 per device every 15 minutes.
- The API answers invalid input with `400 { error, fields: { name|email|password: message } }`, and the form shows each message under its field.

## Quick start on Windows
Double-click `start-foodhub.bat` to open the API (port 4000) and web app (port 5173) in two windows; close them to stop.

## Deploy on Vercel (website + API in one project)
`vercel.json` uses Vercel Services (beta): `web/` is built with Vite and served for every page, and `server/` runs as an Express function for every `/api/...` request.
1. Import this repository in Vercel (Import Git Repository). Leave Root Directory as the repository root; `vercel.json` sets up both parts.
2. In Project → Settings → Environment Variables add `ADMIN_EMAIL`, `ADMIN_PASSWORD` (12+ characters) and optionally `ADMIN_NAME`, then redeploy.
3. In production the web app calls the API at `/api` on the same site, so `VITE_API_URL` is not needed.

Limitation: on Vercel the API saves data to `/tmp`, which is temporary. Sign-ups, orders and dishes added in the admin panel can disappear when the function restarts, and can differ between instances. The admin account is recreated from the environment variables on every start. Connect a database (for example Neon Postgres from the Vercel Marketplace) before real use.

## Ingredients, extras and coupons
- Each dish can have `ingredients`, paid `addons` (extras such as "Extra cheese +₹60") and `spiceOptions` (customer picks Mild / Medium / Spicy). Edit them in the admin dish form. Sample values for the starter dishes are in `shared/catalogue.js`.
- Customers choose extras, a spice level and a cooking note on the dish page. The same dish with different choices becomes its own cart line.
- Coupon codes and all pricing rules (delivery ₹25, 5% tax on the discounted item total) are in `shared/pricing.js`, used by both the web app and the API. The API recalculates every price and checks the coupon when an order is placed. Current codes: `WELCOME50` (₹50 off above ₹199), `FOODHUB20` (20% off up to ₹100 above ₹299), `FREEDEL` (free delivery above ₹149). Edit `COUPONS` there to change them.
