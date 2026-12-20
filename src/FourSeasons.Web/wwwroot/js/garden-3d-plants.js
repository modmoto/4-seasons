import * as THREE from '../lib/three/three.module.js';
import { sway } from './garden-3d-wind.js';
import { flower, DAISY, TULIP, TRUMPET, ROSE, ANEMONE, CLUSTER, SPIKE, BELL, BALL, STAR, BLOSSOM, PLUME } from './garden-3d-flowers.js';

const UP = new THREE.Vector3(0, 1, 0);
const v = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
// pictures are brought to this grey, so that the colour of a species comes out as it is
const GREY = 200, GREY_LINEAR = new THREE.Color().setRGB(GREY / 255, 0, 0, THREE.SRGBColorSpace).r;
// photos of single leaves, see textures/
const LEAVES = ['leaf', 'leaf-beech', 'leaf-oak', 'leaf-narrow', 'leaf-sprig'];
// which leaves suit which kind of plant
const SUITS = {
    Tree: ['leaf-beech', 'leaf-oak', 'leaf', 'leaf-narrow'], Shrub: ['leaf', 'leaf-narrow', 'leaf-sprig', 'leaf-beech'],
    Climber: ['leaf', 'leaf-beech'], GroundCover: ['leaf-sprig', 'leaf'], Perennial: ['leaf-narrow', 'leaf', 'leaf-beech']
};
const image = file => new THREE.ImageLoader().loadAsync(new URL(`../textures/${file}.jpg`, import.meta.url).href);
const hash = text => [...text].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 1000003, 17);

function canvas(width, height = width) {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    return [c, c.getContext('2d', { willReadFrequently: true })];
}

// cuts the leaves out of a photo with its separate mask, as grey pictures
function cutOut(colour, mask) {
    const [c, g] = canvas(colour.width, colour.height), [, m] = canvas(colour.width, colour.height);
    g.drawImage(colour, 0, 0);
    m.drawImage(mask, 0, 0, colour.width, colour.height);
    const picture = g.getImageData(0, 0, c.width, c.height), alpha = m.getImageData(0, 0, c.width, c.height).data;
    const d = picture.data;
    let sum = 0, count = 0;
    for (let i = 0; i < d.length; i += 4)
        if (alpha[i] > 128) { sum += d[i] * 0.3 + d[i + 1] * 0.6 + d[i + 2] * 0.1; count++; }
    for (let i = 0; i < d.length; i += 4) {
        const grey = (d[i] * 0.3 + d[i + 1] * 0.6 + d[i + 2] * 0.1) * GREY * count / sum;
        d[i] = d[i + 1] = d[i + 2] = grey;
        d[i + 3] = alpha[i];
    }
    g.putImageData(picture, 0, 0);
    return c;
}

// the single leaves of a photo, each upright on its own picture
function pieces(sheet) {
    const w = sheet.width, h = sheet.height, a = sheet.getContext('2d').getImageData(0, 0, w, h).data;
    const seen = new Uint8Array(w * h), found = [];
    for (let start = 0; start < w * h; start++) {
        if (seen[start] || a[start * 4 + 3] < 128) continue;
        let [x0, y0, x1, y1, count] = [w, h, 0, 0, 0];
        const stack = [start];
        seen[start] = 1;
        while (stack.length) {
            const i = stack.pop(), x = i % w, y = (i - x) / w;
            count++;
            [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
            for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w])
                if (j >= 0 && j < w * h && !seen[j] && a[j * 4 + 3] >= 128) { seen[j] = 1; stack.push(j); }
        }
        // specks and pieces cut by the border are left out
        if (count < w * h / 3000 || x0 === 0 || y0 === 0 || x1 === w - 1 || y1 === h - 1) continue;
        const pw = x1 - x0 + 3, ph = y1 - y0 + 3, lying = pw > ph * 1.3;
        const [c, g] = lying ? canvas(ph, pw) : canvas(pw, ph);
        if (lying) { g.translate(ph, 0); g.rotate(Math.PI / 2); }
        g.drawImage(sheet, x0 - 1, y0 - 1, pw, ph, 0, 0, pw, ph);
        found.push(c);
    }
    return found;
}

function texture(c) {
    const g = c.getContext('2d'), data = g.getImageData(0, 0, c.width, c.height);
    // see-through pixels keep a light colour, otherwise the edges turn dark in the distance
    for (let i = 0; i < data.data.length; i += 4)
        if (data.data[i + 3] < 8) data.data[i] = data.data[i + 1] = data.data[i + 2] = GREY;
    const t = new THREE.DataTexture(new Uint8Array(data.data.buffer), c.width, c.height);
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.userData.shared = true;
    t.needsUpdate = true;
    return t;
}

// four cells of 256 pixels, each drawn by paint
function atlas(columns, rows, paint) {
    const [c, g] = canvas(columns * 256, rows * 256);
    for (let i = 0; i < columns * rows; i++) {
        g.save();
        g.translate((i % columns) * 256, Math.floor(i / columns) * 256);
        g.beginPath();
        g.rect(0, 0, 256, 256);
        g.clip();
        paint(g, i);
        g.restore();
    }
    return texture(c);
}

// a twig that grows from the bottom middle upwards, with leaves on both sides
function twig(g, rnd, leaves, small) {
    const bend = (rnd() - 0.5) * 70, at = t => [128 + bend * t * t, 250 - 232 * t];
    g.strokeStyle = 'rgb(140,132,112)';
    g.lineCap = 'round';
    for (let i = 0; i < 10; i++) {
        const [x0, y0] = at(i / 10), [x1, y1] = at((i + 1) / 10);
        g.lineWidth = 4 - i * 0.3;
        g.beginPath();
        g.moveTo(x0, y0);
        g.lineTo(x1, y1);
        g.stroke();
    }
    const count = small ? 6 : 9;
    for (let i = 0; i < count; i++) {
        const t = 0.12 + 0.88 * i / (count - 1), last = i === count - 1, side = i % 2 ? 1 : -1;
        const [x, y] = at(t), [x2, y2] = at(Math.min(1, t + 0.02));
        const leaf = leaves[Math.floor(rnd() * leaves.length)];
        const length = (small ? 105 : 92) * (1 - 0.3 * t) * (0.85 + rnd() * 0.3), scale = length / leaf.height;
        g.save();
        g.translate(x, y);
        g.rotate(Math.atan2(y2 - y, x2 - x) + Math.PI / 2 + (last ? (rnd() - 0.5) * 0.3 : side * (0.55 + rnd() * 0.5)));
        // turned leaves look narrower
        g.scale(scale * (0.55 + rnd() * 0.45), scale);
        g.filter = `brightness(${0.78 + rnd() * 0.4})`;
        g.drawImage(leaf, -leaf.width / 2, -leaf.height * 0.97);
        g.restore();
    }
}

// one leaf standing on its stalk
function single(g, rnd, leaves) {
    const leaf = leaves[Math.floor(rnd() * leaves.length)], scale = 236 / Math.max(leaf.height, leaf.width * 1.1);
    g.translate(128, 252);
    g.scale(scale, scale);
    g.drawImage(leaf, -leaf.width / 2, -leaf.height);
}

let kit;

// loads the leaf photos and the bark once; until then, or if that fails, plants stay simple shapes
export async function loadPlants(random) {
    const files = [...LEAVES, 'needles', 'fir'].flatMap(f => [f, `${f}_a`]);
    const [bark, barkRelief, ...photos] = await Promise.all(['bark', 'bark_n', ...files].map(image));
    const sheets = {};
    for (let i = 0; i < photos.length; i += 2) sheets[files[i]] = pieces(cutOut(photos[i], photos[i + 1]));
    const rnd = random(4711);
    const wood = [bark, barkRelief].map((picture, i) => {
        const t = new THREE.Texture(picture);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        if (!i) t.colorSpace = THREE.SRGBColorSpace;
        t.userData.shared = true;
        t.needsUpdate = true;
        return t;
    });
    const twigs = {}, singles = {};
    for (const name of LEAVES) {
        twigs[name] = atlas(2, 2, g => twig(g, rnd, sheets[name], name === 'leaf-sprig'));
        singles[name] = atlas(2, 2, g => single(g, rnd, sheets[name]));
    }
    const needles = [...sheets.fir, ...sheets.needles];
    kit = {
        twigs, singles, bark: wood[0], barkRelief: wood[1],
        needles: atlas(2, 2, (g, i) => single(g, rnd, i < 2 ? sheets.fir : needles))
    };
}

export const plantsLoaded = () => !!kit;

// collects all leaves, flowers and twigs, so that a whole garden needs only a few draw calls
export function planting(night) {
    const bins = new Map();
    const bin = (kind, color, picture = kind) => {
        const key = `${kind} ${color} ${picture}`;
        if (!bins.has(key)) bins.set(key, { kind, color, picture, position: [], normal: [], uv: [], color3: [], sway: [] });
        return bins.get(key);
    };
    // ground and height of the plant being built: the higher a leaf, the more it moves
    let ground = 0, tall = 1;
    const swing = p => clamp((p.y - ground) / tall, 0, 1);
    const push = (b, p, n, uv, shade, moves = 0) => {
        b.position.push(p.x, p.y, p.z);
        b.normal.push(n.x, n.y, n.z);
        b.uv.push(uv[0], uv[1]);
        b.color3.push(shade, shade, shade * 0.96);
        b.sway.push(moves);
    };
    // corners counter-clockwise; drawn from both sides with the same light
    const quad = (b, corners, normals, uvs, shades, moves = corners.map(swing)) => {
        for (const i of [0, 1, 2, 0, 2, 3]) push(b, corners[i], normals[i], uvs[i], shades[i], moves[i]);
    };
    // uv of a cell of an atlas with columns x rows cells; v = 0 is the top of the picture
    const cell = (index, columns, rows) => (u, w) =>
        [((index % columns) + u) / columns, (Math.floor(index / columns) + w) / rows];

    // a card that grows from its base along dir, droops at its end and is folded along its middle
    function card(b, base, dir, side, length, width, normal, light, uv, rows = 2) {
        const face = new THREE.Vector3().crossVectors(side, dir).normalize();
        if (face.dot(normal) < 0) face.negate();
        const grid = [], spine = base.clone(), step = dir.clone();
        for (let r = 0; r <= rows; r++) {
            const t = r / rows;
            if (r) spine.addScaledVector(step.copy(dir).addScaledVector(UP, -0.7 * t * t).normalize(), length / rows);
            grid.push([-1, 0, 1].map(k => {
                const p = spine.clone().addScaledVector(side, k * width / 2).addScaledVector(face, (k * k - 0.4) * width * 0.16);
                const n = normal.clone().addScaledVector(side, -k * 0.45).normalize();
                return [p, n, uv((k + 1) / 2, 1 - t), light(p) * (k ? 1 : 0.9), 0.3 * t + 0.7 * swing(p)];
            }));
        }
        for (let r = 0; r < rows; r++)
            for (let k = 0; k < 2; k++) {
                const c = [grid[r][k], grid[r][k + 1], grid[r + 1][k + 1], grid[r + 1][k]];
                quad(b, c.map(x => x[0]), c.map(x => x[1]), c.map(x => x[2]), c.map(x => x[3]), c.map(x => x[4]));
            }
    }

    // one tube through all points, so that there is no gap where it bends or gets thinner
    function limb(points, radii, sides = radii[0] > 0.05 ? 8 : 5, b = bin('bark', '')) {
        let a = null, run = 0;
        const rings = points.map((point, k) => {
            const along = points[Math.min(k + 1, points.length - 1)].clone().sub(points[Math.max(k - 1, 0)]).normalize();
            a ??= new THREE.Vector3().crossVectors(along, Math.abs(along.y) < 0.9 ? UP : v(1, 0, 0)).normalize();
            a.addScaledVector(along, -a.dot(along)).normalize();
            const c = new THREE.Vector3().crossVectors(along, a);
            if (k) run += point.distanceTo(points[k - 1]);
            return Array.from({ length: sides + 1 }, (_, i) => {
                const t = i / sides * Math.PI * 2, n = a.clone().multiplyScalar(Math.cos(t)).addScaledVector(c, Math.sin(t));
                return [point.clone().addScaledVector(n, radii[k]), n, [i / sides * radii[0] * 6, run]];
            });
        });
        for (let k = 0; k < rings.length - 1; k++)
            for (let i = 0; i < sides; i++) {
                const corners = [rings[k][i], rings[k][i + 1], rings[k + 1][i + 1], rings[k + 1][i]];
                for (const j of [0, 1, 2, 0, 2, 3]) push(b, corners[j][0], corners[j][1], corners[j][2], 1, b.kind === 'bark' ? 0 : swing(corners[j][0]));
            }
    }

    const stick = (from, to, thick, thin, sides) => limb([from, to], [thick, thin], sides);

    // a bent limb that forks into thinner ones
    function branch(from, to, thick, forks, rnd, spread = 1.4) {
        const bend = from.clone().lerp(to, 0.5).add(v(rnd() - 0.5, rnd() - 0.3, rnd() - 0.5).multiplyScalar(from.distanceTo(to) * 0.22));
        limb([from, bend, to], [thick, thick * 0.78, thick * 0.5]);
        if (!forks) return;
        const reach = from.distanceTo(to) * 0.6;
        for (let i = 0; i < 3; i++) {
            const start = i ? bend.clone().lerp(to, rnd() * 0.8) : to;
            const end = start.clone().add(to.clone().sub(from).normalize().multiplyScalar(0.7)
                .add(v(rnd() - 0.5, rnd() - 0.3, rnd() - 0.5).multiplyScalar(spread)).normalize().multiplyScalar(reach * (0.6 + rnd() * 0.5)));
            branch(start, end, Math.max(thick * 0.45, 0.006), forks - 1, rnd, spread);
        }
    }

    const randomDirection = rnd => {
        const y = rnd() * 2 - 1, t = rnd() * Math.PI * 2, ring = Math.sqrt(1 - y * y);
        return v(ring * Math.cos(t), y, ring * Math.sin(t));
    };
    const across = dir => new THREE.Vector3().crossVectors(dir, Math.abs(dir.y) < 0.95 ? UP : v(1, 0, 0)).normalize();

    // A crown: round lobes of twigs around a centre; shading darkens the inside like a real crown.
    // Bushes have rounder lobes that reach down to the ground.
    function crown(item, leaves, centre, radius, tall, lobes, perLobe, twigLength, rnd, limbs, bush = true) {
        const petals = item.bloom;
        const scale = v(1 / radius, 1 / tall, 1 / radius);
        const outward = p => p.clone().sub(centre).multiply(scale).normalize();
        const light = p => {
            const d = p.clone().sub(centre).multiply(scale), depth = clamp(d.length(), 0, 1.15);
            return clamp(0.3 + 0.75 * Math.pow(depth, 1.55) + 0.12 * d.y, 0.25, 1.15);
        };
        for (let l = 0; l < lobes; l++) {
            const dir = randomDirection(rnd);
            dir.y = bush ? dir.y * 0.6 : dir.y * 0.7 + 0.15;
            const size = bush ? 0.5 + rnd() * 0.2 : 0.42 + rnd() * 0.18, away = bush ? 0.45 : 0.5;
            const middle = centre.clone().add(v(dir.x * radius * away, dir.y * tall * away, dir.z * radius * away));
            const lobe = v(radius * size, tall * size, radius * size);
            limbs(middle);
            const tint = 0.88 + rnd() * 0.24;
            for (let i = 0; i < perLobe; i++) {
                const out = randomDirection(rnd), deep = 0.5 + 0.5 * Math.sqrt(rnd());
                if (bush && out.y < -0.5) out.y = -out.y * 0.3;
                const spot = middle.clone().add(v(out.x * lobe.x * deep, out.y * lobe.y * deep, out.z * lobe.z * deep));
                if (bush) spot.y = Math.max(spot.y, centre.y - tall * 0.95);
                const normal = outward(spot).multiplyScalar(0.75).addScaledVector(out, 0.25).addScaledVector(UP, 0.18).normalize();
                const grow = out.clone().addScaledVector(randomDirection(rnd), 0.7).addScaledVector(UP, bush ? 0.3 : 0).normalize();
                const side = across(grow).applyAxisAngle(grow, (rnd() - 0.5) * 2.4);
                const length = twigLength * (0.75 + rnd() * 0.5), own = rnd() * 0.15 + tint;
                const start = spot.clone().addScaledVector(grow, -length * 0.35);
                if (leaves) card(leaves, start, grow, side, length, length * 0.85, normal, p => light(p) * own, cell(i % 4, 2, 2));
                if (petals && (!leaves || rnd() < 0.3))
                {
                    const type = shapeOf(item, BLOSSOM), wide = { [CLUSTER]: 0.66, [SPIKE]: 0.34, [STAR]: 0.3, [ROSE]: 0.4, [ANEMONE]: 0.38, [TULIP]: 0.42 }[type] ?? 0.44;
                    // panicles stand up, those of climbers hang down
                    const tilt = type !== SPIKE ? normal.clone().add(out).normalize()
                        : item.shape === 'Climber' ? nod(rnd, 0.3).negate() : nod(rnd, 0.6);
                    head(item.bloom, spot.clone().addScaledVector(out, length * 0.2), length * wide, type, rnd, tilt, light(spot) * 0.4 + 0.65);
                }
            }
        }
    }

    function pick(item, shape) {
        const list = SUITS[shape] ?? SUITS.Perennial;
        return list[hash(`${item.name ?? ''}${item.leaf ?? ''}${item.shape}`) % list.length];
    }

    function tree(item, base, size, height, rnd) {
        const up = h => v(base.x, base.y + h, base.z);
        const radius = size / 2, tall = clamp(height * 0.36, 0.6, radius * 1.05);
        const centre = up(height - tall), thick = size * 0.035 + 0.035;
        const fork = up(Math.max(height - tall * 1.8, height * 0.28)).add(v((rnd() - 0.5) * size * 0.06, 0, (rnd() - 0.5) * size * 0.06));
        limb([base, base.clone().lerp(fork, 0.08), base.clone().lerp(fork, 0.5), fork, centre.clone().lerp(up(height), 0.3)],
            [thick * 1.7, thick * 1.3, thick * 1.1, thick * 0.95, thick * 0.3], 10);
        const bare = !item.leaf, detail = item.detail ?? 1;
        const lobes = clamp(Math.round(size * 1.6), 4, 9);
        const leaves = item.leaf && bin('twigs', item.leaf, pick(item, 'Tree'));
        const perLobe = Math.round(clamp(size * 55, 90, 220) * detail * detail * 0.9);
        crown(item, leaves, centre, radius, tall, lobes, perLobe, clamp(size * 0.16, 0.32, 0.8) / detail, rnd, middle => {
            const from = fork.clone().lerp(centre, rnd() * 0.5);
            branch(from, middle, thick * 0.55, bare ? (detail < 1 ? 2 : 3) : 1, rnd, bare ? 1.6 : 1.2);
        }, false);
    }

    function shrub(item, base, size, height, rnd) {
        const up = h => v(base.x, base.y + h, base.z);
        const radius = size / 2, tall = height / 2, centre = up(tall * 1.02);
        const near = r => v(base.x + (rnd() - 0.5) * r, base.y, base.z + (rnd() - 0.5) * r);
        const leaves = item.leaf && bin('twigs', item.leaf, pick(item, 'Shrub'));
        const lobes = clamp(Math.round(size * 2.2), 3, 7);
        crown(item, leaves, centre, radius, tall, lobes, Math.round(clamp(size * height * 85, 55, 320) / lobes),
            clamp(Math.min(size, height) * 0.32, 0.2, 0.5), rnd,
            middle => branch(near(radius * 0.4), middle, 0.012 + size * 0.008, item.leaf ? 1 : 2, rnd, 1.3));
    }

    function conifer(item, base, size, height, rnd) {
        const up = h => v(base.x, base.y + h, base.z);
        const radius = size / 2, green = bin('needles', item.leaf ?? '#5b4a36'), detail = item.detail ?? 1;
        stick(base, up(height * 0.97), size * 0.04 + 0.03, 0.01);
        const tiers = clamp(Math.round(height * 7 * detail), 10, 60);
        for (let t = 0; t < tiers; t++) {
            const k = (t + rnd() * 0.5) / tiers, y = height * (0.1 + k * 0.86), reach = radius * Math.pow(1 - k, 0.85) * (0.85 + rnd() * 0.3);
            const whorl = 5 + Math.floor(rnd() * 3), turn = rnd() * 6.3;
            for (let w = 0; w < whorl; w++) {
                const a = turn + w * Math.PI * 2 / whorl + (rnd() - 0.5) * 0.4;
                const out = v(Math.cos(a), 0, Math.sin(a)), from = up(y);
                const to = from.clone().addScaledVector(out, reach).addScaledVector(UP, -reach * 0.3);
                stick(from, to, 0.012 + reach * 0.01, 0.004, 4);
                const cards = Math.max(2, Math.round(reach * detail / 0.17));
                for (let c = 0; c < cards; c++) {
                    const f = c / cards, at = from.clone().lerp(to, f * 0.85);
                    const grow = out.clone().addScaledVector(UP, -0.2 + rnd() * 0.3).applyAxisAngle(UP, (rnd() - 0.5) * 0.8).normalize();
                    const side = new THREE.Vector3().crossVectors(UP, grow).normalize().applyAxisAngle(grow, (rnd() - 0.5) * 0.8);
                    const normal = out.clone().multiplyScalar(0.6).addScaledVector(UP, 0.8).normalize();
                    const length = clamp(reach * 0.75, 0.25, 0.7) * (0.8 + rnd() * 0.4) / detail;
                    const shade = (p) => clamp(0.35 + 0.8 * (p.distanceTo(up(p.y - base.y)) / Math.max(radius * (1 - k), 0.2)), 0.3, 1.1) * (0.9 + 0.2 * k);
                    card(green, at, grow, side, length, length * 0.9, normal, shade, cell(Math.floor(rnd() * 4), 2, 2));
                }
            }
        }
        if (item.bloom) crown(item, null, up(height * 0.5), radius * 0.8, height * 0.35, 3, 8, 0.2, rnd, () => { });
    }

    // a narrow leaf that rises from the ground and bends over
    function blade(b, root, height, lean, width, rnd, light = 1) {
        const turn = rnd() * Math.PI * 2, out = v(Math.cos(turn), 0, Math.sin(turn)), side = v(-out.z, 0, out.x);
        const spot = t => root.clone().addScaledVector(out, lean * t * t).addScaledVector(UP, height * (t - 0.18 * t * t * t));
        const lit = out.clone().multiplyScalar(0.3).add(UP).normalize();
        for (let i = 0; i < 4; i++) {
            const [s, t] = [i / 4, (i + 1) / 4];
            const [w0, w1] = [width * (1 - s * 0.8), width * (1 - t * 0.9)];
            quad(b, [spot(s).addScaledVector(side, -w0), spot(s).addScaledVector(side, w0),
                spot(t).addScaledVector(side, w1), spot(t).addScaledVector(side, -w1)], [lit, lit, lit, lit],
                [[0, s], [1, s], [1, t], [0, t]], [s, s, t, t].map(x => light * (0.45 + 0.6 * x)));
        }
        return spot(1);
    }

    // the bloom shape the catalog names for this plant
    const shapeOf = (item, otherwise) => item.flower?.toLowerCase() ?? otherwise;

    const heartOf = (color, type) => {
        // the trumpet of a daffodil is deeper than its petals
        if (type === TRUMPET) return '#f2a01c';
        const hsl = new THREE.Color(color).getHSL({}, THREE.SRGBColorSpace);
        return hsl.h > 0.08 && hsl.h < 0.19 && hsl.s > 0.5 ? '#6b4318' : '#e9b51f';
    };

    // a flower of the given width at a spot, facing along tilt
    function head(color, at, size, type, rnd, tilt, light = 1) {
        const shape = flower(type, Math.floor(rnd() * 3));
        const turn = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, tilt)
            .multiply(new THREE.Quaternion().setFromAxisAngle(UP, rnd() * 6.3)));
        const own = light * (0.9 + rnd() * 0.18), half = size / 2;
        for (const [part, tone] of [[shape.petals, color], [shape.heart, heartOf(color, type)]]) {
            if (!part.length) continue;
            const b = bin('petals', tone);
            for (const [p, n, shade] of part) {
                const spot = p.clone().multiplyScalar(half).applyMatrix4(turn).add(at);
                push(b, spot, n.clone().applyMatrix4(turn), [0, 0], shade * own, swing(spot));
            }
        }
    }

    const nod = (rnd, much) => v((rnd() - 0.5) * much, 1, (rnd() - 0.5) * much).normalize();

    // a bent green stem from the ground; returns its tip and the points it runs through
    function stem(b, root, height, lean, thick, rnd) {
        const turn = rnd() * Math.PI * 2, out = v(Math.cos(turn), 0, Math.sin(turn));
        const points = [0, 0.33, 0.66, 1].map(t => root.clone().addScaledVector(out, lean * t * t).addScaledVector(UP, height * t));
        limb(points, [thick, thick * 0.85, thick * 0.7, thick * 0.55], 5, b);
        return points;
    }
    const along = (points, t) => {
        const k = Math.min(points.length - 2, Math.floor(t * (points.length - 1)));
        return points[k].clone().lerp(points[k + 1], t * (points.length - 1) - k);
    };

    // a single leaf standing out from a spot towards the angle a
    function leafAt(b, at, a, rise, length, broad, rnd, light) {
        const out = v(Math.cos(a), rise, Math.sin(a)).normalize();
        card(b, at, out, across(out), length, length * broad, out.clone().add(UP.clone().multiplyScalar(2)).normalize(),
            light, cell(Math.floor(rnd() * 4), 2, 2), 3);
    }

    function perennial(item, base, size, height, rnd) {
        const r = size / 2, bulb = item.shape === 'Bulb', grass = item.shape === 'Grass';
        const kind = hash(`${item.name ?? ''}${item.bloom ?? ''}${item.leaf ?? ''}`);
        const near = radius => v(base.x + (rnd() - 0.5) * radius * 2, base.y, base.z + (rnd() - 0.5) * radius * 2);
        const blades = bin('blades', item.leaf ?? '#8a7a55');
        const green = bin('stems', item.leaf ?? '#8a7a55');
        const type = shapeOf(item, bulb ? [TULIP, TULIP, BALL, BELL][kind % 4] : [DAISY, ROSE, CLUSTER, SPIKE, ANEMONE, CLUSTER][kind % 6]);
        const lit = p => 0.55 + 0.55 * (p.y - base.y) / height;
        if (grass) {
            for (let i = 0; i < 130; i++) {
                const tip = blade(blades, near(r * 0.15), height * (0.5 + rnd() * 0.5), r * (0.2 + rnd()), 0.007, rnd);
                if (item.bloom && i % 9 === 0) head(item.bloom, tip, height * 0.22, shapeOf(item, PLUME), rnd, nod(rnd, 0.6));
            }
            return;
        }
        if (bulb) {
            for (let i = 0; i < 10; i++) blade(blades, near(r * 0.2), height * (0.35 + rnd() * 0.45), r * (0.3 + rnd() * 0.5), 0.02, rnd);
            for (let i = 0; i < (item.bloom ? 6 : 0); i++) {
                const points = stem(green, near(r * 0.45), height * (0.75 + rnd() * 0.3), r * 0.15, 0.007, rnd);
                const wide = type === TULIP ? 0.085 : type === BALL || type === TRUMPET ? 0.1 : 0.14;
                head(item.bloom, points[3], wide * (0.85 + rnd() * 0.3) + r * 0.03, type, rnd, nod(rnd, 0.25));
            }
            return;
        }
        // a rosette of leaves below leafy stems that carry the flowers
        const leaf = item.leaf && bin('singles', item.leaf, pick(item, 'Perennial'));
        if (leaf)
            for (let i = 0; i < 18; i++) {
                const length = clamp(height * 0.4, 0.08, 0.28) * (0.7 + rnd() * 0.5);
                leafAt(leaf, near(r * 0.18), i * 2.4, 0.35 + rnd() * 0.9, length, 0.55, rnd, lit);
            }
        const count = Math.round(6 + r * 9);
        for (let i = 0; i < count; i++) {
            const tall = height * (0.7 + rnd() * 0.35) * (type === SPIKE ? 0.72 : 1);
            const points = stem(green, near(r * 0.3), tall, r * (0.1 + rnd() * 0.35), 0.006, rnd);
            for (let k = 0; leaf && k < 6; k++) {
                const t = 0.12 + k * 0.12;
                leafAt(leaf, along(points, t), k * 2.4 + i, 0.25 + rnd() * 0.5,
                    clamp(height * 0.22, 0.05, 0.14) * (1.15 - t * 0.6), 0.5, rnd, lit);
            }
            if (!item.bloom) continue;
            // tall plants like sunflowers carry larger heads
            const wide = ({ [CLUSTER]: 0.15, [ANEMONE]: 0.1, [STAR]: 0.07 }[type] ?? 0.11) * Math.max(1, height) + r * 0.05;
            head(item.bloom, points[3], wide * (0.8 + rnd() * 0.4), type, rnd, nod(rnd, type === SPIKE ? 0.2 : 0.7));
            // a bud or a second, smaller flower on a side stem
            if (type !== SPIKE && rnd() < 0.6) {
                const from = along(points, 0.55 + rnd() * 0.25), a = rnd() * 6.3;
                const to = from.clone().add(v(Math.cos(a) * 0.07, height * 0.18, Math.sin(a) * 0.07));
                limb([from, from.clone().lerp(to, 0.5).add(v(Math.cos(a) * 0.02, 0, Math.sin(a) * 0.02)), to], [0.004, 0.0035, 0.003], 4, green);
                head(item.bloom, to, wide * 0.55, type, rnd, nod(rnd, 0.9), 0.95);
            }
        }
    }

    function groundCover(item, base, size, height, rnd) {
        const r = size / 2, leaf = item.leaf && bin('singles', item.leaf, pick(item, 'GroundCover'));
        const count = clamp(Math.round(size * size * 90), 24, 200);
        for (let i = 0; i < count; i++) {
            const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * r;
            const root = v(base.x + Math.cos(a) * d, base.y + 0.01, base.z + Math.sin(a) * d);
            const length = Math.max(height, 0.1) * (0.65 + rnd() * 0.55);
            if (leaf) leafAt(leaf, root, a + (rnd() - 0.5) * 2, 0.35 + rnd() * 0.7, length, 0.75, rnd, p => 0.65 + (p.y - base.y) * 2.5 - d / r * 0.1);
            if (item.bloom && i % 2 === 0)
                head(item.bloom, root.clone().add(v(0, height * (0.55 + rnd() * 0.45), 0)), 0.065 + rnd() * 0.025, shapeOf(item, STAR), rnd,
                    nod(rnd, shapeOf(item, STAR) === SPIKE ? 0.2 : 0.6));
        }
    }

    function climber(item, base, size, height, rnd) {
        const up = h => v(base.x, base.y + h, base.z);
        stick(base, up(height), 0.025, 0.012);
        const leaves = item.leaf && bin('twigs', item.leaf, pick(item, 'Climber'));
        crown(item, leaves, up(height * 0.55), size * 0.45, height * 0.5, 4, 24, 0.3, rnd, middle => branch(up(middle.y - base.y - 0.3), middle, 0.012, 0, rnd));
    }

    function add(item, base, size, height, rnd) {
        [ground, tall] = [base.y, Math.max(height, 0.4)];
        switch (item.shape) {
            case 'Tree': return tree(item, base, size, height, rnd);
            case 'Shrub': return shrub(item, base, size, height, rnd);
            case 'Conifer': return conifer(item, base, size, height, rnd);
            case 'Climber': return climber(item, base, size, height, rnd);
            case 'GroundCover': return groundCover(item, base, size, height, rnd);
            default: return perennial(item, base, size, height, rnd);
        }
    }

    function material({ kind, color, picture }) {
        if (kind === 'bark')
            return new THREE.MeshStandardMaterial({ map: kit.bark, normalMap: kit.barkRelief, roughness: 1, vertexColors: true });
        const tint = new THREE.Color(color), textured = kind !== 'blades' && kind !== 'stems' && kind !== 'petals';
        if (textured) tint.multiplyScalar(1 / GREY_LINEAR);
        // leaves and petals let some light through
        const glow = night ? 0.004 : kind === 'petals' ? 0.1 : 0.03;
        const map = !textured ? null : kind === 'twigs' || kind === 'singles' ? kit[kind][picture] : kit[kind];
        const m = new THREE.MeshStandardMaterial({
            color: tint, map, roughness: kind === 'petals' ? 0.6 : 0.78, emissive: tint, emissiveMap: map, emissiveIntensity: glow, vertexColors: true,
            alphaTest: textured ? 0.45 : 0, alphaToCoverage: textured, side: THREE.DoubleSide
        });
        sway(m, kind === 'twigs' ? 0.06 : 0.04, night ? 0 : kind === 'needles' ? 0.25 : kind === 'petals' ? 0.35 : 0.7, true);
        return m;
    }

    return {
        add,
        // a small flower in the grass
        strew(color, at, size, rnd) {
            [ground, tall] = [at.y - 0.3, 1];
            head(color, at, size, STAR, rnd, nod(rnd, 0.5));
        },
        into(parent) {
            for (const b of bins.values()) {
                if (!b.position.length) continue;
                const geometry = new THREE.BufferGeometry();
                for (const [name, size, source] of [['position', 3, 'position'], ['normal', 3, 'normal'], ['uv', 2, 'uv'], ['color', 3, 'color3'], ['sway', 1, 'sway']])
                    geometry.setAttribute(name, new THREE.Float32BufferAttribute(b[source], size));
                parent.add(new THREE.Mesh(geometry, material(b)));
            }
        }
    };
}
