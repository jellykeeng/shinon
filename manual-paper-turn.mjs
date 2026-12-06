const panels = 10;

// Narrow planes share their edges so the printed sheet bends as one surface.
export function mountPaperTurn(book, {front, reverse, width, height, scroll, direction}) {
  const paper = document.createElement('div');
  paper.className = 'manual-curl ' + (direction > 0 ? 'turn-forward' : 'turn-back');
  paper.inert = true;
  paper.setAttribute('aria-hidden', 'true');
  const panelWidth = width / panels;
  const planes = [];

  function face(leaf, column, back = false) {
    const mask = document.createElement('div');
    mask.className = 'manual-curl-face' + (back ? ' manual-curl-back' : '');
    const print = leaf.cloneNode(true);
    print.hidden = false;
    print.classList.add('manual-curl-print');
    print.style.width = width + 'px';
    print.style.minHeight = height + 'px';
    print.style.left = -column * panelWidth + 'px';
    print.style.top = (back ? 0 : -scroll) + 'px';
    mask.append(print);
    return mask;
  }

  for (let index = 0; index < panels; index++) {
    const column = direction > 0 ? index : panels - 1 - index;
    const plane = document.createElement('div');
    plane.className = 'manual-curl-panel';
    plane.style.width = panelWidth + .38 + 'px';
    plane.append(face(front, column), face(reverse, panels - 1 - column, true));
    paper.append(plane);
    planes.push(plane);
  }
  book.append(paper);

  function pose(progress, lift = 0) {
    const tension = Math.sin(Math.PI * progress);
    const bend = .83 * Math.pow(tension, .83);
    const drift = height * tension * (lift - .032) * .75;
    let x = 0, z = 0;
    for (let index = 0; index < panels; index++) {
      const start = index / panels;
      const end = (index + 1) / panels;
      const angle = -direction * (Math.PI * progress + ((start + end) / 2 - .48) * bend);
      const y = drift * start * start;
      const slope = drift * (end * end - start * start) / (direction * panelWidth);
      const plane = planes[index];
      plane.style.transform = `translate3d(${x}px,${y}px,${z}px) rotateY(${angle}rad) skewY(${Math.atan(slope)}rad)`;
      plane.style.setProperty('--paper-shadow', String(.23 * tension * (1 - start * .47)));
      x += direction * Math.cos(angle) * panelWidth;
      z -= direction * Math.sin(angle) * panelWidth;
    }
  }

  pose(0);
  return {pose, remove: () => paper.remove()};
}
