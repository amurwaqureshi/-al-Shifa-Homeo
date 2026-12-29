# Al - Shifa Homoeo Care — Clinic Management & Patient Portal PWA

A modular, offline-first, bilingual (**English LTR + Urdu RTL**) Progressive Web Application (PWA) built with React, Vite, Tailwind CSS, and Firebase (Authentication & Cloud Firestore) for homoeopathic clinic management and QR-verified patient record access.

## Key Features

- **Bilingual UI (English LTR & Urdu RTL):** Seamless language switching across public pages, clinic schedule, health guidance banners, and clinical workflows.
- **Offline-First Architecture:** Persistent local caching with delta synchronization so clinic operations continue smoothly even on unreliable connections.
- **Modular 7-Domain Structure:**
  - `public` — Public clinic storefront, doctors directory, weekly timings, and QR-based patient portal.
  - `dashboard` — Daily clinic overview and quick actions.
  - `queue` — Live token queue management and printable/shareable token slips.
  - `patients` — Patient profiles, visit history, vitals/BMI tracking, and QR cards.
  - `clinical` — Consultations, prescription pad generation, and reusable Rx templates.
  - `pharmacy` — Remedy catalog, potency/variant inventory, and stock status tracking.
  - `finance` — Billing, invoices, discount calculations, receipts, and financial reports.
  - `settings` — Clinic profile, doctors, staff role management, PIN lock, and theming.
- **Role-Based Access Control (RBAC):** Supports `owner_doctor`, `doctor`, and `receptionist` roles backed by Firebase Authentication and Firestore Security Rules.
- **WhatsApp-Ready Exports:** Client-side JPG image and PDF generation for prescriptions, receipts, and token slips.

## Screenshots

### Public Clinic Home (English LTR)
![Public Clinic Home - English](screenshots/01-home-english.png)

### Public Clinic Home (Urdu RTL)
![Public Clinic Home - Urdu RTL](screenshots/02-home-urdu-rtl.png)

### Staff Portal Sign-In
![Clinic Staff Sign In](screenshots/03-staff-login.png)

## Tech Stack

- **Frontend:** React 18, Vite 8, Tailwind CSS 3, Lucide Icons
- **Backend & Auth:** Firebase Authentication (Google Sign-In), Cloud Firestore
- **PWA & Exports:** Service Worker (`public/sw.js`), Web App Manifest, `html-to-image`, `jsPDF`
- **Testing:** Node.js built-in test runner (`node --test`)

## Getting Started

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and add your own Firebase project credentials:
```bash
cp .env.example .env
```

Also update `.firebaserc` with your Firebase project ID and update the master owner email in `firestore.rules` before deploying rules.

### 3. Run Locally
```bash
npm run dev
```

### 4. Run Tests & Production Build
```bash
npm test
npm run build
```

## Project Structure

```text
al-shifa-homeo-care/
├── public/                 # PWA manifest, service worker, app icons
├── screenshots/            # Application UI screenshots
├── src/
│   ├── context/            # Global clinic state & sync context
│   ├── design-system/      # AppShell, tokens, reusable UI primitives
│   ├── domain/             # Pure business logic (calculations, dates, formatters, auth)
│   ├── hooks/              # Custom React hooks
│   ├── i18n/               # English (en.js) & Urdu (ur.js) translations
│   ├── modules/            # Feature modules (clinical, dashboard, finance, patients, pharmacy, public, queue, settings)
│   └── services/           # Firebase core, delta sync engine, portal, QR, export/share
├── tests/                  # Domain unit tests
├── .env.example            # Environment variable template
├── firebase.json           # Firebase Hosting & Firestore config
└── firestore.rules         # Firestore Security Rules
```

## Security Notice

All API keys, OAuth client IDs, owner emails, and personal clinic contact details have been excluded from this repository. Always configure secrets via `.env` (which is git-ignored) and never commit credentials to version control.
