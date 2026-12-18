# RideTogether India — Project Context (`CONTEXT.md`)

**Stack:** React 19 (JSX) · React Router v7 · Webpack 5 + Babel · Plain CSS (`src/styles/index.css`) · `@supabase/supabase-js` (`localStorage` fallback when `.env.local` is unset) · `node:test`

> Note: Build/dev uses **Webpack 5 + Babel** (`.env` / `.env.local` variables injected via `DefinePlugin`) because Rollup's native Windows binary is blocked by Application Control on this workstation.

## Routes
| Route | Access | Purpose |
|---|---|---|
| `/` | Public | SaaS Landing page (How it works, Safety, Cost-share math, FAQ, Grievance contact, Drive/Ride doors) |
| `/welcome` | Public | Dual-portal quick selector (Drive vs Ride) |
| `/driver/login`, `/driver/signup` | Public | Driver auth + vehicle onboarding |
| `/passenger/login`, `/passenger/signup` | Public | Passenger auth |
| `/admin/login` | Public | Admin moderation login |
| `/legal/privacy`, `/legal/terms`, `/legal/refund`, `/legal/safety` | Public | Legal & safety policies (`Draft — Needs Legal Review`) |
| `/trip-share/:token` | Public | Expiring, revocable read-only live trip-share viewer |
| `/account/privacy` | Authenticated (`driver` / `passenger` / `admin`) | Profile name & self-declared gender, block list management, hold-to-delete account |
| `/driver/dashboard` | `driver` | Cockpit: metrics, notifications, maintenance alerts, posted rides, start-code verify, complete trip, rate passenger, chat, report/block |
| `/driver/garage` | `driver` | Multi-vehicle parking bays, Indian/BH plate validation, colours, archive/default, private doc uploads & statuses |
| `/driver/mileage` | `driver` | Odometer/fuel log, km/L, km/kg, km/kWh SVG trend chart |
| `/driver/maintenance` | `driver` | Service due, Insurance & PUC expiry, tyre notes |
| `/driver/fare` | `driver` | Distance-based fuel + toll cost-sharing splitter |
| `/driver/post` | `driver` | Publish verified vehicle ride with cost-sharing cap, `womenOnly`, `womenReservedSeats`, public landmark & exact pickup |
| `/driver/ride-posted` | `driver` | Departure animated SVG celebration |
| `/driver/earnings` | `driver` | Read-only simulated cost-sharing & refund ledger (`Test Mode`, no real payouts) |
| `/passenger/search` | `passenger` | Highway route search (Delhi, Mumbai, Bengaluru, Hyderabad, Pune) |
| `/passenger/results` | `passenger` | Cab list, safety filters (`Women-Only`, `Woman Driver`, `Verified Driver`), driver ratings, compare up to 3 |
| `/passenger/ride-details` | `passenger` | Pre-booking driver/rating/plate, companion gender declarations, 10m seat hold, Simulated UPI checkout (`Test Mode`), 4-digit start code |
| `/passenger/my-trips` | `passenger` | Upcoming/Past/Cancelled tabs, start code, Hold-for-SOS (`112`/`181`), live trip share, chat, report/block, rate driver, cancel/refund |
| `/passenger/payments` | `passenger` | Simulated UPI payment receipts & refund history (`Test Mode`) |
| `/admin` | `admin` | Review vehicle documents, resolve safety reports, verify gender flags, suspend accounts, read audit log |

## Demo Credentials (Local Test Mode)
- **Driver:** `driver@ridetogether.in` / `driver123`
- **Passenger:** `passenger@ridetogether.in` / `passenger123`
- **Admin:** `admin@ridetogether.in` / `admin123`

## Data Model & Contracts
- **Supabase Migration:** `supabase/migrations/202612160001_initial_schema.sql` (`profiles`, `vehicles`, `vehicle_documents`, `user_blocks`, `rides`, `bookings`, `payments`, `driver_ledger`, `trip_shares`, `chat_messages`, `reports`, `ratings`, `admin_audit_logs`, `notifications`; RLS on every table using `TO authenticated` and `(select auth.uid())`; atomic `public.hold_ride_seats` RPC; private `vehicle-documents` bucket).
- **Edge Functions:** `supabase/functions/signed-doc-url/index.ts`, `supabase/functions/delete-account/index.ts`.
- **Payments:** Skipped Razorpay per user request; implemented **Simulated UPI Test Mode** (`PLATFORM_FEE_PAISE=0` default, 10-minute seat holds, cost-sharing fare cap, idempotent capture, tiered refunds: 100% >=24h or driver cancel, 50% 2–24h, 0% <2h).
- **Privacy & Safety:** No Aadhaar collected or stored; gender is self-declared (`Verified` shown only after Admin review); pre-booking chat masks phone/email/UPI strings; SOS opens `tel:112` / `tel:181` with explicit browser limitations.

## Known Limitations
- Live Supabase database/storage calls require configuring `.env.local` and deploying `supabase/` migrations & Edge Functions; without `.env.local`, persistence uses browser `localStorage` + `sessionStorage`.
- All legal/refund/safety policies are marked `Draft — Needs Legal Review`.

## Changelog
- **2026-12-16 (Multi-User SaaS Phases 0–4):**
  - Fixed Garage vehicle creation & rebuilt multi-vehicle Garage with BH/Indian plate validation, colour picker, archive/default, and 4 document compliance slots gating `PostRidePage`.
  - Added Supabase schema, strict RLS policies, private storage bucket, Edge Functions, Admin verification & moderation console (`/admin`), and `AccountPrivacyPage` (`/account/privacy`).
  - Added Simulated UPI checkout (`PLATFORM_FEE_PAISE=0`), 10-minute seat holds, cost-sharing fare cap, idempotent payments, tiered refunds, passenger receipts, and read-only driver earnings ledger.
  - Added Women-Only rides, Women-Reserved seats with companion declarations, Ride Start Codes, Hold-for-SOS (`112`/`181`), expiring/revocable Live Trip Share, masked pre-booking chat, two-way ratings, report/block pairs, public SaaS Landing Page (`/`), draft legal pages (`/legal/*`), `LAUNCH_CHECKLIST.md`, and 21 passing `node:test` unit tests.
