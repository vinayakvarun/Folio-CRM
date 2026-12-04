# Folio Deployment & Packaging Guide

This guide covers deploying **Folio — Client CRM & Knowledgebase** on open-source **Supabase** + **Vercel** (via GitHub) and packaging the Windows desktop `.exe` with **Electron**.

---

## 1. Set Up Supabase (Database, Auth, Storage & Realtime)

1. Create a new project in [Supabase](https://supabase.com) (or spin up a self-hosted open-source Supabase instance).
2. Open **SQL Editor → New Query** and paste the full contents of `supabase/schema.sql`, then click **Run**.
   This script automatically provisions:
   - Tables: `public.profiles`, `public.clients`, and `public.documents` (with a `search_vector` `tsvector` column, trigger, and GIN index for fast global full-text search).
   - Row Level Security (RLS) policies allowing all authenticated team members to read/create/edit records while restricting permanent client deletion strictly to `admin` accounts.
   - The `doc-images` Storage bucket (15 MB limit, raster image MIME allowlist) and Storage RLS policies.
   - Realtime publications for `public.clients` and `public.documents`.
3. Verify the Storage bucket exists under **Storage → Buckets → `doc-images`** (created automatically by section 5 of `supabase/schema.sql`).
4. Under **Authentication → Providers**, verify **Email** is enabled. (Optional: disable email confirmation under **Authentication → Providers → Email** if you want immediate onboarding for your internal ~30-person team.)
5. Copy your credentials from **Project Settings → API**:
   - **Project URL** (`VITE_SUPABASE_URL`)
   - **Project API key (`anon` / `public`)** (`VITE_SUPABASE_ANON_KEY`)
6. After signing up your first account in the app, promote your administrator in **SQL Editor**:
   ```sql
   update public.profiles
   set role = 'admin'
   where email = 'you@company.com';
   ```

---

## 2. Deploy to Vercel via GitHub

1. Push this repository to a GitHub repository.
2. Sign in to [Vercel](https://vercel.com), click **Add New → Project**, and import your GitHub repository.
   - Vercel automatically detects `vercel.json` (`framework: vite`, build command `npm run build`, output directory `dist`).
3. Under **Environment Variables**, add:
   - `VITE_SUPABASE_URL` = `https://your-project-ref.supabase.co`
   - `VITE_SUPABASE_ANON_KEY` = `your-supabase-anon-public-key`
4. Click **Deploy**.
5. Once live (e.g. `https://folio-crm.vercel.app`), add your Vercel URL to Supabase under **Authentication → URL Configuration → Site URL** and **Redirect URLs** so email confirmation links work cleanly.

Every push to `main` on GitHub will automatically rebuild and publish updates to Vercel.

---

## 3. Build the Windows Desktop `.exe` (Electron)

### Option A: Live Vercel URL Mode (Recommended for ~30 users)
Loading the live Vercel URL inside Electron means every push to GitHub automatically updates the UI for all desktop users without reinstalling `.exe` files—while falling back to the local bundled `dist/index.html` if offline.

1. Open `electron/main.cjs` and set `APP_URL` to your deployed Vercel URL:
   ```js
   const APP_URL = process.env.FOLIO_APP_URL || 'https://your-folio-app.vercel.app';
   ```
   *(Leave `APP_URL` as `''` if you want the `.exe` to run exclusively from the local `dist/index.html` bundle. In offline-bundle mode, make sure `.env.local` contains `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` before building so Vite injects them into `dist/`.)*

### Option B: Build the Installer & Portable `.exe`

Run the following on a Windows machine (or a CI runner with Windows / Wine configured):

```bash
# 1. Install all dependencies (including Electron and electron-builder)
npm install

# 2. Optional: test the desktop window locally first
npm run build
npm run electron:start

# 3. Package both the Windows NSIS installer and standalone portable .exe
npm run build:exe
```

Packaged outputs are written to `release/`:
- `release/Folio Setup 1.0.0.exe` — Standard Windows installer (`nsis`, desktop + Start Menu shortcuts, customizable install path).
- `release/Folio-Portable-1.0.0.exe` — Standalone portable executable (zero installation required).

### Desktop Features Included
- Remembers window size, position, and maximized state across launches (1280×800 default).
- Native shortcuts (`Ctrl+C`, `Ctrl+V`, `Ctrl+X`, `Ctrl+A`, `Ctrl+Z`, `Ctrl+K` Command Palette, `Ctrl+P` Print-to-PDF) and right-click context menus.
- Opens external links (`https://`, `http://`, `mailto:`) in the user's default browser.
- Built-in Online/Offline status indicator in the sidebar footer and document export to Markdown (`.md`) and Print-to-PDF.
