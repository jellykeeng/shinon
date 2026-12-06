const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));

export function createTourScroll() {
  let pending = 0;
  let cameraY = 0;

  return {
    queueWheel(delta, height) {
      if (pending * delta < 0) pending = 0;
      // A single flick cannot queue several screens of movement.
      pending = clamp(pending + clamp(delta, height * .32), height * .68);
    },
    clearWheel() {
      pending = 0;
    },
    wheelStep(dt, height) {
      if (Math.abs(pending) <= 2) {
        const last = Math.round(pending);
        pending = 0;
        return last;
      }
      const step = Math.round(clamp(pending * (1 - Math.exp(-dt / 38)), height * 1.65 * dt / 1000));
      pending -= step;
      return step;
    },
    follow(target, dt, height, direct = false) {
      const distance = target - cameraY;
      if (direct || Math.abs(distance) < .25) {
        cameraY = target;
      } else {
        // Limit travel in viewport units so even short camera stops get screen time.
        cameraY += clamp(distance * (1 - Math.exp(-dt / 55)), height * 1.65 * dt / 1000);
      }
      return cameraY;
    }
  };
}
