import type { MapConfig } from "@miragon/wardley-schema-model";
import { CommentStripper } from "./lexer.js";
import type { PassthroughEntry, ReportAt, UnusedConfigLine } from "./pending-statements.js";

/** The lines the parser keeps as written, as the serializer will write them back. */
export class KeptLines {
  readonly #report: ReportAt;

  constructor(report: ReportAt) {
    this.#report = report;
  }

  /**
   * The serializer writes rawPassthrough after everything else, in order. A kept line that lands
   * behind a kept `/*` without its `*\/` is inside that comment on the next parse, and a `*\/` in it
   * would end the comment early, so it is removed there. Elsewhere a `*\/` without a `/*` is plain
   * text and stays.
   */
  withoutClosersOfKeptComments(entries: readonly PassthroughEntry[]): string[] {
    const report = this.#report;
    const nextParse = new CommentStripper();
    return entries.map((entry) => {
      let text = entry.text;
      if (!entry.isComment && nextParse.insideBlockComment && text.includes("*/")) {
        text = text.replaceAll("*/", " ");
        report(
          "comment-close-ignored",
          'Ignored "*/": this line is kept after an unclosed "/*" and would end that comment',
          entry.lineNo,
          entry.source,
        );
      }
      nextParse.strip(text);
      return text;
    });
  }

  /**
   * The serializer writes the config instead of an unusable `evolution`/`y-axis` line once another
   * line sets it; the parser drops such a line the same way. Returns their passthrough indexes.
   */
  replacedConfigLines(unusedLines: readonly UnusedConfigLine[], config: MapConfig): Set<number> {
    const report = this.#report;
    const configIsSet = {
      evolution: config.evolutionLabels !== undefined,
      "y-axis": config.yAxisLabel !== undefined,
    };
    const replacedIndexes = new Set<number>();
    for (const unused of unusedLines) {
      const replaced = configIsSet[unused.keyword];
      if (replaced) replacedIndexes.add(unused.index);
      const outcome = replaced ? `removed; another "${unused.keyword}" line sets it` : "not used";
      report(unused.code, `${unused.reason}: ${outcome}`, unused.line, unused.text);
    }
    return replacedIndexes;
  }
}
