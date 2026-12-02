# Supreme HairKing shared image backend

The site uses Supabase Auth, Postgres, and Storage. Admins sign in at `admin.html`; the storefront reads active image records and public image URLs. The browser uses only the Supabase publishable key. Database and Storage policies enforce admin-only writes.

## Create the Supabase project

1. Create a Supabase project at [supabase.com](https://supabase.com).
2. Open **SQL Editor**, paste in `supabase-schema.sql`, and run it.
3. In **SQL Editor**, run `admin-dashboard-schema.sql` after the first schema. This adds products, inventory, customer profiles, order records, discount codes, and storefront settings.
4. Open **Project Settings → API**. Copy the Project URL and publishable key into `supabase-config.js`:

   ```js
   window.SUPABASE_CONFIG = {
     url: "https://YOUR_PROJECT_REF.supabase.co",
     publishableKey: "YOUR_SUPABASE_PUBLISHABLE_KEY",
   };
   ```

   The publishable key is intended for browser use. Never put a secret or service-role key in this file.

## Create the first admin

1. In Supabase, open **Authentication → Users** and create a user with the admin email and password.
2. Copy that user's UUID.
3. In **SQL Editor**, run this statement with the UUID:

   ```sql
   insert into public.admin_users (user_id)
   values ('PASTE_AUTH_USER_UUID_HERE');
   ```

Only users in `admin_users` can upload, replace, or remove images. Customer sign-up and login are available at `account.html`; these accounts do not receive admin permissions.

Customer sign-up is enabled through the account page and collects a phone/WhatsApp number for the directory. If email confirmation is enabled in **Authentication → Providers → Email**, customers must confirm before they can sign in. Add your deployed site URL (and local development URL) under **Authentication → URL Configuration → Redirect URLs** so confirmation and password-reset links can return to `account.html`. Supabase's default email service is suitable for trying the flow; production stores should configure custom SMTP for reliable delivery.

The dashboard calculates sales from orders marked paid and lets admins update fulfillment. This storefront still has no checkout/payment provider, so no order or payment rows will appear until checkout securely writes them to Supabase. Discount codes can be managed in the dashboard; applying them at checkout also needs checkout integration.

## Publish

Serve or deploy the project as a website (the pages need an HTTP/HTTPS origin; opening the HTML directly as a local file is not supported for Supabase auth). Publish the updated HTML, CSS, JavaScript, and SQL files together. Open `/admin.html`, sign in with the admin account, then manage products, banners, gallery images, discount codes, orders, and customers. Product catalog and storefront banner changes load for public visitors after the shared store data is fetched.

The image bucket is public so product and gallery images can load without a visitor account. Upload, replacement, and deletion remain restricted by the Storage and database policies in `supabase-schema.sql`.
