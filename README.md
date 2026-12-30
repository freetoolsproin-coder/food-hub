# FoodHub: hotel billing and online ordering

One app with three separate logins. The mobile number is the user name and each number can have only one login. Email is optional: it can be used to sign in, and to reset a forgotten password. The password is 8 to 64 characters with at least one letter and one number.

| Login | Page | What it does |
|---|---|---|
| Customer | `http://localhost:5173/user` (also `/`) | Menu, cart, wallet, coupons, order tracking, ratings |
| Hotel | `http://localhost:5173/hotel` | Billing, online orders, dashboard, wallet, ratings, sales, cash drawer, stock, menu |
| Super admin | `http://localhost:5173/admin` | All sales, wallet offers, ratings, hotels, logins, coupons, activity, backup |

Online it is the same: `https://<your site>/user`, `/hotel` and `/admin`. Old links with `#` still open the right page.

Parts: `web/` (React + Vite), `server/` (Express API), `shared/` (menu, prices, validation), `mobile/` (Android customer app, React Native).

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
- **Cash in and out** entries can be edited until the drawer is closed. The old amount stays with the entry and in the super admin's activity list. Refunds and wallet top-ups are added by the app and cannot be edited.
- **Bills are never deleted.** A cancelled bill stays in the list with the reason; cash goes out of the drawer as a refund and stock is put back.
- Bill numbers run in order for each hotel and financial year, for example `FH/2627/00001`.
- **Passwords:** 5 wrong tries lock a number for 15 minutes. Easy ones like 123456 are refused. A login that still has an old 6-digit password can sign in once with it and is then asked for a new one.
- **New accounts:** both sign-in pages have **Create an account**. Customers can order at once. A hotel account waits until the super admin approves it under Hotel logins, for an existing hotel or a new one; until then it cannot sign in.
- **Forgot password:** with WhatsApp or email set up (below), the person gets a 6-digit code by itself that works for 15 minutes. Without them, the super admin sees the request on the Overview page and under Users or Hotel logins: **Reset password > Send 6-digit code on WhatsApp** opens WhatsApp with the message ready for the registered number; press Send there. That code works for 2 hours. Five wrong codes cancel the code. A changed password signs out every other device. To reset the super admin password without email, change `SUPERADMIN_PASSWORD` in `server/.env` (or `SUPERADMIN_PIN`, if that is the name already there) and restart.
- The server checks every price, coupon and stock count again when a bill or order is saved.

## Wallet
- **Adding money.** With Razorpay connected, customers pay by card or UPI and the money shows at once. Without it, they pay the hotel's UPI ID (Hotel > Settings) and enter the 12-digit reference, or pay cash at the counter; staff press **Money received** on Hotel > Wallet after checking. Each UPI reference counts once.
- **Offers to start with** (Super admin > Wallet > Change offers): first top-up ₹500 gets ₹600, once per customer; then ₹500 gets ₹525, ₹1,000 gets ₹1,075, ₹2,000 gets ₹2,200. Customers with 4 orders in 30 days (Silver) get 2% extra, with 10 orders (Gold) 5% extra. 5% cashback, up to ₹50, on orders paid from the wallet. At most ₹500 top-up bonus per customer each month.
- **Last dates.** Money a customer adds, and refunds of it, never expire. Top-up bonus lasts 90 days and cashback 30 days. What expires first is spent first, and an expired bonus gets its own line in the history.
- **Refunds.** Wallet money goes back to the wallet the way it was spent. Money paid online goes to the wallet at once or back to the card or UPI; a customer can still move an unspent wallet refund to the bank. Counter bills can be refunded in cash or to the customer's wallet.
- **One owner only.** The wallet works only at hotels where the super admin ticks *Takes money from the shared wallet*. A wallet that can be spent at businesses of different owners needs approval from the Reserve Bank of India, so tick it only for your own branches. Ask your accountant how to record top-ups for GST and income.

## Where the data is
`server/data/db.json` (logins, menu, cash, coupons, wallet offers), `server/data/orders.jsonl` (bills, orders and ratings) and `server/data/ledger.jsonl` (every wallet credit and debit, top-up and online payment). A copy is made each day in `server/data/backups/` and kept for 14 days. Copy the `data` folder to a pen drive or cloud drive as well: the daily copies are on the same computer. Super admin > Activity > Download backup gives a readable copy without passwords.

**MySQL or MariaDB:** set `MYSQL_DATABASE` in `server/.env` with `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER` and `MYSQL_PASSWORD`, and restart. The database and its tables are made by the app. The first time, everything in `server/data` is copied in, read back and compared; if one record differs, nothing is imported and the API window says why. The files in `server/data` stay as they were and are no longer updated. A daily copy goes to `server/data/backups/mysql-...`.

| Tables | Hold |
|---|---|
| `fh_hotels`, `fh_dishes`, `fh_coupons` | Hotels, menu with prices and stock, coupons |
| `fh_users`, `fh_user_addresses`, `fh_sessions`, `fh_login_attempts` | Logins (passwords are scrambled), addresses, who is signed in |
| `fh_orders`, `fh_order_items`, `fh_order_payments`, `fh_order_status` | Bills and online orders, their items, payments and steps |
| `fh_wallet_entries`, `fh_wallet_topups`, `fh_online_payments` | Wallet lines, top-ups, Razorpay payments |
| `fh_cash_shifts`, `fh_cash_entries`, `fh_stock_log`, `fh_activity` | Cash drawer, stock changes, activity |
| `fh_settings`, `fh_counters`, `fh_meta` | Wallet offers, bill numbers, version |

Times in the tables are India time. `extra` holds small details without their own column. Read the tables as you like, but change prices, bills and wallets in the app: it keeps the data in memory, so an edit made directly in MySQL only shows after a restart. The older `foodhub_state`, `foodhub_orders` and `foodhub_ledger` tables, if you have them, are only read once and then left alone.

`cd server` then `npm run import:mysql` compares `server/data` with MySQL and shows the counts. `npm run import:mysql -- --add` adds logins, orders and wallets that MySQL does not have. It never replaces anything. To go back to files, empty `MYSQL_DATABASE`; bills made in MySQL are not copied back.

**Sales as CSV:** Hotel > Sales or Super admin > Sales, choose the dates, then *Download as CSV*: all bills, the items on each bill, or item totals. Up to one year at a time. Cancelled bills are included and marked *No* under *Counts as sale*.

## Before you put it on the internet
- **Connect a database.** Files on Vercel disappear, so there the app refuses to save anything until a Postgres database is connected (see below).
- **SMS check (OTP):** sign-up does not prove that the person owns the mobile number. This needs an SMS provider.
- Use HTTPS.

## Optional settings
Put these in `server/.env` on the computer, or in Vercel > Settings > Environment Variables, then restart or redeploy.

**Reset codes on WhatsApp, sent by itself:** needs a Meta Business account and a phone number that is not used in the normal WhatsApp app. Meta charges for each code.
1. At developers.facebook.com create a Business app, add WhatsApp, and register the number. Copy its *Phone number ID*.
2. In WhatsApp Manager > Message templates create one in the category **Authentication** with a **Copy code** button, language English (US), name `password_reset_code`, and wait for approval.
3. In Business settings create a system user and a permanent token with the permission `whatsapp_business_messaging`.
4. Set `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_ID`. Set `WHATSAPP_TEMPLATE` or `WHATSAPP_LANGUAGE` only if yours differ. If a message cannot be sent, email is tried next, then the super admin sees the request.

**Reset codes by email, free with Gmail:** turn on 2-Step Verification for the Google account, make an *app password* (myaccount.google.com/apppasswords), then set `SMTP_HOST=smtp.gmail.com`, `SMTP_USER=<your gmail>` and `SMTP_PASS=<the app password>`. Set `SUPERADMIN_EMAIL` and `HOTEL_EMAIL` so those logins can reset by email too. Resend (`RESEND_API_KEY`, `MAIL_FROM`) also works.

**Customer pages:** on a computer the menu sections are at the left and the cart stays open at the right; on a phone the search and sections stay at the top. Search finds dishes by name or by the item number on the menu card. Signed-in customers see an order in progress and *Order again* on the home page. The look is in `web/src/customer/customer.css`; hotel and admin pages use `web/src/app.css`.

**What customers see under Pay by** (website and Android app):

| Choice | Razorpay connected | Not connected |
|---|---|---|
| Cash | Cash on delivery, or at the counter for pickup | The same |
| UPI | Paid before the order is placed: opens the UPI app on a phone, shows a QR on a computer | Paid to the hotel's UPI ID after the hotel accepts. The customer enters the 12-digit reference; staff check the money before handing over the food. Without a UPI ID it is paid on delivery |
| Card | Credit or debit card, paid before the order is placed | At the counter for pickup; not offered for delivery |

If the hotel cancels an order that was paid straight to its UPI ID, staff must send the money back from their own UPI app. Razorpay and wallet payments are refunded by the app.

**Card and UPI payments:** make a Razorpay account and set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`. In the Razorpay dashboard add a webhook to `https://<your site>/api/payments/webhook` for the event `payment.captured`, and put its secret in `RAZORPAY_WEBHOOK_SECRET`. Try the capture and webhook flow with the test keys first. Enable automatic capture and UPI in Razorpay. Checkout shows a supported UPI app or a scan-to-pay QR depending on the device and the merchant configuration. Verify the actual QR and app handoff with the merchant account before rollout. [Razorpay Checkout setup](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/)

**Direct UPI QR:** Set the merchant UPI ID under Hotel > Settings. **Show UPI QR** is available for counter payments, order handoff and direct wallet top-ups. Customers verify the recipient and amount in their UPI app. Staff match the incoming transaction before marking a bill or order paid. Wallet top-ups still require the customer’s 12-digit UPI reference and staff approval.

## Put it on Vercel
1. Vercel > your project > **Storage** > create a **Neon** database (pick the region nearest to India, for example Singapore) and connect it to the project. This adds `DATABASE_URL`.
2. **Settings > Environment Variables**: add `SUPERADMIN_MOBILE`, `SUPERADMIN_PASSWORD`, `HOTEL_MOBILE` and `HOTEL_PASSWORD` for Production. The older names ending in `_PIN` also work. Easy passwords are refused online.
3. **Deployments > latest > Redeploy.** Settings only take effect after a redeploy.

The online database starts with the sample menu and is separate from the hotel's computer. To make the computer use the same data, run `npm install`, put the same `DATABASE_URL` and the same login settings in `server/.env`, and restart.

Neon's free plan has a monthly limit on running time. A hotel screen that is open all day keeps the database running, so check the usage in Neon and upgrade if it gets close.

## Android app (customers)
`mobile/` is a React Native app (Expo SDK 58, for Android 7 and newer) with the menu, extras and spice level, cart, order for later, wallet, coupons, tracking, ratings, refunds and account.

- **Try it on a phone:** run the API, then `cd mobile`, `npm install`, `npm start`. Install *Expo Go* on the phone, join the same Wi-Fi and scan the code. It uses the API on this computer.
- **Make an APK to install or share:** double-click `build-android-app.bat`. It signs in to a free account at expo.dev, builds in their cloud and gives a download link. The installed app uses the live website; its address is `LIVE_URL` in `mobile/src/api.js`. Publish the website first.
- **Google Play:** `cd mobile`, then `npm run build:store`. Raise `version` and `versionCode` in `mobile/app.json` for each update.

## Test
`cd server` then `npm test`. It uses an empty temporary data folder, never your real data. `TEST_DATABASE_URL=<an empty database> node --test` also tests the database mode (`TEST_WALLET_DATABASE_URL` for the wallet tests). Both take a `postgres://` or `mysql://` address. `TEST_MYSQL_URL=mysql://user:password@127.0.0.1:3306 node --test test/mysql.test.js` tests the MySQL tables and the import in databases of its own.
