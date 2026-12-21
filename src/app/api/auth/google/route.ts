import { NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/auth";

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  return NextResponse.json(
    {
      error:
        "Cette connexion n'accepte plus de profil Google fourni par le navigateur. Utilisez le flux OAuth Google configuré.",
    },
    { status: 410 }
  );
}
