import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PngExportOptions } from "../export/index.js";
import { DiagramParts } from "./diagram.js";
import { DocumentTitles, DownloadNames } from "./titles.js";
import { DefaultWebTexts } from "./texts.js";
import type { ToastRequest } from "../core/index.js";
import type { WebCanvas, WebModelerTexts } from "./types.js";

const svgToPng = vi.hoisted(() =>
  vi.fn<(svg: string, options: PngExportOptions) => Promise<Blob>>(),
);
vi.mock("../export/index.js", () => ({ svgToPng }));

const { DocumentDownloads } = await import("./downloads.js");

const PAPER = "#F9F7F7";

function downloadsOf(canvas: Partial<WebCanvas> = {}, texts: Partial<WebModelerTexts> = {}) {
  const selected = [{ id: "a" }];
  const selection = { get: vi.fn(() => selected), select: vi.fn() };
  const diagram = { get: <T>(name: string) => (name === "selection" ? selection : {}) as T };
  const dismissed: string[] = [];
  const toast = vi.fn((request: ToastRequest) => ({
    dismiss: () => dismissed.push(request.text),
  }));
  const saved: Array<{ name: string; type: string }> = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    saved.push({ name: this.download, type: "" });
  });
  vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
    saved.push({ name: "", type: (blob as Blob).type });
    return "blob:x";
  });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
  const downloads = new DocumentDownloads({
    document,
    canvas: {
      title: () => "Order Checkout",
      exportSvg: async () => "<svg/>",
      exportText: () => "title Order Checkout",
      ...canvas,
    } as WebCanvas,
    diagram: new DiagramParts(diagram),
    names: new DownloadNames(new DocumentTitles(["New board"]), "event-storming-board"),
    texts: new DefaultWebTexts("Event Storming board", "board").with(texts),
    toast,
    pictureBackground: PAPER,
    notationId: "event-storming",
  });
  return { downloads, toast, dismissed, selection, selected, saved };
}

beforeEach(() => {
  vi.restoreAllMocks();
  svgToPng.mockReset();
  svgToPng.mockResolvedValue(new Blob(["png!"], { type: "image/png" }));
});

describe("DocumentDownloads", () => {
  it("draws the PNG at 2× on the ground it was given, without the selection", async () => {
    const { downloads, toast, selection, selected, saved } = downloadsOf();

    await downloads.picture("png");

    expect(svgToPng.mock.calls[0]?.[0]).toBe("<svg/>");
    expect(svgToPng.mock.calls[0]?.[1]).toMatchObject({ background: PAPER });
    expect(svgToPng.mock.calls[0]?.[1].scale).toBeUndefined();
    expect(selection.select.mock.calls).toEqual([[null], [selected]]);
    expect(saved.map((file) => file.name).filter(Boolean)).toEqual(["order-checkout.png"]);
    expect(toast).toHaveBeenCalledWith({ status: "success", text: "Exported order-checkout.png." });
  });

  it("draws the transparent variant at 4× without a ground", async () => {
    const { downloads, saved } = downloadsOf();

    await downloads.picture("png-transparent");

    expect(svgToPng.mock.calls[0]?.[1]).toMatchObject({ background: "transparent", scale: 4 });
    expect(saved.map((file) => file.name).filter(Boolean)).toEqual([
      "order-checkout-transparent@4x.png",
    ]);
  });

  it("saves the SVG as it is", async () => {
    const { downloads, saved, toast } = downloadsOf();

    await downloads.picture("svg");

    expect(svgToPng).not.toHaveBeenCalled();
    expect(saved).toContainEqual({ name: "", type: "image/svg+xml" });
    expect(toast).toHaveBeenCalledWith({ status: "success", text: "Exported order-checkout.svg." });
  });

  it("warns when the labels fell back to a system font", async () => {
    svgToPng.mockImplementationOnce(async (_svg, options) => {
      options.onFontFallback?.(new Error("Geist could not be read"));
      return new Blob(["png!"], { type: "image/png" });
    });
    const { downloads, toast } = downloadsOf();

    await downloads.picture("png");

    expect(toast).toHaveBeenCalledWith({
      status: "warning",
      text: "Exported order-checkout.png in a system font. Geist couldn't be embedded.",
    });
  });

  it("refuses in the app's own words, never the shell's message", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    svgToPng.mockRejectedValueOnce(new Error("@miragon/modeler-shell/export: could not draw"));
    const { downloads, toast } = downloadsOf();

    await downloads.picture("png");

    expect(toast).toHaveBeenCalledWith({
      status: "danger",
      text: "Couldn't export the board as PNG. Try again, or export it as SVG.",
    });
  });

  it("saves a text format under its suffix and type, and refuses one that throws", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { downloads, toast, saved } = downloadsOf();

    downloads.text({ suffix: ".json", mimeType: "application/json", text: () => "{}" });
    downloads.text({
      suffix: ".storm",
      mimeType: "text/plain;charset=utf-8",
      text: () => {
        throw new Error("no text");
      },
    });

    expect(saved).toContainEqual({ name: "", type: "application/json" });
    expect(toast.mock.calls).toEqual([
      [{ status: "success", text: "Exported order-checkout.json." }],
      [{ status: "danger", text: "Couldn't export order-checkout.storm. Try again." }],
    ]);
  });

  it("takes the names the canvas gives its downloads", async () => {
    const { downloads, saved, toast } = downloadsOf({
      downloadName: (ending) => (ending === ".dsl" ? "workspace.dsl" : `shop-containers${ending}`),
    });

    await downloads.picture("svg");
    downloads.text({ suffix: ".dsl", mimeType: "text/plain", text: () => "workspace {}" });

    expect(saved.map((file) => file.name).filter(Boolean)).toEqual([
      "shop-containers.svg",
      "workspace.dsl",
    ]);
    expect(toast).toHaveBeenLastCalledWith({ status: "success", text: "Exported workspace.dsl." });
  });
});

describe("DocumentDownloads: the progress toast", () => {
  const exportingPicture = (kind: string) => (kind === "svg" ? undefined : "Exporting PNG…");

  it("shows it while a slow export runs and takes it away when the export ends", async () => {
    vi.useFakeTimers();
    try {
      let finish: (png: Blob) => void = () => undefined;
      svgToPng.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
      const { downloads, toast, dismissed } = downloadsOf({}, { exportingPicture });

      const running = downloads.picture("png");
      await vi.advanceTimersByTimeAsync(299);
      expect(toast).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(toast).toHaveBeenCalledWith({
        status: "info",
        text: "Exporting PNG…",
        durationMs: 60_000,
      });

      finish(new Blob(["png!"], { type: "image/png" }));
      await running;
      expect(dismissed).toEqual(["Exporting PNG…"]);
      expect(toast).toHaveBeenLastCalledWith({
        status: "success",
        text: "Exported order-checkout.png.",
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows none for a quick export, a kind without a text, or by default", async () => {
    vi.useFakeTimers();
    try {
      const quick = downloadsOf({}, { exportingPicture });
      await quick.downloads.picture("png");
      await quick.downloads.picture("svg");
      await vi.advanceTimersByTimeAsync(1000);
      expect(quick.toast.mock.calls.map(([request]) => request.status)).toEqual([
        "success",
        "success",
      ]);

      let finish: (png: Blob) => void = () => undefined;
      svgToPng.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
      const plain = downloadsOf();
      const running = plain.downloads.picture("png");
      await vi.advanceTimersByTimeAsync(1000);
      expect(plain.toast).not.toHaveBeenCalled();
      finish(new Blob(["png!"], { type: "image/png" }));
      await running;
    } finally {
      vi.useRealTimers();
    }
  });
});
