import * as THREE from '../lib/three/three.module.js';

const UP = new THREE.Vector3(0, 1, 0);
const v = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
// pictures are brought to this grey, so that the colour of a species comes out as it is
const GREY = 200, GREY_LINEAR = new THREE.Color().setRGB(GREY / 255, 0, 0, THREE.SRGBColorSpace).r;

const image = file => new THREE.ImageLoader().loadAsync(new URL(`../textures/${file}.jpg`, import.meta.url).href);

function canvas(size) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    return [c, c.getContext('2d', { willReadFrequently: true })];
}

// cuts the leaves out of a photo with its separate mask, as grey pictures
function cutOut(colour, mask) {
    const [c, g] = canvas(colour.width), [, m] = canvas(colour.width);
    g.drawImage(colour, 0, 0);
    m.drawImage(mask, 0, 0, colour.width, colour.width);
    const picture = g.getImageData(0, 0, c.width, c.width), alpha = m.getImageData(0, 0, c.width, c.width).data;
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

// one card shows a whole bunch: parts drawn around the middle
function bunch(rnd, count, draw) {
    const [c, g] = canvas(256);
    for (let i = 0; i < count; i++) {
        const angle = rnd() * Math.PI * 2, away = Math.sqrt(rnd()) * 70;
        g.save();
        g.translate(128 + Math.cos(angle) * away, 128 + Math.sin(angle) * away);
        g.rotate(angle + Math.PI / 2 + (rnd() - 0.5));
        g.filter = `brightness(${0.75 + rnd() * 0.4})`;
        draw(g, i);
        g.restore();
    }
    const data = g.getImageData(0, 0, 256, 256);
    // see-through pixels keep a light colour, otherwise the edges turn dark in the distance
    for (let i = 0; i < data.data.length; i += 4)
        if (data.data[i + 3] < 8) data.data[i] = data.data[i + 1] = data.data[i + 2] = GREY;
    const t = new THREE.DataTexture(new Uint8Array(data.data.buffer), 256, 256);
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.userData.shared = true;
    t.needsUpdate = true;
    return t;
}

function flower(g) {
    for (let i = 0; i < 5; i++) {
        g.rotate(Math.PI * 2 / 5);
        g.fillStyle = `rgb(${GREY + 25 - i * 6}, ${GREY + 25 - i * 6}, ${GREY + 25 - i * 6})`;
        g.beginPath();
        g.ellipse(0, -15, 10, 15, 0, 0, Math.PI * 2);
        g.fill();
    }
    g.fillStyle = '#8a8a8a';
    g.beginPath();
    g.arc(0, 0, 6, 0, Math.PI * 2);
    g.fill();
}

let kit;

// loads the leaf photos and the bark once; until then, or if that fails, plants stay simple shapes
export async function loadPlants(random) {
    const [leaf, leafMask, needle, needleMask, bark, barkRelief] = await Promise.all(
        ['leaf', 'leaf_a', 'needles', 'needles_a', 'bark', 'bark_n'].map(image));
    const leaves = cutOut(leaf, leafMask), needles = cutOut(needle, needleMask);
    const rnd = random(4711), s = leaf.width / 512;
    // where the single leaves lie on the photo
    const blades = [[55, 18, 122, 178], [190, 20, 130, 178], [330, 28, 137, 168], [63, 270, 120, 165], [343, 278, 120, 156]];
    const wood = [bark, barkRelief].map((picture, i) => {
        const t = new THREE.Texture(picture);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        if (!i) t.colorSpace = THREE.SRGBColorSpace;
        t.userData.shared = true;
        t.needsUpdate = true;
        return t;
    });
    kit = {
        leaves: bunch(rnd, 34, (g, i) => {
            const [x, y, w, h] = blades[i % blades.length];
            g.drawImage(leaves, x * s, y * s, w * s, h * s, -24, -36, 48, 66);
        }),
        needles: bunch(rnd, 16, g => g.drawImage(needles, 20 * s, 325 * s, 460 * s, 175 * s, -70, -26, 140, 53)),
        flowers: bunch(rnd, 9, flower),
        bark: wood[0], barkRelief: wood[1]
    };
}

export const plantsLoaded = () => !!kit;

// collects all leaves, flowers and twigs, so that a whole garden needs only a few draw calls
export function planting(night) {
    const bins = new Map();
    const bin = (kind, color) => {
        const key = `${kind} ${color}`;
        if (!bins.has(key)) bins.set(key, { kind, color, position: [], normal: [], uv: [] });
        return bins.get(key);
    };
    const push = (b, p, n, u, w) => {
        b.position.push(p.x, p.y, p.z);
        b.normal.push(n.x, n.y, n.z);
        b.uv.push(u, w);
    };
    // corners counter-clockwise; drawn from both sides with the same light
    const quad = (b, corners, normals, uvs) => {
        for (const i of [0, 1, 2, 0, 2, 3, 2, 1, 0, 3, 2, 0]) push(b, corners[i], normals[i], ...uvs[i]);
    };

    function card(b, centre, size, out, rnd) {
        const facing = v(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().addScaledVector(out, 0.8).normalize();
        const a = new THREE.Vector3().crossVectors(facing, Math.abs(facing.y) < 0.9 ? UP : v(1, 0, 0)).normalize();
        a.applyAxisAngle(facing, rnd() * Math.PI * 2);
        const c = new THREE.Vector3().crossVectors(facing, a);
        const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) =>
            centre.clone().addScaledVector(a, x * size / 2).addScaledVector(c, y * size / 2));
        const lit = out.clone().addScaledVector(UP, 0.35).normalize();
        quad(b, corners, [lit, lit, lit, lit], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    }

    // cards spread through a ball, more of them near the surface
    function cloud(b, centre, radius, tall, count, size, rnd) {
        for (let i = 0; i < count; i++) {
            const y = rnd() * 2 - 1, t = rnd() * Math.PI * 2, ring = Math.sqrt(1 - y * y), deep = 1 - rnd() * rnd() * 0.6;
            const out = v(ring * Math.cos(t), y, ring * Math.sin(t));
            card(b, v(centre.x + out.x * radius * deep, centre.y + out.y * tall * deep, centre.z + out.z * radius * deep),
                size * (0.75 + rnd() * 0.5), out, rnd);
        }
    }

    function stick(from, to, thick, thin) {
        const b = bin('bark', ''), along = to.clone().sub(from), length = along.length();
        along.normalize();
        const a = new THREE.Vector3().crossVectors(along, Math.abs(along.y) < 0.9 ? UP : v(1, 0, 0)).normalize();
        const c = new THREE.Vector3().crossVectors(along, a), sides = thick > 0.06 ? 8 : 5;
        const around = i => a.clone().multiplyScalar(Math.cos(i / sides * Math.PI * 2)).addScaledVector(c, Math.sin(i / sides * Math.PI * 2));
        for (let i = 0; i < sides; i++) {
            const m = around(i), n = around(i + 1);
            const u = i / sides * thick * 6, w = (i + 1) / sides * thick * 6;
            const corners = [from.clone().addScaledVector(m, thick), from.clone().addScaledVector(n, thick),
                to.clone().addScaledVector(n, thin), to.clone().addScaledVector(m, thin)];
            const uvs = [[u, 0], [w, 0], [w, length], [u, length]], normals = [m, n, n, m];
            for (const k of [0, 1, 2, 0, 2, 3]) push(b, corners[k], normals[k], ...uvs[k]);
        }
    }

    // a branch that forks into thinner ones
    function branch(from, to, thick, forks, rnd) {
        const bend = from.clone().lerp(to, 0.55).add(v(rnd() - 0.5, rnd() - 0.3, rnd() - 0.5).multiplyScalar(from.distanceTo(to) * 0.2));
        stick(from, bend, thick, thick * 0.75);
        stick(bend, to, thick * 0.75, thick * 0.4);
        if (!forks) return;
        const reach = from.distanceTo(to) * 0.55;
        for (let i = 0; i < 3; i++) {
            const start = i ? bend.clone().lerp(to, rnd() * 0.8) : to;
            const end = start.clone().add(to.clone().sub(from).normalize().multiplyScalar(0.6)
                .add(v(rnd() - 0.5, rnd() - 0.35, rnd() - 0.5).multiplyScalar(1.6)).normalize().multiplyScalar(reach * (0.7 + rnd() * 0.5)));
            branch(start, end, thick * 0.38, forks - 1, rnd);
        }
    }

    // a narrow leaf that rises from the ground and bends over
    function blade(b, root, height, lean, width, rnd) {
        const turn = rnd() * Math.PI * 2, out = v(Math.cos(turn), 0, Math.sin(turn)), side = v(-out.z, 0, out.x);
        const spot = t => root.clone().addScaledVector(out, lean * t * t).addScaledVector(UP, height * (t - 0.18 * t * t * t));
        const lit = out.clone().multiplyScalar(0.3).add(UP).normalize();
        for (let i = 0; i < 4; i++) {
            const [s, t] = [i / 4, (i + 1) / 4];
            const [w0, w1] = [width * (1 - s * 0.8), width * (1 - t * 0.9)];
            quad(b, [spot(s).addScaledVector(side, -w0), spot(s).addScaledVector(side, w0),
                spot(t).addScaledVector(side, w1), spot(t).addScaledVector(side, -w1)], [lit, lit, lit, lit],
                [[0, s], [1, s], [1, t], [0, t]]);
        }
        return spot(1);
    }

    function add(item, base, size, height, rnd) {
        const r = size / 2, up = h => v(base.x, h, base.z);
        const leaf = item.leaf && bin('leaves', item.leaf), bloom = item.bloom && bin('flowers', item.bloom);
        const near = (radius, h) => v(base.x + (rnd() - 0.5) * radius * 2, h, base.z + (rnd() - 0.5) * radius * 2);
        switch (item.shape) {
            case 'Tree': {
                const tall = Math.min(r, height * 0.42), centre = up(height - tall);
                const fork = up(Math.max(height - tall * 2, height * 0.22)), thick = size * 0.045 + 0.02;
                stick(base, fork, thick * 1.25, thick);
                stick(fork, up(centre.y), thick, thick * 0.45);
                for (let i = 0; i < 6; i++) {
                    const a = i * 2.4 + rnd(), from = fork.clone().lerp(centre, rnd() * 0.7);
                    const to = v(base.x + Math.cos(a) * r * 0.7, centre.y + (rnd() - 0.35) * tall, base.z + Math.sin(a) * r * 0.7);
                    branch(from, to, thick * 0.5, 2, rnd);
                }
                const leafSize = clamp(size * 0.2, 0.22, 0.6), count = clamp(Math.round(size * size * 45), 80, 750);
                if (leaf) cloud(leaf, centre, r, tall, count, leafSize, rnd);
                if (bloom) cloud(bloom, centre, r * 1.02, tall * 1.02, Math.round(count * (leaf ? 0.22 : 0.6)), leafSize * 0.7, rnd);
                break;
            }
            case 'Shrub': {
                const centre = up(height * 0.55), tall = height * 0.45;
                for (let i = 0; i < 7; i++)
                    branch(near(r * 0.15, 0), near(r * 0.55, height * (0.4 + rnd() * 0.25)), 0.012 + size * 0.008, 1, rnd);
                const leafSize = clamp(size * 0.22, 0.14, 0.34), count = clamp(Math.round(size * height * 75), 35, 300);
                if (leaf) cloud(leaf, centre, r, tall, count, leafSize, rnd);
                if (bloom) cloud(bloom, centre, r, tall, Math.round(count * 0.25), leafSize * 0.65, rnd);
                break;
            }
            case 'Conifer': {
                const green = bin('needles', item.leaf ?? '#6b4f36');
                stick(base, up(height * 0.95), size * 0.05, 0.01);
                const count = clamp(Math.round(size * height * 55), 60, 450), leafSize = clamp(size * 0.28, 0.2, 0.55);
                for (let i = 0; i < count; i++) {
                    const t = (i + rnd()) / count, a = i * 2.39996, wide = r * (1 - t * 0.9) * (0.55 + rnd() * 0.45);
                    const out = v(Math.cos(a), 0.25, Math.sin(a)).normalize();
                    card(green, v(base.x + Math.cos(a) * wide, height * (0.08 + t * 0.9), base.z + Math.sin(a) * wide),
                        leafSize * (1 - t * 0.45), out, rnd);
                }
                if (bloom) cloud(bloom, up(height * 0.45), r * 0.7, height * 0.35, 30, 0.14, rnd);
                break;
            }
            case 'Climber': {
                stick(base, up(height), 0.025, 0.012);
                for (let i = 1; i <= 6; i++) {
                    const centre = near(r * 0.25, height * i / 6.4);
                    if (leaf) cloud(leaf, centre, r * 0.6, height / 9, 18, 0.18, rnd);
                    if (bloom) cloud(bloom, centre, r * 0.65, height / 10, 6, 0.14, rnd);
                }
                break;
            }
            case 'GroundCover': {
                const count = clamp(Math.round(size * size * 60), 14, 130);
                for (let i = 0; i < count; i++) {
                    const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * r;
                    const p = v(base.x + Math.cos(a) * d, height * (0.3 + rnd() * 0.6), base.z + Math.sin(a) * d);
                    if (leaf) card(leaf, p, 0.16, UP, rnd);
                    if (bloom && i % 4 === 0) card(bloom, p.clone().add(v(0, 0.04, 0)), 0.11, UP, rnd);
                }
                break;
            }
            case 'Grass': {
                const straw = bin('blades', item.leaf ?? '#c4a969');
                for (let i = 0; i < 90; i++) {
                    const tip = blade(straw, near(r * 0.18, 0), height * (0.55 + rnd() * 0.45), r * (0.2 + rnd()), 0.008, rnd);
                    if (bloom && i % 6 === 0) card(bloom, tip, 0.09, UP, rnd);
                }
                break;
            }
            default: { // perennials and bulbs
                const bulb = item.shape === 'Bulb';
                const green = bin('blades', item.leaf ?? '#8a7a55');
                for (let i = 0; i < (bulb ? 9 : 14); i++)
                    blade(green, near(r * 0.2, 0), height * (0.3 + rnd() * 0.4), r * (0.2 + rnd() * 0.6), bulb ? 0.016 : 0.022, rnd);
                if (leaf && !bulb) cloud(leaf, up(height * 0.25), r * 0.7, height * 0.2, 16, 0.17, rnd);
                for (let i = 0; i < (bloom ? (bulb ? 6 : 9) : 0); i++) {
                    const tip = blade(green, near(r * 0.35, 0), height * (0.75 + rnd() * 0.3), r * 0.25, 0.005, rnd);
                    card(bloom, tip, bulb ? 0.11 : 0.13, UP, rnd);
                }
            }
        }
    }

    function material({ kind, color }) {
        if (kind === 'bark')
            return new THREE.MeshStandardMaterial({ map: kit.bark, normalMap: kit.barkRelief, roughness: 1 });
        const tint = new THREE.Color(color), textured = kind !== 'blades';
        if (textured) tint.multiplyScalar(1 / GREY_LINEAR);
        // leaves and petals let some light through
        const glow = night ? 0.005 : kind === 'flowers' ? 0.16 : 0.07;
        const map = textured ? kit[kind] : null;
        return new THREE.MeshStandardMaterial({
            color: tint, map, roughness: 0.85, emissive: tint, emissiveMap: map, emissiveIntensity: glow,
            alphaTest: textured ? 0.4 : 0, alphaToCoverage: textured
        });
    }

    return {
        add,
        into(parent) {
            for (const b of bins.values()) {
                if (!b.position.length) continue;
                const geometry = new THREE.BufferGeometry();
                for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]])
                    geometry.setAttribute(name, new THREE.Float32BufferAttribute(b[name], size));
                parent.add(new THREE.Mesh(geometry, material(b)));
            }
        }
    };
}
