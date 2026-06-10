-- Service Requests — full database schema
-- Run against a Supabase project (SQL Editor or `supabase db push`).
-- Also create a PRIVATE storage bucket named `service-request-images`.

-- ============ Enums ============
CREATE TYPE public.request_status AS ENUM ('pending', 'in_progress', 'completed', 'cancelled');
CREATE TYPE public.service_category AS ENUM (
  'cleaning', 'plumbing', 'electrical', 'gardening',
  'appliance_repair', 'painting', 'other'
);

-- ============ Table ============
CREATE TABLE public.service_requests (
  id              UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id         UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title           TEXT NOT NULL,
  description     TEXT NOT NULL,
  category        public.service_category NOT NULL DEFAULT 'other',
  address         TEXT NOT NULL,
  preferred_time  TIMESTAMPTZ NOT NULL,
  status          public.request_status NOT NULL DEFAULT 'pending',
  image_path      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_service_requests_user_id    ON public.service_requests(user_id);
CREATE INDEX idx_service_requests_status     ON public.service_requests(status);
CREATE INDEX idx_service_requests_created_at ON public.service_requests(created_at DESC);

-- ============ Grants (required for PostgREST) ============
GRANT SELECT, INSERT, UPDATE, DELETE ON public.service_requests TO authenticated;
GRANT ALL ON public.service_requests TO service_role;

-- ============ RLS ============
ALTER TABLE public.service_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users select own requests"
  ON public.service_requests FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users insert own requests"
  ON public.service_requests FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users update own requests"
  ON public.service_requests FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users delete own requests"
  ON public.service_requests FOR DELETE
  USING (auth.uid() = user_id);

-- ============ updated_at trigger ============
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER trg_service_requests_updated_at
  BEFORE UPDATE ON public.service_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============ Storage policies (bucket: service-request-images) ============
CREATE POLICY "Users read own request images"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'service-request-images'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users upload own request images"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'service-request-images'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users delete own request images"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'service-request-images'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );
