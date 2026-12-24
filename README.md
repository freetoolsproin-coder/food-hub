# FoodHub: hotel billing and online ordering

One app with three separate logins. The mobile number is the user name and each number can have only one login. Email is optional and can also be used to sign in. The password is 8 to 12 characters with at least one letter and one number.

| Login | Page | What it does |
|---|---|---|
| Customer | `http://localhost:5173/` | Menu, cart, coupons, special requests, order tracking |
| Hotel | `http://localhost:5173/#/hotel` | Billing, online orders, sales, cash drawer, stock, menu |
| Super admin | `http://localhost:5173/#/admin` | Hotels, all logins, coupons, all sales, activity, backup |

Parts: `web/` (React + Vite), `server/` (Express API), `shared/` (menu, prices, validation), `mobile/` (Expo customer app).

## Start (Windows)
1. First time only: `npm install` in this folder.
2. Put your own numbers in `server/.env` (see `server/.env.example`). Change them any time: save the file and restart, and the login is updated.
3. Double-click `start-foodhub.bat`.
4. Sign in to the hotel and super admin pages with the numbers and passwords from `server/.env`. Each asks you to set your own password the first time.

Phones and tablets on the same Wi-Fi can open `http://<computer-ip>:5173`.

## A day at the hotel
1. **Cash** > count the drawer and open it. Bills cannot be saved until it is open.
2. **Stock** (optional) > write how many plates of an item are ready. It shows as sold out at 0.
3. **Billing** > tap items, or type the item number and press Enter. Take cash, UPI, card or a split. Print the bill and kitchen slip (80 mm paper).
4. **Online orders** > new orders ring until accepted or rejected.
5. **Cash** > record milk, vegetables and other payments from the drawer. At night choose Count and close: the app compares the count with what should be there.

## Rules the app follows
- **Menu:** items 1 to 52 are the printed menu card. 60 more common items are ready but hidden, with sample prices. Hotel > Menu > Hidden: set the price, then Put on sale.
- **GST** is added only after you fill in the GSTIN in Settings. Until then bills show no GST. Check the rate with your accountant.
- **Bills are never deleted.** A cancelled bill stays in the list with the reason; cash goes out of the drawer as a refund and stock is put back.
- Bill numbers run in order for each hotel and financial year, for example `FH/2627/00001`.
- **Passwords:** 5 wrong tries lock a number for 15 minutes. Easy ones like 123456 are refused. A login that still has an old 6-digit password can sign in once with it and is then asked for a new one.
- **Forgot password:** the person asks on the sign-in page, and the super admin sees the request under Users or Hotel logins. **Reset password** there gives a 6-digit code that works for 24 hours. Call the person on their registered number and read it out; they type it with a new password. To send codes by email instead, set `RESEND_API_KEY` and `MAIL_FROM` (an account at resend.com). To reset the super admin password, change `SUPERADMIN_PASSWORD` in `server/.env` (or `SUPERADMIN_PIN`, if that is the name already there) and restart.
- The server checks every price, coupon and stock count again when a bill or order is saved.

## Where the data is
`server/data/db.json` (logins, menu, cash, coupons) and `server/data/orders.jsonl` (bills and orders). A copy is made each day in `server/data/backups/` and kept for 14 days. Copy the `data` folder to a pen drive or cloud drive as well: the daily copies are on the same computer. Super admin > Activity > Download backup gives a readable copy without passwords.

## Before you put it on the internet
- **Connect a database.** Files on Vercel disappear, so there the app refuses to save anything until a Postgres database is connected (see below).
- **SMS check (OTP):** sign-up does not prove that the person owns the mobile number. This needs an SMS provider.
- **Online payment:** customers pay by cash or UPI on delivery or at the counter. Taking money in the app needs a payment provider such as Razorpay.
- Use HTTPS.

## Put it on Vercel
1. Vercel > your project > **Storage** > create a **Neon** database (pick the region nearest to India, for example Singapore) and connect it to the project. This adds `DATABASE_URL`.
2. **Settings > Environment Variables**: add `SUPERADMIN_MOBILE`, `SUPERADMIN_PASSWORD`, `HOTEL_MOBILE` and `HOTEL_PASSWORD` for Production. The older names ending in `_PIN` also work. Easy passwords are refused online.
3. **Deployments > latest > Redeploy.** Settings only take effect after a redeploy.

The online database starts with the sample menu and is separate from the hotel's computer. To make the computer use the same data, run `npm install`, put the same `DATABASE_URL` and the same login settings in `server/.env`, and restart.

Neon's free plan has a monthly limit on running time. A hotel screen that is open all day keeps the database running, so check the usage in Neon and upgrade if it gets close.

## Phone app
`cd mobile`, `npm install`, `npx expo start`. On a real phone set `EXPO_PUBLIC_API_URL=http://<computer-ip>:4000` first. It has the menu, cart, coupons, special requests and tracking. Ordering for later and dish extras are on the website only. `mobile/shared/pricing.js` is a copy of `shared/pricing.js`; copy it again if you change that file.

## Test
`cd server` then `npm test`. It uses an empty temporary data folder, never your real data. `TEST_DATABASE_URL=<an empty database> node --test` also tests the database mode.
