# VIT AP Campus Events

Production campus event discovery, On Duty (OD) verification, moderation, and media management platform built for **VIT-AP University** using **React + TypeScript + Tailwind CSS**, **Firebase Authentication & Cloud Firestore**, **Cloudinary**, and **Vercel Serverless Functions**.

---

## Architecture & Portals

The platform maintains strictly separated authorization roles (`super_admin`, `admin`, and `student`) enforced via Firebase ID token custom claims, [firestore.rules](firestore.rules), and backend server verification:

1. **Public & Student Portal (`/`, `/calendar`, `/saved-events`, `/events/:id`, `/submit-event`, `/report-issue`, `/contact-us`, `/student/*`)**
   - Unauthenticated visitors can browse live published events, search, filter by category/date/OD status, inspect the IST calendar, and submit contact inquiries.
   - Verified `@vitapstudent.ac.in` students (Email/Password + Google Sign-In) complete one-time profile onboarding (`regNo` uniqueness locked atomically via `student_reg_nos`), sync saved events across devices, submit campus events, and attach private issue screenshots.
2. **Admin CMS Portal (`/admin/*`)**
   - Strictly isolated from public navigation (`RequireAdmin` + Firebase Auth `admin` claim + active `admins/{uid}` check).
   - Provides real-time dashboard analytics, 8-section Create/Edit Event workflow, Cloudinary poster uploads, IST lifecycle status & scheduled publishing, OD verification, submission approval/rejection, private issue screenshot viewer, contact inbox, student directory suspension/reactivation, announcements, categories, editable legal summaries, and audit logs.
3. **Super Admin Portal (`/super-admin/*`)**
   - Restricted strictly to the pinned `super_admin` UID + verified custom claims (`RequireSuperAdmin` + `assertSuperAdminClaims`).
   - Provisions/edits/suspends/deletes administrator accounts, resets passwords with refresh-token revocation, manages global platform flags & maintenance mode, and inspects security audit logs.

---

## Key Capabilities

- **Cloud Firestore Real-Time Sync**: Zero mock data; live `onSnapshot` listeners across events, categories, announcements, community queues, student profiles, and audit logs.
- **IST (`Asia/Kolkata`) Lifecycle & Autonomous Scheduler**: Event lifecycle (`Upcoming`, `Closing Soon`, `Happening Today`, `Registration Closed`, `Completed`, `Cancelled`) and due `Scheduled` event publishing compute deterministically in IST via frontend helpers (`src/lib/eventLifecycle.ts`), background sweeper (`server/scheduledPublisher.mjs`), and Vercel Cron (`/api/cron/publish-scheduled`).
- **Server-Controlled Cloudinary Media Pipeline (`server/cloudinaryService.mjs`)**:
  - Strict `1 MB` cap, binary magic-byte + pixel dimension validation (JPG/JPEG/PNG/WebP), optional client-side canvas compression (~100–200 KB), upload progress, and sliding-window rate limits.
  - Private `authenticated` delivery mode for Report Issue screenshots streamed only to active Admins via `/api/admin/media/screenshot`.
  - Reference-checked deletion (`/api/media/delete`) confirms zero Firestore references remain before deleting assets from Cloudinary.

---

## Project Structure

```text
├── api/                    # Vercel Serverless Function entrypoints (/api/* & /api/index)
├── public/                 # Static branding logos (logo-light.png, logo-dark.png)
├── scripts/                # Firebase Admin bootstrap script (bootstrap-super-admin.mjs)
├── server/                 # Node/Vercel API handler, auth guards, Cloudinary & IST scheduler
├── src/
│   ├── components/         # Reusable UI, layouts, auth route guards, dropzone & poster image
│   ├── context/            # Auth (Student/Admin/SuperAdmin), Theme, & live Firestore AppState
│   ├── lib/                # Firebase SDK, API client, IST lifecycle, Cloudinary helpers
│   └── pages/              # Public, Student, Legal, Admin CMS, & Super Admin routes
├── tests/                  # Node test runner unit & integration verification suites
├── firestore.rules         # Hardened Cloud Firestore Security Rules
├── vercel.json             # Same-origin routing, security headers, & Vercel Cron config
└── .env.example            # Sanitized environment template (no secrets)
```

---

## Local Development Setup

### Prerequisites
- Node.js `>= 20.0.0`
- A Firebase project (`Authentication` + `Cloud Firestore`) and service account JSON stored **outside** the repository
- A Cloudinary account for media uploads

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
1. **Frontend (`.env.local` — gitignored):**
   Copy `.env.example` to `.env.local` and fill in your Firebase Web App values (`VITE_FIREBASE_*`). Leave `VITE_SUPER_ADMIN_API_URL` empty when using the Vite dev proxy (`vite.config.ts` forwards `/api` to port `8787`) or set `http://localhost:8787` locally if calling a standalone server directly.
2. **Backend (`.env` — gitignored, never prefix secrets with `VITE_`):**
   Add server-only keys in `.env`:
   ```env
   CLOUDINARY_CLOUD_NAME=your_cloud_name
   CLOUDINARY_API_KEY=your_api_key
   CLOUDINARY_API_SECRET=your_api_secret
   CRON_SECRET=replace_with_random_secret
   ```
3. **Firebase Admin SDK Credentials:**
   Set `GOOGLE_APPLICATION_CREDENTIALS` in your shell to the path of your Firebase service account JSON file (stored outside the workspace).

### 3. Run Backend API & Frontend Dev Server
```bash
# Terminal 1: Start local API + background IST scheduler (port 8787)
npm run dev:api

# Terminal 2: Start Vite frontend dev server (port 5173)
npm run dev
```

### 4. Bootstrap Super Admin & Deploy Firestore Rules
```bash
node scripts/bootstrap-super-admin.mjs
npx firebase-tools deploy --only firestore:rules
```

### 5. Local Firebase Emulator Suite (Recommended for Heavy Dev & QA)
To avoid consuming production Firebase Spark read/write quotas during development (requires Java JDK >= 17 and `firebase-tools`):
1. Set `VITE_USE_FIREBASE_EMULATOR=true` in `.env.local` (and `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099`, `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080` for local API/tests).
2. Start the Auth & Firestore emulators configured in [firebase.json](firebase.json):
   ```bash
   npm run emulators
   ```

---

## Verification & Build

```bash
# TypeScript typecheck
npx tsc --noEmit

# Run unit test suites (Auth RBAC, IST Lifecycle, Cloudinary Media, Vercel Scheduler, Firebase Cache Optimization)
npm test

# Build production static bundle into dist/
npm run build
```

---

## GitHub & Vercel Deployment Guide

1. **Private GitHub Repository:** Ensure `.env`, `.env.local`, service account JSONs, `dist/`, `node_modules/`, and `*.tsbuildinfo` remain ignored via `.gitignore` before pushing.
2. **Vercel Project Settings:**
   - **Framework Preset:** Vite (`Build Command`: `npm run build`, `Output Directory`: `dist`)
   - **Environment Variables:** Add `VITE_FIREBASE_*` keys, `FIREBASE_SERVICE_ACCOUNT_JSON` (stringified JSON), `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CRON_SECRET`, and optional `ALLOWED_ORIGIN`. Leave `VITE_SUPER_ADMIN_API_URL` unset so frontend calls hit same-origin `/api/*`.
   - **Cron Plan & Autonomous Scheduling:** [vercel.json](vercel.json) uses a Vercel Hobby-compatible daily cron (`0 0 * * *`) on `/api/cron/publish-scheduled` alongside a rate-limited server endpoint (`POST /api/public/sync-scheduled`) triggered on site visits so scheduled events publish automatically in IST even when no administrator has the CMS open. For finer off-site intervals on Hobby, invoke `/api/cron/publish-scheduled` with `Authorization: Bearer <CRON_SECRET>`.
   - **Firebase Auth Domains:** Add your Vercel domain (`*.vercel.app` / custom domain) in **Firebase Console → Authentication → Settings → Authorized domains**.

---

## Development Status

### Completed
- **Authentication & Session Persistence:** Firebase Email/Password & Google Sign-In (`@vitapstudent.ac.in`), verified Super Admin & provisioned Admin RBAC via custom claims, `browserLocalPersistence`, automatic token refresh (`onIdTokenChanged`), and transient Firestore/network resilience without premature logouts.
- **Discovery & Event Details UI:** Portrait-first `2:3` poster cards (`object-contain`), fullscreen zoom lightbox, horizontal auto-playing Featured Events carousel with Admin ordering/interval controls, IST calendar, saved-events sync, and mobile full-width **Register on Official Portal** CTA.
- **Admin CMS & Super Admin Portals:** Full 8-section Create/Edit Event form, Cloudinary `<= 1 MB` media pipeline, announcements manager, OD tracking, submissions/issues/messages queues, audit logs, and pinned bottom-left Admin profile Sign Out control.
- **Production Infrastructure:** Hardened `firestore.rules`, same-origin Vercel serverless routing (`/api/*`), security headers, and automated IST scheduled publishing.

### Remaining Tasks
- **Native Android Student Application:** Build the companion Android app reusing the existing Firebase project, Cloud Firestore collections/rules, and Cloudinary image delivery conventions (no backend redesign required).
- **Optional Firestore Quota Scaling:** If daily active campus traffic exceeds Firebase Spark tier free read/write quotas, upgrade the Firebase project billing tier (`Blaze`) to prevent `RESOURCE_EXHAUSTED` throttling.

