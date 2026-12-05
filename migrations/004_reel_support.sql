-- ============================================================================
-- Migration: 004_reel_support.sql
-- Project:   FabSoft Redes Sociales (Pipeline Agéntico HITL)
-- Target:    PostgreSQL 17
-- Notes:     Adds social_posts.media_type ('image' | 'carousel' | 'reel') and
--            expands social_posts.template CHECK constraint to include
--            'reel_dark_pipeline' and 'reel_light_workflow'. Strictly idempotent.
-- ============================================================================

ALTER TABLE social_posts
  ADD COLUMN IF NOT EXISTS media_type TEXT NOT NULL DEFAULT 'image';

DO $$
DECLARE
  r RECORD;
BEGIN
  -- Ensure media_type CHECK constraint is present and up to date
  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'social_posts'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%media_type%'
  LOOP
    EXECUTE format('ALTER TABLE social_posts DROP CONSTRAINT IF EXISTS %I', r.conname);
  END LOOP;

  ALTER TABLE social_posts
    ADD CONSTRAINT social_posts_media_type_check CHECK (
      media_type IN ('image', 'carousel', 'reel')
    );

  -- Dynamically update template CHECK constraint to include Reel templates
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
        'workflow_diagram',
        'reel_dark_pipeline',
        'reel_light_workflow'
      )
    );
END
$$;
