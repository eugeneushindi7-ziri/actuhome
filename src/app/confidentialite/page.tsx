import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocument, type LegalSection } from "@/components/legal/LegalDocument";
import { AnalyticsConsentReset } from "@/components/analytics/GoogleAnalytics";
import { GA_ID } from "@/lib/google-analytics";
import { SupportEmailLink } from "@/components/legal/SupportEmailLink";

export const metadata: Metadata = {
  title: "Politique de confidentialité",
  alternates: { canonical: "/confidentialite" },
  description:
    "Quelles données ActuHome collecte, pourquoi, avec qui elles sont partagées, combien de temps elles sont conservées et comment exercer vos droits.",
};

const UPDATED_AT = "15 décembre 2026";

const SUMMARY = [
  "Nous collectons uniquement ce qui est utile au service : votre compte, vos annonces, vos favoris et les informations nécessaires aux paiements.",
  "Nous ne vendons jamais vos données et n'utilisons aucun traceur publicitaire.",
  "Sur un compte vendeur, le nom de l'agence, la ville et le numéro WhatsApp sont publics : c'est ce qui permet aux clients de vous contacter.",
  "Vos mots de passe sont chiffrés (hachage) et nous ne voyons jamais vos numéros de carte : les paiements passent par Getapay.",
  "Vous pouvez consulter, corriger, télécharger sur demande ou supprimer vos données, et vous désabonner des e-mails d'information à tout moment.",
];

const SECTIONS: LegalSection[] = [
  {
    id: "responsable",
    title: "Qui est responsable de vos données ?",
    content: (
      <>
        <p>
          ActuHome est responsable du traitement des données personnelles collectées sur la plateforme ActuHome (site
          web et application installable). Cette politique explique quelles données nous utilisons, pourquoi, et quels
          sont vos droits.
        </p>
        <p>
          Pour toute question relative à vos données, contactez-nous à <SupportEmailLink />.
        </p>
      </>
    ),
  },
  {
    id: "donnees",
    title: "Les données que nous collectons",
    content: (
      <>
        <p><strong>Données que vous nous fournissez</strong></p>
        <ul>
          <li><strong>Compte</strong> : nom, adresse e-mail, mot de passe (enregistré uniquement sous forme hachée), photo de profil et de couverture si vous en ajoutez.</li>
          <li><strong>Compte vendeur ou agence</strong> : nom professionnel, type de compte, ville, quartier, présentation et numéro WhatsApp.</li>
          <li><strong>Annonces et Stories</strong> : description, prix, caractéristiques, photos, vidéos et localisation du bien.</li>
          <li><strong>Avis et signalements</strong> : note, commentaire, nom affiché et motif du signalement.</li>
          <li><strong>Vérification du Badge Bleu</strong> : les informations et, le cas échéant, les documents que vous transmettez pour prouver votre activité.</li>
          <li><strong>Paiements</strong> : offre choisie, montant, devise, moyen de paiement, référence de la transaction et, selon le moyen choisi, le numéro Mobile Money ou le téléphone et l&apos;adresse de facturation.</li>
        </ul>
        <p><strong>Données créées lorsque vous utilisez ActuHome</strong></p>
        <ul>
          <li><strong>Activité</strong> : favoris, vues d&apos;annonces et de Stories, clics vers WhatsApp (utilisés pour les statistiques des vendeurs).</li>
          <li><strong>Sécurité</strong> : sessions de connexion (date, type d&apos;appareil et de navigateur), tentatives de connexion échouées et codes de vérification temporaires.</li>
          <li><strong>Connexion Google</strong> : si vous choisissez « Continuer avec Google », nous recevons votre nom, votre adresse e-mail et votre photo de profil Google. Nous n&apos;avons jamais accès à votre mot de passe Google.</li>
        </ul>
        <p>
          Nous ne collectons pas votre position GPS en continu. La carte n&apos;utilise votre position que si vous
          appuyez sur le bouton de localisation et l&apos;autorisez ; elle n&apos;est pas enregistrée.
        </p>
      </>
    ),
  },
  {
    id: "finalites",
    title: "Pourquoi nous les utilisons",
    content: (
      <ul>
        <li><strong>Fournir le Service</strong> : créer et sécuriser votre compte, publier et afficher les annonces, vous mettre en relation sur WhatsApp, enregistrer vos favoris. (Exécution des conditions d&apos;utilisation.)</li>
        <li><strong>Traiter les paiements</strong> : activer le Badge Bleu, le Boost ou le Premium, envoyer les reçus et gérer les remboursements. (Exécution du contrat et obligations légales.)</li>
        <li><strong>Assurer la sécurité et la confiance</strong> : vérifier les comptes professionnels, prévenir la fraude et les faux comptes, traiter les signalements, bloquer les tentatives de connexion abusives. (Intérêt légitime.)</li>
        <li><strong>Vous informer</strong> : e-mails liés à votre compte (vérification, mot de passe, paiement, expiration d&apos;une option, décision de modération), indispensables au service.</li>
        <li><strong>Communiquer sur ActuHome</strong> : e-mails d&apos;information (nouveautés, conseils, promotions), auxquels vous pouvez vous désabonner à tout moment. (Intérêt légitime, avec droit d&apos;opposition.)</li>
        <li><strong>Améliorer le Service</strong> : statistiques globales d&apos;utilisation et performances des annonces.</li>
      </ul>
    ),
  },
  {
    id: "public",
    title: "Ce qui est visible par tous",
    content: (
      <>
        <p>ActuHome est une plateforme publique d&apos;annonces. Sont visibles par tous les visiteurs :</p>
        <ul>
          <li>les annonces et Stories publiées, avec leurs photos, vidéos et leur localisation approximative ou précise selon ce que vous indiquez ;</li>
          <li>pour les vendeurs et agences : le nom professionnel, la photo, la ville, la présentation, la note moyenne, le badge et le <strong>numéro WhatsApp</strong> ;</li>
          <li>les avis publiés, avec le nom de leur auteur.</li>
        </ul>
        <p>
          Votre adresse e-mail, votre mot de passe, vos favoris et vos paiements ne sont jamais rendus publics. N&apos;indiquez
          pas d&apos;informations personnelles sensibles dans le texte de vos annonces.
        </p>
      </>
    ),
  },
  {
    id: "partage",
    title: "Avec qui nous partageons vos données",
    content: (
      <>
        <p>
          <strong>Nous ne vendons ni ne louons vos données.</strong> Elles sont uniquement transmises aux prestataires
          techniques qui nous aident à faire fonctionner ActuHome, et seulement pour ce qui est nécessaire :
        </p>
        <ul>
          <li><strong>Vercel</strong> : hébergement de l&apos;application et stockage des photos et vidéos ;</li>
          <li><strong>Neon</strong> : hébergement de la base de données ;</li>
          <li><strong>Getapay</strong> : traitement des paiements Mobile Money et par carte, avec les opérateurs concernés (Vodacom M-Pesa, Airtel Money, Orange Money) et les réseaux de cartes ;</li>
          <li><strong>Google (Gmail) ou Resend</strong> : envoi des e-mails ;</li>
          <li><strong>Twilio</strong> : envoi des codes de vérification par WhatsApp, lorsque ce service est activé ;</li>
          <li><strong>Google</strong> : connexion avec un compte Google, si vous la choisissez ;</li>
          <li><strong>OpenStreetMap</strong> : fonds de carte (les images de carte sont chargées par nos serveurs, sans transmettre votre identité).</li>
        </ul>
        <p>
          Lorsque vous contactez un vendeur, WhatsApp s&apos;ouvre : la conversation est alors soumise à la politique de
          confidentialité de WhatsApp. Nous pouvons aussi communiquer des données si la loi l&apos;exige, sur demande
          d&apos;une autorité compétente, ou pour protéger les droits et la sécurité de nos utilisateurs.
        </p>
      </>
    ),
  },
  {
    id: "transferts",
    title: "Où sont stockées vos données",
    content: (
      <p>
        Nos prestataires d&apos;hébergement peuvent stocker les données sur des serveurs situés en dehors de la République
        démocratique du Congo, notamment en Europe ou aux États-Unis. Nous choisissons des prestataires reconnus, qui
        appliquent des mesures de sécurité et de confidentialité adaptées, et ne leur transmettons que les données
        nécessaires à leur mission.
      </p>
    ),
  },
  {
    id: "cookies",
    title: "Cookies et stockage sur votre appareil",
    content: (
      <>
        {GA_ID ? (
          <p>ActuHome n&apos;utilise <strong>aucun cookie publicitaire</strong>, et aucun traceur tiers sans votre accord (voir Google Analytics ci-dessous). Nous utilisons :</p>
        ) : (
          <p>ActuHome n&apos;utilise <strong>aucun cookie publicitaire ni traceur de mesure d&apos;audience tiers</strong>. Nous utilisons seulement :</p>
        )}
        <ul>
          <li>un <strong>cookie de session</strong> sécurisé (HttpOnly), indispensable pour rester connecté ; il expire après 30 jours avec « Se souvenir de moi », sinon après 8 heures ;</li>
          <li>le <strong>stockage local</strong> de votre navigateur pour vos préférences (thème clair ou sombre, couleur, taille du texte, animations, ville et devise), la liste des biens à comparer et les biens récemment consultés. Ces informations restent sur votre appareil ;</li>
          <li>le stockage de l&apos;application installée pour fonctionner hors connexion.</li>
        </ul>
        <p>Vous pouvez effacer ces données à tout moment depuis les réglages de votre navigateur.</p>
        <p>
          <strong>Mesure d&apos;audience interne, sans cookie.</strong> Pour savoir quelles pages sont consultées et comment
          les visiteurs nous trouvent (moteur de recherche, réseau social, assistant IA, accès direct), chaque page publique
          consultée ajoute 1 à un compteur journalier : type de page, provenance et type d&apos;appareil (mobile ou ordinateur).
          Aucun cookie n&apos;est déposé et aucune adresse IP, aucun identifiant ni aucune donnée de navigation individuelle
          n&apos;est enregistré. Les espaces privés ne sont pas mesurés, et rien n&apos;est envoyé si votre navigateur
          active « Do Not Track » ou « Global Privacy Control ».
        </p>
        {GA_ID && (
          <p>
            <strong>Google Analytics (avec votre accord).</strong> Si vous l&apos;acceptez dans le bandeau affiché à votre
            première visite, nous utilisons aussi Google Analytics, un service de Google, pour mesurer la fréquentation :
            pages vues, provenance, type d&apos;appareil, et les contacts WhatsApp et partages depuis les annonces. Google dépose
            alors des cookies de statistiques (« _ga ») conservés jusqu&apos;à 14 mois. Aucune publicité ni ciblage
            publicitaire n&apos;est activé. Sans votre accord, aucun script Google n&apos;est chargé.{" "}
            <AnalyticsConsentReset />
          </p>
        )}
      </>
    ),
  },
  {
    id: "conservation",
    title: "Combien de temps nous les conservons",
    content: (
      <ul>
        <li><strong>Compte, annonces et favoris</strong> : tant que votre compte existe. Ils sont supprimés immédiatement lorsque vous supprimez votre compte.</li>
        <li><strong>Stories</strong> : 24 heures, puis elles disparaissent automatiquement.</li>
        <li><strong>Codes de vérification et liens de réinitialisation</strong> : 10 minutes, utilisables une seule fois.</li>
        <li><strong>Sessions de connexion</strong> : jusqu&apos;à leur expiration (8 heures ou 30 jours) ou votre déconnexion.</li>
        <li><strong>Paiements</strong> : tant que votre compte existe, pour vous permettre de consulter vos achats et demander un remboursement. Getapay conserve de son côté les preuves de transaction selon ses propres obligations légales.</li>
        <li><strong>Statistiques</strong> : les vues et clics servent aux statistiques des vendeurs, qui ne voient que des totaux, jamais votre identité. Après la suppression de votre compte, ils ne sont plus rattachés à vous.</li>
      </ul>
    ),
  },
  {
    id: "securite",
    title: "Comment nous protégeons vos données",
    content: (
      <ul>
        <li>connexion chiffrée (HTTPS) sur l&apos;ensemble du service ;</li>
        <li>mots de passe hachés avec un algorithme robuste et salé : personne, pas même ActuHome, ne peut les lire ;</li>
        <li>jetons de session enregistrés sous forme hachée et transmis dans un cookie inaccessible aux scripts ;</li>
        <li>blocage temporaire après plusieurs tentatives de connexion échouées ;</li>
        <li>accès aux outils d&apos;administration réservé et journalisé ;</li>
        <li>aucun numéro de carte ni code Mobile Money enregistré par ActuHome.</li>
      </ul>
    ),
  },
  {
    id: "droits",
    title: "Vos droits",
    content: (
      <>
        <p>Vous disposez à tout moment des droits suivants sur vos données :</p>
        <ul>
          <li><strong>Accès et copie</strong> : savoir quelles données nous détenons et en obtenir une copie ;</li>
          <li><strong>Rectification</strong> : corriger vos informations, directement depuis <Link prefetch={false} href="/profil">Mon compte</Link> ;</li>
          <li><strong>Suppression</strong> : supprimer votre compte vous-même depuis <Link prefetch={false} href="/profil">Mon compte</Link>, ou nous le demander ;</li>
          <li><strong>Opposition</strong> : refuser les e-mails d&apos;information, via le lien « Se désabonner » présent dans chaque e-mail ou depuis votre profil ;</li>
          <li><strong>Limitation</strong> : demander que l&apos;utilisation de certaines données soit suspendue le temps d&apos;examiner une réclamation.</li>
        </ul>
        <p>
          Pour exercer ces droits, écrivez-nous à <SupportEmailLink /> depuis l&apos;adresse e-mail de votre compte. Nous
          répondons dans un délai maximum de 30 jours. Vous pouvez également saisir l&apos;autorité compétente en matière
          de protection des données personnelles de votre pays.
        </p>
      </>
    ),
  },
  {
    id: "mineurs",
    title: "Mineurs",
    content: (
      <p>
        ActuHome s&apos;adresse aux personnes de 18 ans et plus. Nous ne collectons pas sciemment de données concernant des
        mineurs. Si vous pensez qu&apos;un mineur nous a transmis des données, contactez-nous : nous les supprimerons.
      </p>
    ),
  },
  {
    id: "modifications",
    title: "Modifications de cette politique",
    content: (
      <p>
        Nous pouvons mettre à jour cette politique pour refléter l&apos;évolution du Service ou de la réglementation. La
        date de dernière mise à jour figure en haut de la page. En cas de changement important, nous vous préviendrons
        dans l&apos;application ou par e-mail.
      </p>
    ),
  },
  {
    id: "contact",
    title: "Nous contacter",
    content: (
      <p>
        Une question, une demande d&apos;accès ou de suppression ? Écrivez-nous à <SupportEmailLink />. Consultez aussi nos{" "}
        <Link prefetch={false} href="/conditions">Conditions d&apos;utilisation</Link>.
      </p>
    ),
  },
];

export default function ConfidentialitePage() {
  return (
    <LegalDocument
      kind="privacy"
      title="Politique de confidentialité"
      intro="Vos données vous appartiennent. Voici, en toute transparence, ce que nous en faisons et comment vous gardez le contrôle."
      updatedAt={UPDATED_AT}
      summary={SUMMARY}
      sections={SECTIONS}
    />
  );
}
