/*
# Allow YouTube platform in social stats cache

1. Changes
- Drops the existing check constraint `social_stats_cache_platform_check` that only allowed 'instagram' and 'facebook'.
- Adds a new check constraint that also allows 'youtube'.
2. Notes
- No data is lost — only the constraint is widened.
- Allows the OurOffice section to display a YouTube subscribers card alongside Instagram and Facebook.
*/

ALTER TABLE social_stats_cache DROP CONSTRAINT IF EXISTS social_stats_cache_platform_check;

ALTER TABLE social_stats_cache ADD CONSTRAINT social_stats_cache_platform_check
  CHECK (platform = ANY (ARRAY['instagram'::text, 'facebook'::text, 'youtube'::text]));

INSERT INTO social_stats_cache (platform, follower_count, profile_url, feed_url, last_updated)
VALUES ('youtube', 0, 'https://youtube.com/@jiaganj_burikali_mata', NULL, now())
ON CONFLICT (platform) DO NOTHING;
