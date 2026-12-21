import { describe, expect, it } from "vitest";
import {
  NATIVE_EXTENSION,
  OPENABLE_FILE_TYPES,
  WORKSPACE_FILE_NAME,
  FileNames,
} from "../src/files.js";

describe("slugify", () => {
  it("writes ASCII words with dashes: marks go, ß becomes ss, camel case splits", () => {
    expect(FileNames.slugify("Größe & Übergabe")).toBe("grosse-ubergabe");
    expect(FileNames.slugify("SystemLandscape")).toBe("system-landscape");
    expect(FileNames.slugify("Containers-bookshop")).toBe("containers-bookshop");
    expect(FileNames.slugify("  !!! ")).toBe("");
    expect(FileNames.slugify("a".repeat(80))).toBe("a".repeat(60));
  });
});

describe("pictureFileName", () => {
  it("names the workspace and the view the picture shows", () => {
    expect(new FileNames("Bookshop").pictureFileName("Containers-bookshop", "png")).toBe(
      "bookshop-containers-bookshop.png",
    );
    expect(new FileNames("Bookshop").pictureFileName("SystemLandscape", "svg")).toBe(
      "bookshop-system-landscape.svg",
    );
  });

  it("falls back to “workspace” for a workspace without a name", () => {
    expect(new FileNames("").pictureFileName("SystemLandscape", "png")).toBe(
      "workspace-system-landscape.png",
    );
    expect(new FileNames(" ").pictureFileName("", "svg")).toBe("workspace.svg");
  });
});

describe("nativeFileName", () => {
  it("names the native .c4 file after the workspace", () => {
    expect(NATIVE_EXTENSION).toBe(".c4");
    expect(new FileNames("Bookshop").nativeFileName()).toBe("bookshop.c4");
    expect(new FileNames("Größe & Übergabe").nativeFileName()).toBe("grosse-ubergabe.c4");
  });

  it("falls back to “workspace” for a workspace without a name", () => {
    expect(new FileNames("").nativeFileName()).toBe("workspace.c4");
    expect(new FileNames(" !!! ").nativeFileName()).toBe("workspace.c4");
  });
});

describe("WORKSPACE_FILE_NAME", () => {
  it("is the file Structurizr's own tools open", () => {
    expect(WORKSPACE_FILE_NAME).toBe("workspace.dsl");
  });
});

describe("OPENABLE_FILE_TYPES", () => {
  it("takes the native .c4 file, Structurizr DSL and plain text", () => {
    expect(OPENABLE_FILE_TYPES).toEqual([".c4", ".dsl", ".txt", "text/plain"]);
  });
});

describe("downloadFileName", () => {
  it("names each download of the web app by its ending", () => {
    expect(new FileNames("MyShop").downloadFileName("Containers-shop", ".c4")).toBe("my-shop.c4");
    expect(new FileNames("MyShop").downloadFileName("Containers-shop", ".dsl")).toBe(
      "workspace.dsl",
    );
    expect(new FileNames("MyShop").downloadFileName("Containers-shop", ".png")).toBe(
      "my-shop-containers-shop.png",
    );
    expect(new FileNames("").downloadFileName("SystemLandscape", ".svg")).toBe(
      "workspace-system-landscape.svg",
    );
  });
});
