import { Vector3 } from 'three';
import type { SpeciesMeta, TreeMeshBuilder } from './TreeSpecies';

// Winter architecture (inferred, local metres). The skeleton is
// independent of tessellation, including the RNG stream and missing whorls.
export function growConifer(b: TreeMeshBuilder, meta: SpeciesMeta, near: boolean, random: () => number) {
  const pine = meta.id === 'korean_pine', fir = meta.id === 'fir';
  const H = meta.baseHeight, radius = pine ? 3.05 : fir ? 2.34 : 2.15;
  const stem = (t: number) => new Vector3(
    t * (pine ? .25 : .08) * Math.sin(t * 7.5), H * t,
    t * (pine ? .34 : .06) * Math.sin(t * 5.8)
  );
  const pts = [new Vector3(0, -.8, 0)], radii = [1.34 * meta.trunkRadius];
  for (let i = 0; i <= 9; i++) {
    pts.push(stem(i / 9));
    radii.push(meta.trunkRadius * (1 - .94 * i / 9) * (i === 0 ? 1.13 : 1));
  }
  b.addLimbChain(pts, radii, near ? 8 : 4, 15, true, meta.barkStrip, .68);

  // A near bough is a closed tapered volume. The upper arc carries the
  // snow mantle, the lower arc is shadowed foliage. Place small sprays
  // on alternate flanks so the silhouette breaks up in depth.
  function branch(root: Vector3, angle: number, reach: number, pitch: number, sag: number,
    width: number, mask: number, load: number, twist: number) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const at = (t: number, side = 0, lift = 0) => {
      const d = t * reach;
      return new Vector3(root.x + c * d + s * side, root.y + d * (pitch - sag * t) + lift, root.z + s * d - c * side);
    };
    const h = root.y / H;
    const flex = Math.pow(h, 1.8) * .72;
    const occlusion = .48 + .38 * h;
    const tile = meta.cardB;
    const bark = Math.min(.076, .013 + reach * .018);
    if (near && reach > 1.05) {
      b.addLimbChain([root, at(.5)], [bark, .012], 3, mask, false, meta.barkStrip, .52);
    }
    const sides = near ? 4 : 3;
    const thick = width * (pine ? .4 : .34);
    function ring(t: number, r: number) {
      const first = b.vertexCount;
      for (let i = 0; i < (r ? sides : 1); i++) {
        const a = 2 * Math.PI * i / sides + twist;
        const lateral = r ? Math.sin(a) : 0;
        const up = r ? Math.cos(a) : .1;
        const p = at(t, width * r * lateral, thick * r * (up + .50));
        const slope = 2 * sag * t - pitch;
        const facing = up * slope + (t - .45) * .42;
        const collect = r ? Math.max(0, .16 + .52 * up) * load : .24;
        const ao = (occlusion + .29 * t) * (.84 + .16 * up);
        b.pushVertex(p.x, p.y, p.z, s * lateral * .72 + c * facing, up, -c * lateral * .72 + s * facing,
          (tile[0] + .5 + .153 * lateral) * .25, (3 - tile[1] + .24 + .40 * t) * .25,
          ao * .82, ao * .94, ao, collect, flex + t * .27, .75, mask);
      }
      return first;
    }
    const base = ring(near && reach > 1.05 ? .20 : .035, 0);
    const inner = ring(near ? .38 : .54, near ? .35 : .48);
    const outer = near ? ring(.68, .27) : inner;
    const tip = ring(.81, 0);
    for (let i = 0; i < sides; i++) {
      if (!near && i === 1) continue;
      const j = (i + 1) % sides;
      b.idx.push(base, inner + i, inner + j, outer + i, tip, outer + j);
      if (near) b.idx.push(inner + i, outer + i, inner + j, inner + j, outer + i, outer + j);
    }

    // Irregular lateral forks and hanging terminal shoots. The complete
    // feathered tile, including its alpha margin, fits each bent spray.
    const pairs = near && reach > 1.42 ? 3 : 2;
    for (let k = 0; k <= 2 * pairs; k++) {
      const terminal = k === 2 * pairs;
      const side = terminal ? 0 : k % 2 ? 1 : -1;
      const t = terminal ? .64 : .115 + .55 * k / (2 * pairs) + twist * .06;
      const l = reach * (terminal ? .43 : .51 - .16 * t + .04 * side);
      const spread = width * side * (1.17 - .40 * t);
      const hanging = near ? !terminal && k % 3 === 2 : k === 3;
      const drop = hanging ? .46 : .11 + .37 * h * h + twist * .21 + (terminal ? .12 : 0);
      const span = (terminal ? .79 : near ? .81 : .85) * width;
      const roll = hanging ? -.97 * side : -.47 * side + twist;
      const cos = Math.cos(roll), sin = Math.sin(roll);
      const push = (u: number, v: number) => {
        const f = t + v * l / reach;
        const off = u * span;
        const p = at(f, side * width * .14 + v * spread + off * cos,
          thick * (hanging ? -.16 : .72) - drop * l * v * v + off * sin + width * .22 * (1 - Math.abs(u)));
        const ny = cos - .22 * Math.abs(u) - v * .19;
        const right = .52 * u - sin;
        const forward = 2 * sag * f - pitch + v * drop * 1.52;
        const ao = (occlusion + .32 * f) * (hanging ? .74 : 1);
        const catchment = hanging ? .07 : load * (1.36 - .16 * v - (near ? .31 * Math.abs(u) : .23)) * (1 - .2 * v);
        return b.pushVertex(p.x, p.y, p.z, c * forward + s * right, ny, s * forward - c * right,
          (tile[0] + .5 + .493 * u) * .25, (3 - tile[1] + .008 + .984 * v) * .25,
          ao * .84, ao * .96, ao, catchment, flex + f * .28, 1, mask);
      };
      const a = push(-1, 0), d = push(1, 0), g = push(-1, 1), j = push(1, 1);
      if (near) {
        const mound = push(0, .49);
        b.idx.push(a, g, mound, g, j, mound, j, d, mound, d, a, mound);
      } else b.idx.push(a, g, d, d, g, j);
    }
    if (near) {
      // Pendulous tips break the underside silhouette and wrap a small
      // amount of the upper snow mantle onto the lip of each bough.
      function tuft(t: number, length: number, flank: number) {
        const lip = (u: number, v: number) => {
          const p = at(t + length * v, width * (.56 * u + flank * (.13 + .29 * v)),
            width * (.39 - 1.01 * v + twist * u - .24 * flank * u));
          const ao = occlusion + .17;
          const ny = .93 - .58 * v;
          const side = .5 * u + .32 * flank;
          return b.pushVertex(p.x, p.y, p.z, c + s * side, ny, s - c * side,
            (tile[0] + .5 + .49 * u) * .25, (3 - tile[1] + .01 + .98 * v) * .25,
            ao * .81, ao * .93, ao, load * (1.15 - .94 * v), flex + t * .28, 1, mask);
        };
        const a = lip(-1, 0), d = lip(1, 0), g = lip(-1, 1), j = lip(1, 1);
        b.idx.push(a, g, d, d, g, j);
      }
      tuft(.76, .26, 0);
      if (reach > .85) {
        tuft(.21, .30, -1);
        tuft(.42, .27, 1);
      }
    }
  }

  const tiers = pine ? 11 : fir ? 15 : 14;
  const skirt = pine ? .285 : fir ? .168 : .186;
  for (let i = 0; i < tiers; i++) {
    const q = i / tiers;
    const y = skirt + (.995 - skirt) * q;
    const envelope = pine ? (.72 + .36 * Math.sin(q * 3.08)) * (1 - .55 * q * q)
      : Math.pow(1 - .94 * q, fir ? .82 : 1.04) * (.86 + .17 * Math.sin(Math.min(1, q * 4) * 1.57));
    const yaw = i * 2.399963 + random() * .54;
    const count = q > .82 ? 4 : pine ? 5 : 6;
    for (let k = 0; k < count; k++) {
      const a = yaw + (k + random() * .29) * 2 * Math.PI / count;
      const len = radius * envelope * (pine ? .66 + .54 * random() : .78 + .36 * random());
      const base = stem(y + (random() - .5) * .028);
      const pitch = (pine ? -.04 + .105 * q : -.13 + .19 * q) + (random() - .5) * .20;
      const sag = (pine ? .236 : fir ? .30 : .385) * (.74 + .43 * random());
      const width = Math.min(.62 * len, (.12 + .162 * len) * (.88 + .21 * random()));
      const mask = i === 0 && k % 2 ? 13 : i % 4 === 1 && k === 2 ? 7 : 15;
      branch(base, a, len, pitch, sag, width, mask, meta.snowAffinity * (.74 + .26 * random() + .13 * q), (random() - .5) * .56);
    }
  }
  // Forked leader in the third growth form. The main stem remains
  // visible between its tighter upper whorls.
  const fork = stem(.57);
  const end = fork.clone().add(new Vector3(1.04, .33 * H, .45));
  b.addLimbChain([fork, end], [.088, .018], near ? 5 : 3, 4, true);
  for (let i = 0; i < 9; i++) {
    const base = fork.clone().lerp(end, .17 + .10 * i);
    branch(base, i * 2.4, 1.12 - i * .084, .12, .24, .21, 4, .94, .06);
  }
  for (let i = 0; i < 5; i++) {
    branch(stem(.944 + .009 * i), i * 2.4, .45 - .055 * i, .92, .2, .15, 15, 1, .1);
  }
  return b.build();
}
