import { describe, expect, it } from "vitest";
import { FileName } from "./file-name";

describe("a file name stem", () => {
  it("transliterates German umlauts and ß", () => {
    expect(new FileName("Übersicht für Zahlungen").stem()).toBe("uebersicht-fuer-zahlungen");
    expect(new FileName("Straße der Plattform").stem()).toBe("strasse-der-plattform");
  });

  it("drops other diacritics instead of the whole letter", () => {
    expect(new FileName("Café Señor").stem()).toBe("cafe-senor");
  });

  it("keeps the default title's file name unchanged", () => {
    expect(new FileName("Online shop — team topology").stem()).toBe("online-shop-team-topology");
  });

  it("falls back when nothing usable is left", () => {
    expect(new FileName("  —  ").stem()).toBe("team-topology");
    expect(new FileName("Team").stem("diagram")).toBe("team");
    expect(new FileName("").stem("diagram")).toBe("diagram");
  });

  it("treats decomposed umlauts like composed ones", () => {
    expect(new FileName("U\u0308bersicht").stem()).toBe("uebersicht");
  });

  it("caps the length without leaving a trailing dash", () => {
    expect(new FileName("a".repeat(100)).stem()).toHaveLength(60);
    expect(new FileName(`${"a".repeat(59)} b`).stem()).toBe("a".repeat(59));
  });
});
