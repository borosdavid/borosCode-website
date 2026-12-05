import { createGame, steer, step, STEP_MS } from "./game.js";

export function createSession({
  onChange,
  random = Math.random,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
  initiallyHidden = false,
}) {
  let game = createGame(random);
  let hidden = initiallyHidden;
  let collision = false;
  let timer = null;

  function render() {
    let status = game.phase;
    if (collision) status = "collision";
    if (hidden && game.phase === "running") status = "paused";
    onChange(game, status);
  }

  function tick() {
    timer = null;
    if (hidden || game.phase !== "running") return;
    ({ game, collision } = step(game, random));
    render();
    schedule();
  }

  function schedule() {
    if (timer === null && !hidden && game.phase === "running") {
      timer = setTimer(tick, STEP_MS);
    }
  }

  render();

  return {
    turn(direction) {
      if (hidden) return;
      const next = steer(game, direction, random);
      if (next === game) return;
      const starting = game.phase !== "running";
      game = next;
      if (starting) {
        collision = false;
        render();
        schedule();
      }
    },

    setHidden(value) {
      if (value === hidden) return;
      hidden = value;
      if (hidden && timer !== null) {
        clearTimer(timer);
        timer = null;
      }
      render();
      schedule();
    },
  };
}
