// The browser composites the camera move directly, behind the still backdrop.
export function createEntranceFilm(backdrop) {
  const movie = document.createElement('video');
  movie.id = 'station-entrance-film';
  movie.className = 'render-stage';
  movie.setAttribute('aria-hidden', 'true');
  movie.hidden = true;
  movie.preload = 'auto';
  movie.defaultMuted = movie.muted = true;
  movie.playsInline = true;
  backdrop.before(movie);

  const observesFrames = typeof movie.requestVideoFrameCallback === 'function';
  let layout;
  let started = false;
  let blocked = false;
  let presentable = false;
  let displayedTime = null;
  let playback = 0;
  let frameRequest;
  let startTime = 0;

  function stop() {
    playback++;
    if (frameRequest !== undefined) movie.cancelVideoFrameCallback(frameRequest);
    frameRequest = undefined;
    started = blocked = presentable = false;
    displayedTime = null;
    movie.pause();
  }

  function hide() {
    movie.hidden = true;
    movie.classList.remove('backdrop-released');
  }

  function release() {
    if (movie.hidden || movie.classList.contains('backdrop-released')) return;
    movie.classList.add('backdrop-released');
    setTimeout(() => {
      if (movie.classList.contains('backdrop-released')) {
        stop();
        hide();
      }
    }, 210);
  }

  function watchFrame(_, {mediaTime}) {
    displayedTime = mediaTime;
    frameRequest = movie.requestVideoFrameCallback(watchFrame);
  }

  function update(progress, orientation) {
    if (orientation !== layout) {
      stop();
      hide();
      layout = orientation;
      movie.src = new URL(`./assets/station-views/${layout}-entrance.mp4?v=66`, import.meta.url).href;
    }
    if (!progress || blocked || movie.error) return presentable;
    if (movie.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return presentable;

    if (!started) {
      started = true;
      movie.hidden = false;
      movie.classList.remove('backdrop-released');
      const ticket = playback;
      const offset = Math.min(progress * movie.duration, movie.duration - .05);
      if (Math.abs(movie.currentTime - offset) > .075) movie.currentTime = offset;
      startTime = movie.currentTime;
      if (observesFrames) {
        frameRequest = movie.requestVideoFrameCallback(watchFrame);
      }
      movie.play().catch(() => {
        if (ticket === playback) {
          blocked = true;
          hide();
        }
      });
    }

    if (!movie.seeking && !movie.paused) {
      presentable ||= displayedTime !== null || movie.currentTime > startTime + .02;
    }
    return presentable;
  }

  return {
    update, stop, hide, release,
    get progress() {
      if (!presentable) return 0;
      // The last pose is sampled on the final frame of each 30 fps render.
      const lastFrameTime = movie.duration - 1 / 30;
      return Math.min(1, (displayedTime ?? movie.currentTime) / lastFrameTime);
    }
  };
}
