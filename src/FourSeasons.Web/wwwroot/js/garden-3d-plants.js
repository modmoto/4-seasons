import * as THREE from '../lib/three/three.module.js';
import { sway } from './garden-3d-wind.js';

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
// cells of the flower picture
const DAISY = 0, CUP = 1, CLUSTER = 2, SPIKE = 3, BLOSSOM = 4, PLUME = 5, STAR = 6, BELL = 7;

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

function petal(g, length, width, light) {
    const gradient = g.createLinearGradient(0, 0, 0, -length);
    gradient.addColorStop(0, `rgb(${light - 70},${light - 70},${light - 70})`);
    gradient.addColorStop(0.35, `rgb(${light},${light},${light})`);
    gradient.addColorStop(1, `rgb(${light - 15},${light - 15},${light - 15})`);
    g.fillStyle = gradient;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(width, -length * 0.3, width * 0.8, -length, 0, -length);
    g.bezierCurveTo(-width * 0.8, -length, -width, -length * 0.3, 0, 0);
    g.fill();
}

function bloom(g, x, y, r, petals, width, rnd, heart = 0.22) {
    g.save();
    g.translate(x, y);
    g.rotate(rnd() * 6.3);
    for (let i = 0; i < petals; i++) {
        g.rotate(Math.PI * 2 / petals);
        petal(g, r, width * r, 228 + Math.floor(rnd() * 27));
    }
    g.fillStyle = 'rgb(95,85,60)';
    g.beginPath();
    g.arc(0, 0, r * heart, 0, 7);
    g.fill();
    g.restore();
}

function flowerCell(g, i, rnd) {
    switch (i) {
        case DAISY: bloom(g, 128, 128, 118, 18, 0.13, rnd, 0.26); break;
        case CUP: bloom(g, 128, 128, 115, 6, 0.55, rnd, 0.16); break;
        case CLUSTER: for (let k = 0; k < 40; k++) {
            const a = rnd() * 6.3, d = Math.sqrt(rnd()) * 95;
            bloom(g, 128 + Math.cos(a) * d, 128 + Math.sin(a) * d * 0.8, 16 + rnd() * 8, 5, 0.6, rnd);
        } break;
        case SPIKE: for (let k = 0; k < 46; k++) {
            const t = k / 46, w = 34 * (1 - t * 0.7);
            bloom(g, 128 + (rnd() - 0.5) * w * 2, 250 - t * 240, 15 * (1 - t * 0.5) + rnd() * 4, 5, 0.6, rnd);
        } break;
        case BLOSSOM: for (let k = 0; k < 9; k++) {
            const a = rnd() * 6.3, d = Math.sqrt(rnd()) * 80;
            bloom(g, 128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 30 + rnd() * 12, 5, 0.75, rnd, 0.2);
        } break;
        case PLUME: {
            g.strokeStyle = 'rgb(225,225,225)';
            for (let k = 0; k < 160; k++) {
                const t = rnd(), x = 128 + (rnd() - 0.5) * 70 * Math.sin(t * Math.PI), y = 250 - t * 240;
                g.lineWidth = 1 + rnd() * 2;
                g.beginPath();
                g.moveTo(128, y + 10);
                g.lineTo(x, y);
                g.stroke();
            }
            break;
        }
        case STAR: for (let k = 0; k < 14; k++)
            bloom(g, 20 + rnd() * 216, 20 + rnd() * 216, 18 + rnd() * 8, 5, 0.5, rnd); break;
        default: for (let k = 0; k < 7; k++) { // bells hanging from an arching stalk
            const x = 40 + k * 28, y = 60 + Math.pow((k - 3) / 3, 2) * -30 + 60;
            g.save();
            g.translate(x, y);
            petal(g, -40, 0.7, 240);
            g.restore();
        }
    }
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
        needles: atlas(2, 2, (g, i) => single(g, rnd, i < 2 ? sheets.fir : needles)),
        flowers: atlas(4, 2, (g, i) => flowerCell(g, i, rnd))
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

    // a card that grows from its base along dir and droops a little at its end
    function card(b, base, dir, side, length, width, normal, light, uv) {
        const droop = dir.clone().addScaledVector(UP, -0.35).normalize();
        const mid = base.clone().addScaledVector(dir, length * 0.5), tip = mid.clone().addScaledVector(droop, length * 0.5);
        const rows = [[base, 1], [mid, 0.5], [tip, 0]];
        for (let r = 0; r < 2; r++) {
            const [a, va] = rows[r], [c, vc] = rows[r + 1];
            const corners = [a.clone().addScaledVector(side, -width / 2), a.clone().addScaledVector(side, width / 2),
                c.clone().addScaledVector(side, width / 2), c.clone().addScaledVector(side, -width / 2)];
            quad(b, corners, corners.map(() => normal), [uv(0, va), uv(1, va), uv(1, vc), uv(0, vc)], corners.map(light),
                corners.map((p, i) => 0.3 * (1 - (i < 2 ? va : vc)) + 0.7 * swing(p)));
        }
    }

    // one tube through all points, so that there is no gap where it bends or gets thinner
    function limb(points, radii, sides = radii[0] > 0.05 ? 8 : 5) {
        const b = bin('bark', '');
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
                for (const j of [0, 1, 2, 0, 2, 3]) push(b, corners[j][0], corners[j][1], corners[j][2], 1);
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
        const flowers = item.bloom && bin('flowers', item.bloom);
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
                if (flowers && (!leaves || rnd() < 0.3))
                    card(flowers, spot.clone().addScaledVector(out, length * 0.12), grow, side, length * 0.58, length * 0.58,
                        normal, p => light(p) * 0.45 + 0.6, cell(BLOSSOM, 4, 2));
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
        crown(item, leaves, centre, radius, tall, lobes, Math.round(clamp(size * height * 70, 45, 260) / lobes),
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

    // a flower head on top of a stalk: two crossed cards, tipped towards the light
    function head(b, at, size, type, rnd, upright = false) {
        const tilt = upright ? v(0, 1, 0) : v(rnd() - 0.5, 1.4, rnd() - 0.5).normalize();
        const uv = cell(type, 4, 2), lit = tilt.clone().addScaledVector(UP, 0.5).normalize();
        if (type === SPIKE || type === PLUME || type === BELL) {
            const turn = rnd() * Math.PI;
            for (const a of [turn, turn + Math.PI / 2]) {
                const side = v(Math.cos(a), 0, Math.sin(a));
                card(b, at.clone().addScaledVector(UP, -size * 0.05), tilt, side, size * 1.6, size * 0.8, lit, () => 1, uv);
            }
            return;
        }
        const a = across(tilt), c = new THREE.Vector3().crossVectors(tilt, a);
        const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) =>
            at.clone().addScaledVector(a, x * size / 2).addScaledVector(c, y * size / 2));
        quad(b, corners, corners.map(() => lit), [uv(0, 1), uv(1, 1), uv(1, 0), uv(0, 0)], [1, 1, 1, 1]);
        if (type === CUP) {
            // the petals stand up around the middle
            for (let i = 0; i < 3; i++) {
                const side = a.clone().applyAxisAngle(tilt, i * Math.PI / 3);
                card(b, at, tilt, side, size * 0.45, size * 0.6, lit, () => 0.95, cell(CUP, 4, 2));
            }
        }
    }

    function perennial(item, base, size, height, rnd) {
        const r = size / 2, bulb = item.shape === 'Bulb', grass = item.shape === 'Grass';
        const kind = hash(`${item.name ?? ''}${item.bloom ?? ''}${item.leaf ?? ''}`);
        const near = radius => v(base.x + (rnd() - 0.5) * radius * 2, base.y, base.z + (rnd() - 0.5) * radius * 2);
        const blades = bin('blades', item.leaf ?? '#8a7a55');
        const flowers = item.bloom && bin('flowers', item.bloom);
        const type = grass ? PLUME : bulb ? [CUP, CUP, STAR, BELL][kind % 4] : [DAISY, CUP, CLUSTER, SPIKE, DAISY, CLUSTER][kind % 6];
        if (grass) {
            for (let i = 0; i < 110; i++) {
                const tip = blade(blades, near(r * 0.15), height * (0.5 + rnd() * 0.5), r * (0.2 + rnd()), 0.007, rnd);
                if (flowers && i % 8 === 0) head(flowers, tip, height * 0.25, PLUME, rnd);
            }
            return;
        }
        if (bulb) {
            for (let i = 0; i < 8; i++) blade(blades, near(r * 0.2), height * (0.35 + rnd() * 0.4), r * (0.3 + rnd() * 0.4), 0.014, rnd);
            for (let i = 0; i < (flowers ? 5 : 0); i++) {
                const tip = blade(blades, near(r * 0.3), height * (0.8 + rnd() * 0.25), r * 0.1, 0.004, rnd);
                head(flowers, tip, 0.07 + r * 0.05, type, rnd, type === CUP);
            }
            return;
        }
        // leafy stalks around a clump of leaves
        const leaf = item.leaf && bin('singles', item.leaf, pick(item, 'Perennial'));
        const stalks = item.leaf && bin('twigs', item.leaf, pick(item, 'Perennial'));
        if (leaf)
            for (let i = 0; i < 12; i++) {
                const a = rnd() * 6.3, out = v(Math.cos(a), 0.6 + rnd() * 0.6, Math.sin(a)).normalize();
                const length = Math.min(0.3, height * 0.45) * (0.7 + rnd() * 0.5);
                card(leaf, near(r * 0.15), out, across(out), length, length * 0.6, out.clone().add(UP).normalize(),
                    p => 0.55 + 0.5 * (p.y - base.y) / height, cell(i % 4, 2, 2));
            }
        const count = Math.round(5 + r * 8);
        for (let i = 0; i < count; i++) {
            const root = near(r * 0.25), grow = v((rnd() - 0.5) * 0.7, 1, (rnd() - 0.5) * 0.7).normalize();
            const length = height * (0.7 + rnd() * 0.35);
            if (stalks) card(stalks, root, grow, across(grow).applyAxisAngle(grow, rnd() * 3), length, length * 0.55,
                grow.clone().multiplyScalar(0.5).add(UP).normalize(), p => 0.5 + 0.6 * (p.y - base.y) / height, cell(i % 4, 2, 2));
            if (flowers) head(flowers, root.clone().addScaledVector(grow, length * 0.92),
                (type === SPIKE ? 0.12 : 0.09) + r * 0.06 * (0.8 + rnd() * 0.4), type, rnd);
        }
    }

    function groundCover(item, base, size, height, rnd) {
        const r = size / 2, leaf = item.leaf && bin('singles', item.leaf, pick(item, 'GroundCover'));
        const flowers = item.bloom && bin('flowers', item.bloom);
        const count = clamp(Math.round(size * size * 70), 16, 160);
        for (let i = 0; i < count; i++) {
            const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * r;
            const root = v(base.x + Math.cos(a) * d, base.y + 0.01, base.z + Math.sin(a) * d);
            const out = v(Math.cos(a + (rnd() - 0.5)), 0.35 + rnd() * 0.5, Math.sin(a + (rnd() - 0.5))).normalize();
            const length = Math.max(height, 0.1) * (0.8 + rnd() * 0.6);
            if (leaf) card(leaf, root, out, across(out), length, length * 0.7, UP, p => 0.6 + 0.4 * (1 - d / r) * 0.3 + (p.y - base.y) * 2, cell(i % 4, 2, 2));
            if (flowers && i % 3 === 0) head(flowers, root.clone().add(v(0, height * (0.6 + rnd() * 0.5), 0)), 0.12, STAR, rnd, true);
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
        const tint = new THREE.Color(color), textured = kind !== 'blades';
        if (textured) tint.multiplyScalar(1 / GREY_LINEAR);
        // leaves and petals let some light through
        const glow = night ? 0.004 : kind === 'flowers' ? 0.12 : 0.03;
        const map = !textured ? null : kind === 'twigs' || kind === 'singles' ? kit[kind][picture] : kit[kind];
        const m = new THREE.MeshStandardMaterial({
            color: tint, map, roughness: 0.78, emissive: tint, emissiveMap: map, emissiveIntensity: glow, vertexColors: true,
            alphaTest: textured ? 0.45 : 0, alphaToCoverage: textured, side: THREE.DoubleSide
        });
        sway(m, kind === 'twigs' ? 0.06 : 0.04, night ? 0 : kind === 'needles' ? 0.25 : 0.7, true);
        return m;
    }

    return {
        add,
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
