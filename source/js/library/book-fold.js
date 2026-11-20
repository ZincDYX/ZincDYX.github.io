export function bookFoldFrames(width, height, side) {
  const corners = [[0, 0], [width, 0], [width, height], [0, height]];
  const front = [];
  const back = [];
  const shadow = [];
  const sheen = [];
  const direction = side ? 1 : -1;
  const visible = ([x, y]) => [side ? x : width - x, y];
  const backPoint = ([x, y]) => visible([width - x, y]);
  const foldStart = [width, height];

  for (let frame = 0; frame <= 42; frame++) {
    const progress = Math.max(0.0002, frame / 42);
    const rise = height * .15 * Math.sin(Math.PI * Math.sqrt(progress));
    const pull = [2 * width * progress, rise];
    const distance = Math.hypot(...pull);
    const normal = pull.map(value => value / distance);
    const center = [foldStart[0] - pull[0] / 2, foldStart[1] - pull[1] / 2];
    const lift = Math.sin(Math.PI * progress);
    const curve = Math.min(width, height) * .046 * lift;

    const projectBack = point => {
      const [x, y] = backPoint(point);
      const distance = (x - center[0]) * normal[0] + (y - center[1]) * normal[1];
      return visible([x - 2 * distance * normal[0], y - 2 * distance * normal[1]]);
    };

    // Reflection in the crease, after mirroring the page's backing, keeps the reverse text readable.
    const origin = projectBack([0, 0]);
    const x = projectBack([1, 0]);
    const y = projectBack([0, 1]);
    const matrix = [x[0] - origin[0], x[1] - origin[1], y[0] - origin[0], y[1] - origin[1], ...origin];
    front.push({ clipPath: foldClip(corners, center, normal, -1, visible, curve * .5) });
    back.push({
      clipPath: foldClip(corners, center, normal, 1, backPoint, -.5 * curve - lift * 1.2),
      transform: 'matrix(' + matrix.map(value => value.toFixed(5)).join(',') + ')'
    });

    const [nx, ny] = normal;
    shadow.push(foldStripe(visible(center), [direction * nx, ny], .32 + .43 * lift, lift * .76));
    sheen.push(foldStripe(backPoint(center), [-direction * nx, ny], .28 + .47 * lift, lift * .78));
  }

  return { front, back, shadow, sheen };
}

function foldClip(corners, center, normal, sign, map, bend) {
  const distance = ([x, y]) => sign * ((x - center[0]) * normal[0] + (y - center[1]) * normal[1]);
  const points = [];
  let from = corners.at(-1);
  let fromDistance = distance(from);
  for (const to of corners) {
    const toDistance = distance(to);
    if ((fromDistance >= 0) !== (toDistance >= 0)) {
      const fraction = fromDistance / (fromDistance - toDistance);
      points.push({ coordinates: from.map((value, axis) => value + (to[axis] - value) * fraction), crease: true });
    }
    if (toDistance >= 0) points.push({ coordinates: to });
    from = to;
    fromDistance = toDistance;
  }
  if (!points.length) return 'path("M 0 0 L 0 0 Z")';

  const point = coordinates => map(coordinates).map(value => value.toFixed(2)).join(' ');
  let path = 'M ' + point(points[0].coordinates);
  for (let index = 1; index <= points.length; index++) {
    const previous = points[index - 1];
    const next = points[index % points.length];
    if (previous.crease && next.crease) {
      const length = Math.hypot(...next.coordinates.map((value, axis) => value - previous.coordinates[axis]));
      const arc = Math.sign(bend) * Math.min(Math.abs(bend), length * .19);
      const control = next.coordinates.map((value, axis) =>
        (value + previous.coordinates[axis]) / 2 + normal[axis] * arc
      );
      path += ' Q ' + point(control) + ' ' + point(next.coordinates);
    } else if (index < points.length) {
      path += ' L ' + point(next.coordinates);
    }
  }
  return 'path("' + path + ' Z")';
}

function foldStripe([x, y], [nx, ny], width, opacity) {
  const angle = Math.atan2(ny, nx);
  return {
    transform: 'translate(' + x + 'px,' + y + 'px) rotate(' + angle + 'rad) translateY(-50%) scaleX(' + width + ')',
    opacity
  };
}
