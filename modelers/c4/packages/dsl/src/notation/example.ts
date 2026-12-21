import { WorkspaceSkeleton } from "../edit/index.js";
import { parseCst } from "../syntax/index.js";
import type { CstNode, Statement } from "../types.js";

/**
 * The Bookshop: what New C4 Diagram from Example writes, "Insert example" fills a blank workspace
 * with and the web app's "Show example" opens. The same text as `example/bookshop.c4`, the file
 * both apps ship, with a view of every editable type and its layout, the C4 colours, and a dynamic
 * view and a deployment environment the file keeps for Structurizr.
 */
export const BOOKSHOP_EXAMPLE = `workspace "Bookshop" "An online bookshop and the systems it works with." {

    model {
        customer = person "Customer" "Browses the catalogue and buys books."
        bookshop = softwareSystem "Bookshop" "Sells books online." {
            webApp = container "Web App" "Shows the catalogue and takes orders in the browser." "TypeScript, React"
            api = container "API" "Serves the catalogue and handles orders." "Kotlin, Spring Boot" {
                catalogue = component "Catalogue" "Finds books and their prices." "Spring MVC controller"
                orders = component "Orders" "Places orders and takes payment." "Spring MVC controller"
                notifications = component "Notifications" "Sends order confirmations." "Spring bean"
            }
            database = container "Database" "Stores books, customers and orders." "PostgreSQL" "Database"
        }
        payments = softwareSystem "Payment Provider" "Takes card payments." "Existing System"
        mail = softwareSystem "E-mail System" "Delivers e-mails." "Existing System"

        customer -> webApp "Browses and buys books with" "HTTPS"
        webApp -> api "Makes API calls to" "JSON/HTTPS"
        api -> database "Reads from and writes to" "SQL"
        webApp -> catalogue "Searches books with" "JSON/HTTPS"
        webApp -> orders "Places orders with" "JSON/HTTPS"
        catalogue -> database "Reads books from" "SQL"
        orders -> database "Stores orders in" "SQL"
        orders -> notifications "Asks to confirm orders"
        orders -> payments "Charges cards with" "HTTPS"
        notifications -> mail "Sends e-mails with" "SMTP"
        mail -> customer "Delivers order confirmations to"

        deploymentEnvironment "Live" {
            deploymentNode "Cloud" "Runs the bookshop." "Amazon Web Services" {
                deploymentNode "Web server" "Serves the web app." "Nginx" {
                    containerInstance webApp
                }
                deploymentNode "Application server" "Runs the API." "Docker" {
                    containerInstance api
                }
                deploymentNode "Database server" "Hosts the database." "Amazon RDS" {
                    containerInstance database
                }
            }
        }
    }

    views {
        systemLandscape "SystemLandscape" "The bookshop and the systems it works with." {
            include *
            autoLayout tb 300 160
            properties {
                "c4modeler.element.bookshop" "480,456"
                "c4modeler.element.customer" "492,0"
                "c4modeler.element.mail" "960,456"
                "c4modeler.element.payments" "0,456"
            }
        }
        systemContext bookshop "SystemContext-bookshop" "Who uses the bookshop and what it depends on." {
            include *
            autoLayout tb 300 160
            properties {
                "c4modeler.element.bookshop" "480,456"
                "c4modeler.element.customer" "492,0"
                "c4modeler.element.mail" "960,456"
                "c4modeler.element.payments" "0,456"
            }
        }
        container bookshop "Containers-bookshop" "The parts the bookshop is built from." {
            include *
            autoLayout tb 300 160
            properties {
                "c4modeler.element.api" "560,640"
                "c4modeler.element.customer" "572,0"
                "c4modeler.element.database" "560,920"
                "c4modeler.element.mail" "1120,640"
                "c4modeler.element.payments" "0,640"
                "c4modeler.element.webApp" "560,360"
            }
        }
        component api "Components-api" "Inside the API." {
            include *
            autoLayout tb 300 160
            properties {
                "c4modeler.element.catalogue" "80,320"
                "c4modeler.element.database" "320,704"
                "c4modeler.element.mail" "1000,1032"
                "c4modeler.element.notifications" "1000,320"
                "c4modeler.element.orders" "560,320"
                "c4modeler.element.payments" "560,1032"
                "c4modeler.element.webApp" "320,0"
            }
        }
        dynamic api "PlaceOrder" "A customer places an order." {
            webApp -> orders "Sends the order to"
            orders -> payments "Charges the card with"
            orders -> database "Stores the order in"
            orders -> notifications "Asks to confirm the order"
            notifications -> mail "Sends the confirmation with"
            autoLayout lr
        }
        deployment bookshop "Live" "LiveDeployment" "Where the bookshop runs." {
            include *
            autoLayout lr
        }

        styles {
            element "Person" {
                shape person
                background "#08427B"
                color "#FFFFFF"
                stroke "#052E57"
            }
            element "Software System" {
                background "#1168BD"
                color "#FFFFFF"
                stroke "#0B4F91"
            }
            element "Container" {
                background "#2D72B8"
                color "#FFFFFF"
                stroke "#1F5A96"
            }
            element "Component" {
                background "#85BBF0"
                color "#1D1D1D"
                stroke "#4F86C0"
            }
            element "Existing System" {
                background "#6B6B6B"
                color "#FFFFFF"
                stroke "#4D4D4D"
            }
            element "Database" {
                shape cylinder
            }
        }
    }
}
`;

const SKELETON_SECTIONS: ReadonlySet<string> = new Set(["model", "views", "name", "description"]);
const NAMING: ReadonlySet<string> = new Set(["name", "description"]);
type Section = "model" | "views";

/** "Insert example" on one text: the Bookshop example merged into what the text holds. */
export class ExampleInsertion {
  readonly #current: string;

  constructor(current: string) {
    this.#current = current;
  }

  static #isTrivia(node: CstNode): boolean {
    return node.kind === "blank" || node.kind === "lineComment" || node.kind === "blockComment";
  }

  static #isComment(node: CstNode): boolean {
    return node.kind === "lineComment" || node.kind === "blockComment";
  }

  static #keyword(statement: Statement): string {
    return statement.tokens[0]?.value.toLowerCase() ?? "";
  }

  /**
   * A statement as its words and blocks, whatever its indentation and line breaks; a comment in it
   * makes it another statement, so no comment is lost when the example replaces it.
   */
  static #outline(node: CstNode): string {
    if (node.kind === "blank") return "";
    if (node.kind !== "statement") return `#${node.kind}`;
    const words = JSON.stringify(node.tokens.map((token) => token.value));
    const comment = node.trailingComment === undefined ? "" : "#";
    if (node.block === undefined) return `${words}${comment}`;
    const children = node.block.children
      .map(ExampleInsertion.#outline)
      .filter((child) => child !== "");
    return `${words}${comment}{${children.join(";")}}${node.block.close.trailing}`;
  }

  static #statementNamed(nodes: readonly CstNode[], name: string): Statement | undefined {
    return nodes.find(
      (node): node is Statement =>
        node.kind === "statement" && ExampleInsertion.#keyword(node) === name,
    );
  }

  /** The outline of the `styles` block of the C4 colours New writes, which the example carries too. */
  static #newWorkspaceStyles(): string {
    const workspace = ExampleInsertion.#statementNamed(
      parseCst(WorkspaceSkeleton.blank().text()).nodes,
      "workspace",
    );
    const views = ExampleInsertion.#statementNamed(workspace?.block?.children ?? [], "views");
    const styles = ExampleInsertion.#statementNamed(views?.block?.children ?? [], "styles");
    if (styles === undefined) throw new Error("The new workspace has no styles block.");
    return ExampleInsertion.#outline(styles);
  }

  /** `model { }`, `views { styles }`, `name …`, `description …` and nothing else: what New writes. */
  static #isEmptySection(node: CstNode, skeletonStyles: string): boolean {
    if (node.kind !== "statement") return ExampleInsertion.#isTrivia(node);
    const section = ExampleInsertion.#keyword(node);
    if (!SKELETON_SECTIONS.has(section)) return false;
    return (
      node.block === undefined ||
      node.block.children.every(
        (child) =>
          ExampleInsertion.#isTrivia(child) ||
          (section === "views" &&
            child.kind === "statement" &&
            ExampleInsertion.#keyword(child) === "styles" &&
            ExampleInsertion.#outline(child) === skeletonStyles),
      )
    );
  }

  static #lineStart(text: string, offset: number): number {
    return text.lastIndexOf("\n", offset - 1) + 1;
  }

  /** The end of the line `offset` is on, its line break excluded. */
  static #lineEnd(text: string, offset: number): number {
    const lineFeed = text.indexOf("\n", offset);
    if (lineFeed === -1) return text.length;
    return text[lineFeed - 1] === "\r" ? lineFeed - 1 : lineFeed;
  }

  /** A node of the current text from the start of its first line: its indentation included. */
  #nodeText(node: CstNode): string {
    const text = this.#current;
    return text.slice(ExampleInsertion.#lineStart(text, node.range.start), node.range.end);
  }

  /** `from` steps of indentation as `to` steps: the example in the indentation of the file. */
  static #reindent(line: string, from: string, to: string): string {
    if (from === to || from === "") return line;
    let depth = 0;
    while (line.startsWith(from, depth * from.length)) depth += 1;
    return to.repeat(depth) + line.slice(depth * from.length);
  }

  static #exampleOf(text: string): ExampleParts {
    const cst = parseCst(text);
    const workspace = cst.nodes.find((node): node is Statement => node.kind === "statement");
    if (workspace?.block === undefined) throw new Error("The example has no workspace block.");
    const { tokens, block } = workspace;
    const bodyStart = ExampleInsertion.#lineEnd(text, block.open.end) + 1;
    const body = text.slice(bodyStart, ExampleInsertion.#lineStart(text, block.close.range.start));
    const sectionStarts: Partial<Record<Section, number>> = {};
    for (const node of block.children) {
      if (node.kind !== "statement" || node.block === undefined) continue;
      const section = ExampleInsertion.#keyword(node);
      if (section !== "model" && section !== "views") continue;
      const after = text.slice(bodyStart, ExampleInsertion.#lineEnd(text, node.block.open.end));
      sectionStarts[section] = after.split("\n").length;
    }
    return {
      naming: text.slice(tokens[0]?.range.end ?? 0, tokens.at(-1)?.range.end ?? 0),
      lines: body.split("\n").slice(0, -1),
      sectionStarts,
      indentUnit: cst.indentUnit,
    };
  }

  /**
   * "Insert example" of the empty-file hint (guide §13.5), one edit of the document. A blank file
   * becomes the example; a file of comments gets it below them. A workspace that holds only the
   * skeleton New writes gets the example's model and views, whose styles hold the skeleton's C4
   * colours, and what the file already holds stays (guide §13.5: comments and the title): the
   * comments around and inside the skeleton, and the workspace's name and description, which
   * replace the example's. A workspace with anything else in it (an element, a view, styles of its
   * own, a directive) is left alone (`undefined`), since the example cannot be merged into it.
   */
  inserted(): string | undefined {
    const current = this.#current;
    if (current.trim() === "") return BOOKSHOP_EXAMPLE;
    const cst = parseCst(current);
    if (cst.syntaxDiagnostics.some((diagnostic) => diagnostic.rejects)) return undefined;
    const { lineBreak } = cst;
    const statements = cst.nodes.filter((node) => !ExampleInsertion.#isTrivia(node));
    if (statements.length === 0) {
      return `${current.replace(/\s*$/, "")}${lineBreak}${BOOKSHOP_EXAMPLE.replace(/\n/g, lineBreak)}`;
    }
    const [workspace] = statements;
    const skeletonStyles = ExampleInsertion.#newWorkspaceStyles();
    if (
      statements.length !== 1 ||
      workspace?.kind !== "statement" ||
      ExampleInsertion.#keyword(workspace) !== "workspace" ||
      workspace.tokens.some((token) => token.value === "extends") ||
      workspace.block === undefined ||
      !workspace.block.children.every((node) =>
        ExampleInsertion.#isEmptySection(node, skeletonStyles),
      )
    ) {
      return undefined;
    }
    const { block } = workspace;
    const example = ExampleInsertion.#exampleOf(BOOKSHOP_EXAMPLE);

    const named =
      workspace.tokens.length > 1 ||
      block.children.some(
        (node) => node.kind === "statement" && NAMING.has(ExampleInsertion.#keyword(node)),
      );
    const headEnd = ExampleInsertion.#lineEnd(current, block.open.end);
    const keywordEnd = workspace.tokens[0]?.range.end ?? headEnd;
    const head = named
      ? current.slice(workspace.range.start, headEnd)
      : `${current.slice(workspace.range.start, keywordEnd)}${example.naming}${current.slice(keywordEnd, headEnd)}`;

    const kept: Record<"workspace" | Section, string[]> = { workspace: [], model: [], views: [] };
    for (const node of block.children) {
      if (ExampleInsertion.#isComment(node)) kept.workspace.push(this.#nodeText(node));
      if (node.kind !== "statement") continue;
      const section = ExampleInsertion.#keyword(node);
      if (NAMING.has(section)) {
        kept.workspace.push(this.#nodeText(node));
      } else {
        const comments = (node.block?.children ?? []).filter(ExampleInsertion.#isComment);
        kept[section as Section].push(...comments.map((comment) => this.#nodeText(comment)));
      }
    }

    const lines = example.lines.map((line) =>
      line === ""
        ? line
        : workspace.indent + ExampleInsertion.#reindent(line, example.indentUnit, cst.indentUnit),
    );
    for (const section of ["views", "model"] as const) {
      const at = example.sectionStarts[section];
      if (at === undefined) kept.workspace.push(...kept[section]);
      else lines.splice(at, 0, ...kept[section]);
    }
    const close = current.slice(
      ExampleInsertion.#lineStart(current, block.close.range.start),
      workspace.range.end,
    );
    return (
      [current.slice(0, workspace.range.start) + head, ...kept.workspace, ...lines, close].join(
        lineBreak,
      ) + current.slice(workspace.range.end)
    );
  }
}

interface ExampleParts {
  /** The name and description of the example's header, ` "Bookshop" "…"`. */
  readonly naming: string;
  /** The lines of its workspace block, between the header and the closing brace. */
  readonly lines: readonly string[];
  /** The index in `lines` after the line that opens its model block and its views block. */
  readonly sectionStarts: Readonly<Partial<Record<Section, number>>>;
  readonly indentUnit: string;
}
