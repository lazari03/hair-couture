-- Align six Eloure prices with the official retailer price list (KESH column,
-- in cents). All other Eloure prices already matched.
UPDATE "Product" SET "price" = 2500
WHERE "brand" = 'eloure' AND "name" IN (
  'Hair Perfume Elora (Travel Size) - 15 ml',
  'Hair Perfume Grace (Travel Size) - 15 ml',
  'Hair Perfume Reflect (Travel Size) - 15 ml');
UPDATE "Product" SET "price" = 1400
WHERE "brand" = 'eloure' AND "name" = 'Moisturizing Conditioner (Travel Size) - 50 ml';
UPDATE "Product" SET "price" = 1700
WHERE "brand" = 'eloure' AND "name" = 'Moisturizing Mask (Travel Size) - 50 ml';
UPDATE "Product" SET "price" = 5500
WHERE "brand" = 'eloure' AND "name" = 'Discovery Set';
