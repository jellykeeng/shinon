const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));
const wheelSensitivity = .6;
const maxViewportsPerSecond = 1.05;

export function createTourScroll() {
  let pending = 0;
  let cameraY = 0;

  return {
    queueWheel(delta, height) {
      if (pending * delta < 0) pending = 0;
      const distance = clamp(delta * wheelSensitivity, height * .20);
      pending = clamp(pending + distance, height * .42);
    },
    clearWheel() {
      pending = 0;
    },
    wheelStep(dt, height) {
      if (Math.abs(pending) <= 2) {
        // Keep fractional trackpad movement for the next input.
        const last = Math.trunc(pending);
        pending -= last;
        return last;
      }
      const step = Math.round(clamp(pending * (1 - Math.exp(-dt / 38)), height * maxViewportsPerSecond * dt / 1000));
      pending -= step;
      return step;
    },
    follow(target, dt, height, direct = false) {
      const distance = target - cameraY;
      if (direct || Math.abs(distance) < .25) {
        cameraY = target;
      } else {
        // Limit travel in viewport units so even short camera stops get screen time.
        cameraY += clamp(distance * (1 - Math.exp(-dt / 55)), height * maxViewportsPerSecond * dt / 1000);
      }
      return cameraY;
    }
  };
}
