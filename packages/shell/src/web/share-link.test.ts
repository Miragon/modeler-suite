import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ClipboardCopy, DeflateLinkCodec, ShareLink } from "./share-link.js";

const ORDER_CHECKOUT = `title Order Checkout
actor Customer [80, 300]
command Place Order [240, 300]
event Order Placed [620, 300]
Customer -> Place Order`;

const codec = new DeflateLinkCodec();

describe("DeflateLinkCodec", () => {
  it("writes #mz= with URL-safe Base64 that reads back", async () => {
    const hash = await codec.hashOf(ORDER_CHECKOUT);

    expect(hash.startsWith("#mz=")).toBe(true);
    expect(hash.slice(4)).not.toMatch(/[+/=]/);
    expect(await codec.read(hash)).toBe(ORDER_CHECKOUT);
  });

  it("shrinks a repetitive document", async () => {
    const big = ORDER_CHECKOUT.repeat(20);

    expect((await codec.hashOf(big)).length).toBeLessThan(big.length);
  });

  it.each([
    ["title Order Checkout", "dGl0bGUgT3JkZXIgQ2hlY2tvdXQ"],
    ["x", "eA"],
    ["ÿÿÿ????>>>>", "w7_Dv8O_Pz8_Pz4-Pj4"],
  ])("reads the older, uncompressed #m= link of %j", async (text, encoded) => {
    expect(await codec.read(`#m=${encoded}`)).toBe(text);
  });

  it.each(["", "#section-2", "#mz=not-valid-deflate-data"])(
    "reads no document from %j",
    async (hash) => {
      expect(await codec.read(hash)).toBeNull();
    },
  );

  it("tells a link that carries a document, readable or not, from any other hash", () => {
    expect(codec.holdsDocument("#mz=cut-off")).toBe(true);
    expect(codec.holdsDocument("#m=legacy")).toBe(true);
    expect(codec.holdsDocument("#section-2")).toBe(false);
    expect(codec.holdsDocument("")).toBe(false);
  });

  it("stops inflating past five mebibytes and reads that link as broken", async () => {
    const hash = await codec.hashOf("a".repeat(6 * 1024 * 1024));

    expect(await codec.read(hash)).toBeNull();
    expect(codec.holdsDocument(hash)).toBe(true);
  });
});

describe("ShareLink", () => {
  let link: ShareLink | undefined;

  function linkOf(options: Partial<ConstructorParameters<typeof ShareLink>[1]> = {}): ShareLink {
    link = new ShareLink(window, { codec, following: "every-change", delayMs: 0, ...options });
    return link;
  }

  beforeEach(() => {
    history.replaceState(null, "", "/editor?problems");
  });

  afterEach(() => {
    link?.stop();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("writes the hash without a history entry and clears it to path and query", async () => {
    const shareLink = linkOf();
    const entries = history.length;

    await shareLink.write(ORDER_CHECKOUT);
    expect(location.pathname + location.search).toBe("/editor?problems");
    expect(await shareLink.read()).toBe(ORDER_CHECKOUT);
    expect(shareLink.holdsDocument()).toBe(true);

    shareLink.clear();
    expect(location.hash).toBe("");
    expect(location.search).toBe("?problems");
    expect(history.length).toBe(entries);
  });

  it("leaves a link longer than the longest hash out of the address", async () => {
    const shareLink = linkOf({ longestHash: 60 });
    const short = "title A";
    const long = Array.from({ length: 40 }, (_, index) => `event Event ${index}`).join("\n");

    expect(await shareLink.write(short)).toBe(true);
    expect(await shareLink.read()).toBe(short);
    expect(await shareLink.write(long)).toBe(false);
    expect(location.hash).toBe("");
    expect(location.search).toBe("?problems");

    shareLink.follow(() => long, { fromLink: false });
    await Promise.resolve();
    expect(location.hash).toBe("");
    shareLink.stop();
    expect(await linkOf().write(long)).toBe(true);
  });

  it("builds the whole address that opens a text", async () => {
    const url = await linkOf().url(ORDER_CHECKOUT);

    expect(url.startsWith(`${location.origin}/editor#mz=`)).toBe(true);
    expect(await codec.read(url.slice(url.indexOf("#")))).toBe(ORDER_CHECKOUT);
  });

  it("names the view after the document, and reads both back", async () => {
    const shareLink = linkOf();

    await shareLink.write(ORDER_CHECKOUT, "Containers bookshop");

    expect(location.hash).toBe(`${await codec.hashOf(ORDER_CHECKOUT)}&v=Containers%20bookshop`);
    expect(await shareLink.read()).toBe(ORDER_CHECKOUT);
    expect(shareLink.readView()).toBe("Containers bookshop");
    expect(await shareLink.url(ORDER_CHECKOUT, "Containers bookshop")).toBe(
      `${location.origin}/editor${location.hash}`,
    );
    await shareLink.write(ORDER_CHECKOUT);
    expect(shareLink.readView()).toBeUndefined();
  });

  it("follows the view the canvas shows with the document", async () => {
    const shareLink = linkOf();

    shareLink.follow(
      () => ORDER_CHECKOUT,
      { fromLink: false },
      () => "landscape",
    );

    await vi.waitFor(() => expect(shareLink.readView()).toBe("landscape"));
  });

  it("builds the address with the page's query where Share keeps it", async () => {
    const url = await linkOf({ shareWithQuery: true }).url(ORDER_CHECKOUT);

    expect(url.startsWith(`${location.origin}/editor?problems#mz=`)).toBe(true);
  });

  it("follows every change, and an empty document drops the hash", async () => {
    const shareLink = linkOf();

    shareLink.follow(() => ORDER_CHECKOUT, { fromLink: false });
    await vi.waitFor(() => expect(location.hash.startsWith("#mz=")).toBe(true));
    shareLink.follow(() => undefined, { fromLink: false });
    expect(location.hash).toBe("");
  });

  it("keeps a link until the first change that did not open it", async () => {
    const shareLink = linkOf({ following: "until-change" });
    await shareLink.write(ORDER_CHECKOUT);

    shareLink.follow(() => "title Other", { fromLink: true });
    expect(await shareLink.read()).toBe(ORDER_CHECKOUT);
    shareLink.follow(() => "title Other", { fromLink: false });
    expect(location.hash).toBe("");
  });

  it("waits the delay after the last change, and writes at once when the page goes", () => {
    vi.useFakeTimers();
    const shareLink = linkOf({ following: "until-change", delayMs: 600 });
    history.replaceState(null, "", "/editor#mz=abc");

    shareLink.follow(() => undefined, { fromLink: false });
    vi.advanceTimersByTime(599);
    expect(location.hash).toBe("#mz=abc");
    window.dispatchEvent(new Event("pagehide"));
    expect(location.hash).toBe("");
  });

  it("writes a burst's last change after the least interval, and a quiet one at once", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const shareLink = linkOf({ leastIntervalMs: 250 });
    const writes = vi.spyOn(history, "replaceState");

    shareLink.follow(() => undefined, { fromLink: false });
    shareLink.follow(() => "title B", { fromLink: false });
    shareLink.follow(() => "title C", { fromLink: false });
    expect(writes).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(250);
    await vi.waitFor(() => expect(writes).toHaveBeenCalledTimes(2));
    expect(await shareLink.read()).toBe("title C");
  });

  it("drops a write a later one overtook, and tries a refused one again", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const shareLink = linkOf();
    const overtaken = shareLink.write("title B");
    shareLink.clear();
    await overtaken;
    expect(location.hash).toBe("");

    const refuse = vi.spyOn(history, "replaceState").mockImplementationOnce(() => {
      throw new DOMException("Too many calls", "SecurityError");
    });
    await shareLink.write("title C");
    expect(location.hash).toBe("");
    vi.advanceTimersByTime(1000);
    expect(refuse).toHaveBeenCalledTimes(2);
    expect(await shareLink.read()).toBe("title C");
  });

  it("writes nothing after it stopped", () => {
    vi.useFakeTimers();
    const shareLink = linkOf({ following: "until-change", delayMs: 600 });
    history.replaceState(null, "", "/editor#mz=abc");

    shareLink.follow(() => undefined, { fromLink: false });
    shareLink.stop();
    vi.advanceTimersByTime(1000);
    window.dispatchEvent(new Event("pagehide"));
    expect(location.hash).toBe("#mz=abc");
  });
});

describe("copyTextWhenReady", () => {
  it("refuses without a clipboard, so no copy is claimed", async () => {
    await expect(
      new ClipboardCopy({} as Navigator).copyTextWhenReady(Promise.resolve("x")),
    ).rejects.toThrow("The clipboard is not available here.");
  });

  it("writes the text once it is ready, through writeText where a ClipboardItem is missing", async () => {
    const writeText = vi.fn(async (_text: string) => undefined);
    const navigator = { clipboard: { writeText } } as unknown as Navigator;

    await new ClipboardCopy(navigator).copyTextWhenReady(
      Promise.resolve("https://example.test/#mz=abc"),
    );

    expect(writeText).toHaveBeenCalledWith("https://example.test/#mz=abc");
  });
});
