BEGIN;

DO $$
DECLARE
  property_count INTEGER;
  legacy_property_count INTEGER;
  agency_count INTEGER;
  legacy_agency_count INTEGER;
BEGIN
  SELECT
    COUNT(*),
    COUNT(*) FILTER (
      WHERE lower(city) IN ('abidjan', 'dakar') AND currency = 'FCFA'
    )
  INTO property_count, legacy_property_count
  FROM properties
  WHERE ref_code IN ('AH-1042', 'AH-1043', 'AH-1044', 'AH-1045');

  IF property_count <> 4 OR legacy_property_count NOT IN (0, 4) THEN
    RAISE EXCEPTION 'Unexpected ActuHome demo property rows; migration stopped';
  END IF;

  SELECT
    COUNT(DISTINCT a.id),
    COUNT(DISTINCT a.id) FILTER (
      WHERE lower(a.city) IN ('abidjan', 'dakar')
        AND a.whatsapp_number ~ '^(225|221)'
    )
  INTO agency_count, legacy_agency_count
  FROM agencies a
  JOIN properties p ON p.agency_id = a.id
  WHERE p.ref_code IN ('AH-1042', 'AH-1043', 'AH-1044', 'AH-1045');

  IF agency_count <> 4 OR legacy_agency_count NOT IN (0, 4) THEN
    RAISE EXCEPTION 'Unexpected ActuHome demo agency rows; migration stopped';
  END IF;
END $$;

WITH demo_properties (
  ref_code,
  title,
  description,
  transaction_type,
  property_type,
  price,
  price_period,
  surface_m2,
  rooms,
  bedrooms,
  bathrooms,
  city,
  neighborhood,
  address_hint,
  latitude,
  longitude,
  reel_caption,
  features
) AS (
  VALUES
    (
      'AH-1042',
      'Villa contemporaine avec piscine à Gombe',
      'Superbe villa duplex baignée de lumière naturelle offrant un double séjour cathédrale, une piscine au sel sans vis-à-vis, une cuisine américaine équipée Bosch, 4 suites avec dressing et un groupe électrogène silencieux. Quartier sécurisé 24h/24.',
      'vente',
      'maison',
      475000,
      'total',
      420,
      6,
      4,
      4,
      'Kinshasa',
      'Gombe',
      'À proximité du boulevard du 30 Juin',
      -4.325,
      15.322,
      'Visite express : villa avec piscine de 420 m² à Gombe — disponible immédiatement',
      ARRAY['Piscine privée', 'Sécurité 24h/24', 'Cuisine équipée', 'Groupe électrogène', 'Titre foncier']::text[]
    ),
    (
      'AH-1043',
      'Appartement panoramique au Golf',
      'Grand salon lumineux ouvrant sur une terrasse. 3 chambres climatisées avec salles d''eau privatives, ascenseur, salle de sport et parking sécurisé. Idéal pour une famille.',
      'location',
      'appartement',
      1800,
      'mois',
      165,
      4,
      3,
      3,
      'Lubumbashi',
      'Golf',
      'À proximité du centre-ville',
      -11.664,
      27.479,
      'Découvrez la terrasse de cet appartement à Lubumbashi',
      ARRAY['Vue dégagée', 'Ascenseur', 'Salle de sport', 'Parking couvert', 'Gardiennage']::text[]
    ),
    (
      'AH-1044',
      'Studio meublé design à Limete',
      'Studio lumineux entièrement équipé : lit Queen Size, climatisation split, fibre optique installée, machine à laver et balcon au calme. Proche supermarchés et axes rapides.',
      'location',
      'studio',
      400,
      'mois',
      42,
      1,
      1,
      1,
      'Kinshasa',
      'Limete',
      'À proximité de la 7e Rue',
      -4.333,
      15.333,
      'Visite 30s du studio meublé à Limete',
      ARRAY['Meublé', 'Fibre optique', 'Climatisation', 'Balcon']::text[]
    ),
    (
      'AH-1045',
      'Bureaux premium au centre de Gombe — 210 m²',
      'Bureaux clé en main au cœur du quartier des affaires : open-space modulable, 2 bureaux de direction vitrés, salle de conférence, fibre dédiée et conciergerie.',
      'location',
      'bureau',
      3500,
      'mois',
      210,
      5,
      0,
      2,
      'Kinshasa',
      'Gombe',
      'Boulevard du 30 Juin, immeuble avec parking',
      -4.321,
      15.315,
      NULL,
      ARRAY['Fibre dédiée', 'Salle de réunion', 'Accès PMR', 'Parking 4 places']::text[]
    )
)
UPDATE properties p
SET
  title = d.title,
  description = d.description,
  transaction_type = d.transaction_type,
  property_type = d.property_type,
  price = d.price,
  currency = 'USD',
  price_period = d.price_period,
  surface_m2 = d.surface_m2,
  rooms = d.rooms,
  bedrooms = d.bedrooms,
  bathrooms = d.bathrooms,
  city = d.city,
  neighborhood = d.neighborhood,
  address_hint = d.address_hint,
  latitude = d.latitude,
  longitude = d.longitude,
  reel_caption = d.reel_caption,
  features = d.features
FROM demo_properties d
WHERE p.ref_code = d.ref_code
  AND lower(p.city) IN ('abidjan', 'dakar')
  AND p.currency = 'FCFA';

WITH demo_agencies (ref_code, city, neighborhood, whatsapp_number) AS (
  VALUES
    ('AH-1042', 'Kinshasa', 'Gombe', '243812345679'),
    ('AH-1043', 'Lubumbashi', 'Golf', '243997654321'),
    ('AH-1044', 'Kinshasa', 'Limete', '243829876543'),
    ('AH-1045', 'Kinshasa', 'Ngaliema', '243900123456')
)
UPDATE agencies a
SET
  city = d.city,
  neighborhood = d.neighborhood,
  whatsapp_number = d.whatsapp_number
FROM properties p
JOIN demo_agencies d ON d.ref_code = p.ref_code
WHERE p.agency_id = a.id
  AND lower(a.city) IN ('abidjan', 'dakar')
  AND a.whatsapp_number ~ '^(225|221)';

COMMIT;
