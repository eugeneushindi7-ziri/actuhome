/** Visuel neutre affiché quand une annonce n'a pas encore de photo. */
export const PROPERTY_PLACEHOLDER = "/placeholder-property.svg";

export function firstPropertyImage(images: string[] | undefined): string {
  return images?.find(Boolean) ?? PROPERTY_PLACEHOLDER;
}

/** « Quartier, Ville » sans virgule orpheline si le quartier n'est pas renseigné. */
export function formatPlace(neighborhood: string | undefined, city: string | undefined): string {
  return [neighborhood?.trim(), city?.trim()].filter(Boolean).join(", ");
}
