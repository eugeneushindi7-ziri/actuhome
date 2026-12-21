import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSessionUser, isSameOriginRequest } from "@/lib/auth";
import { isWhatsAppOtpRequired } from "@/lib/auth-delivery";
import { pgRepo } from "@/lib/postgres-db";
import { VerificationRequest } from "@/types/actuhome";
import { validateVerificationDecision } from "@/lib/verification-validation";
import { validateVerificationDocument } from "@/lib/verification-documents";

const MAX_REQUEST_BYTES = 11 * 1024 * 1024;

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Connectez-vous pour consulter les vérifications." }, { status: 401 });
  }
  const allRequests = await pgRepo.listVerifications();
  const agency = user.role === "admin" ? null : await pgRepo.findAgencyByOwnerId(user.id);
  const verificationRequests =
    user.role === "admin"
      ? allRequests
      : allRequests.filter(
          (request) => request.agencyId === agency?.id
        );
  return NextResponse.json({ verificationRequests });
}

export async function POST(req: Request) {
  // Le Badge Bleu s’obtient désormais uniquement par la grille tarifaire (paiement Getapay).
  if (process.env.ACTUHOME_ALLOW_DOCUMENT_VERIFICATION !== "true") {
    return NextResponse.json(
      { error: "Le Badge Bleu s’obtient depuis la page Tarifs.", redirectTo: "/tarifs?offer=badge_blue" },
      { status: 410 }
    );
  }
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Connectez-vous pour demander une vérification." }, { status: 401 });
    }
    if (user.role !== "seller" && user.role !== "agency") {
      return NextResponse.json({ error: "Un compte vendeur est requis." }, { status: 403 });
    }
    const agency = await pgRepo.findAgencyByOwnerId(user.id);
    if (!agency) {
      return NextResponse.json({ error: "Profil vendeur introuvable." }, { status: 403 });
    }
    const contentLengthHeader = req.headers.get("content-length");
    const contentLength = contentLengthHeader ? Number(contentLengthHeader) : 0;
    if (!Number.isFinite(contentLength) || contentLength < 0) {
      return NextResponse.json({ error: "Taille du dossier invalide." }, { status: 400 });
    }
    if (contentLength > MAX_REQUEST_BYTES) {
      return NextResponse.json({ error: "Le dossier dépasse la taille maximale autorisée." }, { status: 413 });
    }
    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      return NextResponse.json({ error: "Formulaire de vérification invalide." }, { status: 400 });
    }

    const subjectType = form.get("subjectType");
    if (
      (subjectType !== "individual" && subjectType !== "agency") ||
      agency.accountType !== subjectType
    ) {
      return NextResponse.json({ error: "Le type de profil ne correspond pas à votre compte." }, { status: 400 });
    }
    if (subjectType === "individual" && isWhatsAppOtpRequired() && !user.whatsappVerified) {
      return NextResponse.json({ error: "Vérifiez votre numéro de téléphone avant d’envoyer le dossier." }, { status: 400 });
    }
    const legalNameValue = form.get("legalName");
    const legalName =
      typeof legalNameValue === "string" ? legalNameValue.trim() : "";
    const registrationNumberValue = form.get("registrationNumber");
    const registrationNumber =
      typeof registrationNumberValue === "string"
        ? registrationNumberValue.trim()
        : "";
    const notesValue = form.get("notes");
    const notes = typeof notesValue === "string" ? notesValue.trim() : "";
    if (
      (subjectType === "agency" &&
        (!legalName || legalName.length > 200 ||
          !registrationNumber || registrationNumber.length > 100)) ||
      registrationNumber.length > 100 ||
      notes.length > 1000
    ) {
      return NextResponse.json(
        { error: "Le nom légal, le numéro d’immatriculation ou les notes sont invalides." },
        { status: 400 }
      );
    }

    const identityFile = form.get("identityDocument");
    const registryFile = form.get("registryDocument");
    if (!(identityFile instanceof File)) {
      return NextResponse.json({ error: "La pièce d’identité est obligatoire." }, { status: 400 });
    }
    if (identityFile.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: "Chaque document doit peser au maximum 5 Mo." }, { status: 413 });
    }
    if (subjectType === "agency" && !(registryFile instanceof File)) {
      return NextResponse.json({ error: "Le document officiel de l’entreprise est obligatoire." }, { status: 400 });
    }
    if (subjectType === "individual" && registryFile instanceof File) {
      return NextResponse.json({ error: "Un document d’entreprise n’est pas requis pour un particulier." }, { status: 400 });
    }
    if (registryFile instanceof File && registryFile.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: "Chaque document doit peser au maximum 5 Mo." }, { status: 413 });
    }
    const identityValidation = validateVerificationDocument(
      {
        fileName: identityFile.name,
        contentType: identityFile.type,
        content: Buffer.from(await identityFile.arrayBuffer()),
      },
      "identity"
    );
    if (!identityValidation.ok) {
      return NextResponse.json({ error: identityValidation.error }, { status: 400 });
    }
    const documents = [identityValidation.value];
    if (registryFile instanceof File) {
      const registryValidation = validateVerificationDocument(
        {
          fileName: registryFile.name,
          contentType: registryFile.type,
          content: Buffer.from(await registryFile.arrayBuffer()),
        },
        "registry"
      );
      if (!registryValidation.ok) {
        return NextResponse.json({ error: registryValidation.error }, { status: 400 });
      }
      documents.push(registryValidation.value);
    }

    const requestItem: VerificationRequest = {
      id: crypto.randomUUID(),
      agencyId: agency.id,
      subjectType,
      legalName: subjectType === "agency" ? legalName : undefined,
      idDocumentName: identityValidation.value.fileName,
      registryDocumentName:
        subjectType === "agency" ? documents[1]?.fileName : undefined,
      addressProofName: "",
      registrationNumber: subjectType === "agency" ? registrationNumber : undefined,
      notes: notes || undefined,
      status: "pending_review",
      createdAt: new Date().toISOString(),
    };

    const created = await pgRepo.createVerificationRequestWithDocuments({
      request: requestItem,
      userId: user.id,
      documents: documents.map((document) => ({
        ...document,
        id: crypto.randomUUID(),
      })),
    });
    if (!created) {
      return NextResponse.json(
        { error: "Un dossier est déjà en cours d’examen. Attendez la réponse de l’équipe." },
        { status: 409 }
      );
    }
    return NextResponse.json({ verificationRequest: requestItem }, { status: 201 });
  } catch (error) {
    console.error("Échec de la demande de vérification ActuHome.", error);
    return NextResponse.json(
      { error: "Erreur lors de la demande de Badge Bleu." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Connectez-vous pour modérer les vérifications." }, { status: 401 });
    }
    if (user.role !== "admin") {
      return NextResponse.json({ error: "Accès réservé à l'administration." }, { status: 403 });
    }
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Corps JSON invalide." }, { status: 400 });
    }
    const validation = validateVerificationDecision(body);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const updatedReq = await pgRepo.moderateVerification(
      validation.id,
      validation.decision,
      validation.rejectionReason
    );
    if (updatedReq === "missing_documents") {
      return NextResponse.json(
        { error: "Impossible d’approuver ce dossier : les documents obligatoires sont absents." },
        { status: 409 }
      );
    }
    if (!updatedReq) {
      return NextResponse.json({ error: "Demande introuvable" }, { status: 404 });
    }
    return NextResponse.json({ verificationRequest: updatedReq });
  } catch (error) {
    console.error("Échec de modération d’une demande de vérification.", error);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}
