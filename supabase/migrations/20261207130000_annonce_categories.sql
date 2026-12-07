-- The profile screen stores the chosen ad types and social networks in `category`
-- as a comma-separated list (e.g. 'partage_photo,instagram'). The original check
-- only allowed five single words, so publishing failed. Only limit the length.
ALTER TABLE annonces DROP CONSTRAINT IF EXISTS annonces_category_check;
ALTER TABLE annonces ADD CONSTRAINT annonces_category_check CHECK (char_length(category) <= 500);
