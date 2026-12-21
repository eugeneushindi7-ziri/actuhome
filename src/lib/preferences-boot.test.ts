import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { PREFERENCES_BOOT_SCRIPT } from "./preferences-boot";

/** Exécute le script de démarrage dans un faux navigateur et renvoie l'état de l'écran de démarrage. */
function run(opts: { path?: string; referrer?: string; ua?: string; connection?: object; seen?: boolean }) {
  const dataset: Record<string, string> = {};
  const session = new Map<string, string>(opts.seen ? [["actuhome:splash-shown", "1"]] : []);
  const context = {
    document: { documentElement: { dataset, style: {} }, referrer: opts.referrer ?? "" },
    location: { pathname: opts.path ?? "/", origin: "https://actuhome.com" },
    navigator: { userAgent: opts.ua ?? "Mozilla/5.0 Chrome/130", connection: opts.connection },
    localStorage: { getItem: () => null },
    sessionStorage: { getItem: (k: string) => session.get(k) ?? null, setItem: (k: string, v: string) => session.set(k, v) },
    matchMedia: () => ({ matches: false }),
  };
  vm.runInNewContext(PREFERENCES_BOOT_SCRIPT, context);
  return dataset;
}

describe("script de démarrage", () => {
  it("impose le thème clair", () => {
    expect(run({}).theme).toBe("light");
  });
  it("n'affiche jamais d'écran de démarrage", () => {
    expect(run({}).splash).toBeUndefined();
    expect(run({ referrer: "https://www.google.com/" }).splash).toBeUndefined();
  });
  it("signale l'application mobile", () => {
    expect(run({ ua: "Mozilla/5.0 ActuHomeApp/2.0.2" }).app).toBe("native");
    expect(run({}).app).toBeUndefined();
  });
});
