-- Safe additive migration for Admin Landing Page Portfolio & Photography Services image management
ALTER TABLE "services"
  ADD COLUMN IF NOT EXISTS "image_url" VARCHAR(500),
  ADD COLUMN IF NOT EXISTS "image_alt" VARCHAR(255);

CREATE TABLE IF NOT EXISTS "portfolio_items" (
  "id" BIGSERIAL NOT NULL,
  "title" VARCHAR(150) NOT NULL,
  "subtitle" VARCHAR(255),
  "category" VARCHAR(60) NOT NULL DEFAULT 'Studio',
  "image_url" VARCHAR(500) NOT NULL,
  "alt_text" VARCHAR(255),
  "object_position" VARCHAR(60) NOT NULL DEFAULT 'object-center',
  "natural_orientation" VARCHAR(20) NOT NULL DEFAULT 'landscape',
  "display_order" INTEGER NOT NULL DEFAULT 0,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_by" BIGINT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "portfolio_items_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "idx_portfolio_active_order"
  ON "portfolio_items"("is_active", "display_order");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.table_constraints
    WHERE constraint_name = 'portfolio_items_created_by_fkey'
      AND table_name = 'portfolio_items'
  ) THEN
    ALTER TABLE "portfolio_items"
      ADD CONSTRAINT "portfolio_items_created_by_fkey"
      FOREIGN KEY ("created_by") REFERENCES "users"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- Seed the existing Landing Page Design 7 portfolio showcase only if portfolio_items is empty
INSERT INTO "portfolio_items" (
  "title",
  "subtitle",
  "category",
  "image_url",
  "alt_text",
  "object_position",
  "natural_orientation",
  "display_order",
  "is_active"
)
SELECT
  v."title",
  v."subtitle",
  v."category",
  v."image_url",
  v."alt_text",
  v."object_position",
  v."natural_orientation",
  v."display_order",
  true
FROM (
  VALUES
    ('Golden Hour Courtyard Vows', 'Editorial Bridal & Ceremony Storytelling', 'Weddings', '/images/portfolio-wedding.jpg', 'Bride in ivory silk gown and groom in dark tailored suit beneath golden courtyard light', 'object-[center_22%]', 'landscape', 1),
    ('Prism Light & Silk Veil', 'Fine-Art Conceptual Studio Photography', 'Creative', '/images/portfolio-creative.jpg', 'Fine-art silhouette veiled in flowing champagne silk beside golden studio prism rays', 'object-[center_20%]', 'portrait', 2),
    ('Silk Veil & Travertine Morning', 'Intimate Bridal Still-Life Studies', 'Weddings', '/images/portfolio-bridal-detail.jpg', 'Cream silk bridal veil draped beside champagne garden roses in dappled sunlight', 'object-center', 'landscape', 3),
    ('Mist & Highland Horizon', 'Outdoor Engagement & Couple Storytelling', 'Couples', '/images/portfolio-nature-story.jpg', 'Couple walking hand in hand along a golden-hour highland ridge', 'object-[center_35%]', 'landscape', 4),
    ('Sunlight in the Meadow', 'Natural Generational Family Portraiture', 'Family', '/images/portfolio-family.jpg', 'Parents and children embracing joyfully in a sunlit meadow in coordinated linen attire', 'object-[center_24%]', 'landscape', 5),
    ('Autumn Commencement Portrait', 'Milestone Academic Portraiture', 'Graduation', '/images/portfolio-graduation.jpg', 'University graduate smiling beside classical sandstone campus arches in golden hour', 'object-[center_18%]', 'portrait', 6),
    ('Chiaroscuro Studio Portrait', 'Individual Fine-Art Portraiture', 'Portraits', '/images/portfolio-portrait.jpg', 'Individual executive portrait lit with warm studio rim lighting', 'object-[center_18%]', 'portrait', 7),
    ('Satin & Arched Sunlight', 'Architectural Daylight Portrait Study', 'Studio', '/images/portfolio-studio-editorial.jpg', 'Editorial portrait in champagne satin seated beside sunlit ivory studio plaster arches', 'object-[center_20%]', 'portrait', 8),
    ('Silver-Gelatin Monochrome', 'Classic Black & White Editorial', 'Portraits', '/images/portfolio-classic-bw.jpg', 'Monochrome black-and-white fine-art studio portrait', 'object-[center_18%]', 'portrait', 9),
    ('Candlelit Evening Reception', 'Gala & Celebration Documentary', 'Events', '/images/portfolio-event.jpg', 'Evening gala guests celebrating beneath warm golden chandeliers', 'object-center', 'landscape', 10),
    ('Inside the Private Stage', 'Precision Lighting & Set Design', 'Studio', '/images/hero-studio.jpg', 'Private studio lighting session inside Deva Photography', 'object-[center_28%]', 'landscape', 11)
) AS v("title", "subtitle", "category", "image_url", "alt_text", "object_position", "natural_orientation", "display_order")
WHERE NOT EXISTS (SELECT 1 FROM "portfolio_items");
