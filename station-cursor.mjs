const desktopPointer = matchMedia('(hover: hover) and (pointer: fine)');
const interactive = 'a[href], button:enabled, [role="button"], input[type="range"]:enabled';

async function installStationPointer() {
  const pointer = document.createElement('span');
  pointer.className = 'station-pointer';
  pointer.setAttribute('aria-hidden', 'true');
  const artwork = ['', '-ready', '-held'].map(suffix => {
    const img = new Image();
    img.className = suffix.slice(1);
    img.alt = '';
    img.draggable = false;
    img.src = new URL(`./assets/cursors/signal-pointer${suffix}.png`, import.meta.url).href;
    return img;
  });
  await Promise.all(artwork.map(img => img.decode()));
  pointer.append(...artwork);

  let host;

  function hide() {
    if (!host) return;
    host.classList.remove('station-pointer-active');
    pointer.remove();
    host = undefined;
  }

  function move(event) {
    if (event.pointerType !== 'mouse') return;
    if (!desktopPointer.matches || document.pointerLockElement || !(event.target instanceof Element)) {
      hide();
      return;
    }
    const dialog = event.target.closest('dialog[open]');
    if (dialog && dialog.id !== 'entry-dialog') {
      hide();
      return;
    }

    const control = event.target.closest(interactive);
    const ready = !!control && !control.matches('.manual-corner, [aria-disabled="true"]');
    pointer.style.transform = `translate3d(${event.clientX - 2}px, ${event.clientY - 2}px, 0)`;
    pointer.classList.toggle('is-ready', ready);
    pointer.classList.toggle('is-held', ready && (event.buttons & 1) !== 0);

    const nextHost = dialog ?? document.body;
    if (host === nextHost) return;
    hide();
    host = nextHost;
    host.append(pointer);
    host.classList.add('station-pointer-active');
  }

  for (const type of ['pointermove', 'pointerdown', 'pointerup']) {
    document.addEventListener(type, move, { capture: true, passive: true });
  }
  document.addEventListener('pointerout', event => {
    if (!event.relatedTarget) hide();
  }, { passive: true });
  document.addEventListener('pointercancel', hide);
  document.addEventListener('pointerlockchange', hide);
  document.addEventListener('visibilitychange', hide);
  window.addEventListener('blur', hide);
  desktopPointer.addEventListener('change', hide);
}

if (desktopPointer.matches) {
  installStationPointer().catch(() => {
    // The browser's custom cursor stays enabled when an image cannot decode.
  });
}
