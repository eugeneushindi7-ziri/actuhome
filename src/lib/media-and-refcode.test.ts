import { describe, expect, it } from "vitest";
import { validateNewProperty } from "./property-validation";
import { validateNewStory } from "./story-validation";
import { generatePropertyRefCode } from "./ref-code";

const mediaUrl = "/api/media/0f8fad5b-d9cb-469f-a165-70867728950e";

describe("stored media URLs", () => {
  it("accepts internal media URLs for listings", () => {
    const result = validateNewProperty({
      agencyId: "agency-1",
      title: "Maison",
      price: 1000,
      surfaceM2: 100,
      city: "Kinshasa",
      neighborhood: "Gombe",
      images: [mediaUrl],
    });
    expect(result.ok).toBe(true);
  });

  it("rejects other relative paths", () => {
    const result = validateNewProperty({
      agencyId: "agency-1",
      title: "Maison",
      price: 1000,
      surfaceM2: 100,
      city: "Kinshasa",
      neighborhood: "Gombe",
      images: ["/api/media/../../etc/passwd"],
    });
    expect(result.ok).toBe(false);
  });

  it("accepts internal media URLs for stories", () => {
    const result = validateNewStory({ agencyId: "agency-1", mediaUrl, caption: "Visite" });
    expect(result.ok).toBe(true);
  });
});

describe("property reference codes", () => {
  it("uses a readable random format", () => {
    const codes = new Set(Array.from({ length: 500 }, () => generatePropertyRefCode()));
    expect(codes.size).toBe(500);
    for (const code of codes) expect(code).toMatch(/^AH-[A-HJ-NP-Z2-9]{6}$/);
  });
});
