-- ============================================================================
-- MIGRASI 0006: NOMOR LOMBA 25m UNTUK EMPAT GAYA
-- Jalankan sekali di Supabase SQL Editor setelah 0005.
-- ============================================================================

BEGIN;

ALTER TABLE public.swim_events DROP CONSTRAINT IF EXISTS swim_events_distance_m_check;
ALTER TABLE public.swim_events
    ADD CONSTRAINT swim_events_distance_m_check
    CHECK (distance_m IN (25, 50, 100, 200, 400, 800, 1500));

-- Beri jarak antar urutan supaya nomor 25m bisa berada di depan nomor 50m tiap gaya
UPDATE public.swim_events
SET sort_order = sort_order * 10
WHERE NOT EXISTS (SELECT 1 FROM public.swim_events WHERE distance_m = 25);

INSERT INTO public.swim_events (distance_m, stroke, display_name, sort_order) VALUES
    (25, 'freestyle', '25m Gaya Bebas', 5),
    (25, 'butterfly', '25m Gaya Kupu-kupu', 65),
    (25, 'backstroke', '25m Gaya Punggung', 95),
    (25, 'breaststroke', '25m Gaya Dada', 125)
ON CONFLICT (distance_m, stroke) DO NOTHING;

COMMIT;
