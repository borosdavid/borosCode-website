import { prepareSoftwareFrame, renderSoftwareTile } from './software-trace.mjs';

export class SoftwareRenderer {
  software = true;
  #worker;
  #frame;
  #parameters;
  #nextId = 0;
  #job;

  constructor(canvas) {
    this.canvas = canvas;
    this.context = canvas.getContext('2d', { alpha: false });
    if (!this.context) throw new Error('A böngésző nem tud Canvas grafikát megjeleníteni.');
    try {
      this.#worker = new Worker(new URL('./software-worker.mjs', import.meta.url), { type: 'module' });
      this.#worker.onmessage = ({ data }) => {
        if (this.#job?.id !== data.id) return;
        if (data.error) this.#complete(this.#job, null, new Error(data.error));
        else this.#complete(this.#job, data.pixels);
      };
      this.#worker.onerror = event => {
        event.preventDefault();
        this.#worker.terminate();
        this.#worker = null;
        if (this.#job && !this.#job.done) this.#drawLocally(this.#job);
      };
    } catch {
      this.#worker = null;
    }
  }

  prepare(scene, width, height, _samples, rays) {
    this.#parameters = { scene: structuredClone(scene), width, height, rays };
    this.#frame = null;
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    this.#worker?.postMessage({ kind: 'prepare', ...this.#parameters });
  }

  draw(tile = { x: 0, y: 0, width: this.canvas.width, height: this.canvas.height }) {
    const job = { id: ++this.#nextId, tile, done: false, canceled: false };
    this.#job = job;
    if (this.#worker) this.#worker.postMessage({ kind: 'draw', id: job.id, tile });
    else this.#drawLocally(job);
  }

  async #drawLocally(job) {
    try {
      const { scene, width, height, rays } = this.#parameters;
      this.#frame ??= prepareSoftwareFrame(scene, width, height, rays);
      const pixels = await renderSoftwareTile(this.#frame, job.tile, () => job.canceled);
      this.#complete(job, pixels);
    } catch (error) {
      this.#complete(job, null, error);
    }
  }

  #complete(job, pixels, error) {
    if (job.canceled) return;
    try {
      if (pixels) {
        const { x, y, width, height } = job.tile;
        const image = new ImageData(pixels, width, height);
        this.context.putImageData(image, x, this.canvas.height - y - height);
      }
    } catch (drawError) {
      job.error = drawError;
    }
    job.error ??= error;
    job.done = true;
  }

  fence() { return this.#job; }

  isDone(job) {
    if (job.error) throw job.error;
    return job.done;
  }

  releaseFence(job) {
    if (!job.done) {
      job.canceled = true;
      this.#worker?.postMessage({ kind: 'cancel', id: job.id });
    }
    if (this.#job === job) this.#job = null;
  }
}
