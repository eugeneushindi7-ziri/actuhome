import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocument, type LegalSection } from "@/components/legal/LegalDocument";
import { SupportEmailLink } from "@/components/legal/SupportEmailLink";

export const metadata: Metadata = {
  title: "Conditions d'utilisation",
  alternates: { canonical: "/conditions" },
  description:
    "Règles d'utilisation d'ActuHome : compte, annonces, Stories, avis, offres Badge Bleu, Boost et Premium, paiements et responsabilités.",
};

const UPDATED_AT = "15 décembre 2026";

const SUMMARY = [
  "ActuHome met en relation des personnes qui cherchent un bien avec des vendeurs, bailleurs et agences. Nous ne sommes ni agent immobilier, ni partie à vos transactions.",
  "Publier une annonce est gratuit. Badge Bleu, Boost et Premium sont des options payantes, à durée fixe et sans renouvellement automatique.",
  "Chaque vendeur est responsable de ses annonces : biens réels, prix exacts, photos dont il a les droits.",
  "Les échanges se font directement sur WhatsApp. Visitez toujours le bien et vérifiez les documents avant de verser de l'argent.",
  "Les contenus trompeurs, frauduleux ou illicites sont retirés et peuvent entraîner la suspension du compte.",
  "Vous pouvez supprimer votre compte à tout moment depuis votre profil.",
];

const SECTIONS: LegalSection[] = [
  {
    id: "objet",
    title: "Objet et acceptation",
    content: (
      <>
        <p>
          Les présentes conditions d&apos;utilisation (les « Conditions ») encadrent l&apos;accès et l&apos;utilisation de la
          plateforme ActuHome, accessible sur le web et sous forme d&apos;application installable (le « Service »).
        </p>
        <p>
          En créant un compte, en publiant un contenu ou en utilisant le Service, vous acceptez ces Conditions ainsi que
          notre <Link prefetch={false} href="/confidentialite">Politique de confidentialité</Link>. Si vous n&apos;êtes pas
          d&apos;accord, merci de ne pas utiliser le Service.
        </p>
      </>
    ),
  },
  {
    id: "service",
    title: "Ce que propose ActuHome",
    content: (
      <>
        <p>ActuHome est une plateforme de mise en relation immobilière. Elle permet notamment :</p>
        <ul>
          <li>de consulter des annonces de biens à vendre, à louer, en colocation ou des terrains ;</li>
          <li>de voir les biens en photos, en vidéos courtes, en Stories de 24 heures et sur une carte interactive ;</li>
          <li>de contacter directement le vendeur ou l&apos;agence sur WhatsApp ;</li>
          <li>pour les vendeurs et agences, de publier des annonces et de suivre leurs performances ;</li>
          <li>de souscrire des options de visibilité (Badge Bleu, Boost, Premium).</li>
        </ul>
        <p>
          <strong>ActuHome n&apos;est ni agent immobilier, ni mandataire, ni notaire.</strong> Nous ne possédons pas les
          biens publiés, nous ne fixons pas leurs prix et nous ne sommes pas partie aux ventes, locations ou
          négociations conclues entre utilisateurs. Les conversations WhatsApp ont lieu en dehors d&apos;ActuHome et
          relèvent des conditions de WhatsApp.
        </p>
      </>
    ),
  },
  {
    id: "compte",
    title: "Votre compte",
    content: (
      <>
        <ul>
          <li>Vous devez avoir au moins 18 ans et la capacité juridique de contracter pour créer un compte.</li>
          <li>
            Les informations fournies (nom, e-mail, numéro WhatsApp, ville, nom de l&apos;agence) doivent être exactes et
            tenues à jour. Un compte professionnel doit correspondre à une activité réelle.
          </li>
          <li>
            Vous êtes responsable de la confidentialité de vos identifiants et de toute activité réalisée avec votre
            compte. Prévenez-nous sans délai en cas d&apos;utilisation non autorisée.
          </li>
          <li>
            Vous pouvez vous connecter avec une adresse e-mail et un mot de passe, ou avec votre compte Google. Vous
            pouvez déconnecter vos appareils et supprimer votre compte depuis votre profil.
          </li>
          <li>Il est interdit de créer un compte au nom d&apos;une autre personne ou d&apos;usurper une identité.</li>
        </ul>
      </>
    ),
  },
  {
    id: "annonces",
    title: "Annonces et Stories",
    content: (
      <>
        <p>En publiant une annonce ou une Story, vous vous engagez à ce que :</p>
        <ul>
          <li>le bien existe réellement, soit disponible et que vous ayez le droit de le proposer (propriétaire, mandat ou autorisation) ;</li>
          <li>le prix, la surface, la localisation et les caractéristiques soient exacts et non trompeurs ;</li>
          <li>les photos et vidéos montrent le bien concerné et que vous en déteniez les droits ;</li>
          <li>vous mettiez à jour le statut de l&apos;annonce (vendue, louée) ou la retiriez dès qu&apos;elle n&apos;est plus d&apos;actualité.</li>
        </ul>
        <p>
          Vous pouvez modifier ou supprimer vos annonces et vos Stories à tout moment depuis votre espace vendeur. Les
          Stories disparaissent automatiquement après 24 heures.
        </p>
        <p>
          Vous restez propriétaire de vos contenus. Vous accordez à ActuHome, pour la durée de leur publication, une
          autorisation gratuite et non exclusive de les héberger, de les afficher, de les adapter techniquement
          (format, taille) et de les mettre en avant au sein du Service et de ses supports de promotion.
        </p>
      </>
    ),
  },
  {
    id: "interdits",
    title: "Contenus et comportements interdits",
    content: (
      <>
        <p>Il est notamment interdit de :</p>
        <ul>
          <li>publier une fausse annonce, un bien fictif ou déjà vendu, ou un prix d&apos;appel trompeur ;</li>
          <li>demander un paiement, une avance ou des « frais de visite » avant toute visite ou vérification du bien ;</li>
          <li>diffuser des contenus illicites, haineux, violents, discriminatoires, à caractère sexuel ou portant atteinte à la vie privée d&apos;autrui ;</li>
          <li>utiliser les photos, textes ou marques d&apos;un tiers sans autorisation ;</li>
          <li>publier les coordonnées d&apos;autres personnes sans leur accord ;</li>
          <li>envoyer du spam, collecter les données des utilisateurs de façon automatisée ou détourner le Service de son objet ;</li>
          <li>tenter d&apos;accéder sans autorisation aux comptes, aux serveurs ou aux données d&apos;ActuHome, ou de perturber son fonctionnement ;</li>
          <li>publier de faux avis ou manipuler les statistiques de vues et de contacts.</li>
        </ul>
      </>
    ),
  },
  {
    id: "moderation",
    title: "Avis, signalements et modération",
    content: (
      <>
        <p>
          Les avis laissés sur une agence doivent refléter une expérience réelle et rester courtois. Vous pouvez modifier
          ou supprimer votre avis à tout moment.
        </p>
        <p>
          Chaque annonce peut être signalée. ActuHome examine les signalements et peut, sans préavis lorsque la situation
          l&apos;exige, masquer ou supprimer un contenu, retirer un badge, ou suspendre temporairement ou définitivement
          un compte qui ne respecte pas ces Conditions. Lorsque c&apos;est possible, l&apos;utilisateur concerné est informé
          par e-mail du motif et de la durée de la mesure.
        </p>
        <p>
          ActuHome n&apos;effectue pas de contrôle préalable systématique des contenus publiés et ne peut garantir
          l&apos;absence totale de contenus inexacts.
        </p>
      </>
    ),
  },
  {
    id: "offres",
    title: "Badge Bleu, Boost et Premium",
    content: (
      <>
        <p>La publication d&apos;annonces est gratuite. Des options payantes permettent d&apos;améliorer votre visibilité :</p>
        <ul>
          <li>
            <strong>Badge Bleu</strong> : un badge de confiance affiché sur votre profil, vos annonces et vos Stories,
            pendant 30 jours. Il indique un compte professionnel vérifié par ActuHome ; il ne constitue pas une
            garantie sur chaque bien publié.
          </li>
          <li>
            <strong>Boost</strong> : la mise en avant sponsorisée d&apos;une annonce ou d&apos;une Story pendant 3, 7 ou 14
            jours auprès des visiteurs dont la recherche correspond.
          </li>
          <li>
            <strong>Premium</strong> : le Badge Bleu, un boost de 30 jours sur l&apos;annonce de votre choix et des
            statistiques détaillées, pendant 30 jours.
          </li>
        </ul>
        <p>
          Les prix sont affichés en dollars américains (USD) et en francs congolais (CDF) sur la page{" "}
          <Link prefetch={false} href="/tarifs">Tarifs</Link>, toutes taxes éventuellement applicables comprises. Le prix
          applicable est celui affiché au moment de la commande. Les options s&apos;activent dès la confirmation du
          paiement, pour la durée indiquée, et <strong>ne se renouvellent pas automatiquement</strong>.
        </p>
        <p>
          Un Boost augmente la visibilité d&apos;une annonce mais ne garantit ni un nombre de vues, ni de contacts, ni une
          vente ou une location. Les options sont attachées à votre compte et ne peuvent pas être transférées à un autre
          compte.
        </p>
      </>
    ),
  },
  {
    id: "paiements",
    title: "Paiements et remboursements",
    content: (
      <>
        <p>
          Les paiements sont traités par notre prestataire <strong>Getapay</strong>, par Mobile Money (M-Pesa, Airtel
          Money, Orange Money) ou par carte bancaire (Visa, Mastercard). ActuHome ne reçoit ni ne conserve vos
          numéros de carte ni vos codes secrets. Vous validez le paiement Mobile Money sur votre téléphone.
        </p>
        <p>
          Une option ne peut plus être annulée une fois activée, car le service commence immédiatement. Vous pouvez
          toutefois demander un remboursement, dans les 30 jours suivant le paiement, en cas de :
        </p>
        <ul>
          <li>double paiement pour la même commande ;</li>
          <li>paiement débité sans que l&apos;option ait été activée ;</li>
          <li>erreur technique imputable à ActuHome ayant empêché l&apos;utilisation de l&apos;option.</li>
        </ul>
        <p>
          Indiquez la référence du paiement (commençant par « AH- ») dans votre demande. Un compte suspendu pour
          non-respect des Conditions ne donne pas droit au remboursement des options en cours.
        </p>
      </>
    ),
  },
  {
    id: "prudence",
    title: "Transactions entre utilisateurs : restez prudent",
    content: (
      <>
        <p>
          Les accords conclus entre acheteurs, locataires, vendeurs et agences relèvent de leur seule responsabilité. Pour
          votre sécurité, nous vous recommandons de :
        </p>
        <ul>
          <li>visiter le bien en personne avant tout engagement ;</li>
          <li>ne jamais verser d&apos;argent avant d&apos;avoir vu le bien et vérifié l&apos;identité de votre interlocuteur ;</li>
          <li>demander et vérifier les documents (titre de propriété, certificat d&apos;enregistrement, mandat de l&apos;agence) ;</li>
          <li>établir un contrat écrit et conserver les reçus de paiement ;</li>
          <li>signaler immédiatement toute annonce ou demande suspecte.</li>
        </ul>
      </>
    ),
  },
  {
    id: "propriete",
    title: "Propriété intellectuelle",
    content: (
      <p>
        La marque ActuHome, son logo, son design, ses textes et son logiciel sont protégés. Ils ne peuvent être copiés,
        reproduits ou réutilisés sans autorisation écrite. Les contenus publiés par les utilisateurs restent leur
        propriété, dans les conditions décrites à la section « Annonces et Stories ».
      </p>
    ),
  },
  {
    id: "responsabilite",
    title: "Disponibilité et responsabilité",
    content: (
      <>
        <p>
          Nous faisons de notre mieux pour que le Service soit accessible, rapide et sûr. Il peut néanmoins être
          interrompu pour maintenance, mise à jour ou en raison d&apos;événements extérieurs (réseau, hébergeur, prestataire
          de paiement).
        </p>
        <p>
          Dans les limites permises par la loi, ActuHome n&apos;est pas responsable du contenu des annonces publiées par
          les utilisateurs, de l&apos;exactitude des informations qu&apos;elles contiennent, ni des transactions, litiges ou
          dommages survenus entre utilisateurs. Notre responsabilité au titre des options payantes est limitée au
          montant payé pour l&apos;option concernée.
        </p>
      </>
    ),
  },
  {
    id: "fin",
    title: "Suppression et suspension du compte",
    content: (
      <>
        <p>
          Vous pouvez supprimer votre compte à tout moment depuis <Link prefetch={false} href="/profil">Mon compte</Link>.
          La suppression est immédiate et définitive : elle retire votre profil, vos annonces, vos Stories, vos favoris, vos photos et l&apos;historique de vos options. Les options en cours prennent fin sans remboursement. Les avis que vous avez laissés sur des agences restent visibles sous le nom indiqué, mais ne sont plus rattachés à votre compte : supprimez-les avant si vous le souhaitez.
        </p>
        <p>
          ActuHome peut suspendre ou fermer un compte en cas de manquement à ces Conditions, de fraude, de demande d&apos;une
          autorité compétente, ou d&apos;inactivité prolongée après information préalable.
        </p>
      </>
    ),
  },
  {
    id: "modifications",
    title: "Modification des Conditions",
    content: (
      <p>
        Nous pouvons faire évoluer ces Conditions pour suivre l&apos;évolution du Service ou de la loi. La date de dernière
        mise à jour figure en haut de cette page. En cas de changement important, vous en serez informé dans
        l&apos;application ou par e-mail. Continuer à utiliser le Service après l&apos;entrée en vigueur des nouvelles
        Conditions vaut acceptation.
      </p>
    ),
  },
  {
    id: "droit",
    title: "Droit applicable et litiges",
    content: (
      <p>
        Ces Conditions sont régies par le droit de la République démocratique du Congo. En cas de désaccord, contactez-nous
        d&apos;abord : nous chercherons une solution amiable. À défaut d&apos;accord dans un délai de 30 jours, le litige
        pourra être porté devant les juridictions compétentes de Kinshasa, sous réserve des règles impératives
        protégeant les consommateurs.
      </p>
    ),
  },
  {
    id: "contact",
    title: "Nous contacter",
    content: (
      <p>
        Pour toute question sur ces Conditions, un signalement ou une demande de remboursement, écrivez-nous à{" "}
        <SupportEmailLink />. Nous répondons en général sous 72 heures ouvrées.
      </p>
    ),
  },
];

export default function ConditionsPage() {
  return (
    <LegalDocument
      kind="terms"
      title="Conditions d'utilisation"
      intro="Les règles qui permettent à chacun d'acheter, de louer et de vendre en confiance sur ActuHome."
      updatedAt={UPDATED_AT}
      summary={SUMMARY}
      sections={SECTIONS}
    />
  );
}
