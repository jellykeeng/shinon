export function setupPortfolioIndex() {
  const button = document.querySelector('[data-index]');
  const dialog = document.querySelector('#index-dialog');
  if (!button || !dialog) return;

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  button.addEventListener('click', () => {
    if (dialog.open) return;
    dialog.showModal();
    if (!reduceMotion.matches) dialog.animate([{opacity: 0}, {opacity: 1}], {duration: 260});
  });

  dialog.querySelector('[data-index-close]')?.addEventListener('click', () => dialog.close());
  dialog.querySelector('nav')?.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const destination = new URL(link.href);
    if (destination.origin === location.origin && destination.pathname === location.pathname) dialog.close();
  });
}
