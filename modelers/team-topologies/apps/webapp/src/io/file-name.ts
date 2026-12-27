const TRANSLITERATIONS: Record<string, string> = { ä: "ae", ö: "oe", ü: "ue", ß: "ss" };

/** The name of a file the app writes for a diagram title. */
export class FileName {
  constructor(private readonly title: string) {}

  stem(fallback = "team-topology"): string {
    const slug = this.title
      .normalize("NFC")
      .toLowerCase()
      // German umlauts become ae/oe/ue/ss first; NFKD would otherwise reduce them to a bare vowel.
      .replace(/[äöüß]/g, (letter) => TRANSLITERATIONS[letter] ?? letter)
      .normalize("NFKD")
      .replace(/\p{Diacritic}/gu, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+/, "")
      .slice(0, 60)
      .replace(/-+$/, "");
    return slug || fallback;
  }
}
