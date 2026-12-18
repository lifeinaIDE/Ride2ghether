# RideTogether India — Pre-Launch Production Checklist

> **Current Status:** Academic SaaS prototype complete locally (`http://localhost:3000`) with full domain logic, UI workflows, Supabase SQL/RLS/Edge Function definitions, and **Simulated UPI Test Mode**. Live Supabase deployment and real payment gateway onboarding remain pending below.

## 1. Environment & Infrastructure Setup (Owner Action Required)
- [ ] Create a Supabase project in `lifeinaIDE's Org` (`ap-south-1` Mumbai recommended).
- [ ] Run `supabase/migrations/202612160001_initial_schema.sql` against the Supabase Postgres database (`supabase db push` or SQL Editor).
- [ ] Configure Supabase Auth → Providers → Email with **Confirm email** enabled and set Site URL + Redirect URLs.
- [ ] Copy `.env.example` to `.env.local` and set:
  - `SUPABASE_URL`
  - `SUPABASE_ANON_KEY`
  - `PLATFORM_FEE_PAISE=0`
- [ ] Deploy Edge Functions (`supabase/functions/signed-doc-url` and `supabase/functions/delete-account`) and configure `SUPABASE_SERVICE_ROLE_KEY` as a Supabase function secret (**never** expose service role key in frontend code or Git).
- [ ] Seed at least one Admin account in `public.profiles` with `role = 'admin'` via service role SQL.

## 2. Payments & Commercial Compliance (Important)
- [ ] **Razorpay skipped by user request:** Currently using **Simulated UPI Test Mode** (zero KYC, ₹0 real charges). Before accepting real passenger funds:
  - Integrate an RBI-licensed aggregator with marketplace/split escrow support (e.g., Stripe Sandbox/Live, Cashfree Verification & Payouts, or PayU / Razorpay Route once business KYC / GST / bank account are ready).
  - Never process real payouts directly in browser state; enforce all signature verification and webhook idempotency inside Edge Functions.
- [ ] Verify non-commercial carpooling cost-sharing cap limits under applicable state Motor Vehicles Act guidance.

## 3. Verification, Moderation & Legal Sign-Off
- [ ] Have qualified Indian legal counsel review and replace all four **"Draft — Needs Legal Review"** documents (`Privacy Policy`, `Terms of Service`, `Cancellation & Refund Policy`, `Safety Guidelines`).
- [ ] Assign a real named Grievance Officer, phone/email SLA, and IT Rules (Intermediary Guidelines) contact on the Landing Page.
- [ ] Wire real admin document review workflows backed by Supabase `vehicle-documents` private Storage signed URLs (`120s` expiry).
- [ ] Connect `useAuth` and `rideStorage` CRUD helpers directly to `@supabase/supabase-js` RPCs (`hold_ride_seats`) instead of `localStorage` once Supabase credentials are active in `.env.local`.

## 4. Security & Operational Hardening
- [ ] Enforce server-side IP/account rate limiting in Edge Functions / WAF (currently local fallback limits login, start code attempts, chat, and reports in client storage).
- [ ] Add automated RLS integration tests against a staging Supabase project (`supabase test db`) verifying cross-user isolation (`driver A` vs `driver B`, `passenger A` vs `passenger B`, non-admin privilege escalation).
- [ ] Set up error monitoring (e.g., Sentry) and automated database backup verification.
