BEGIN;

DO $$
DECLARE
  matched_demo_agencies INTEGER;
BEGIN
  WITH demo_bios (ref_code, slug, previous_bio, current_bio) AS (
    VALUES
      (
        'AH-1042',
        'horizon-immo-kinshasa',
        'Agence certifiée spécialisée dans les villas contemporaines et appartements haut standing à Cocody & Marcory.',
        'Agence immobilière certifiée spécialisée dans les villas contemporaines et résidences haut standing à Gombe et Ngaliema.'
      ),
      (
        'AH-1043',
        'katanga-prestige-immobilier',
        'Biens d''exception vue mer aux Almadies, Ngor et Plateau. Visites privées sur rendez-vous WhatsApp.',
        'Villas, appartements et terrains dans les quartiers résidentiels de Lubumbashi. Visites organisées directement sur WhatsApp.'
      ),
      (
        'AH-1044',
        'jean-marc-muteba',
        'Propriétaire particulier proposant studios meublés et terrains titrés avec ACD.',
        'Propriétaire particulier proposant des studios meublés et terrains avec documents fonciers consultables sur rendez-vous.'
      ),
      (
        'AH-1045',
        'lagune-urban-realty',
        'Bureaux premium, lofts et résidences connectées au Plateau et en Zone 4.',
        'Bureaux premium et résidences modernes à Gombe et Ngaliema.'
      )
  )
  SELECT COUNT(*)
  INTO matched_demo_agencies
  FROM demo_bios d
  JOIN properties p ON p.ref_code = d.ref_code
  JOIN agencies a ON a.id = p.agency_id AND a.slug = d.slug
  WHERE a.bio IN (d.previous_bio, d.current_bio);

  IF matched_demo_agencies <> 4 THEN
    RAISE EXCEPTION 'Unexpected ActuHome demo agency bios; bio migration stopped';
  END IF;
END $$;

WITH demo_bios (ref_code, slug, previous_bio, current_bio) AS (
  VALUES
    (
      'AH-1042',
      'horizon-immo-kinshasa',
      'Agence certifiée spécialisée dans les villas contemporaines et appartements haut standing à Cocody & Marcory.',
      'Agence immobilière certifiée spécialisée dans les villas contemporaines et résidences haut standing à Gombe et Ngaliema.'
    ),
    (
      'AH-1043',
      'katanga-prestige-immobilier',
      'Biens d''exception vue mer aux Almadies, Ngor et Plateau. Visites privées sur rendez-vous WhatsApp.',
      'Villas, appartements et terrains dans les quartiers résidentiels de Lubumbashi. Visites organisées directement sur WhatsApp.'
    ),
    (
      'AH-1044',
      'jean-marc-muteba',
      'Propriétaire particulier proposant studios meublés et terrains titrés avec ACD.',
      'Propriétaire particulier proposant des studios meublés et terrains avec documents fonciers consultables sur rendez-vous.'
    ),
    (
      'AH-1045',
      'lagune-urban-realty',
      'Bureaux premium, lofts et résidences connectées au Plateau et en Zone 4.',
      'Bureaux premium et résidences modernes à Gombe et Ngaliema.'
    )
)
UPDATE agencies a
SET bio = d.current_bio
FROM demo_bios d
JOIN properties p ON p.ref_code = d.ref_code
WHERE a.id = p.agency_id
  AND a.slug = d.slug
  AND a.bio = d.previous_bio;

COMMIT;
