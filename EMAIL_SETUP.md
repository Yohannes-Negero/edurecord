# Email setup (Resend)

Free plan (checked December 2026): 3,000 emails a month, 100 a day. Until a domain is verified, Resend only delivers to the address on your own Resend account.

1. Resend > Domains > Add Domain. Use a sending subdomain, for example `mail.yourschool.edu`. Choose the region closest to you.
2. Add the DNS records Resend shows (one MX and two TXT: SPF and DKIM) where your domain's DNS is managed. In Cloudflare set them to "DNS only". Click Verify in Resend and wait for green "Verified".
3. Resend > API Keys > Create API key, permission "Sending access", domain = yours. Copy the key (shown once).
4. Supabase > Edge Functions > Secrets, add:
   - `RESEND_API_KEY` = the key
   - `MAIL_FROM` = `EduRecord <notifications@mail.yourschool.edu>`
   - `SITE_URL` = `http://localhost:5173` for now (change to the real address when you deploy)
   - `SCHOOL_NAME` = optional, your school's name shown in the emails
5. SQL Editor: run `supabase/migrations/20261221001000_email.sql`.
6. Edge Functions > Deploy a new function > Via Editor > name `notify` > paste `supabase/functions/notify/index.ts` > Deploy.
7. Copy this project over your local folder.
8. Password-reset emails: Supabase > Authentication > Emails > SMTP Settings (older dashboards: Project Settings > Auth > SMTP) > enable custom SMTP:
   host `smtp.resend.com`, port `465`, username `resend`, password = your Resend API key, sender email `no-reply@mail.yourschool.edu`, sender name `EduRecord`.
   Then Authentication > Rate Limits: raise the emails-per-hour limit.

Test: create a student with your own real email address, post an announcement for students with "Also send by email" on, and check the inbox (and Resend > Emails for the delivery log).
Never put the API key in the website code or in a chat. Secrets live only in Supabase.
