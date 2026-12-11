import { prepareSoftwareFrame, renderSoftwareTile } from './software-trace.mjs';

let frame;
let active;
self.onmessage = async ({ data }) => {
  if (data.kind === 'prepare') {
    frame = prepareSoftwareFrame(data.scene, data.width, data.height, data.rays);
  } else if (data.kind === 'cancel') {
    if (active === data.id) active = null;
  } else if (data.kind === 'draw') {
    const { id, tile } = data;
    active = id;
    try {
      const pixels = await renderSoftwareTile(frame, tile, () => active !== id);
      if (pixels) self.postMessage({ id, pixels }, [pixels.buffer]);
    } catch (error) {
      self.postMessage({ id, error: error.message });
    }
  }
};
