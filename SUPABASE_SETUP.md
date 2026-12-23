# Supabase setup

The static site stores client requests in Supabase. Each inserted request triggers an email notification to `basuony9999999@gmail.com` and a WhatsApp template message to `01032035860`.

## Database and website

1. Create a Supabase project and open its SQL Editor.
2. Run [`supabase/schema.sql`](supabase/schema.sql). Row-level security lets anonymous visitors insert validated requests only; the public website cannot read the table.
3. In `index.html`, replace `YOUR_PROJECT_ID` in `SUPABASE_CONFIG.url` with the project URL and `YOUR_SUPABASE_ANON_KEY` with the project's publishable/anon key.

## Email and WhatsApp notifications

Notifications need working provider accounts and credentials; the site cannot send them until these are configured.

1. Install the Supabase CLI and log in. From the repository directory, link the project with `supabase link --project-ref YOUR_PROJECT_ID`.
2. Create and verify a sender domain in Resend. Set a sender address on that verified domain.
3. Set up a Meta WhatsApp Business Cloud API sender. Add `01032035860` as the recipient allowed to receive test messages.
4. In WhatsApp Manager, create and get approval for an Arabic **Utility** message template named `new_website_request` with this body, in this order:

   `تم تسجيل طلب جديد على موقع AI CODAA. الاسم: {{1}}. الهاتف: {{2}}. الخدمة: {{3}}. التفاصيل: {{4}}.`

   Keep all four placeholders in the same order. Outside an open WhatsApp customer-service window, the approved template is required to send a proactive notification.

5. Set the function secrets using the project-specific values. Generate a long random webhook secret and use the exact same value in the database webhook configuration:

   ```sh
   supabase secrets set \
     RESEND_API_KEY=re_... \
     RESEND_FROM_EMAIL="AI CODAA <notifications@your-verified-domain.com>" \
     WHATSAPP_PHONE_NUMBER_ID=... \
     WHATSAPP_ACCESS_TOKEN=... \
     WHATSAPP_RECIPIENT=201032035860 \
     WHATSAPP_TEMPLATE_NAME=new_website_request \
     WHATSAPP_TEMPLATE_LANG=ar \
     NOTIFICATION_WEBHOOK_SECRET='your-long-random-secret'
   ```

6. Deploy the notification function:

   ```sh
   supabase functions deploy notify-new-client
   ```

7. In Supabase Dashboard → **Database → Webhooks**, create an enabled webhook for `public.client_requests`, on **Insert**, using **POST** and this URL:

   `https://YOUR_PROJECT_ID.supabase.co/functions/v1/notify-new-client`

   Add a request header named `x-webhook-secret` with the same `NOTIFICATION_WEBHOOK_SECRET` value used above.
8. Submit a test request on the published site and check the email inbox, WhatsApp recipient, and Supabase function logs.

The webhook secret, Resend API key, and WhatsApp access token must stay in Supabase secrets; never put them in website JavaScript. The browser uses only the Supabase publishable/anon key. If notification delivery fails, the request remains saved in the database, and the function logs the failed channel.
