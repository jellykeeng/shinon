// One inline player feeds the curved glass and the image-based station fallback.
export function createStationFilm({reduced, announce, status}) {
  const surface = document.createElement('div');
  surface.className = 'station-crt-surface';
  surface.hidden = true;
  surface.setAttribute('aria-hidden', 'true');

  const media = document.createElement('video');
  media.playsInline = true;
  media.setAttribute('webkit-playsinline', '');
  media.preload = 'metadata';
  media.disablePictureInPicture = true;
  surface.append(media);
  document.body.append(surface);

  const raster = document.createElement('canvas');
  raster.className = 'station-crt-raster';
  raster.width = 384;
  raster.height = 254;
  surface.append(raster);
  const context = raster.getContext('2d');
  const pixels = context.createImageData(raster.width, raster.height);
  let source = '', localUrl = '', download = null, attempt = 0;
  let powered = false, pressedAt = -Infinity, native = false, message = '', timer = 0;
  let waiting = 0, seekTimer = 0, requestedTime = null, duration = 0, playing = false;
  let lastRaster = -1;

  function show(text = '') {
    if (text === message) return;
    status.textContent = message = text;
    status.hidden = !text;
    announce(text);
  }

  function load(url) {
    media.src = url;
    media.load();
  }

  function stop({keepMessage = false} = {}) {
    attempt++;
    clearTimeout(timer);
    clearTimeout(waiting);
    clearTimeout(seekTimer);
    download?.abort();
    download = null;
    powered = false;
    playing = false;
    requestedTime = null;
    media.pause();
    if (media.readyState > 0) media.currentTime = 0;
    if (!keepMessage) show();
  }

  function configure(url) {
    if (!url || source === url) return;
    stop();
    if (localUrl) URL.revokeObjectURL(localUrl);
    localUrl = '';
    duration = 0;
    source = url;
    load(source);
  }

  function offerRetry() {
    stop({keepMessage: true});
    show('Press power to try again.');
  }

  async function recover() {
    if (!powered || download) return;
    // A full same-origin response also covers hosts that fail media range requests.
    if (localUrl || new URL(source).origin !== location.origin) {
      offerRetry();
      return;
    }
    clearTimeout(timer);
    clearTimeout(waiting);
    clearTimeout(seekTimer);
    const position = media.currentTime;
    media.pause();
    const ticket = ++attempt;
    const controller = download = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 18000);
    show('Loading broadcast…');
    try {
      const response = await fetch(source, {credentials: 'same-origin', signal: controller.signal});
      if (!response.ok || response.headers.get('content-type')?.includes('text/html')) {
        throw new Error('Broadcast download failed.');
      }
      const file = await response.blob();
      if (ticket !== attempt || !powered) return;
      localUrl = URL.createObjectURL(new Blob([file], {type: 'video/mp4'}));
      if (requestedTime===null && position>.7) requestedTime=position;
      load(localUrl);
      if (playing) play(ticket);
    } catch {
      if (ticket === attempt) offerRetry();
    } finally {
      clearTimeout(timeout);
      if (download === controller) download = null;
    }
  }

  function watchBuffer() {
    clearTimeout(timer);
    clearTimeout(waiting);
    if (!powered || !playing || media.seeking || download) return;
    waiting = setTimeout(() => {
      if (powered && !media.paused && media.readyState < 3) show('Loading broadcast…');
    }, 1250);
    timer = setTimeout(() => {
      if (!powered || !playing) return;
      if (media.readyState < 3) recover();
    }, 6500);
  }

  function play(ticket = attempt) {
    // Call this directly from the power button so the click grants audible playback.
    media.play().catch(error => {
      if (ticket !== attempt || !powered || error.name === 'AbortError') return;
      if (error.name === 'NotAllowedError') offerRetry();
      else recover();
    });
    watchBuffer();
  }

  function toggle() {
    if (!source) return;
    pressedAt = performance.now();
    if (powered) {
      stop();
      return;
    }
    powered = true;
    playing = true;
    media.preload = 'auto';
    media.muted = false;
    show();
    if (media.error) load(localUrl || source);
    play(++attempt);
  }

  function togglePlayback() {
    if (!powered) return;
    playing = !playing;
    if (playing) {
      if (!download) play();
    } else {
      clearTimeout(timer);
      clearTimeout(waiting);
      media.pause();
    }
  }

  function seek(time) {
    if (!powered || !duration) return;
    requestedTime = Math.max(0, Math.min(time, duration - .04));
    if (download || !media.readyState) return;
    // Some hosts advertise a zero-length seekable range even while streaming.
    // Keep the requested position and use the complete file in that case.
    const seekable = Array.from({length: media.seekable.length}, (_, i) =>
      requestedTime >= media.seekable.start(i) && requestedTime < media.seekable.end(i));
    if (!localUrl && !seekable.some(Boolean)) {
      recover();
      return;
    }
    media.currentTime = requestedTime;
    clearTimeout(seekTimer);
    seekTimer = setTimeout(() => {
      if (requestedTime !== null) recover();
    }, 4500);
  }

  media.addEventListener('loadedmetadata', () => {
    if (Number.isFinite(media.duration)) duration = media.duration;
    if (requestedTime !== null) seek(requestedTime);
  });
  media.addEventListener('seeked', () => {
    if (requestedTime === null || Math.abs(media.currentTime - requestedTime) > .16) return;
    clearTimeout(seekTimer);
    requestedTime = null;
    show();
  });

  media.addEventListener('playing', () => {
    clearTimeout(timer);
    clearTimeout(waiting);
    show();
  });
  media.addEventListener('waiting', watchBuffer);
  media.addEventListener('stalled', watchBuffer);
  media.addEventListener('error', recover);
  media.addEventListener('ended', () => {
    clearTimeout(timer);
    playing = false;
  });

  function drawRaster(hasPicture) {
    if (!hasPicture) {
      raster.style.opacity = '0';
      return;
    }
    const frame = reduced.matches ? 0 : Math.floor(media.currentTime * 16);
    raster.style.opacity = '.095';
    if (frame === lastRaster) return;
    lastRaster = frame;
    let random = (frame + 13) * 5917;
    for (let i = 0; i < pixels.data.length; i += 4) {
      random = (1664525 * random + 1013904223) >>> 0;
      const y = Math.floor(i / (4 * raster.width));
      const band = (y + frame * 3) % 291 < 3;
      const value = random >>> 24;
      pixels.data[i] = value;
      pixels.data[i + 1] = value + 2;
      pixels.data[i + 2] = value - 2;
      pixels.data[i + 3] = 77 + (band ? 28 : 0) + (random >>> 26);
    }
    context.putImageData(pixels, 0, 0);
  }

  return {
    surface,
    media,
    configure,
    toggle,
    togglePlayback,
    seek,
    stop,
    get powered() { return powered; },
    get playing() { return playing; },
    get position() { return requestedTime ?? media.currentTime; },
    get duration() { return duration; },
    get pressedAt() { return pressedAt; },
    get ready() { return Boolean(source); },
    get native() { return native; },
    useNative() { native = true; },
    present(visible, hasModel) {
      surface.hidden = !visible;
      if (!visible) return;
      const picture = powered && media.readyState >= 2;
      surface.toggleAttribute('data-native', !hasModel || native);
      surface.toggleAttribute('data-picture', picture);
      drawRaster(picture);
    },
  };
}
