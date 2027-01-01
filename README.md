<p align="center">
  <img src="docs/images/home.jpg" alt="The home page of Amin International Hotel: mountains around Jinka at dusk, with a booking bar" width="100%">
</p>

<h1 align="center">Amin International Hotel, Jinka</h1>

<p align="center">
  <strong>A hotel website and the system that runs the hotel, in one application.</strong><br>
  Built for Southern Ethiopia: three languages, prices in birr, local payments, and light enough for a slow phone connection.
</p>

<p align="center">
  <a href="#what-guests-see">For guests</a> ·
  <a href="#what-the-team-uses">For the team</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#run-it">Run it</a> ·
  <a href="#guides">Guides</a>
</p>

<p align="center">
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-0b2a20">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-0b2a20">
  <img alt="TypeScript, strict" src="https://img.shields.io/badge/TypeScript-strict-0b2a20">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-15%2B-0b2a20">
  <img alt="Three.js" src="https://img.shields.io/badge/Three.js-terrain-c6a052">
  <img alt="English, Amharic, Afaan Oromo" src="https://img.shields.io/badge/languages-EN%20%C2%B7%20%E1%8A%A0%E1%88%9B%20%C2%B7%20OM-c6a052">
</p>

> **Status: a [demonstration copy](https://amin-international-hotel.vercel.app) is online, with sample data and pretend payments. Not yet open to real guests.** Room types, prices and dishes are samples and are marked *Sample* on every page. No photograph on the site shows the hotel: the building and the rooms are 3D designs, and say so. The guests and figures in the pictures below are invented.

## Why it is different

- **The land is the design.** The mountains on the home page are the real ground around Jinka, drawn in 3D from open elevation data. The same contour lines run through the whole site.
- **A room cannot be sold twice.** The database itself refuses overlapping stays. In testing, 30 guests went for 3 rooms at the same moment: 3 got one, and 27 were told politely.
- **It does not take a browser's word for a payment.** A booking is confirmed only after the payment provider has been asked directly.
- **It says what it does not know.** Unconfirmed details are labelled, and every image has its author and licence on record.

## What guests see

<img src="docs/images/hotel.jpg" alt="Home page section with a 3D model of the hotel in the evening, beside the opening date and links to photographs" width="100%">

**The hotel in 3D.** The model turns as guests scroll, or under a finger. When the hotel uploads its own photograph with "front" in the title, the photograph takes its place.

<img src="docs/images/rooms-3d.jpg" alt="Four rooms in 3D: suite, family, twin and standard" width="100%">

**Step inside every room.** Guests stand in the room, look all the way round and switch from day to evening. These are designs, labelled as such, until the hotel adds its own photographs. How they are made: [`scripts/render`](scripts/render/README.md).

| | |
|---|---|
| ![Booking page listing rooms that are free on the chosen dates](docs/images/booking.jpg) | ![Discover page with a 3D relief map of the south](docs/images/discover.jpg) |
| **Book in four steps.** True availability, promo codes, and a total worked out on the server. | **Discover the south.** Turn a 3D map of the Omo Valley and read about each place. |

<p align="center"><img src="docs/images/phone.jpg" alt="Three phone screens: the home page in English and in Amharic, and the booking page" width="760"></p>

Guests can also find and manage a booking, ask for a late arrival or an airport pickup, download an invoice, collect loyalty points and leave a review after their stay.

## What the team uses

| | |
|---|---|
| ![Dashboard overview with rooms, arrivals and money collected](docs/images/dashboard.jpg) | ![Room calendar with a row for each room and a bar for each stay](docs/images/room-calendar.jpg) |
| **Overview.** Who arrives, what needs cleaning, what is still to collect. | **Room calendar.** Two weeks of every room at a glance. |

| Area | Included |
|---|---|
| **Front desk** | Walk-ins, check-in and check-out, group and corporate bookings, guest history, folios and invoices |
| **House** | Cleaning tasks, maintenance, lost and found |
| **Restaurant** | Till, kitchen screen, charge to room, menu and recipe costs |
| **Stock** | Suppliers, purchase orders, batches with expiry dates, reorder alerts |
| **Money** | Payments, approved refunds, expenses, daily cash count, reports to print or export |
| **People** | Shifts, attendance, leave, and 10 roles that limit what each person can see |
| **Growth** | Offers, coupons, newsletter, poster maker, prepared social posts |
| **Safety** | An audit log that cannot be edited, sign-in limits, tested backups |

<p align="center"><img src="docs/images/finance.jpg" alt="Finance page with money in, expenses, VAT and a six-month chart" width="760"></p>

## How it works

```mermaid
flowchart LR
  G[Guest] --> W[Website]
  S[Staff] --> D[Dashboard]
  W --> A[API: sign-in, permission,<br>limit and input checks]
  D --> A
  A --> R[Business rules]
  R --> P[(PostgreSQL)]
  R <--> Y[Chapa, telebirr]
  R --> M[Email, SMS, WhatsApp]
  C[Scheduler] --> R
```

One Next.js application and one PostgreSQL database, so there is one thing to host and one set of rules. Money is stored as exact decimals, never as floating-point numbers. More in [Architecture](docs/ARCHITECTURE.md).

```
src/app/(site)     public website, in three languages
src/app/admin      staff dashboard
src/app/api        the API behind both
src/server         booking, payments, stock, finance and every other rule
src/components     interface parts, including the 3D terrain
src/lib/i18n       English, Amharic and Afaan Oromo text
db/migrations      database schema
tests              unit, integration and browser tests
```

## Run it

You need Node 22 or newer and PostgreSQL 15 or newer.

```bash
npm install
createdb hotel
cp .env.example .env.local          # set DATABASE_URL
npm run db:migrate && npm run db:seed
npm run admin:create -- you@example.com "Your Name"     # prints a one-time password
npm run dev                          # http://localhost:3000, staff at /admin
```

<details>
<summary><strong>Look around with invented guests and bookings</strong></summary>

Put `ALLOW_DEMO=1`, `PAYMENTS_SANDBOX=1` and a `DEMO_PASSWORD` of your own in `.env.local`, then run `npm run db:seed:demo` on an **empty** database. Every page then carries a demonstration banner.

Sign in at `/admin` as `super.admin`, `owner`, `general.manager`, `receptionist`, `accountant`, `housekeeping.manager`, `housekeeping.staff`, `restaurant.manager`, `restaurant.staff` or `inventory.manager`, each followed by `@demo.example`.

Never load demo data into the hotel's real database.
</details>

## Tested

```bash
npm run typecheck     # types
npm test              # 83 unit and integration tests
npm run test:e2e      # 39 browser tests, on desktop and phone sizes
```

These cover races for the last room, false and repeated payment messages, every role against every endpoint, accessibility rules, and speed on a slow connection. Results are in the [test report](docs/TEST_REPORT.md).

**Not yet tried with real accounts:** Chapa, telebirr, email, SMS, WhatsApp, social posting and cloud hosting. The Amharic and Afaan Oromo text needs a fluent reader. The system does not claim Ethiopian tax compliance.

## Guides

| Guide | For |
|---|---|
| [Admin guide](docs/ADMIN_GUIDE.md) | The hotel team |
| [Deployment](docs/DEPLOYMENT.md) · [Environment](docs/ENVIRONMENT.md) · [Backup and recovery](docs/BACKUP_RECOVERY.md) | Whoever hosts it |
| [Payments](docs/PAYMENTS.md) | Finance and developers |
| [Architecture](docs/ARCHITECTURE.md) · [API](docs/API.md) · [Design system](docs/DESIGN_SYSTEM.md) · [Testing](docs/TESTING.md) | Developers |
| [Research and image register](docs/RESEARCH.md) · [Content to review](docs/CONTENT_REVIEW.md) | The hotel's owner |

## Credits

Regional photographs by Rod Waddington, Richard Mortel and ProtoplasmaKid, under Creative Commons licences. Terrain from Terrain Tiles on AWS and Natural Earth. Full details are in the [image register](docs/RESEARCH.md#image-register).

No open-source licence has been chosen for the code yet.
