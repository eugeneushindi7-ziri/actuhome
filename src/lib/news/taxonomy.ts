/**
 * Catégories et géographie des actualités immobilières. Fichier sans dépendance serveur :
 * utilisable par les pages, l'administration, le classement par règles et l'IA.
 */

export const NEWS_CATEGORIES = [
  {
    slug: "marche",
    label: "Marché immobilier",
    description: "Prix, loyers, ventes, tendances et acteurs du marché immobilier en RDC.",
    keywords: ["marché immobilier", "immobilier", "loyer", "loyers", "prix des maisons", "prix des parcelles", "agence immobilière", "agences immobilières", "bailleur", "locataire", "vente de maison", "logements sociaux"],
  },
  {
    slug: "foncier",
    label: "Foncier et réglementation",
    description: "Titres fonciers, cadastre, lois, litiges fonciers et procédures.",
    keywords: ["foncier", "fonciers", "foncière", "cadastre", "titre foncier", "titres fonciers", "certificat d'enregistrement", "conservateur des titres", "affaires foncières", "spoliation", "litige foncier", "litiges fonciers", "concession", "lotissement", "expropriation", "parcelle", "parcelles", "terrain", "terrains", "domaine public"],
  },
  {
    slug: "construction",
    label: "Construction et architecture",
    description: "Chantiers, matériaux, BTP, architecture et normes de construction.",
    keywords: ["construction", "chantier", "chantiers", "btp", "bâtiment", "bâtiments", "ciment", "cimenterie", "architecte", "architecture", "matériaux de construction", "maçon", "immeuble", "immeubles", "permis de bâtir", "autorisation de bâtir", "démolition", "effondrement"],
  },
  {
    slug: "urbanisme",
    label: "Urbanisme et logement",
    description: "Aménagement des villes, quartiers, logement, habitat et assainissement.",
    keywords: ["urbanisme", "urbain", "urbaine", "aménagement", "logement", "logements", "habitat", "cité", "quartier", "quartiers", "assainissement", "voirie", "plan directeur", "erosion", "érosion", "inondation", "inondations", "relogement", "déguerpissement", "lotissements"],
  },
  {
    slug: "investissement",
    label: "Investissement",
    description: "Financements, promoteurs, partenariats et investissements immobiliers.",
    keywords: ["investissement immobilier", "investissements immobiliers", "promoteur", "promoteurs", "promotion immobilière", "crédit immobilier", "crédit hypothécaire", "hypothèque", "fonds immobilier", "partenariat public-privé", "ppp", "investisseurs", "financement du logement"],
  },
  {
    slug: "infrastructures",
    label: "Infrastructures et projets",
    description: "Routes, ponts, électricité, eau et grands projets qui transforment les villes.",
    keywords: ["infrastructure", "infrastructures", "route", "routes", "pont", "ponts", "électrification", "desserte en eau", "regideso", "snel", "travaux publics", "projet immobilier", "cité moderne", "nouvelle ville", "zone économique spéciale", "port", "aéroport", "voirie urbaine"],
  },
  {
    slug: "conseils",
    label: "Conseils immobiliers",
    description: "Guides pratiques pour louer, acheter, construire ou investir en sécurité.",
    keywords: ["conseils", "comment acheter", "comment louer", "arnaque", "arnaques", "escroquerie immobilière", "guide", "étapes pour"],
  },
] as const;

export type NewsCategorySlug = (typeof NEWS_CATEGORIES)[number]["slug"];
export const NEWS_CATEGORY_SLUGS = NEWS_CATEGORIES.map((c) => c.slug) as [NewsCategorySlug, ...NewsCategorySlug[]];

export function newsCategory(slug: string | null | undefined) {
  return NEWS_CATEGORIES.find((c) => c.slug === slug);
}

/** Les 26 provinces de la RDC (Constitution de 2006, découpage effectif depuis 2015). */
export const DRC_PROVINCES = [
  "Kinshasa", "Kongo-Central", "Kwango", "Kwilu", "Mai-Ndombe", "Kasaï", "Kasaï-Central", "Kasaï-Oriental",
  "Lomami", "Sankuru", "Maniema", "Sud-Kivu", "Nord-Kivu", "Ituri", "Haut-Uele", "Tshopo", "Bas-Uele",
  "Nord-Ubangi", "Mongala", "Sud-Ubangi", "Équateur", "Tshuapa", "Tanganyika", "Haut-Lomami", "Lualaba", "Haut-Katanga",
] as const;

/** Principales villes, avec leur province. */
export const DRC_NEWS_CITIES: Array<{ name: string; province: string }> = [
  { name: "Kinshasa", province: "Kinshasa" },
  { name: "Lubumbashi", province: "Haut-Katanga" },
  { name: "Likasi", province: "Haut-Katanga" },
  { name: "Kolwezi", province: "Lualaba" },
  { name: "Goma", province: "Nord-Kivu" },
  { name: "Butembo", province: "Nord-Kivu" },
  { name: "Beni", province: "Nord-Kivu" },
  { name: "Bukavu", province: "Sud-Kivu" },
  { name: "Uvira", province: "Sud-Kivu" },
  { name: "Kisangani", province: "Tshopo" },
  { name: "Bunia", province: "Ituri" },
  { name: "Matadi", province: "Kongo-Central" },
  { name: "Boma", province: "Kongo-Central" },
  { name: "Muanda", province: "Kongo-Central" },
  { name: "Mbuji-Mayi", province: "Kasaï-Oriental" },
  { name: "Kananga", province: "Kasaï-Central" },
  { name: "Tshikapa", province: "Kasaï" },
  { name: "Kalemie", province: "Tanganyika" },
  { name: "Kindu", province: "Maniema" },
  { name: "Mbandaka", province: "Équateur" },
  { name: "Kikwit", province: "Kwilu" },
  { name: "Bandundu", province: "Kwilu" },
  { name: "Gemena", province: "Sud-Ubangi" },
  { name: "Isiro", province: "Haut-Uele" },
  { name: "Kamina", province: "Haut-Lomami" },
];

/** Mots qui situent l'article en RDC (au moins un est exigé pour qu'un article soit retenu). */
export const DRC_CONTEXT_WORDS = ["rdc", "r.d.c", "congo", "congolais", "congolaise", "congolaises", "kinois", "kinoise"];
