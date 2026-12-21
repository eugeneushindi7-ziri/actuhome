import { describe, expect, it } from "vitest";
import { validateNewProperty } from "./property-validation";

const validProperty = {
  agencyId: "agency-1",
  title: "Maison à vendre",
  transactionType: "vente",
  propertyType: "maison",
  price: 250_000,
  surfaceM2: 180,
  city: "Kinshasa",
  neighborhood: "Gombe",
  images: [
    "https://images.unsplash.com/photo-1600585154340-be6161a56a0c",
    "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/",
  ],
};

describe("property creation validation", () => {
  it("accepts valid details and applies safe defaults", () => {
    const result = validateNewProperty(validProperty);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.currency).toBe("USD");
    expect(result.value.pricePeriod).toBe("total");
    expect(result.value.rooms).toBe(1);
    expect(result.value.latitude).toBe(-4.325);
    expect(result.value.images).toHaveLength(2);
  });

  it.each([
    [{ ...validProperty, price: -1 }, "Le prix"],
    [{ ...validProperty, price: "250000" }, "Le prix"],
    [{ ...validProperty, transactionType: "unknown" }, "transaction"],
    [{ ...validProperty, currency: "EUR" }, "devise"],
    [{ ...validProperty, latitude: 0 }, "fournies ensemble"],
    [{ ...validProperty, latitude: 91, longitude: 15 }, "latitude"],
    [{ ...validProperty, latitude: 48.8566, longitude: 2.3522 }, "République démocratique du Congo"],
    [{ ...validProperty, images: ["javascript:alert(1)"] }, "images"],
    [{ ...validProperty, images: ["data:image/svg+xml;base64,PHN2Zz4="] }, "images"],
  ])("rejects unsafe or invalid data", (input, message) => {
    const result = validateNewProperty(input);

    expect(result).toMatchObject({ ok: false });
    if (result.ok) return;
    expect(result.error.toLowerCase()).toContain(message.toLowerCase());
  });

  it("rejects more images than the publishing form supports", () => {
    const result = validateNewProperty({
      ...validProperty,
      images: Array(11).fill("https://example.com/image.jpg"),
    });

    expect(result).toMatchObject({ ok: false });
  });

  it("accepts zero bedrooms and bathrooms for suitable listings", () => {
    const result = validateNewProperty({
      ...validProperty,
      bedrooms: 0,
      bathrooms: 0,
    });

    expect(result.ok).toBe(true);
  });

  it("accepts a listing without photos and never injects a stock photo", () => {
    const result = validateNewProperty({
      ...validProperty,
      images: [],
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.images).toEqual([]);
  });

  it("accepts a listing without surface or neighborhood", () => {
    const result = validateNewProperty({
      ...validProperty,
      surfaceM2: undefined,
      neighborhood: undefined,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.surfaceM2).toBe(0);
    expect(result.value.neighborhood).toBe("");
  });
});
