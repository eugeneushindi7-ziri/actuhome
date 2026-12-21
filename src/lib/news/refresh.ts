import { revalidatePath } from "next/cache";

/** Après une publication ou une modification : pages d'actualités, accueil et plan du site régénérés. */
export function refreshNewsPages() {
  try {
    revalidatePath("/actualites");
    revalidatePath("/actualites/[slug]", "page");
    revalidatePath("/");
    revalidatePath("/sitemap.xml");
  } catch (error) {
    console.error("Rafraîchissement des pages d'actualités impossible.", error);
  }
}
