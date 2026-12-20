-- Original Studio tables predate the migration history. Only initialize missing tables.
DO $bootstrap$
BEGIN
  IF to_regclass('public.users') IS NULL THEN
    CREATE TABLE public.users (
      "id" text PRIMARY KEY NOT NULL,
      "email" text UNIQUE NOT NULL,
      "stripe_customer_id" text,
      "subscription_status" text NOT NULL DEFAULT 'none',
      "subscription_price_id" text,
      "credits" integer NOT NULL DEFAULT 50,
      "created_at" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON TABLE public.users FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regclass('public.workspace_states') IS NULL THEN
    CREATE TABLE public.workspace_states (
      "user_id" text NOT NULL,
      "state_key" text NOT NULL,
      "value" text NOT NULL,
      "updated_at" timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, state_key)
    );
    ALTER TABLE public.workspace_states ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON TABLE public.workspace_states FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regclass('public.conversations') IS NULL THEN
    CREATE TABLE public.conversations (
      "id" serial PRIMARY KEY NOT NULL,
      "title" text NOT NULL,
      "user_id" text,
      "created_at" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON TABLE public.conversations FROM PUBLIC, anon, authenticated;
    REVOKE ALL ON SEQUENCE public.conversations_id_seq FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regclass('public.messages') IS NULL THEN
    CREATE TABLE public.messages (
      "id" serial PRIMARY KEY NOT NULL,
      "conversation_id" integer NOT NULL,
      "role" text NOT NULL,
      "content" text NOT NULL,
      "created_at" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (conversation_id) REFERENCES public.conversations(id) ON DELETE CASCADE
    );
    ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON TABLE public.messages FROM PUBLIC, anon, authenticated;
    REVOKE ALL ON SEQUENCE public.messages_id_seq FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regclass('public.personas') IS NULL THEN
    CREATE TABLE public.personas (
      "id" serial PRIMARY KEY NOT NULL,
      "client_id" text NOT NULL,
      "name" text NOT NULL,
      "niche" text NOT NULL DEFAULT '',
      "tone" text NOT NULL DEFAULT '',
      "platform" text NOT NULL DEFAULT '',
      "status" text NOT NULL DEFAULT 'Draft',
      "avatar" text NOT NULL DEFAULT '',
      "reference_image" text,
      "additional_reference_images" text DEFAULT '[]',
      "alternate_reference_image" text,
      "personality_traits" text NOT NULL DEFAULT '[]',
      "visual_style" text NOT NULL DEFAULT '',
      "audience_type" text NOT NULL DEFAULT '',
      "content_boundaries" text NOT NULL DEFAULT '',
      "bio" text NOT NULL DEFAULT '',
      "brand_voice_rules" text NOT NULL DEFAULT '',
      "content_goals" text NOT NULL DEFAULT '',
      "persona_notes" text NOT NULL DEFAULT '',
      "face_descriptor" text,
      "natural_look" boolean DEFAULT true,
      "identity_lock" boolean DEFAULT true,
      "user_id" text NOT NULL,
      "voice_id" text,
      "voice_engine" text,
      "voice_sample_url" text,
      "audio_samples" text DEFAULT '[]',
      "companion_type" text DEFAULT 'intimate',
      "heygen_avatar_id" text,
      "created_at" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    ALTER TABLE public.personas ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON TABLE public.personas FROM PUBLIC, anon, authenticated;
    REVOKE ALL ON SEQUENCE public.personas_id_seq FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regclass('public.generated_images') IS NULL THEN
    CREATE TABLE public.generated_images (
      "id" serial PRIMARY KEY NOT NULL,
      "client_id" text NOT NULL,
      "persona_client_id" text NOT NULL,
      "url" text NOT NULL,
      "prompt" text NOT NULL DEFAULT '',
      "timestamp" real NOT NULL,
      "environment" text,
      "outfit" text,
      "framing" text,
      "is_favorite" boolean DEFAULT false,
      "model" text,
      "media_type" text DEFAULT 'image',
      "user_id" text NOT NULL,
      "created_at" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    ALTER TABLE public.generated_images ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON TABLE public.generated_images FROM PUBLIC, anon, authenticated;
    REVOKE ALL ON SEQUENCE public.generated_images_id_seq FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regclass('public.revenue_entries') IS NULL THEN
    CREATE TABLE public.revenue_entries (
      "id" serial PRIMARY KEY NOT NULL,
      "client_id" text NOT NULL,
      "persona_client_id" text NOT NULL,
      "date" text NOT NULL,
      "amount" real NOT NULL,
      "source" text NOT NULL DEFAULT '',
      "platform" text NOT NULL DEFAULT '',
      "notes" text NOT NULL DEFAULT '',
      "user_id" text NOT NULL,
      "created_at" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    ALTER TABLE public.revenue_entries ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON TABLE public.revenue_entries FROM PUBLIC, anon, authenticated;
    REVOKE ALL ON SEQUENCE public.revenue_entries_id_seq FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regclass('public.planned_posts') IS NULL THEN
    CREATE TABLE public.planned_posts (
      "id" serial PRIMARY KEY NOT NULL,
      "persona_client_id" text NOT NULL,
      "plan_platform" text NOT NULL DEFAULT '',
      "day" integer NOT NULL,
      "type" text NOT NULL DEFAULT '',
      "hook" text NOT NULL DEFAULT '',
      "angle" text NOT NULL DEFAULT '',
      "cta" text NOT NULL DEFAULT '',
      "user_id" text NOT NULL,
      "created_at" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    ALTER TABLE public.planned_posts ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON TABLE public.planned_posts FROM PUBLIC, anon, authenticated;
    REVOKE ALL ON SEQUENCE public.planned_posts_id_seq FROM PUBLIC, anon, authenticated;
  END IF;
END
$bootstrap$;
