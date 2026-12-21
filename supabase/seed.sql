-- ============================================================================
-- ActuHome — Jeu de données de démonstration (Seed SQL)
-- ⚠️ DÉVELOPPEMENT LOCAL UNIQUEMENT. Ne jamais exécuter sur la base de
-- production : ces agences et numéros WhatsApp sont fictifs. Pour les retirer,
-- voir migrations/20261214100000_remove_demo_seed_data.sql.
-- ============================================================================

INSERT INTO public.users (id, email, full_name, avatar_url, phone_whatsapp, whatsapp_verified, role, city)
VALUES
  ('11111111-1111-1111-1111-111111111101', 'contact@horizonimmo.cd', 'Aline Mbuyi (Horizon Immo)', 'https://ui-avatars.com/api/?name=Aline+Mbuyi', '243812345679', FALSE, 'agency', 'Kinshasa'),
  ('11111111-1111-1111-1111-111111111102', 'direction@katangaimmo.cd', 'Patrick Mutombo (Katanga Prestige)', 'https://ui-avatars.com/api/?name=Patrick+Mutombo', '243997654321', FALSE, 'agency', 'Lubumbashi'),
  ('11111111-1111-1111-1111-111111111103', 'jean.muteba@gmail.com', 'Jean-Marc Muteba', 'https://ui-avatars.com/api/?name=Jean-Marc+Muteba', '243829876543', FALSE, 'seller', 'Kinshasa'),
  ('11111111-1111-1111-1111-111111111104', 'hello@congourban.cd', 'Chantal Kabasele (Congo Urban)', 'https://ui-avatars.com/api/?name=Chantal+Kabasele', '243900123456', FALSE, 'agency', 'Kinshasa')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.agencies (id, owner_id, name, slug, account_type, logo_url, cover_url, bio, city, neighborhood, whatsapp_number, is_verified, verification_status, reactivity_score, response_time_label)
VALUES
  ('22222222-2222-2222-2222-222222222201', '11111111-1111-1111-1111-111111111101', 'Horizon Immo Kinshasa', 'horizon-immo-kinshasa', 'agency', 'https://ui-avatars.com/api/?name=Horizon+Immo', 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80', 'Agence immobilière à Kinshasa.', 'Kinshasa', 'Gombe', '243812345679', FALSE, 'none', 0, '< 10 min'),
  ('22222222-2222-2222-2222-222222222202', '11111111-1111-1111-1111-111111111102', 'Katanga Prestige Immobilier', 'katanga-prestige-immobilier', 'agency', 'https://ui-avatars.com/api/?name=Katanga+Prestige', 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1200&q=80', 'Biens résidentiels à Lubumbashi.', 'Lubumbashi', 'Golf', '243997654321', FALSE, 'none', 0, '< 15 min'),
  ('22222222-2222-2222-2222-222222222203', '11111111-1111-1111-1111-111111111103', 'Jean-Marc Muteba', 'jean-marc-muteba', 'individual', 'https://ui-avatars.com/api/?name=Jean-Marc+Muteba', 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=1200&q=80', 'Propriétaire particulier à Kinshasa.', 'Kinshasa', 'Limete', '243829876543', FALSE, 'none', 0, '< 30 min'),
  ('22222222-2222-2222-2222-222222222204', '11111111-1111-1111-1111-111111111104', 'Congo Urban Realty', 'congo-urban-realty', 'agency', 'https://ui-avatars.com/api/?name=Congo+Urban', 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1200&q=80', 'Bureaux et résidences à Kinshasa.', 'Kinshasa', 'Ngaliema', '243900123456', FALSE, 'none', 0, '< 8 min')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.properties (id, ref_code, agency_id, title, description, transaction_type, property_type, price, price_period, surface_m2, rooms, bedrooms, bathrooms, city, neighborhood, latitude, longitude, images_json, features_json, is_sponsored, views_count, whatsapp_clicks_count, favorites_count)
VALUES
  ('33333333-3333-3333-3333-333333333301', 'AH-1042', '22222222-2222-2222-2222-222222222201', 'Villa contemporaine avec piscine à Gombe', 'Villa duplex lumineuse avec jardin arboré, piscine, cuisine équipée et groupe électrogène à Gombe, Kinshasa.', 'vente', 'maison', 475000, 'total', 420, 6, 4, 4, 'Kinshasa', 'Gombe', -4.325, 15.322, '["https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80","https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=80"]'::jsonb, '["Piscine privée","Sécurité 24h/24"]'::jsonb, FALSE, 0, 0, 0),
  ('33333333-3333-3333-3333-333333333302', 'AH-1043', '22222222-2222-2222-2222-222222222202', 'Appartement familial au Golf, Lubumbashi', 'Appartement lumineux de 3 chambres avec terrasse, sécurité 24h/24 et parking.', 'location', 'appartement', 1800, 'mois', 165, 4, 3, 3, 'Lubumbashi', 'Golf', -11.664, 27.479, '["https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1200&q=80","https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80"]'::jsonb, '["Terrasse","Parking"]'::jsonb, FALSE, 0, 0, 0),
  ('33333333-3333-3333-3333-333333333303', 'AH-1044', '22222222-2222-2222-2222-222222222203', 'Studio moderne tout équipé à Limete', 'Studio meublé pour jeune actif ou étudiant, avec Wi-Fi, gardiennage et balcon, proche des axes principaux.', 'location', 'studio', 400, 'mois', 42, 1, 1, 1, 'Kinshasa', 'Limete', -4.333, 15.333, '["https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=1200&q=80"]'::jsonb, '["Wi-Fi","Balcon"]'::jsonb, FALSE, 0, 0, 0),
  ('33333333-3333-3333-3333-333333333304', 'AH-1045', '22222222-2222-2222-2222-222222222204', 'Bureaux premium à Gombe — 210 m²', 'Espace professionnel prêt à l''emploi avec salle de réunion vitrée, fibre dédiée et accueil conciergerie.', 'location', 'bureau', 3500, 'mois', 210, 5, 0, 2, 'Kinshasa', 'Gombe', -4.321, 15.315, '["https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1200&q=80"]'::jsonb, '["Salle de réunion","Fibre"]'::jsonb, FALSE, 0, 0, 0)
ON CONFLICT (id) DO NOTHING;
