const loadingCover = document.querySelector('[data-archive-loader]');
let enteringArchive = false;

for (const link of document.querySelectorAll('[data-open-archive]')) {
  link.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
        event.shiftKey || event.altKey || link.target === '_blank') return;
    event.preventDefault();
    if (enteringArchive) return;
    enteringArchive = true;

    loadingCover.hidden = false;

    let followed = false;
    const follow = () => {
      if (followed || !enteringArchive) return;
      followed = true;
      clearTimeout(backup);
      location.assign(link.href);
    };
    const backup = setTimeout(follow, 160);
    requestAnimationFrame(() => requestAnimationFrame(follow));
  });
}

addEventListener('pageshow', event => {
  if (!event.persisted) return;
  enteringArchive = false;
  loadingCover.hidden = true;
});
