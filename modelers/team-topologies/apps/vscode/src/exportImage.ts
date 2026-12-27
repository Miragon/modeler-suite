import * as vscode from "vscode";
import { IMAGE_EXPORT_KINDS, exportToFile } from "@miragon/modeler-shell/vscode/extension";
import type { WebviewToHost } from "./protocol.js";

export class ImageExport {
  constructor(private readonly sourceUri: vscode.Uri) {}

  /** Through the shell's save dialog (guide §13.5); `shop.tt.png` and `shop.ttm.json` suggest `shop.svg`. */
  save(message: Extract<WebviewToHost, { type: "export" }>): Promise<vscode.Uri | undefined> {
    return exportToFile(vscode, {
      kind: IMAGE_EXPORT_KINDS[message.format],
      data: message.data,
      sourceUri: this.sourceUri,
      sourceExtension: /(\.(tt|ttm))?\.[^./]+$/i,
      defaultName: "team-topology",
      fontFallback: message.fontFallback === true,
      platform: process.platform,
    });
  }
}
