-- ============================================================================
-- ActuHome — Suppression des données de démonstration avant la mise en ligne.
--
-- Ne cible QUE les identifiants fixes des jeux de démo :
--   * src/lib/seed-data.ts : usr-…, ag-1…ag-5, prop-1…prop-10, st-…, camp-…
--   * supabase/seed.sql    : utilisateurs 11111111-…, agences 22222222-…,
--                            annonces 33333333-…
-- Les comptes réels ne sont pas touchés. Stories, favoris, avis, campagnes,
-- signalements et paiements liés partent automatiquement (ON DELETE CASCADE).
-- ============================================================================

BEGIN;

DELETE FROM stories
WHERE id IN ('st-1', 'st-2', 'st-3', 'st-4', 'st-5', 'st-expired')
   OR agency_id IN ('ag-1', 'ag-2', 'ag-3', 'ag-4', 'ag-5');

DELETE FROM ad_campaigns
WHERE id IN ('camp-1', 'camp-2', 'camp-3')
   OR agency_id IN ('ag-1', 'ag-2', 'ag-3', 'ag-4', 'ag-5');

DELETE FROM properties
WHERE id IN ('prop-1', 'prop-2', 'prop-3', 'prop-4', 'prop-5',
             'prop-6', 'prop-7', 'prop-8', 'prop-9', 'prop-10')
   OR agency_id IN ('ag-1', 'ag-2', 'ag-3', 'ag-4', 'ag-5')
   OR id::text LIKE '33333333-3333-3333-3333-%'
   OR agency_id::text LIKE '22222222-2222-2222-2222-%';

DELETE FROM agencies
WHERE id IN ('ag-1', 'ag-2', 'ag-3', 'ag-4', 'ag-5')
   OR owner_id IN ('usr-agency-1', 'usr-agency-2', 'usr-agency-3',
                   'usr-client-1', 'usr-seller-1', 'usr-seller-2')
   OR id::text LIKE '22222222-2222-2222-2222-%'
   OR owner_id::text LIKE '11111111-1111-1111-1111-%';

DELETE FROM users
WHERE id IN ('usr-agency-1', 'usr-agency-2', 'usr-agency-3',
             'usr-client-1', 'usr-seller-1', 'usr-seller-2')
   OR id::text LIKE '11111111-1111-1111-1111-%';

COMMIT;
