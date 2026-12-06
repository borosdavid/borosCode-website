import { BOARD_SIZE } from "./game.js";
import { createSession } from "./session.js";

const page = document.querySelector(".game");
const board = page.querySelector(".board");
const pieces = board.querySelector(".pieces");
const statusLine = page.querySelector(".status");

const keyboardDirections = {
  arrowup: "up",
  w: "up",
  arrowright: "right",
  d: "right",
  arrowdown: "down",
  s: "down",
  arrowleft: "left",
  a: "left",
};

const statusMessages = {
  ready: "Nyomj meg egy iránygombot a kezdéshez.",
  running: "Játék fut",
  collision: "Ütközés. Indíts új kört egy iránygombbal.",
  paused: "Szünet",
  won: "Betöltötted a pályát! Egy iránygombbal új kört indíthatsz.",
};

function piece(cell, className) {
  const element = document.createElement("span");
  element.className = className;
  element.style.gridColumnStart = cell.x + 1;
  element.style.gridRowStart = cell.y + 1;
  return element;
}

function render(game, status) {
  const parts = game.snake.map((segment, index) => {
    if (index === 0) {
      const head = piece(segment, "segment segment--head");
      head.dataset.facing = game.direction;
      return head;
    }
    return piece(segment, "segment");
  });
  if (game.food) parts.push(piece(game.food, "food"));
  pieces.replaceChildren(...parts);

  if (status !== statusLine.dataset.state) {
    statusLine.dataset.state = status;
    statusLine.textContent = statusMessages[status];
  }
}

board.style.setProperty("--cells", BOARD_SIZE);
const session = createSession({ onChange: render, initiallyHidden: document.hidden });

document.addEventListener("keydown", (event) => {
  if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.target !== document.body && !page.contains(event.target)) return;
  const key = event.key.toLowerCase();
  if (!Object.hasOwn(keyboardDirections, key)) return;
  if (key.startsWith("arrow")) event.preventDefault();
  // Egy lenyomva maradt billentyű ne indítson magától új kört.
  if (!event.repeat) session.turn(keyboardDirections[key]);
});

for (const button of page.querySelectorAll("[data-direction]")) {
  button.addEventListener("click", () => session.turn(button.dataset.direction));
}

document.addEventListener("visibilitychange", () => session.setHidden(document.hidden));
