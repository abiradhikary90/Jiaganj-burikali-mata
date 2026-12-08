/*
# Add details column to social_stats_history

1. Plain-English explanation
   YouTube's API also reports total channel views and total video count.
   This adds a nullable `details` field to each statistics snapshot so those
   extra numbers (and any future per-platform extras) can be stored alongside
   the follower count without losing history.

2. Modified tables
   - `social_stats_history`: new nullable `details` (jsonb) column.

3. Security
   - No policy changes; the column is covered by the existing table grants.
*/

ALTER TABLE social_stats_history ADD COLUMN IF NOT EXISTS details jsonb;
