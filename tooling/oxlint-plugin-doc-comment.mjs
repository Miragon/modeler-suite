/**
 * The layout of a doc comment (`/** … *\/`), as eslint-plugin-jsdoc's check-alignment,
 * multiline-blocks and no-multi-asterisks held it before Oxlint, which has none of the three: in a
 * block over several lines no text stands on the opening or the closing line, every `*` sits under
 * the first one, and no line starts or ends with a second `*`.
 */

const MESSAGES = {
  openingText: "Doc comment: start the text on the line after `/**`.",
  closingText: "Doc comment: end the text on the line before `*/`.",
  alignment: "Doc comment: align this `*` under the `*` of `/**`.",
  multiAsterisks: "Doc comment: one `*` per line.",
};

function isDocComment(comment) {
  return comment.type === "Block" && comment.value.startsWith("*") && comment.value !== "*";
}

/** The problems of one doc comment, each with the line it is on, counted from the comment's first. */
function problemsOf(comment) {
  const lines = comment.value.split("\n");
  if (lines.length === 1) {
    return comment.value.length > 1 && comment.value.endsWith("*")
      ? [{ line: 0, messageId: "multiAsterisks" }]
      : [];
  }
  const indent = comment.loc.start.column + 1;
  const problems = [];
  if (lines[0].slice(1).trim() !== "") problems.push({ line: 0, messageId: "openingText" });
  if (lines[0].startsWith("**")) problems.push({ line: 0, messageId: "multiAsterisks" });
  lines.slice(1).forEach((text, index) => {
    const line = index + 1;
    const isClosing = line === lines.length - 1;
    const starred = /^(\s*)\*/.exec(text);
    if (isClosing && text.trim() !== "") {
      problems.push({ line, messageId: text.trim() === "*" ? "multiAsterisks" : "closingText" });
    }
    if (isClosing && text.trim() === "" && text.length !== indent) {
      problems.push({ line, messageId: "alignment" });
    }
    if (!isClosing && starred) {
      if (starred[1].length !== indent) problems.push({ line, messageId: "alignment" });
      if (/^\s*\*\s*\*/.test(text) && text.trim() !== "*") {
        problems.push({ line, messageId: "multiAsterisks" });
      }
    }
  });
  return problems;
}

const layout = {
  meta: {
    type: "layout",
    docs: { description: "Doc comments over several lines keep text off the delimiter lines." },
    schema: [],
    messages: MESSAGES,
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments().filter(isDocComment)) {
          for (const { line, messageId } of problemsOf(comment)) {
            const lineNumber = comment.loc.start.line + line;
            context.report({
              loc: { start: { line: lineNumber, column: 0 }, end: { line: lineNumber, column: 0 } },
              messageId,
            });
          }
        }
      },
    };
  },
};

export default {
  meta: { name: "doc-comment" },
  rules: { layout },
};
