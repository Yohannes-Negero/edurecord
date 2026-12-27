# Deploying EduRecord: GitHub, then Cloudflare (free)

Before you start: run all the SQL files and deploy both Edge Functions in Supabase (see README.md), and check the site works locally with `npm run dev`.

## Part A: put the code on GitHub
1. Install Git from https://git-scm.com/downloads (accept the default options). Open a new terminal and check: `git --version`.
2. Sign in at github.com. Click **New repository**. Name: `edurecord`. Choose **Private**. Do NOT tick README, .gitignore or license. Click **Create repository**.
3. Tell Git who you are (once per computer):
   `git config --global user.name "Your Name"`
   `git config --global user.email "you@example.com"`
4. Open a terminal inside the project folder (the one with package.json) and run:
   `git init -b main`
   `git add .`
   `git status`   (check the list: `.env` and `node_modules` must NOT appear; `wrangler.jsonc` and `src` should)
   `git commit -m "First version"`
   `git remote add origin https://github.com/YOUR-USERNAME/edurecord.git`
   `git push -u origin main`
   A browser window opens to sign in to GitHub. GitHub does not accept your account password in the terminal.
5. Refresh the GitHub page. You should see your files, and no `.env` file.

## Part B: connect Cloudflare
1. Sign in at dash.cloudflare.com (free account). Open **Workers & Pages**, click **Create application**, then **Import a repository** (Connect to Git). Authorise GitHub and choose `edurecord`.
2. Settings:
   - Project name: `edurecord` (it must match the name in wrangler.jsonc)
   - Production branch: `main`
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
   - Root directory: leave empty
   - Build variables (under variables and secrets for the build):
     `VITE_SUPABASE_URL` = the same value as in your local `.env` file
     `VITE_SUPABASE_ANON_KEY` = the same value as in your local `.env` file
     These are public values. Vite bakes them into the site while building, so they must be set here.
3. Click **Save and Deploy** and watch the build log. When it succeeds you get an address like `https://edurecord.YOUR-NAME.workers.dev`.
4. If the page says "not connected to its database", the two build variables are missing or misspelled. Fix them and redeploy (Deployments > Retry, or push a new commit).

## Part C: tell Supabase and Resend the new address
1. Supabase > Authentication > URL Configuration: set **Site URL** to your new address. Under **Redirect URLs** add `https://YOUR-ADDRESS/reset` and `https://YOUR-ADDRESS/**`. Keep the localhost ones if you still develop locally.
2. Supabase > Edge Functions > Secrets: change `SITE_URL` to your new address (emails link to it).
3. Test: open the address, sign in, open a deep page such as /app/director/people and press refresh, try "Forgot password".

## Part D: updating the site later
Copy the changed files into the project folder, then:
`git add .`
`git commit -m "Describe the change"`
`git push`
Cloudflare builds and publishes automatically in a minute or two. To go back: Workers & Pages > edurecord > Deployments, pick an earlier version and roll back.

## Optional: your own address
Workers & Pages > edurecord > Settings > Domains & routes > Add custom domain (the domain's DNS must be on Cloudflare). Then use the new address in Part C.

## Safety
- Never commit secrets. `.env` is ignored by Git. The Supabase publishable key is meant to be public; the service_role key and Resend key live only in Supabase secrets.
- Turn on two-factor authentication for GitHub, Cloudflare and Supabase.
- Keep the repository private.
