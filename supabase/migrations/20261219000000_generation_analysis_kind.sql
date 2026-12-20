-- Metered chat and agent repairs use the analysis operation in GenerationKind.
BEGIN;
ALTER TABLE public.generation_costs
  DROP CONSTRAINT IF EXISTS generation_costs_kind_check,
  ADD CONSTRAINT generation_costs_kind_check
    CHECK (kind IN ('image', 'video', 'speech', 'avatar', 'analysis'));
COMMIT;
