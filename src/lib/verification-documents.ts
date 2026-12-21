import { Buffer } from "buffer";

export type VerificationDocumentType = "identity" | "registry";

export function validateVerificationDocument(
  input: { fileName: string; contentType: string; content: Buffer },
  documentType: VerificationDocumentType
):
  | {
      ok: true;
      value: {
        fileName: string;
        contentType: "application/pdf" | "image/jpeg" | "image/png";
        content: Buffer;
        documentType: VerificationDocumentType;
      };
    }
  | { ok: false; error: string } {
  const maxBytes = 5 * 1024 * 1024;
  if (!input.content.length || input.content.length > maxBytes) {
    return { ok: false, error: "Chaque document doit peser au maximum 5 Mo." };
  }
  const safeName = input.fileName
    .split(/[\\/]/)
    .pop()
    ?.replace(/[\u0000-\u001f\u007f]/g, "")
    .trim();
  if (!safeName || safeName.length > 180) {
    return { ok: false, error: "Le nom du document est invalide." };
  }

  const extension = safeName.split(".").pop()?.toLowerCase();
  const contentType = input.contentType.toLowerCase();
  const isPdf =
    extension === "pdf" &&
    contentType === "application/pdf" &&
    input.content.subarray(0, 5).toString("ascii") === "%PDF-";
  const isJpeg =
    (extension === "jpg" || extension === "jpeg") &&
    contentType === "image/jpeg" &&
    input.content[0] === 0xff &&
    input.content[1] === 0xd8 &&
    input.content[2] === 0xff;
  const isPng =
    extension === "png" &&
    contentType === "image/png" &&
    input.content.subarray(0, 8).equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    );
  if (!isPdf && !isJpeg && !isPng) {
    return {
      ok: false,
      error: "Formats acceptés : PDF, JPG ou PNG valides.",
    };
  }
  return {
    ok: true,
    value: {
      fileName: safeName,
      contentType: isPdf
        ? "application/pdf"
        : isJpeg
        ? "image/jpeg"
        : "image/png",
      content: input.content,
      documentType,
    },
  };
}
