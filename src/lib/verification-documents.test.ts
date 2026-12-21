import { describe, expect, it } from "vitest";
import { validateVerificationDocument } from "./verification-documents";

describe("private verification document validation", () => {
  it("accepts a PDF with matching name, MIME type and signature", () => {
    expect(
      validateVerificationDocument(
        {
          fileName: "identity.pdf",
          contentType: "application/pdf",
          content: Buffer.from("%PDF-1.7 document"),
        },
        "identity"
      ).ok
    ).toBe(true);
  });

  it.each([
    [{ fileName: "identity.pdf", contentType: "image/png", content: Buffer.from("%PDF-1.7") }],
    [{ fileName: "identity.exe", contentType: "application/pdf", content: Buffer.from("%PDF-1.7") }],
    [{ fileName: "identity.pdf", contentType: "application/pdf", content: Buffer.from("not pdf") }],
    [{ fileName: "identity.png", contentType: "image/png", content: Buffer.alloc(5 * 1024 * 1024 + 1, 0) }],
  ])("rejects mismatched, invalid or oversized document data", (input) => {
    expect(validateVerificationDocument(input, "identity").ok).toBe(false);
  });
});
