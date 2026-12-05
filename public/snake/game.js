export const BOARD_SIZE = 20;
export const STEP_MS = 150;
export const START_LENGTH = 3;

const START_DIRECTION = "right";
const directions = {
  up: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};

function sameCell(first, second) {
  return first.x === second.x && first.y === second.y;
}

function isOpposite(first, second) {
  const a = directions[first];
  const b = directions[second];
  return a.x + b.x === 0 && a.y + b.y === 0;
}

function placeFood(snake, random) {
  const cellIndex = ({ x, y }) => y * BOARD_SIZE + x;
  const occupied = new Set(snake.map(cellIndex));
  const free = [];

  for (let index = 0; index < BOARD_SIZE ** 2; index += 1) {
    if (!occupied.has(index)) free.push(index);
  }

  if (free.length === 0) return null;
  const index = free[Math.floor(random() * free.length)];
  return { x: index % BOARD_SIZE, y: Math.floor(index / BOARD_SIZE) };
}

export function createGame(random = Math.random) {
  const center = Math.floor(BOARD_SIZE / 2);
  const snake = Array.from({ length: START_LENGTH }, (_, index) => ({
    x: center - index,
    y: center,
  }));

  return {
    phase: "ready",
    snake,
    food: placeFood(snake, random),
    direction: START_DIRECTION,
    queuedDirection: null,
  };
}

export function steer(game, direction, random = Math.random) {
  if (!Object.hasOwn(directions, direction)) return game;

  if (game.phase === "running") {
    if (game.queuedDirection || direction === game.direction || isOpposite(game.direction, direction)) {
      return game;
    }
    return { ...game, queuedDirection: direction };
  }

  if (isOpposite(START_DIRECTION, direction)) return game;
  const startingGame = game.phase === "won" ? createGame(random) : game;
  return { ...startingGame, phase: "running", direction };
}

export function step(game, random = Math.random) {
  if (game.phase !== "running") return { game, collision: false };

  const direction = game.queuedDirection ?? game.direction;
  const movement = directions[direction];
  const head = { x: game.snake[0].x + movement.x, y: game.snake[0].y + movement.y };
  const eating = game.food !== null && sameCell(head, game.food);
  const body = eating ? game.snake : game.snake.slice(0, -1);

  const hitsWall = head.x < 0 || head.x >= BOARD_SIZE || head.y < 0 || head.y >= BOARD_SIZE;
  if (hitsWall || body.some((part) => sameCell(part, head))) {
    return { game: createGame(random), collision: true };
  }

  const snake = [head, ...body];
  const food = eating ? placeFood(snake, random) : game.food;
  return {
    game: {
      phase: food === null ? "won" : "running",
      snake,
      food,
      direction,
      queuedDirection: null,
    },
    collision: false,
  };
}
