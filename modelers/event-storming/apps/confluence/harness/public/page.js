// The fake page around the macro frame: the board's id in the URL, the board's current version,
// and a write "as someone else" to see a change from outside merge into the board.
const params = new URLSearchParams(location.search);
const boardId = params.get("board") ?? "demo-board";
const theme = params.get("theme") ?? "light";
const boardPath = `/wiki/api/v2/custom-content/${encodeURIComponent(boardId)}`;
const editorUrl = (extra = {}) =>
  `editor/index.html?${new URLSearchParams({ board: boardId, theme, ...extra })}`;

document.getElementById("board-id").textContent = boardId;
const preview = document.getElementById("preview");
preview.addEventListener("error", () => (preview.hidden = true));
preview.addEventListener("load", () => (preview.hidden = false));
document.getElementById("macro").src = editorUrl();

async function readBoard() {
  return (await fetch(`${boardPath}?body-format=raw`)).json();
}

async function showVersion() {
  const board = await readBoard();
  document.getElementById("version").textContent = `version ${board.version.number}`;
  preview.src = `preview.png?${new URLSearchParams({ board: boardId, at: String(Date.now()) })}`;
  return board;
}

document.getElementById("outside-text").addEventListener("focus", async (event) => {
  if (!event.target.value) event.target.value = (await readBoard()).body.raw.value;
});

document.getElementById("outside-write").addEventListener("click", async () => {
  const board = await readBoard();
  await fetch(boardPath, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id: board.id,
      type: board.type,
      status: "current",
      title: board.title,
      body: { representation: "raw", value: document.getElementById("outside-text").value },
      version: { number: board.version.number + 1, message: "Written from outside the board" },
    }),
  });
  document.getElementById("outside-text").value = "";
  await showVersion();
});

/** Forge's `Modal` with `size: "max"`: the same editor in a second frame over the page. */
function openModal() {
  const overlay = document.createElement("div");
  overlay.id = "modal";
  const frame = document.createElement("iframe");
  frame.title = "Event Storming board, full screen";
  frame.src = editorUrl({ modal: "1" });
  overlay.append(frame);
  document.body.append(overlay);
}

window.addEventListener("message", (event) => {
  if (event.data?.type === "harness-open-modal") return openModal();
  if (event.data?.type === "harness-close-modal") return document.getElementById("modal")?.remove();
  if (event.data?.type !== "harness-flag") return;
  const item = document.createElement("li");
  item.textContent = `${event.data.severity}: ${event.data.message}`;
  if (event.data.actionText) {
    const button = Object.assign(document.createElement("button"), {
      type: "button",
      textContent: event.data.actionText,
    });
    button.addEventListener("click", () => {
      event.source?.postMessage({ type: "harness-flag-action", flagId: event.data.flagId }, "*");
      button.remove();
    });
    item.append(" ", button);
  }
  document.getElementById("flags").prepend(item);
});

await showVersion();
setInterval(showVersion, 3000);
