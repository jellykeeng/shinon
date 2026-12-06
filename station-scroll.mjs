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
  const exitDuration = 1450;
  const readGrace = 650;
  const onwardDistance = 18;
  let phase = 'approach';
  let previous = 0;
  let photoY = 0;
  let settledAt = null;
  let onward = 0;
  let queuedExit = false;
  let exitStarted = 0;

  function reset(position) {
    phase = 'approach';
    previous = position;
    settledAt = null;
    onward = 0;
    queuedExit = false;
  }

  function startExit(now) {
    phase = 'leaving';
    exitStarted = now;
    queuedExit = false;
  }

  return {
    get active() { return phase !== 'approach'; },
    get exiting() { return phase === 'leaving'; },
    get position() { return previous; },
    limit(target, photoPosition, outsidePosition, direct, now, reduced = false) {
      photoY = photoPosition;
      if (direct) {
        reset(target);
        return target;
      }
      if (phase === 'leaving') {
        // A new gesture starts one complete walk, even if no more events arrive.
        const t = reduced ? 1 : Math.min(1, Math.max(0, (now - exitStarted) / exitDuration));
        if (t === 1) {
          reset(outsidePosition);
          return outsidePosition;
        }
        const blend = t * t * (3 - 2 * t);
        previous = photoY + (outsidePosition - photoY) * blend;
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
      if (phase !== 'held' || settledAt !== null || Math.abs(position - photoY) >= 2) return false;
      settledAt = now;
      if (queuedExit) {
        startExit(now);
        return false;
      }
      return true;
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
        if (fresh || onward >= onwardDistance) {
          if (settledAt !== null) startExit(now);
          else queuedExit = true;
        }
      }
      return true;
    }
  };
}
