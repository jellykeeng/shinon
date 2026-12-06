const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));
const wheelSensitivity = .32;
const maxViewportsPerSecond = .58;
const maxTravel = (dt, height) => height * maxViewportsPerSecond * dt / 1000;

export function createTourScroll() {
  let pending = 0;
  let wheelRemainder = 0;
  let cameraY = 0;

  function clearWheel() {
    pending = 0;
    wheelRemainder = 0;
  }

  return {
    queueWheel(delta, height) {
      if ((pending + wheelRemainder) * delta < 0) clearWheel();
      const distance = clamp(delta * wheelSensitivity, height * .12);
      pending = clamp(pending + distance, height * .19);
    },
    clearWheel,
    wheelStep(dt, height) {
      const distance = Math.abs(pending) < 1 ? pending : pending * (1 - Math.exp(-dt / 38));
      const movement = clamp(distance, maxTravel(dt, height));
      pending -= movement;
      // Carry subpixel motion between frames so light trackpad gestures still register.
      wheelRemainder += movement;
      const step = Math.trunc(wheelRemainder);
      wheelRemainder -= step;
      return step;
    },
    follow(target, dt, height, direct = false) {
      const distance = target - cameraY;
      if (direct || Math.abs(distance) < .25) {
        cameraY = target;
      } else {
        // Limit travel in viewport units so even short camera stops get screen time.
        cameraY += clamp(distance * (1 - Math.exp(-dt / 55)), maxTravel(dt, height));
      }
      return cameraY;
    }
  };
}

export function createScrollStop() {
  let phase = 'approach';
  let previous = 0;
  let photoY = 0;
  let settled = false;

  function reset(position) {
    phase = 'approach';
    previous = position;
    settled = false;
  }

  return {
    get active() { return phase === 'held'; },
    limit(target, photoPosition, windowPosition, direct) {
      photoY = photoPosition;
      if (direct) {
        reset(target);
        return target;
      }
      if (phase === 'leaving') {
        // The first new gesture reaches the window. Further input can carry
        // the same movement outdoors while the camera is still approaching.
        const destination = Math.max(target, windowPosition);
        reset(destination);
        return destination;
      }
      if (phase === 'held') return photoY;
      if (previous < photoY && target >= photoY) {
        phase = 'held';
        return photoY;
      }
      previous = target;
      return target;
    },
    displayed(position) {
      if (phase !== 'held') return false;
      const wasSettled = settled;
      settled = Math.abs(position - photoY) < 2;
      return settled && !wasSettled;
    },
    input(direction, fresh) {
      if (phase === 'approach') return false;
      if (direction < 0) {
        reset(photoY);
        return false;
      }
      if (phase === 'leaving') return false;
      if (fresh && settled) {
        phase = 'leaving';
      }
      return true;
    }
  };
}
