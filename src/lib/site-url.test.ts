import { describe, expect, it } from "vitest";
import { SITE_HOSTS, trustedSiteOrigin } from "./site-url";

describe("trustedSiteOrigin", () => {
  it("accepte les adresses officielles en HTTPS", () => {
    expect(trustedSiteOrigin("https://actuhome.com/api/payments")).toBe("https://actuhome.com");
    expect(trustedSiteOrigin("https://actuhome.vercel.app/api/payments")).toBe("https://actuhome.vercel.app");
  });

  it("refuse les autres adresses et le HTTP", () => {
    expect(trustedSiteOrigin("https://actuhome.com.pirate.example/x")).toBeNull();
    expect(trustedSiteOrigin("http://actuhome.com/x")).toBeNull();
    expect(trustedSiteOrigin("https://localhost:3100/x")).toBeNull();
    expect(trustedSiteOrigin("pas une url")).toBeNull();
  });

  it("connaît les trois adresses du site", () => {
    expect([...SITE_HOSTS].sort()).toEqual(["actuhome.com", "actuhome.vercel.app", "www.actuhome.com"]);
  });
});
