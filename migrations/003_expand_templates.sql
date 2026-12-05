-- ============================================================================
-- Migration: 003_expand_templates.sql
-- Project:   FabSoft Redes Sociales (Pipeline Agéntico HITL)
-- Target:    PostgreSQL 17
-- Notes:     Expands social_posts.template CHECK constraint to support 5
--            dynamic templates (adding pop_culture_3d & workflow_diagram) and
--            adds workflow_steps JSONB column. Strictly idempotent.
-- ============================================================================

DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'social_posts'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%template%'
  LOOP
    EXECUTE format('ALTER TABLE social_posts DROP CONSTRAINT IF EXISTS %I', r.conname);
  END LOOP;

  ALTER TABLE social_posts
    ADD CONSTRAINT social_posts_template_check CHECK (
      template IN (
        'dark_tech_hero',
        'editorial_light',
        'dev_tip_card',
        'pop_culture_3d',
        'workflow_diagram'
      )
    );
END
$$;

ALTER TABLE social_posts
  ADD COLUMN IF NOT EXISTS workflow_steps JSONB NOT NULL DEFAULT '[]'::jsonb;
