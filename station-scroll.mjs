const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));
const wheelSensitivity = .48;
// The shorter scroll track still gives the camera time to frame each stop.
const maxViewportsPerSecond = .48;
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
      const distance = clamp(delta * wheelSensitivity, height * .16);
      pending = clamp(pending + distance, height * .26);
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
  const exitDurations = [950, 1510, 640];
  const readGrace = 900;
  const onwardDistance = 36;
  let phase = 'approach';
  let previous = 0;
  let photoY = 0;
  let settledAt = null;
  let onward = 0;
  let queuedExit = false;
  let exitElapsed = 0;

  function reset(position) {
    phase = 'approach';
    previous = position;
    settledAt = null;
    onward = 0;
    queuedExit = false;
    exitElapsed = 0;
  }

  return {
    get active() { return phase !== 'approach'; },
    get exiting() { return phase === 'leaving'; },
    get position() { return previous; },
    limit(target, stops, direct, dt, reduced = false) {
      photoY = stops[0];
      if (direct) {
        reset(target);
        return target;
      }
      if (phase === 'leaving') {
        // Spend time turning toward the window, crossing it, and on the view outside.
        // A stalled frame should not advance the visible walk by its entire delay.
        exitElapsed += Math.min(dt, 1000 / 30);
        let remaining = reduced ? Infinity : exitElapsed;
        for (const [index, duration] of exitDurations.entries()) {
          if (remaining < duration) {
            const t = remaining / duration;
            const blend = t * t * (3 - 2 * t);
            previous = stops[index] + (stops[index + 1] - stops[index]) * blend;
            return previous;
          }
          remaining -= duration;
        }
        reset(stops.at(-1));
        return previous;
      }
      if (phase === 'held') return photoY;
      if (previous < photoY && target >= photoY) {
        phase = 'held';
        previous = photoY;
        return photoY;
      }
      previous = target;
      return target;
    },
    displayed(position, now) {
      if (phase !== 'held') return false;
      const justSettled = settledAt === null && Math.abs(position - photoY) < 2;
      if (justSettled) settledAt = now;
      if (queuedExit && settledAt !== null && now - settledAt >= readGrace) {
        phase = 'leaving';
      }
      return justSettled;
    },
    input(direction, fresh, now) {
      if (phase === 'approach') return false;
      if (direction < 0) {
        reset(previous);
        return false;
      }
      if (phase === 'held') {
        // Another gesture may arrive before the previous wheel momentum has
        // gone quiet. After a short reading pause, allow sustained input too.
        if (settledAt !== null && now - settledAt >= readGrace) onward += direction;
        if (fresh || onward >= onwardDistance) queuedExit = true;
      }
      return true;
    }
  };
}
