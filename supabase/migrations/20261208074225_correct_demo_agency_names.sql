BEGIN;

DO $$
DECLARE
  matched_demo_agencies INTEGER;
  conflicting_slugs INTEGER;
BEGIN
  WITH demo_agencies (
    ref_code,
    previous_name,
    previous_slug,
    current_name,
    current_slug
  ) AS (
    VALUES
      (
        'AH-1042',
        'Horizon Immo Abidjan',
        'horizon-immo-abidjan',
        'Horizon Immo Kinshasa',
        'horizon-immo-kinshasa'
      ),
      (
        'AH-1043',
        'Teranga Prestige Dakar',
        'teranga-prestige-dakar',
        'Katanga Prestige Immobilier',
        'katanga-prestige-immobilier'
      ),
      (
        'AH-1044',
        'Jean-Marc Kouamé',
        'jean-marc-kouame',
        'Jean-Marc Muteba',
        'jean-marc-muteba'
      )
  )
  SELECT COUNT(*)
  INTO matched_demo_agencies
  FROM demo_agencies d
  JOIN properties p ON p.ref_code = d.ref_code
  JOIN agencies a ON a.id = p.agency_id
  WHERE (a.name, a.slug) IN (
    (d.previous_name, d.previous_slug),
    (d.current_name, d.current_slug)
  );

  IF matched_demo_agencies <> 3 THEN
    RAISE EXCEPTION 'Unexpected ActuHome demo agency rows; name migration stopped';
  END IF;

  WITH demo_agencies (ref_code, current_slug) AS (
    VALUES
      ('AH-1042', 'horizon-immo-kinshasa'),
      ('AH-1043', 'katanga-prestige-immobilier'),
      ('AH-1044', 'jean-marc-muteba')
  )
  SELECT COUNT(*)
  INTO conflicting_slugs
  FROM agencies a
  WHERE a.slug IN (SELECT current_slug FROM demo_agencies)
    AND NOT EXISTS (
      SELECT 1
      FROM demo_agencies d
      JOIN properties p ON p.ref_code = d.ref_code
      WHERE p.agency_id = a.id
        AND d.current_slug = a.slug
    );

  IF conflicting_slugs > 0 THEN
    RAISE EXCEPTION 'A target agency slug is already in use; name migration stopped';
  END IF;
END $$;

WITH demo_agencies (
  ref_code,
  previous_name,
  previous_slug,
  current_name,
  current_slug
) AS (
  VALUES
    (
      'AH-1042',
      'Horizon Immo Abidjan',
      'horizon-immo-abidjan',
      'Horizon Immo Kinshasa',
      'horizon-immo-kinshasa'
    ),
    (
      'AH-1043',
      'Teranga Prestige Dakar',
      'teranga-prestige-dakar',
      'Katanga Prestige Immobilier',
      'katanga-prestige-immobilier'
    ),
    (
      'AH-1044',
      'Jean-Marc Kouamé',
      'jean-marc-kouame',
      'Jean-Marc Muteba',
      'jean-marc-muteba'
    )
)
UPDATE agencies a
SET
  name = d.current_name,
  slug = d.current_slug
FROM demo_agencies d
JOIN properties p ON p.ref_code = d.ref_code
WHERE a.id = p.agency_id
  AND (a.name, a.slug) = (d.previous_name, d.previous_slug);

COMMIT;
