import {cityAiPose, stationPose, windowExitStart} from './station-camera.mjs?v=95';

const clamp = value => Math.max(0, Math.min(1, value));
const smooth = value => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};
const readThrough = [0, .49, .30, .51];
const hold = [0, .12, .105, windowExitStart - 3];
const repairPhotoDwell = .36;
// Route 3.17 is in the middle of the existing photograph pose.
const repairPhotoAt = (3.17 - 3) * readThrough[3] / hold[3];

// Give the equipment captions time to read while the room and its controls stay in view.
export function roomScrollProgress(chapter, progress) {
  if (chapter === 3) {
    // Insert extra scroll distance at the photo without retiming its approach or exit.
    const distance = progress * (1 + repairPhotoDwell);
    progress = distance < repairPhotoAt ? distance : Math.max(repairPhotoAt, distance - repairPhotoDwell);
  }
  const read = readThrough[chapter];
  if (!read) return progress;
  const stop = hold[chapter];
  if (progress <= read) return stop * progress / read;
  return stop + (1 - stop) * (progress - read) / (1 - read);
}

function roomCaptionOpacity(route, start, end) {
  const fade = Math.min(.009, (end - start) * .23);
  return smooth((route - start) / fade) * smooth((end - route) / fade);
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const subtract = (a, b) => a.map((value, index) => value - b[index]);
const unit = vector => {
  const length = Math.hypot(...vector) || 1;
  return vector.map(value => value / length);
};
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
];

function projectOffset(anchor, camera, width, height) {
  const forward = unit(subtract(camera.target, camera.position));
  const right = unit([-forward[2], 0, forward[0]]);
  const up = cross(right, forward);
  const view = subtract(anchor, camera.position);
  const depth = dot(view, forward);
  const focal = height / (2 * Math.tan(camera.fov * Math.PI / 360));
  const scale = focal / Math.max(1, depth);
  const roll = camera.roll || 0;
  const x = dot(view, right) * scale;
  const y = dot(view, up) * scale;
  const xLimit = Math.min(72, width * .047);
  const yLimit = Math.min(88, height * .115);
  // Keep the anchor readable even when it passes to the edge of the frame.
  return [
    xLimit * Math.tanh((x * Math.cos(roll) + y * Math.sin(roll)) / xLimit),
    -yLimit * Math.tanh((y * Math.cos(roll) - x * Math.sin(roll)) / yLimit)
  ];
}

function translate(element, offset, amount) {
  element.style.transform = offset
    ? `translate3d(${(offset[0] * amount).toFixed(2)}px,${(offset[1] * amount).toFixed(2)}px,0)`
    : '';
}

export function createStoryMotion({reduced}) {
  const root = document.documentElement;
  root.style.setProperty('--repair-scroll-scale', String(1 + repairPhotoDwell));
  const articles = [...document.querySelectorAll('[data-story]')].map(article => ({
    article,
    index: Number(article.dataset.story),
    isPhoto: article.classList.contains('photo-copy'),
    range: article.dataset.storyRange?.split(' ').map(Number)
  }));
  const openingLead = document.querySelector('.opening-lead');
  const outside = document.querySelector('.outside-copy');
  let previousRoute, previousMotion, width, height, anchors = [];

  return {
    update(route) {
      const motion = !reduced.matches;
      const resized = width !== innerWidth || height !== innerHeight;
      if (!resized && route === previousRoute && motion === previousMotion) return;
      previousRoute = route;
      previousMotion = motion;
      width = innerWidth;
      height = innerHeight;
      const aspect = width / height;
      if (resized || (motion && !anchors.length)) {
        anchors = motion ? [
          cityAiPose(0, aspect).target,
          ...[1, 2, 3, 4].map(index => stationPose(index, aspect).target)
        ] : [];
      }

      // These are the same poses and smoothed scroll position used by the scene.
      const betweenFloors = route >= 1 && route <= 3;
      let stationCamera;
      const offset = index => {
        if (!motion || index === 1 || (betweenFloors && index >= 2 && index <= 3)) return null;
        const camera = index === 0 ? cityAiPose(route, aspect) : (stationCamera ??= stationPose(route, aspect));
        return projectOffset(anchors[index], camera, width, height);
      };

      let captionStrength = 0;
      let opening = 0;
      for (const {article, index, isPhoto, range} of articles) {
        const alpha = index === 0
          ? 1 - smooth((route - .17) / .31)
          : roomCaptionOpacity(route, ...range);
        if (index === 0) opening = alpha;
        article.hidden = alpha < .001;
        article.inert = alpha < .4;
        article.style.opacity = alpha.toFixed(4);
        if (!isPhoto) captionStrength = Math.max(captionStrength, alpha);
        if (article.hidden) continue;
        const position = isPhoto ? null : offset(index);
        if (index === 0) {
          translate(openingLead, position, .83);
        } else {
          translate(article, position, .85);
        }
      }

      root.style.setProperty('--copy-shade', (.08 + .44 * captionStrength).toFixed(4));
      root.style.setProperty('--opening-shade', opening.toFixed(4));
      if (outside) {
        const alpha = smooth((route - 3.74) / .16);
        root.style.setProperty('--outside-copy', alpha.toFixed(4));
        outside.inert = route < 3.86;
        if (alpha > 0) translate(outside, offset(4), .65);
      }
    }
  };
}
