-- Archives is no longer a category. Product.category is a JSON array string
-- (or a bare name on single-category rows): drop the tag wherever it sits in
-- the array and keep the product's other categories.
UPDATE "Product" SET "category" = REPLACE("category", ',"Archives"', '') WHERE "category" LIKE '%,"Archives"%';
UPDATE "Product" SET "category" = REPLACE("category", '"Archives",', '') WHERE "category" LIKE '%"Archives",%';
UPDATE "Product" SET "category" = '' WHERE "category" IN ('Archives', '["Archives"]');
