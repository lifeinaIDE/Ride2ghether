-- RideTogether India — Initial Multi-User SaaS Schema, RLS, Storage & Atomic RPCs
-- Note: Zero Aadhaar storage. All monetary columns stored as integer paise.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Non-exposed schema for privileged helpers
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;

-- =========================
-- 1. PROFILES & ROLES
-- =========================
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  role text NOT NULL DEFAULT 'passenger' CHECK (role IN ('passenger', 'driver', 'admin')),
  gender_self_declared text NOT NULL DEFAULT 'prefer_not_to_say'
    CHECK (gender_self_declared IN ('woman', 'man', 'non_binary', 'prefer_not_to_say')),
  gender_verified_at timestamptz,
  gender_verification_method text,
  avatar_url text,
  is_suspended boolean NOT NULL DEFAULT false,
  privacy_consent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_profiles_role ON public.profiles(role);

CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND role = 'admin'
      AND is_suspended = false
  );
$$;

REVOKE ALL ON FUNCTION private.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_admin() TO authenticated;

-- Prevent self-escalation of role, suspension, or gender verification
CREATE OR REPLACE FUNCTION private.guard_profile_updates()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (SELECT auth.uid()) IS NOT NULL AND NOT private.is_admin() THEN
    NEW.role := OLD.role;
    NEW.is_suspended := OLD.is_suspended;
    NEW.gender_verified_at := OLD.gender_verified_at;
    NEW.gender_verification_method := OLD.gender_verification_method;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_guard_profile_updates
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION private.guard_profile_updates();

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
FOR SELECT TO authenticated
USING ((SELECT auth.uid()) = id OR private.is_admin());

CREATE POLICY "profiles_insert_self_non_admin" ON public.profiles
FOR INSERT TO authenticated
WITH CHECK (
  (SELECT auth.uid()) = id
  AND role IN ('passenger', 'driver')
  AND is_suspended = false
  AND gender_verified_at IS NULL
);

CREATE POLICY "profiles_update_own_or_admin" ON public.profiles
FOR UPDATE TO authenticated
USING ((SELECT auth.uid()) = id OR private.is_admin())
WITH CHECK ((SELECT auth.uid()) = id OR private.is_admin());

-- =========================
-- 2. VEHICLES & PRIVATE DOCUMENTS
-- =========================
CREATE TABLE public.vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('Sedan', 'SUV', 'Hatchback', 'Bike')),
  model text NOT NULL CHECK (char_length(trim(model)) >= 2),
  color text NOT NULL DEFAULT 'Pearl White',
  registration_number text NOT NULL,
  registration_key text NOT NULL UNIQUE,
  fuel_type text NOT NULL DEFAULT 'Petrol' CHECK (fuel_type IN ('Petrol', 'Diesel', 'CNG', 'Electric')),
  seats integer NOT NULL CHECK (seats >= 1 AND seats <= 6),
  features text[] NOT NULL DEFAULT '{}',
  is_default boolean NOT NULL DEFAULT false,
  archived_at timestamptz,
  verification_status text NOT NULL DEFAULT 'Pending'
    CHECK (verification_status IN ('Pending', 'Verified', 'Rejected', 'Expired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT bike_max_one_seat CHECK (type <> 'Bike' OR seats = 1)
);

CREATE INDEX idx_vehicles_driver ON public.vehicles(driver_id);
CREATE UNIQUE INDEX idx_vehicles_one_default_per_driver
  ON public.vehicles(driver_id)
  WHERE is_default = true AND archived_at IS NULL;

ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "vehicles_select_owner_admin_or_ride" ON public.vehicles
FOR SELECT TO authenticated
USING (
  driver_id = (SELECT auth.uid())
  OR private.is_admin()
  OR (archived_at IS NULL AND verification_status = 'Verified')
);

CREATE POLICY "vehicles_insert_own_driver" ON public.vehicles
FOR INSERT TO authenticated
WITH CHECK (
  driver_id = (SELECT auth.uid())
  AND verification_status = 'Pending'
  AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.role = 'driver' AND p.is_suspended = false
  )
);

CREATE POLICY "vehicles_update_own_or_admin" ON public.vehicles
FOR UPDATE TO authenticated
USING (driver_id = (SELECT auth.uid()) OR private.is_admin())
WITH CHECK (driver_id = (SELECT auth.uid()) OR private.is_admin());

CREATE POLICY "vehicles_delete_own_archived" ON public.vehicles
FOR DELETE TO authenticated
USING (driver_id = (SELECT auth.uid()) AND archived_at IS NOT NULL);

CREATE TABLE public.vehicle_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id uuid NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  driver_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  doc_type text NOT NULL CHECK (doc_type IN ('licence', 'rc', 'insurance', 'puc')),
  storage_path text NOT NULL,
  file_name text NOT NULL,
  status text NOT NULL DEFAULT 'Pending'
    CHECK (status IN ('Pending', 'Verified', 'Rejected', 'Expired')),
  expires_at date,
  rejection_reason text,
  reviewed_by uuid REFERENCES public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (vehicle_id, doc_type)
);

CREATE INDEX idx_vehicle_docs_status ON public.vehicle_documents(status);

ALTER TABLE public.vehicle_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "vehicle_docs_select_own_or_admin" ON public.vehicle_documents
FOR SELECT TO authenticated
USING (driver_id = (SELECT auth.uid()) OR private.is_admin());

CREATE POLICY "vehicle_docs_insert_own" ON public.vehicle_documents
FOR INSERT TO authenticated
WITH CHECK (driver_id = (SELECT auth.uid()) AND status = 'Pending');

CREATE POLICY "vehicle_docs_update_own_or_admin" ON public.vehicle_documents
FOR UPDATE TO authenticated
USING (driver_id = (SELECT auth.uid()) OR private.is_admin())
WITH CHECK (
  private.is_admin()
  OR (driver_id = (SELECT auth.uid()) AND status IN ('Pending', 'Expired'))
);

-- =========================
-- 3. BLOCKS, RIDES & BOOKINGS
-- =========================
CREATE TABLE public.user_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  blocker_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (blocker_id <> blocked_id),
  UNIQUE (blocker_id, blocked_id)
);

ALTER TABLE public.user_blocks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "user_blocks_manage_own" ON public.user_blocks
FOR ALL TO authenticated
USING (blocker_id = (SELECT auth.uid()))
WITH CHECK (blocker_id = (SELECT auth.uid()));

CREATE TABLE public.rides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  vehicle_id uuid NOT NULL REFERENCES public.vehicles(id) ON DELETE RESTRICT,
  from_city text NOT NULL,
  to_city text NOT NULL,
  travel_date date NOT NULL,
  departure_time text NOT NULL DEFAULT '',
  pickup_point_masked text NOT NULL DEFAULT '',
  pickup_point_exact text NOT NULL DEFAULT '',
  distance_km_est integer NOT NULL DEFAULT 0 CHECK (distance_km_est >= 0),
  total_seats integer NOT NULL CHECK (total_seats >= 1 AND total_seats <= 6),
  women_only boolean NOT NULL DEFAULT false,
  women_reserved_seats integer NOT NULL DEFAULT 0 CHECK (women_reserved_seats >= 0),
  fare_per_seat_paise integer NOT NULL DEFAULT 0 CHECK (fare_per_seat_paise >= 0),
  cost_cap_paise integer NOT NULL DEFAULT 0 CHECK (cost_cap_paise >= 0),
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'in_progress', 'completed', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (from_city <> to_city),
  CHECK (women_reserved_seats <= total_seats),
  CHECK (cost_cap_paise = 0 OR fare_per_seat_paise <= cost_cap_paise),
  CHECK (NOT (women_only AND women_reserved_seats > 0))
);

CREATE INDEX idx_rides_search ON public.rides(from_city, to_city, travel_date, status);
CREATE INDEX idx_rides_driver ON public.rides(driver_id, travel_date);

ALTER TABLE public.rides ENABLE ROW LEVEL SECURITY;

CREATE POLICY "rides_select_non_blocked" ON public.rides
FOR SELECT TO authenticated
USING (
  (
    status IN ('open', 'in_progress', 'completed')
    AND NOT EXISTS (
      SELECT 1 FROM public.user_blocks ub
      WHERE (ub.blocker_id = (SELECT auth.uid()) AND ub.blocked_id = driver_id)
         OR (ub.blocker_id = driver_id AND ub.blocked_id = (SELECT auth.uid()))
    )
  )
  OR driver_id = (SELECT auth.uid())
  OR private.is_admin()
);

CREATE POLICY "rides_insert_verified_driver" ON public.rides
FOR INSERT TO authenticated
WITH CHECK (
  driver_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.vehicles v
    JOIN public.profiles p ON p.id = v.driver_id
    WHERE v.id = vehicle_id
      AND v.driver_id = (SELECT auth.uid())
      AND v.archived_at IS NULL
      AND v.verification_status = 'Verified'
      AND p.role = 'driver'
      AND p.is_suspended = false
      AND (NOT women_only OR p.gender_self_declared = 'woman')
  )
);

CREATE POLICY "rides_update_own_or_admin" ON public.rides
FOR UPDATE TO authenticated
USING (driver_id = (SELECT auth.uid()) OR private.is_admin())
WITH CHECK (driver_id = (SELECT auth.uid()) OR private.is_admin());

CREATE TABLE public.bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ride_id uuid NOT NULL REFERENCES public.rides(id) ON DELETE CASCADE,
  passenger_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  seats_count integer NOT NULL CHECK (seats_count >= 1 AND seats_count <= 4),
  women_seats_count integer NOT NULL DEFAULT 0 CHECK (women_seats_count >= 0),
  companions jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'held'
    CHECK (status IN ('held', 'confirmed', 'cancelled_by_passenger', 'cancelled_by_driver', 'expired', 'refunded')),
  hold_expires_at timestamptz,
  ride_start_code_hash text,
  ride_started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_bookings_ride_status ON public.bookings(ride_id, status);
CREATE INDEX idx_bookings_passenger ON public.bookings(passenger_id, created_at DESC);

ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "bookings_select_participants_or_admin" ON public.bookings
FOR SELECT TO authenticated
USING (
  passenger_id = (SELECT auth.uid())
  OR private.is_admin()
  OR EXISTS (
    SELECT 1 FROM public.rides r
    WHERE r.id = ride_id AND r.driver_id = (SELECT auth.uid())
  )
);

-- =========================
-- 4. SIMULATED COST-SHARE PAYMENTS & LEDGER
-- =========================
CREATE TABLE public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  passenger_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  idempotency_key text NOT NULL UNIQUE,
  payment_mode text NOT NULL DEFAULT 'simulated_upi',
  fare_subtotal_paise integer NOT NULL CHECK (fare_subtotal_paise >= 0),
  platform_fee_paise integer NOT NULL DEFAULT 0 CHECK (platform_fee_paise >= 0),
  amount_paise integer NOT NULL CHECK (amount_paise >= 0),
  currency text NOT NULL DEFAULT 'INR',
  status text NOT NULL DEFAULT 'created'
    CHECK (status IN ('created', 'captured', 'failed', 'refunded')),
  refund_amount_paise integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "payments_select_own_or_admin" ON public.payments
FOR SELECT TO authenticated
USING (passenger_id = (SELECT auth.uid()) OR private.is_admin());

CREATE TABLE public.driver_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  ride_id uuid NOT NULL REFERENCES public.rides(id) ON DELETE CASCADE,
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  entry_type text NOT NULL CHECK (entry_type IN ('fare_credit', 'refund_debit')),
  amount_paise integer NOT NULL CHECK (amount_paise >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.driver_ledger ENABLE ROW LEVEL SECURITY;

CREATE POLICY "driver_ledger_select_own_or_admin" ON public.driver_ledger
FOR SELECT TO authenticated
USING (driver_id = (SELECT auth.uid()) OR private.is_admin());

-- =========================
-- 5. SAFETY: TRIP SHARE, CHAT, REPORTS, RATINGS, AUDIT, RATE LIMITS
-- =========================
CREATE TABLE public.trip_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  passenger_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  last_lat double precision,
  last_lng double precision,
  last_ping_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.trip_shares ENABLE ROW LEVEL SECURITY;

CREATE POLICY "trip_shares_manage_own" ON public.trip_shares
FOR ALL TO authenticated
USING (passenger_id = (SELECT auth.uid()))
WITH CHECK (passenger_id = (SELECT auth.uid()));

CREATE TABLE public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ride_id uuid NOT NULL REFERENCES public.rides(id) ON DELETE CASCADE,
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(trim(body)) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_chat_booking_time ON public.chat_messages(booking_id, created_at);

ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "chat_participants_only" ON public.chat_messages
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.bookings b
    JOIN public.rides r ON r.id = b.ride_id
    WHERE b.id = booking_id
      AND (b.passenger_id = (SELECT auth.uid()) OR r.driver_id = (SELECT auth.uid()))
  )
);

CREATE POLICY "chat_insert_participants" ON public.chat_messages
FOR INSERT TO authenticated
WITH CHECK (
  sender_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.bookings b
    JOIN public.rides r ON r.id = b.ride_id
    WHERE b.id = booking_id
      AND b.status IN ('held', 'confirmed')
      AND (b.passenger_id = (SELECT auth.uid()) OR r.driver_id = (SELECT auth.uid()))
  )
);

CREATE TABLE public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reported_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  ride_id uuid REFERENCES public.rides(id) ON DELETE SET NULL,
  reason text NOT NULL,
  details text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'resolved')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "reports_select_own_or_admin" ON public.reports
FOR SELECT TO authenticated
USING (reporter_id = (SELECT auth.uid()) OR private.is_admin());

CREATE POLICY "reports_insert_own" ON public.reports
FOR INSERT TO authenticated
WITH CHECK (reporter_id = (SELECT auth.uid()) AND reporter_id <> reported_user_id);

CREATE POLICY "reports_update_admin" ON public.reports
FOR UPDATE TO authenticated
USING (private.is_admin())
WITH CHECK (private.is_admin());

CREATE TABLE public.ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  rater_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  ratee_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  score integer NOT NULL CHECK (score BETWEEN 1 AND 5),
  comment text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (booking_id, rater_id)
);

ALTER TABLE public.ratings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "ratings_select_auth" ON public.ratings
FOR SELECT TO authenticated
USING (true);

CREATE POLICY "ratings_insert_completed_trip" ON public.ratings
FOR INSERT TO authenticated
WITH CHECK (
  rater_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.bookings b
    JOIN public.rides r ON r.id = b.ride_id
    WHERE b.id = booking_id
      AND r.status = 'completed'
      AND (b.passenger_id = (SELECT auth.uid()) OR r.driver_id = (SELECT auth.uid()))
  )
);

CREATE TABLE public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL REFERENCES public.profiles(id),
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "audit_logs_admin_only" ON public.admin_audit_logs
FOR SELECT TO authenticated
USING (private.is_admin());

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "notifications_own" ON public.notifications
FOR ALL TO authenticated
USING (user_id = (SELECT auth.uid()))
WITH CHECK (user_id = (SELECT auth.uid()));

-- =========================
-- 6. ATOMIC SEAT HOLD & SIMULATED PAYMENT RPCs
-- =========================
CREATE OR REPLACE FUNCTION public.hold_ride_seats(
  p_ride_id uuid,
  p_seats_count integer,
  p_companions jsonb DEFAULT '[]'::jsonb
)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_ride public.rides%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_taken_seats integer;
  v_taken_women_seats integer;
  v_women_in_request integer := 0;
  v_non_women_in_request integer := 0;
  v_booking public.bookings%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND OR v_profile.is_suspended THEN
    RAISE EXCEPTION 'Account unavailable or suspended';
  END IF;

  SELECT * INTO v_ride FROM public.rides WHERE id = p_ride_id FOR UPDATE;
  IF NOT FOUND OR v_ride.status <> 'open' THEN
    RAISE EXCEPTION 'Ride is not open for booking';
  END IF;

  IF v_ride.driver_id = v_uid THEN
    RAISE EXCEPTION 'Drivers cannot book their own ride';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.user_blocks ub
    WHERE (ub.blocker_id = v_uid AND ub.blocked_id = v_ride.driver_id)
       OR (ub.blocker_id = v_ride.driver_id AND ub.blocked_id = v_uid)
  ) THEN
    RAISE EXCEPTION 'Cannot book with a blocked user';
  END IF;

  -- Expire stale holds atomically
  UPDATE public.bookings
  SET status = 'expired'
  WHERE ride_id = p_ride_id AND status = 'held' AND hold_expires_at < now();

  IF EXISTS (
    SELECT 1 FROM public.bookings
    WHERE ride_id = p_ride_id AND passenger_id = v_uid AND status IN ('held', 'confirmed')
  ) THEN
    RAISE EXCEPTION 'You already have an active hold or booking on this ride';
  END IF;

  -- Count women in request (passenger + declared companions)
  IF v_profile.gender_self_declared = 'woman' THEN
    v_women_in_request := v_women_in_request + 1;
  ELSE
    v_non_women_in_request := v_non_women_in_request + 1;
  END IF;

  IF jsonb_array_length(COALESCE(p_companions, '[]'::jsonb)) <> GREATEST(0, p_seats_count - 1) THEN
    RAISE EXCEPTION 'Declare gender for every companion seat';
  END IF;

  SELECT
    v_women_in_request + COUNT(*) FILTER (WHERE elem->>'gender' = 'woman'),
    v_non_women_in_request + COUNT(*) FILTER (WHERE COALESCE(elem->>'gender', '') <> 'woman')
  INTO v_women_in_request, v_non_women_in_request
  FROM jsonb_array_elements(COALESCE(p_companions, '[]'::jsonb)) AS elem;

  IF v_ride.women_only AND v_non_women_in_request > 0 THEN
    RAISE EXCEPTION 'Women-only ride requires woman passenger and women companions only';
  END IF;

  SELECT
    COALESCE(SUM(seats_count), 0),
    COALESCE(SUM(women_seats_count), 0)
  INTO v_taken_seats, v_taken_women_seats
  FROM public.bookings
  WHERE ride_id = p_ride_id AND status IN ('held', 'confirmed');

  IF (v_ride.total_seats - v_taken_seats) < p_seats_count THEN
    RAISE EXCEPTION 'Not enough seats remaining';
  END IF;

  IF v_ride.women_reserved_seats > 0 THEN
    -- Unreserved seats left must cover non-women seats in this request
    IF ((v_ride.total_seats - v_ride.women_reserved_seats) - GREATEST(0, v_taken_seats - v_taken_women_seats)) < v_non_women_in_request THEN
      RAISE EXCEPTION 'Remaining seats are reserved for women passengers';
    END IF;
  END IF;

  INSERT INTO public.bookings (
    ride_id, passenger_id, seats_count, women_seats_count, companions, status, hold_expires_at
  )
  VALUES (
    p_ride_id, v_uid, p_seats_count, v_women_in_request, COALESCE(p_companions, '[]'::jsonb), 'held', now() + interval '10 minutes'
  )
  RETURNING * INTO v_booking;

  RETURN v_booking;
END;
$$;

REVOKE ALL ON FUNCTION public.hold_ride_seats(uuid, integer, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.hold_ride_seats(uuid, integer, jsonb) TO authenticated;

-- =========================
-- 7. PRIVATE STORAGE BUCKET (vehicle-documents)
-- =========================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('vehicle-documents', 'vehicle-documents', false, 5242880, ARRAY['application/pdf', 'image/png', 'image/jpeg'])
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "docs_bucket_select" ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'vehicle-documents'
  AND ((storage.foldername(name))[1] = (SELECT auth.uid())::text OR private.is_admin())
);

CREATE POLICY "docs_bucket_insert" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'vehicle-documents'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

CREATE POLICY "docs_bucket_update" ON storage.objects
FOR UPDATE TO authenticated
USING (
  bucket_id = 'vehicle-documents'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
)
WITH CHECK (
  bucket_id = 'vehicle-documents'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

CREATE POLICY "docs_bucket_delete" ON storage.objects
FOR DELETE TO authenticated
USING (
  bucket_id = 'vehicle-documents'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);
