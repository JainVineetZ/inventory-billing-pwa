# Inventory & Billing PWA

A mobile-friendly inventory and billing app for shops and distributors. Each cloud account can set its own company profile, manage a private catalog and bills, import products from CSV, and print or share receipts.

## Run locally

```bash
npm install
npm run dev
```

For multi-device sync, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in a local `.env` file or enter them in the app's Settings. The anon key is intended for browser use; never use the Supabase `service_role` key in this app.

## Company accounts and Supabase

1. Create a Supabase project and run [`supabase/schema.sql`](supabase/schema.sql) in its SQL Editor.
2. In Authentication settings, enable email sign-ups. Email confirmation is recommended.
3. Configure the app with the Supabase Project URL and anon/public key.
4. Choose **Create a new company account**, enter a company name, and sign in. The account's company profile, products, bills, and purchase records are isolated by Supabase Row Level Security.

The schema supports both a fresh database and the earlier single-company schema. When upgrading existing tables, pre-existing records are assigned to the oldest Supabase account; other accounts cannot see those legacy records.

Local-only mode stores records in the current browser and does not provide cloud isolation or cross-device sync.

### Optional Google sign-in

1. In Google Cloud Console, configure the OAuth consent screen and create an OAuth client ID for a Web application.
2. Add the callback URL shown on Supabase's **Authentication → Providers → Google** page to the Google client's authorized redirect URIs.
3. Enter the Google client ID and client secret on that Supabase provider page and enable Google.
4. In Supabase **Authentication → URL Configuration**, add each app origin that should receive sign-in redirects (for example `http://localhost:5173` and your deployed HTTPS origin).

The app's **Continue with Google** button returns users to the current app origin. A first-time Google user will be asked to enter a company name in the app. Keep the Google client secret in Supabase only; never put it in frontend environment variables or GitHub.

## Import products

In **Products**, choose **Import CSV**. The importer accepts the inventory export format and these columns:

- `Product Name` (required)
- `Brand`, `Barcode/QR`, `Default Pack Type`, `Multiplier`
- `MRP (₹)`, `Retailer PTR (₹)`, `Purchase Price (₹)`
- `Stock Qty (Base Units)`, `Low Stock Alert At`

Brand names are imported as provided. Export an inventory CSV to get a compatible header template. Matching barcodes update existing products; rows without a barcode match by product name and brand.

## AI invoice scanning

Enter a Gemini Developer API key in the app's **Settings** on the devices that need OCR. Do not configure `VITE_GEMINI_API_KEY` on a public deployment: Vite embeds `VITE_` variables in frontend assets, where site visitors can inspect them.

## Deploy

The project is configured for Vercel (`vercel.json`) and Netlify (`netlify.toml`). Set the Supabase URL and anon/public key as deployment environment variables, then deploy the Vite app (`npm run build`, output directory `dist`). Keep all private credentials out of the repository.

For rear-camera scanning and Web Bluetooth thermal printing, open the deployed HTTPS site in a supported browser.
