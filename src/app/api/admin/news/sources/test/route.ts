import { NextResponse } from "next/server";
import { requireOwnerAdmin } from "@/lib/admin-auth";
import { previewSource } from "@/lib/news/collector";
import { parseSourceInput } from "@/lib/news/source-input";

export const maxDuration = 60;

/** Lit une source sans rien enregistrer, pour vérifier qu'elle fonctionne avant de l'ajouter. */
export async function POST(req: Request) {
  const auth = await requireOwnerAdmin(req);
  if (auth.response) return auth.response;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const parsed = parseSourceInput({ ...body, name: "Test" }, false);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  try {
    const items = await previewSource({ kind: parsed.value.kind!, url: parsed.value.url!, linkPattern: parsed.value.linkPattern ?? "" });
    return NextResponse.json({ items });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Lecture impossible." }, { status: 422 });
  }
}
