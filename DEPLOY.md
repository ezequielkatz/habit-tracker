# Habit Tracker — Deployment Guide
## Stack: React + Supabase + Netlify

---

## STEP 1 — Supabase Setup

1. Go to https://supabase.com and create a free account
2. Click "New Project" → give it a name (e.g. "habit-tracker") → set a DB password → Create
3. Wait ~2 minutes for the project to be ready
4. Go to **SQL Editor** → **New query**
5. Paste the entire contents of `supabase_schema.sql` → click **Run**
6. Go to **Authentication** → **Providers** → make sure **Email** is enabled
7. Go to **Settings** → **API** → copy:
   - `Project URL` → this is your REACT_APP_SUPABASE_URL
   - `anon public` key → this is your REACT_APP_SUPABASE_ANON_KEY

---

## STEP 2 — GitHub Setup

1. Create a free account at https://github.com
2. Create a new repository called "habit-tracker" (private or public)
3. Upload all the project files to the repo
   - Or use: `git init`, `git add .`, `git commit -m "init"`, `git push`

---

## STEP 3 — Netlify Deploy

1. Go to https://netlify.com and create a free account
2. Click **"Add new site"** → **"Import an existing project"**
3. Connect to GitHub → select your "habit-tracker" repo
4. Build settings (should auto-detect):
   - Build command: `npm run build`
   - Publish directory: `build`
5. Click **"Show advanced"** → **"New variable"** → add:
   - Key: `REACT_APP_SUPABASE_URL` → Value: your Supabase URL
   - Key: `REACT_APP_SUPABASE_ANON_KEY` → Value: your Supabase anon key
6. Click **Deploy site**
7. In ~2 minutes your app will be live at a URL like `https://amazing-name-123.netlify.app`
8. Optionally: go to **Domain settings** to set a custom domain

---

## STEP 4 — Test

1. Open your Netlify URL
2. Register with an email and password
3. Check your email for the confirmation link (click it)
4. Log in — your habits will be pre-loaded with the 9 defaults
5. Share the URL with other people — they register independently and have their own data

---

## Optional: Disable email confirmation (easier for testing)

In Supabase → Authentication → Settings → uncheck "Enable email confirmations"
Users can log in immediately after registering without confirming email.

---

## File structure

```
habit-tracker/
├── public/
│   └── index.html
├── src/
│   ├── components/
│   │   ├── AuthGate.jsx      ← login/register screen
│   │   └── HabitTracker.jsx  ← main app
│   ├── supabaseClient.js     ← Supabase connection
│   ├── App.js                ← entry point
│   └── index.js
├── .env.example              ← copy to .env.local with your keys
├── .gitignore
├── netlify.toml
├── package.json
└── supabase_schema.sql       ← run this in Supabase SQL Editor
```
