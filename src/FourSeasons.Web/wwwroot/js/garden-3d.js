import * as THREE from '../lib/three/three.module.js';
import { lighting } from './garden-3d-light.js';
import { dress } from './garden-3d-surfaces.js';
import { loadPlants, plantsLoaded, planting } from './garden-3d-plants.js';
import { loadModels, model } from './garden-3d-models.js';
import { lawn, patches } from './garden-3d-grass.js';

const EYE = 1.6;
// on a flat screen true measures look small, so the surroundings are enlarged
const SIZE = 1.3;
// degrees across the screen: a wider view makes everything look small
const VIEW = 62;
const vertical = aspect => Math.min(55, 2 * Math.atan(Math.tan(VIEW * Math.PI / 360) / aspect) * 180 / Math.PI);
const material = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.92, ...options });
// a material that gets a picture from textures/, see garden-3d-surfaces.js
const skinned = (color, skin, options = {}) => material(color, { ...options, userData: { skin } });
// same picture on every redraw
const random = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const seedOf = id => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 2147483646, 7) + 1;
// world: x east, y up, z south
// height of the ground at a spot of the garden, set for the scene being built
let rise = () => 0;
const at = (x, north, up = 0) => new THREE.Vector3(x, up + rise(x, north), -north);

// between the grid points of the relief; level outside and without one
function heights(relief) {
    if (!relief) return () => 0;
    const { x, y, cell, columns, rows, heights: h } = relief;
    return (east, north) => {
        const c = (east - x) / cell, r = (north - y) / cell;
        if (!(c >= 0 && r >= 0 && c < columns - 1 && r < rows - 1)) return 0;
        const i = Math.floor(c), j = Math.floor(r), fc = c - i, fr = r - j, k = j * columns + i;
        return (h[k] * (1 - fc) + h[k + 1] * fc) * (1 - fr) + (h[k + columns] * (1 - fc) + h[k + columns + 1] * fc) * fr;
    };
}

// cuts a flat piece of ground fine where the relief is and bends it over it
function drape(geometry, relief) {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    const position = flat.getAttribute('position'), uv = flat.getAttribute('uv');
    const west = relief.x, east = relief.x + (relief.columns - 1) * relief.cell;
    const south = relief.y, north = relief.y + (relief.rows - 1) * relief.cell;
    const read = i => [position.getX(i), position.getY(i), position.getZ(i), uv.getX(i), uv.getY(i)];
    // by edge alone, so neighbouring triangles cut a shared edge alike
    const long = (a, b) => {
        const length = Math.hypot(a[0] - b[0], a[2] - b[2]);
        const inside = Math.max(a[0], b[0]) >= west && Math.min(a[0], b[0]) <= east
            && Math.max(-a[2], -b[2]) >= south && Math.min(-a[2], -b[2]) <= north;
        return inside && length > 0.35 ? length : 0;
    };
    const points = [], uvs = [], normals = [];
    const emit = ([x, y, z, s, t]) => {
        const dx = (rise(x + 0.1, -z) - rise(x - 0.1, -z)) / 0.2, dn = (rise(x, -z + 0.1) - rise(x, -z - 0.1)) / 0.2;
        const l = Math.hypot(dx, 1, dn);
        points.push(x, y + rise(x, -z), z);
        uvs.push(s, t);
        normals.push(-dx / l, 1 / l, dn / l);
    };
    const stack = [];
    for (let i = 0; i < position.count; i += 3) stack.push([read(i), read(i + 1), read(i + 2)]);
    while (stack.length) {
        const t = stack.pop();
        const lengths = [long(t[0], t[1]), long(t[1], t[2]), long(t[2], t[0])];
        const longest = Math.max(...lengths);
        if (!longest) { t.forEach(emit); continue; }
        const e = lengths.indexOf(longest), a = t[e], b = t[(e + 1) % 3], c = t[(e + 2) % 3];
        const middle = a.map((value, k) => (value + b[k]) / 2);
        stack.push([a, middle, c], [middle, b, c]);
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    out.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    out.userData.flat = true;
    geometry.dispose();
    return out;
}

const shared = {
    cylinder: new THREE.CylinderGeometry(0.7, 1, 1, 7).translate(0, 0.5, 0),
    cone: new THREE.ConeGeometry(1, 1, 8).translate(0, 0.5, 0),
    ball: new THREE.IcosahedronGeometry(1, 1),
    dot: new THREE.IcosahedronGeometry(1, 0)
};

function mesh(parent, geometry, mat, position, scale) {
    const m = new THREE.Mesh(geometry, mat);
    m.position.copy(position);
    if (scale) m.scale.copy(scale);
    parent.add(m);
    return m;
}
const v = (x, y, z) => new THREE.Vector3(x, y, z);

function area(parent, points, height, mat, lift = 0) {
    const shape = new THREE.Shape(points.map(p => new THREE.Vector2(p.x, p.y)));
    const geometry = height > 0
        ? new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false })
        : new THREE.ShapeGeometry(shape);
    geometry.rotateX(-Math.PI / 2);
    return mesh(parent, geometry, mat, v(0, lift, 0));
}

// gable roof over the rectangle that follows the longest wall
function roof(parent, points, height, mat) {
    let best = 0, ux = 1, uy = 0;
    points.forEach((a, i) => {
        const b = points[(i + 1) % points.length], l = Math.hypot(b.x - a.x, b.y - a.y);
        if (l > best) [best, ux, uy] = [l, (b.x - a.x) / l, (b.y - a.y) / l];
    });
    const along = points.map(p => p.x * ux + p.y * uy), across = points.map(p => p.y * ux - p.x * uy);
    const [a0, a1, c0, c1] = [Math.min(...along), Math.max(...along), Math.min(...across), Math.max(...across)];
    const mid = (c0 + c1) / 2, rise = (c1 - c0) * 0.35;
    const p = (a, c, up) => at(a * ux - c * uy, a * uy + c * ux, up);
    const [A, B, C, D] = [p(a0, c0, height), p(a1, c0, height), p(a1, c1, height), p(a0, c1, height)];
    const R = p(a0, mid, height + rise), S = p(a1, mid, height + rise);
    const geometry = new THREE.BufferGeometry().setFromPoints([A, B, S, A, S, R, C, D, R, C, R, S, D, A, R, B, C, S]);
    geometry.computeVertexNormals();
    mesh(parent, geometry, mat, v(0, 0, 0));
}

function windows(parent, points, height, night) {
    const mat = night ? new THREE.MeshBasicMaterial({ color: '#ffd98a' }) : material('#5f7f99', { roughness: 0.08, metalness: 0.6 });
    points.forEach((a, i) => {
        const b = points[(i + 1) % points.length], length = Math.hypot(b.x - a.x, b.y - a.y);
        for (let s = 1.5; s < length - 1; s += 2.8)
            for (let floor = 1.4; floor < height - 0.6; floor += 2.6) {
                const w = mesh(parent, new THREE.BoxGeometry(1, 1.1, 0.08), mat,
                    at(a.x + (b.x - a.x) * s / length, a.y + (b.y - a.y) * s / length, floor));
                w.rotation.y = Math.atan2(b.y - a.y, b.x - a.x);
            }
    });
}

function flowers(parent, color, count, rnd, centre, radius, flat, size) {
    const dots = new THREE.InstancedMesh(shared.dot, material(color, { emissive: color, emissiveIntensity: 0.15 }), count);
    const m = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
        // on the surface of a ball, squashed as needed
        const u = rnd() * 2 - 1, t = rnd() * Math.PI * 2, r = Math.sqrt(1 - u * u);
        m.makeScale(size, size, size).setPosition(centre.x + radius * r * Math.cos(t),
            centre.y + Math.abs(u) * radius * flat, centre.z + radius * r * Math.sin(t));
        dots.setMatrixAt(i, m);
    }
    parent.add(dots);
}

// grown is null while the leaf photos are missing; then plants are built from simple shapes
function plant(parent, grown, item, x, north, size, height) {
    if (item.hidden) return;
    const rnd = random(seedOf(item.id) + Math.round(x * 100) + Math.round(north * 37));
    if (grown) return grown.add(item, at(x, north), size, height, rnd);
    const r = size / 2, base = at(x, north), leaf = item.leaf && material(item.leaf, { flatShading: true });
    const wood = material('#6b4f36');
    const up = h => v(base.x, h, base.z);
    const twigs = (from, length, count) => {
        for (let i = 0; i < count; i++) {
            const twig = mesh(parent, shared.cylinder, wood, up(from), v(length * 0.03, length * (0.7 + rnd() * 0.5), length * 0.03));
            twig.rotation.set((rnd() - 0.5) * 1.6, 0, (rnd() - 0.5) * 1.6);
        }
    };
    const blobs = (centre, radius, squash) => {
        for (let i = 0; i < 5; i++) {
            const s = radius * (0.55 + rnd() * 0.2);
            mesh(parent, shared.ball, leaf, v(centre.x + (rnd() - 0.5) * radius, centre.y + (rnd() - 0.5) * radius * squash,
                centre.z + (rnd() - 0.5) * radius), v(s, s * squash, s));
        }
    };
    const bloom = (centre, radius, flat, count, dot) => {
        if (item.bloom) flowers(parent, item.bloom, count, rnd, centre, radius, flat, dot);
    };

    switch (item.shape) {
        case 'GroundCover':
            for (let i = 0; i < 14; i++) {
                const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * r, s = r * (0.3 + rnd() * 0.2);
                mesh(parent, shared.dot, leaf ?? wood, v(base.x + Math.cos(a) * d, height * 0.2, base.z + Math.sin(a) * d), v(s, height * 0.6, s));
            }
            bloom(up(height * 0.5), r * 0.9, height / r, 24, 0.035);
            break;
        case 'Tree': {
            const crown = up(height - r);
            mesh(parent, shared.cylinder, wood, base, v(size * 0.05, Math.max(height - r, 0.5), size * 0.05));
            if (leaf) blobs(crown, r, 0.85); else twigs(height - r * 1.6, r * 1.2, 14);
            bloom(v(crown.x, crown.y - r * 0.2, crown.z), r * 0.95, 1, 160, 0.07);
            break;
        }
        case 'Conifer':
            mesh(parent, shared.cylinder, wood, base, v(size * 0.05, height * 0.2, size * 0.05));
            for (let i = 0; i < 3; i++)
                mesh(parent, shared.cone, leaf ?? wood, up(height * (0.12 + i * 0.24)), v(r * (1 - i * 0.22), height * 0.45, r * (1 - i * 0.22)));
            bloom(up(height * 0.3), r * 0.8, 1, 40, 0.05);
            break;
        case 'Shrub':
            if (leaf) blobs(up(height * 0.5), Math.min(r, height * 0.7), height / size);
            else twigs(0, height, 12);
            bloom(up(height * 0.45), r * 0.9, height / size, 70, Math.min(0.08, size * 0.07));
            break;
        case 'Climber':
            mesh(parent, shared.cylinder, wood, base, v(0.04, height, 0.04));
            for (let i = 1; i <= 4; i++) {
                const centre = up(height * i / 4.4);
                if (leaf) blobs(centre, r * 0.6, 1);
                bloom(centre, r * 0.7, 0.8, 18, 0.05);
            }
            break;
        case 'Grass':
            for (let i = 0; i < 24; i++) {
                const blade = mesh(parent, shared.cone, material(item.leaf ?? '#c4a969'), base,
                    v(0.025, height * (0.6 + rnd() * 0.4), 0.025));
                blade.rotation.set((rnd() - 0.5) * r * 1.4, 0, (rnd() - 0.5) * r * 1.4);
            }
            bloom(up(height * 0.8), r * 0.7, 0.4, 14, 0.04);
            break;
        default: { // perennials and bulbs
            const green = material(item.leaf ?? '#8a7a55');
            for (let i = 0; i < 9; i++) {
                const tuft = mesh(parent, shared.cone, green, base, v(r * 0.18, height * (0.45 + rnd() * 0.35), r * 0.18));
                tuft.rotation.set((rnd() - 0.5) * 1.1, 0, (rnd() - 0.5) * 1.1);
            }
            bloom(up(height * 0.75), r * 0.8, 0.35, 22, item.shape === 'Bulb' ? 0.05 : 0.045);
        }
    }
}

function inside(points, x, y) {
    return points.reduce((c, a, i) => {
        const b = points[(i + 1) % points.length];
        return (a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x ? !c : c;
    }, false);
}

function near(points, x, y, margin) {
    return inside(points, x, y) || points.some((a, i) => {
        const b = points[(i + 1) % points.length], dx = b.x - a.x, dy = b.y - a.y;
        const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
        return Math.hypot(a.x + dx * t - x, a.y + dy * t - y) < margin;
    });
}

// woods and single trees around everything drawn, so that the garden does not stand on an empty plain
function surroundings(world, scene, night, winter) {
    const points = [...scene.boundary, ...scene.items.filter(i => i.kind !== 'Street').flatMap(i => i.points)];
    const cx = points.reduce((s, p) => s + p.x, 0) / points.length, cy = points.reduce((s, p) => s + p.y, 0) / points.length;
    const reach = Math.max(...points.map(p => Math.hypot(p.x - cx, p.y - cy)));
    const streets = scene.items.filter(i => i.kind === 'Street').map(i => i.points);
    const rnd = random(seedOf(scene.boundary.map(p => `${p.x}${p.y}`).join()) + 3);
    const far = planting(night), greens = ['#4d6e36', '#5a7a3a', '#42612f', '#66843f', '#55703c'];
    for (let wood = 0; wood < 24; wood++) {
        const a = rnd() * Math.PI * 2, d = reach + 12 + rnd() * 60, trees = 1 + Math.floor(rnd() * 6);
        for (let k = 0; k < trees; k++) {
            const x = cx + Math.cos(a) * d + (rnd() - 0.5) * 14, y = cy + Math.sin(a) * d + (rnd() - 0.5) * 14;
            if (Math.hypot(x - cx, y - cy) < reach + 8 || streets.some(s => near(s, x, y, 5))) continue;
            const conifer = rnd() < 0.2, size = 4 + rnd() * 5;
            far.add({ shape: conifer ? 'Conifer' : 'Tree', name: `far${k % 3}`, leaf: winter && !conifer ? null : greens[Math.floor(rnd() * 5)],
                bloom: null, detail: 0.75 }, at(x, y), size, size * (1.1 + rnd() * 0.5), rnd);
        }
    }
    const group = new THREE.Group();
    far.into(group);
    group.traverse(o => o.userData.far = true);
    world.add(group);
}

// small flowers strewn over the grass
function meadow(parent, item, lift) {
    const xs = item.points.map(p => p.x), ys = item.points.map(p => p.y), rnd = random(seedOf(item.id));
    const [west, south, width, depth] = [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
    const count = Math.min(1500, Math.ceil(width * depth * 6)), m = new THREE.Matrix4();
    for (const color of ['#ffffff', '#f7d23e', '#c468c9']) {
        const dots = new THREE.InstancedMesh(shared.dot, material(color), Math.ceil(count / 3));
        let used = 0;
        for (let i = 0; i < dots.instanceMatrix.count; i++) {
            const x = west + rnd() * width, y = south + rnd() * depth;
            if (inside(item.points, x, y))
                dots.setMatrixAt(used++, m.makeScale(0.025, 0.02, 0.025).setPosition(x, lift + rise(x, y) + 0.05 + rnd() * 0.05, -y));
        }
        dots.count = used;
        parent.add(dots);
    }
}

function bed(parent, grown, item) {
    // on a slope the soil is a sheet lying on the ground, level beds keep their edge
    const level = item.points.every(p => rise(p.x, p.y) === 0);
    area(parent, item.points, level ? 0.06 : 0, skinned('#6d5139', 'soil'), level ? 0 : 0.03);
    if (!item.shape) return;
    // shrubs keep their height and grow into each other, flowers stay low
    const woody = item.shape === 'Shrub' || item.shape === 'Conifer';
    const xs = item.points.map(p => p.x), ys = item.points.map(p => p.y);
    const spread = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
    const step = Math.max(woody ? 0.7 : 0.55, Math.sqrt(spread / 80)), rnd = random(seedOf(item.id));
    for (let x = Math.min(...xs) + step / 2; x < Math.max(...xs); x += step)
        for (let y = Math.min(...ys) + step / 2; y < Math.max(...ys); y += step) {
            const px = x + (rnd() - 0.5) * step * 0.4, py = y + (rnd() - 0.5) * step * 0.4;
            if (inside(item.points, px, py))
                plant(parent, grown, item, px, py, woody ? step * 1.5 : step, woody ? item.height || 1.2 : Math.min(item.height || 0.45, 0.6));
        }
}

// small speckles so that gravel, paving and lawn can be told apart
function ground(type, color) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const g = canvas.getContext('2d'), rnd = random(seedOf(type ?? 'lawn'));
    g.fillStyle = color;
    g.fillRect(0, 0, 128, 128);
    const shade = () => `rgba(${rnd() > 0.5 ? '255,255,255' : '0,0,0'},${0.08 + rnd() * 0.18})`;
    if (type === 'paving' || type === 'slabs' || type === 'deck') {
        const w = type === 'slabs' ? 64 : type === 'deck' ? 128 : 32, h = type === 'slabs' ? 64 : 16;
        for (let y = 0; y < 128; y += h)
            for (let x = (y / h % 2) * -w / 2; x < 128; x += w) {
                g.fillStyle = shade();
                g.fillRect(x + 1, y + 1, w - 2, h - 2);
            }
    } else {
        const size = type === 'cobble' ? 12 : type === 'gravel' || type === 'mulch' ? 5 : type === 'water' ? 9 : 2;
        for (let i = 0; i < 9000 / size; i++) {
            g.fillStyle = shade();
            g.beginPath();
            g.arc(rnd() * 128, rnd() * 128, size * (0.3 + rnd() * 0.5), 0, 7);
            g.fill();
        }
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(0.6, 0.6); // shape geometry maps one unit to one metre
    texture.colorSpace = THREE.SRGBColorSpace;
    // the painted speckles stay as long as there is no photo; water and unknown types keep them
    const skin = { lawn: 'grass', meadow: 'grass', gravel: 'gravel', paving: 'paving', slabs: 'slabs', cobble: 'cobble',
        deck: 'planks', mulch: 'mulch', soil: 'soil', sand: 'sand' }[type];
    return material('#ffffff', { map: texture, roughness: type === 'water' ? 0.1 : 0.95, userData: { skin, color } });
}

// posts stay, the leaves swing into the garden around their hinge when open
function gate(group, item, main, wood, dark) {
    const w = item.size, h = item.height || 1;
    const part = (parent, geometry, mat, x, y, z = 0) => mesh(parent, geometry, mat, v(x, y, z));
    // boxes stand on their lower face
    const box = (parent, mat, x, y, bw, bh, bd, z = 0) => part(parent, new THREE.BoxGeometry(bw, bh, bd).translate(0, bh / 2, 0), mat, x, y, z);
    const knob = (parent, x, y) => [-0.07, 0.07].forEach(z => part(parent, new THREE.SphereGeometry(0.035, 12, 8), dark, x, y, z));
    // side -1 is hinged on the left, 1 on the right; inside it, x counts from the middle of the gate
    const leaf = side => {
        const hinge = new THREE.Group(), inside = new THREE.Group();
        hinge.position.x = side * (w / 2 - 0.1);
        hinge.rotation.y = item.open ? -side * 1.7 : 0;
        inside.position.x = -hinge.position.x;
        hinge.add(inside);
        group.add(hinge);
        return inside;
    };
    const posts = (mat, height, width = 0.1) => [-1, 1].forEach(s => box(group, mat, s * (w / 2 - 0.05), 0, width, height, 0.14));
    const bars = (parent, from, to, top) => {
        for (let x = from + 0.08; x < to - 0.04; x += 0.13) box(parent, main, x, 0.08, 0.025, top(x) - 0.08, 0.025);
    };
    if (item.type === 'metal-gate') {
        const spring = h - w / 2 + 0.1, radius = w / 2 - 0.1;
        posts(main, spring);
        for (const s of [-1, 1]) part(group, new THREE.SphereGeometry(0.09, 16, 12), main, s * (w / 2 - 0.05), spring + 0.08);
        // round top with bars reaching up into it, and a ring in the middle
        const door = leaf(-1);
        part(door, new THREE.TorusGeometry(radius, 0.035, 8, 32, Math.PI), main, 0, spring - 0.1);
        bars(door, -radius, radius, x => spring - 0.1 + Math.sqrt(Math.max(radius * radius - x * x, 0)));
        for (const y of [0.12, spring - 0.15]) box(door, main, 0, y, radius * 2, 0.05, 0.04);
        part(door, new THREE.TorusGeometry(0.17, 0.02, 8, 24), material('#c9a227'), 0, spring * 0.62, 0.035);
    } else if (item.type === 'double-gate') {
        posts(main, h + 0.15, 0.12);
        const radius = w / 2 - 0.1;
        for (const s of [-1, 1]) {
            const door = leaf(s), from = Math.min(0, s * radius), to = Math.max(0, s * radius);
            // both leaves together form a shallow arch
            const top = x => h - 0.35 * (x / radius) ** 2;
            bars(door, from, to, top);
            for (const y of [0.12, h - 0.45]) box(door, main, (from + to) / 2, y, radius - 0.02, 0.05, 0.04);
            for (let x = from; x < to - 0.01; x += radius / 8) {
                const a = x, b = x + radius / 8;
                box(door, main, (a + b) / 2, top((a + b) / 2) - 0.03, Math.hypot(b - a, top(b) - top(a)), 0.05, 0.05)
                    .rotation.z = Math.atan2(top(b) - top(a), b - a);
            }
        }
    } else if (item.type === 'picket-gate') {
        posts(wood, h + 0.08);
        const door = leaf(-1), inner = w - 0.2;
        for (let i = 0; i < 7; i++) {
            const x = -inner / 2 + (i + 0.5) * inner / 7;
            box(door, main, x, 0.08, inner / 7 - 0.05, h - 0.16, 0.025);
            part(door, new THREE.ConeGeometry((inner / 7 - 0.05) * 0.7, 0.09, 4).rotateY(Math.PI / 4), main, x, h - 0.035);
        }
        for (const y of [0.25, h - 0.35]) box(door, wood, 0, y, inner, 0.08, 0.06);
        knob(door, inner / 2 - 0.1, h * 0.6);
    } else {
        posts(wood, h);
        box(group, wood, 0, h, w + 0.14, 0.1, 0.18);
        const door = leaf(-1), inner = w - 0.2;
        if (item.type === 'window-door') {
            // a frame around the window, so one can look through
            box(door, main, 0, 0.04, inner, h * 0.55, 0.06);
            box(door, main, 0, h - 0.2, inner, 0.19, 0.06);
            for (const s of [-1, 1]) box(door, main, s * (inner / 2 - 0.08), h * 0.55, 0.16, h * 0.45 - 0.1, 0.06);
            box(door, material('#bfe3ea', { transparent: true, opacity: 0.4 }), 0, h * 0.55, inner - 0.3, h * 0.45 - 0.2, 0.02);
            box(door, wood, 0, h * 0.55, 0.03, h * 0.45 - 0.2, 0.05);
            knob(door, inner / 2 - 0.09, h * 0.48);
        } else {
            for (let i = 0; i < 6; i++) box(door, main, -inner / 2 + (i + 0.5) * inner / 6, 0.04, inner / 6 - 0.008, h - 0.05, 0.05);
            for (const y of [0.3, h - 0.35]) box(door, wood, 0, y, inner, 0.1, 0.09);
            knob(door, inner / 2 - 0.09, h * 0.52);
        }
    }
}

// things that cover the grass beneath them
const SOLID = new Set(['garden-house', 'greenhouse', 'pool', 'raised-bed', 'sandbox', 'compost', 'fountain']);

function footprint(item) {
    const [p] = item.points, turn = -item.rotation * Math.PI / 180, w = item.size / 2, d = (item.depth || item.size) / 2;
    return [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, z]) =>
        ({ x: p.x + x * Math.cos(turn) - z * Math.sin(turn), y: p.y - (x * Math.sin(turn) + z * Math.cos(turn)) }));
}

function furnishing(world, item, night) {
    const group = new THREE.Group(), [p] = item.points;
    group.position.copy(at(p.x, p.y));
    group.rotation.y = item.rotation * Math.PI / 180;
    world.add(group);
    const loaded = model(item);
    if (loaded) return group.add(loaded);
    const w = item.size, d = item.depth, h = item.height || 1;
    const main = material(item.color), dark = material('#3c3f44'), wood = skinned('#6b4f36', 'planks');
    const boards = skinned(item.color, 'planks');
    // boxes and cylinders stand on their lower face; z points towards the front
    const box = (mat, x, y, z, bw, bh, bd) => mesh(group, new THREE.BoxGeometry(bw, bh, bd).translate(0, bh / 2, 0), mat, v(x, y, z));
    const tube = (mat, x, y, z, radius, height) => mesh(group, shared.cylinder, mat, v(x, y, z), v(radius, height, radius));
    const drum = (mat, radius, height, y = 0) => mesh(group, new THREE.CylinderGeometry(radius, radius, height, 24).translate(0, height / 2, 0), mat, v(0, y, 0));
    const legs = (height, mat) => {
        for (const x of [-1, 1]) for (const z of [-1, 1]) box(mat, x * (w / 2 - 0.05), 0, z * (d / 2 - 0.05), 0.07, height, 0.07);
    };
    switch (item.type) {
        case 'metal-gate': case 'wooden-door': case 'window-door': case 'picket-gate': case 'double-gate':
            gate(group, item, item.type === 'metal-gate' ? main : boards, wood, dark);
            break;
        case 'chair': case 'bench':
            legs(h * 0.5, dark);
            box(main, 0, h * 0.5, 0, w, 0.06, d);
            box(main, 0, h * 0.56, -d / 2 + 0.04, w, h * 0.44, 0.06);
            break;
        case 'table':
            legs(h - 0.05, dark);
            box(main, 0, h - 0.05, 0, w, 0.05, d);
            break;
        case 'lounger':
            legs(h * 0.5, wood);
            box(main, 0, h * 0.5, d * 0.1, w, 0.12, d * 0.8);
            box(main, 0, h * 0.5, -d * 0.36, w, 0.12, d * 0.3).rotation.x = 0.7;
            break;
        case 'parasol':
            tube(dark, 0, 0, 0, 0.04, h);
            mesh(group, shared.cone, main, v(0, h - 0.45, 0), v(w / 2, 0.45, d / 2));
            break;
        case 'barbecue':
            legs(h * 0.7, dark);
            box(main, 0, h * 0.7, 0, w, h * 0.3, d);
            break;
        case 'garden-house': case 'greenhouse': {
            const glass = item.type === 'greenhouse';
            const wall = glass ? material(item.color, { transparent: true, opacity: 0.4 }) : boards;
            box(wall, 0, 0, 0, w, h * 0.75, d);
            const slope = Math.hypot(d / 2, h * 0.25), angle = Math.atan2(h * 0.25, d / 2);
            for (const side of [-1, 1]) {
                const roofHalf = mesh(group, new THREE.BoxGeometry(w + 0.2, 0.06, slope + 0.1), glass ? wall : skinned('#5e4a38', 'tiles-grey'), v(0, h * 0.875, side * d / 4));
                roofHalf.rotation.x = side * angle;
            }
            if (!glass) box(wood, 0, 0, d / 2 + 0.01, 0.8, h * 0.65, 0.04);
            break;
        }
        case 'fountain':
            drum(main, w / 2, 0.35);
            drum(material('#4f9fd0'), w / 2 - 0.1, 0.02, 0.35);
            tube(main, 0, 0.35, 0, 0.08, h - 0.45);
            drum(main, w / 5, 0.08, h - 0.15);
            flowers(group, '#cfeaff', 40, random(7), v(0, h - 0.1, 0), w / 5, 1.2, 0.025);
            break;
        case 'raised-bed': case 'sandbox':
            box(boards, 0, 0, 0, w, h, d);
            box(item.type === 'sandbox' ? skinned('#eedfae', 'sand') : skinned('#5e432f', 'soil'), 0, h, 0, w - 0.14, 0.02, d - 0.14);
            break;
        case 'compost': box(boards, 0, 0, 0, w, h, d); break;
        case 'rain-barrel': drum(main, w / 2, h); drum(dark, w / 2 - 0.05, 0.03, h); break;
        case 'trampoline':
            for (let i = 0; i < 6; i++) tube(dark, Math.cos(i) * w * 0.45, 0, Math.sin(i) * d * 0.45, 0.04, h);
            drum(main, w / 2, 0.12, h - 0.12);
            break;
        case 'pool': drum(main, w / 2, h); drum(material('#8fd0f5'), w / 2 - 0.1, 0.02, h); break;
        case 'swing':
            for (const x of [-1, 1]) for (const z of [-1, 1])
                box(wood, x * w / 2, 0, z * d / 2, 0.09, Math.hypot(h, d / 2), 0.09).rotation.x = -z * Math.atan2(d / 2, h);
            box(wood, 0, h - 0.05, 0, w + 0.1, 0.1, 0.1);
            for (const x of [-0.25, 0.25]) box(dark, x, 0.5, 0, 0.02, h - 0.55, 0.02);
            box(main, 0, 0.45, 0, 0.55, 0.05, 0.22);
            break;
        default: box(main, 0, 0, 0, w, h, d);
    }
}

// balcony, veranda, overhang and conservatory; open underneath where they start above the ground
function annex(world, item, night) {
    const top = Math.max(item.height, item.elevation + 0.2), pts = item.points;
    const edges = pts.map((a, i) => [a, pts[(i + 1) % pts.length]]);
    const post = (x, y, from, to, width, mat) => mesh(world, new THREE.BoxGeometry(width, to - from, width), mat, at(x, y, (from + to) / 2));
    const rail = (a, b, up, thickness, mat) => {
        const m = mesh(world, new THREE.BoxGeometry(Math.hypot(b.x - a.x, b.y - a.y), thickness, thickness), mat,
            at((a.x + b.x) / 2, (a.y + b.y) / 2, up));
        m.rotation.y = Math.atan2(b.y - a.y, b.x - a.x);
    };
    const wood = skinned('#6b4f36', 'planks'), metal = material('#3c3f44');
    if (item.type === 'balcony') {
        area(world, pts, 0.18, skinned(item.color, 'plaster'), item.elevation);
        for (const [a, b] of edges) {
            const length = Math.hypot(b.x - a.x, b.y - a.y);
            rail(a, b, top, 0.07, metal);
            for (let s = 0; s < length; s += 0.3)
                post(a.x + (b.x - a.x) * s / length, a.y + (b.y - a.y) * s / length, item.elevation + 0.18, top, 0.025, metal);
        }
    } else if (item.type === 'veranda') {
        area(world, pts, 0.15, skinned(item.color, 'planks'), item.elevation);
        for (const [a, b] of edges) {
            post(a.x, a.y, item.elevation, top, 0.12, wood);
            rail(a, b, top, 0.12, wood);
        }
        area(world, pts, 0.1, skinned('#5e4a38', 'planks'), top);
    } else if (item.type === 'conservatory') {
        const glass = material(item.color, { transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
        if (night) glass.emissive.set('#8a6a30');
        area(world, pts, top - item.elevation, glass, item.elevation);
        const frame = material('#f4f4ee');
        for (const [a, b] of edges) {
            const length = Math.hypot(b.x - a.x, b.y - a.y), parts = Math.max(1, Math.round(length / 1.2));
            for (let i = 0; i < parts; i++)
                post(a.x + (b.x - a.x) * i / parts, a.y + (b.y - a.y) * i / parts, item.elevation, top, 0.07, frame);
            rail(a, b, top, 0.1, frame);
            rail(a, b, item.elevation + 0.05, 0.1, frame);
        }
    } else area(world, pts, top - item.elevation, skinned(item.color, 'plaster'), item.elevation); // overhang
}

// along the boundary; "none" leaves it open
function fence(world, ring, type, gates) {
    if (type === 'none') return;
    const wood = skinned('#8b7355', 'planks');
    const dark = type === 'metal' ? material('#2f3338') : skinned('#7a5a3c', 'planks');
    const box = new THREE.BoxGeometry(1, 1, 1);
    ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length], length = Math.hypot(b.x - a.x, b.y - a.y), turn = Math.atan2(b.y - a.y, b.x - a.x);
        // a part centred s metres along this side; lean tilts it within the plane of the fence
        const part = (s, up, width, height, depth, mat, lean = 0) => {
            const m = mesh(world, box, mat, at(a.x + (b.x - a.x) * s / length, a.y + (b.y - a.y) * s / length, up), v(width, height, depth));
            m.rotation.set(0, turn, lean, 'YZX');
        };
        // the stretches of this side that no gate takes up
        let spans = [[0, length]];
        for (const gate of gates) {
            const p = gate.points[0], ux = (b.x - a.x) / length, uy = (b.y - a.y) / length;
            const along = (p.x - a.x) * ux + (p.y - a.y) * uy, off = Math.abs((p.y - a.y) * ux - (p.x - a.x) * uy);
            if (off > 0.1 || along < 0 || along > length) continue;
            const from = along - gate.size / 2, to = along + gate.size / 2;
            spans = spans.flatMap(([s, e]) => [[s, Math.min(e, from)], [Math.max(s, to), e]]).filter(([s, e]) => e - s > 0.05);
        }
        for (const [from, to] of spans) {
            const every = (step, place) => { for (let s = from + Math.min(step, to - from) / 2; s < to; s += step) place(s); };
            const beam = (up, height, depth, mat) => part((from + to) / 2, up, to - from, height, depth, mat);
            if (type === 'boards') {
                every(0.19, s => part(s, 0.6, 0.16, 1.2, 0.04, dark));
                every(2, s => part(s, 0.65, 0.12, 1.3, 0.12, wood));
            } else if (type === 'cross') {
                every(0.3, s => [-0.7, 0.7].forEach(lean => part(s, 0.45, 0.05, 1.05, 0.025, wood, lean)));
                beam(0.82, 0.06, 0.05, wood);
                every(2, s => part(s, 0.45, 0.09, 0.9, 0.09, dark));
            } else if (type === 'metal') {
                every(0.13, s => part(s, 0.6, 0.02, 1.15, 0.02, dark));
                for (const up of [0.12, 1.08]) beam(up, 0.04, 0.03, dark);
                every(2.5, s => part(s, 0.65, 0.07, 1.3, 0.07, dark));
            } else {
                beam(0.8, 0.08, 0.05, wood);
                every(2, s => part(s, 0.45, 0.08, 0.9, 0.08, wood));
            }
        }
    });
}

function build(scene, redraw) {
    const world = new THREE.Group();
    rise = heights(scene.relief);
    world.userData.rise = rise;
    const night = scene.night;
    const winter = scene.month <= 2 || scene.month === 12;
    const earth = mesh(world, new THREE.CircleGeometry(150, 48).rotateX(-Math.PI / 2), skinned('#7f975c', 'grass'), v(0, -0.03, 0));
    earth.name = 'ground';
    const turf = winter ? '#8f9c6a' : scene.month >= 10 ? '#8c9c58' : '#76a04f';
    area(world, scene.boundary, 0, skinned(turf, 'grass'), 0);
    world.traverse(o => o.isMesh && patches(o.material));

    fence(world, scene.boundary, scene.fence,
        scene.items.filter(i => i.gate));

    // wall colour and picture, roof colour and picture
    const houses = {
        House: ['#e8ddc8', 'plaster', '#8a4b3b', 'tiles-clay'], NeighbourBuilding: ['#d8d3ca', 'plaster', '#6f6a66', 'tiles-grey'],
        Garage: ['#b9bec4', 'plaster', '#777d84', 'asphalt'], Building: ['#a9825c', 'planks', '#5e4a38', 'tiles-grey']
    };
    let lamps = 0, layer = 0;
    const grown = plantsLoaded() ? planting(night) : null;
    for (const item of scene.items) {
        if (item.kind === 'Street') area(world, item.points, 0, skinned('#5d6066', 'asphalt'), 0.01);
        // later surfaces lie on top of earlier ones
        else if (item.kind === 'Surface') {
            const lift = 0.015 + Math.min(layer++, 40) * 0.001;
            area(world, item.points, 0, ground(item.type, item.color), lift);
            if (item.type === 'meadow') meadow(world, item, lift);
        }
        else if (item.kind === 'Object') furnishing(world, item, night);
        else if (item.kind === 'Bed') bed(world, grown, item);
        else if (item.kind === 'Annex') annex(world, item, night);
        else if (item.kind === 'Plant') plant(world, grown, item, item.points[0].x, item.points[0].y, item.size, item.height);
        else if (item.kind === 'Light') {
            const [p] = item.points;
            mesh(world, shared.cylinder, material('#333333'), at(p.x, p.y), v(0.03, item.height, 0.03));
            mesh(world, shared.ball, night ? new THREE.MeshBasicMaterial({ color: item.bloom }) : material('#eeeeee'),
                at(p.x, p.y, item.height), v(0.09, 0.09, 0.09));
            // every light source costs shader time
            if (night && lamps++ < 24) {
                const light = new THREE.PointLight(item.bloom, 3 + item.height * 3, 9, 1.6);
                light.position.copy(at(p.x, p.y, item.height + 0.05));
                world.add(light);
            }
        } else {
            const [wall, wallSkin, top, topSkin] = houses[item.kind];
            const height = item.height || 3;
            area(world, item.points, height, skinned(wall, wallSkin));
            if (item.kind === 'Garage') area(world, item.points, 0.15, skinned(top, topSkin), height);
            else roof(world, item.points, height, skinned(top, topSkin, { side: THREE.DoubleSide }));
            if (item.kind === 'House' || item.kind === 'NeighbourBuilding') windows(world, item.points, height, night);
        }
    }
    grown?.into(world);
    const covered = scene.items.filter(i => i.points.length > 2 && !(i.kind === 'Surface' && i.type === 'meadow') && i.kind !== 'Annex')
        .map(i => i.points).concat(scene.items.filter(i => i.kind === 'Object' && SOLID.has(i.type)).map(footprint));
    const blades = lawn(scene.boundary, covered, scene.items.filter(i => i.type === 'meadow').map(i => i.points),
        turf, (x, north) => rise(x, north), random(seedOf(scene.boundary.map(p => `${p.x}${p.y}`).join())));
    if (blades) world.add(blades);
    if (grown) surroundings(world, scene, night, winter);
    if (scene.relief)
        world.traverse(o => {
            // flat ground lies in the world itself: lawn, surfaces, streets and the land around
            if (o.isMesh && o.parent === world && (o.name === 'ground' || o.geometry.type === 'ShapeGeometry'))
                o.geometry = drape(o.geometry, scene.relief);
        });
    world.traverse(o => {
        if (!o.isMesh) return;
        // flat areas and see-through panes throw no shadow
        o.castShadow = o.geometry.type !== 'ShapeGeometry' && !o.geometry.userData.flat && !o.material.transparent && !o.material.isMeshBasicMaterial
            && !o.userData.far;
        o.receiveShadow = true;
    });
    dress(world, redraw);
    return world;
}

// the plot with its surroundings, for the shadows
function extent(data) {
    const points = [...data.boundary, ...data.items.filter(i => i.kind !== 'Street').flatMap(i => i.points)];
    const xs = points.map(p => p.x), ys = points.map(p => p.y);
    const [west, east, south, north] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    return [new THREE.Vector3((west + east) / 2 * SIZE, 0, -(south + north) / 2 * SIZE),
        Math.min(Math.hypot(east - west, north - south) / 2 * SIZE + 4, 60)];
}

// First person walk: WASD or arrow keys and dragging; buttons on touch screens.
export function create(host) {
    const renderer = new THREE.WebGLRenderer();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    host.replaceChildren(renderer.domElement);
    renderer.domElement.tabIndex = 0;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);
    camera.rotation.order = 'YXZ';
    const light = lighting(renderer, scene);

    let world, changed = true, drawn, yaw = 0, pitch = -0.05, placed = false, running = false, frame, last = 0, drag;
    const pressed = new Set();
    const keys = { KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', KeyD: 'right', ArrowLeft: 'turnLeft', ArrowRight: 'turnRight' };

    const pad = document.createElement('div');
    pad.className = 'pad';
    for (const [action, label, title] of [['turnLeft', '⟲', 'Links drehen'], ['forward', '▲', 'Vorwärts'], ['turnRight', '⟳', 'Rechts drehen'],
            ['left', '◀', 'Nach links'], ['back', '▼', 'Zurück'], ['right', '▶', 'Nach rechts']]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.setAttribute('aria-label', title);
        button.addEventListener('pointerdown', e => { e.preventDefault(); button.setPointerCapture(e.pointerId); pressed.add(action); });
        for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
            button.addEventListener(type, () => pressed.delete(action));
        pad.appendChild(button);
    }
    host.appendChild(pad);

    // lamps keep their reach relative to the scaled garden
    function enlarge() {
        if (!world) return;
        world.scale.setScalar(SIZE);
        world.traverse(o => {
            if (!o.isPointLight) return;
            o.userData.base ??= { distance: o.distance, intensity: o.intensity };
            o.distance = o.userData.base.distance * SIZE;
            o.intensity = o.userData.base.intensity * SIZE ** o.decay;
        });
    }

    const canvas = renderer.domElement;
    canvas.addEventListener('keydown', e => { if (keys[e.code]) { e.preventDefault(); pressed.add(keys[e.code]); } });
    canvas.addEventListener('keyup', e => pressed.delete(keys[e.code]));
    canvas.addEventListener('blur', () => pressed.clear());
    canvas.addEventListener('pointerdown', e => { drag = e; canvas.setPointerCapture(e.pointerId); canvas.focus({ preventScroll: true }); });
    canvas.addEventListener('pointermove', e => {
        if (!drag || e.pointerId !== drag.pointerId) return;
        yaw += (e.clientX - drag.clientX) * 0.005;
        pitch = Math.max(-1.2, Math.min(1.2, pitch + (e.clientY - drag.clientY) * 0.004));
        drag = e;
    });
    for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => drag = null);

    function tick(time) {
        if (!running) return;
        frame = requestAnimationFrame(tick);
        const step = Math.min((time - last) / 1000, 0.1);
        last = time;
        const speed = 3 * step * SIZE;
        if (pressed.has('turnLeft')) yaw += 1.8 * step;
        if (pressed.has('turnRight')) yaw -= 1.8 * step;
        const ahead = (pressed.has('forward') ? 1 : 0) - (pressed.has('back') ? 1 : 0);
        const side = (pressed.has('right') ? 1 : 0) - (pressed.has('left') ? 1 : 0);
        camera.position.x += (-Math.sin(yaw) * ahead + Math.cos(yaw) * side) * speed;
        camera.position.z += (-Math.cos(yaw) * ahead - Math.sin(yaw) * side) * speed;
        const ground = world?.userData.rise(camera.position.x / SIZE, -camera.position.z / SIZE) ?? 0;
        camera.position.y = EYE + ground * SIZE;
        camera.rotation.set(pitch, yaw, 0);

        const width = host.clientWidth, height = host.clientHeight;
        if (width && height && (canvas.width !== Math.floor(width * renderer.getPixelRatio()) || camera.aspect !== width / height)) {
            renderer.setSize(width, height);
            camera.aspect = width / height;
            camera.fov = vertical(camera.aspect);
            camera.updateProjectionMatrix();
            light.resize();
            changed = true;
        }
        // nothing moves by itself, so a still view costs nothing
        const view = `${camera.position.x} ${camera.position.y} ${camera.position.z} ${yaw} ${pitch}`;
        if (!changed && view === drawn) return;
        changed = false;
        drawn = view;
        light.render(camera);
    }

    // stand at the street side of the plot and look into the garden
    function placeCamera(data) {
        const ring = data.boundary;
        const centre = ring.reduce((c, p) => ({ x: c.x + p.x / ring.length, y: c.y + p.y / ring.length }), { x: 0, y: 0 });
        const streets = data.items.filter(i => i.kind === 'Street').flatMap(i => i.points);
        const distance = p => Math.min(...streets.map(s => Math.hypot(s.x - p.x, s.y - p.y)), 1e9);
        const corner = [...ring].sort((a, b) => distance(a) - distance(b))[0];
        const start = { x: corner.x + (centre.x - corner.x) * 0.15, y: corner.y + (centre.y - corner.y) * 0.15 };
        camera.position.set(start.x * SIZE, EYE, -start.y * SIZE);
        yaw = Math.atan2(-(centre.x - start.x), centre.y - start.y);
        placed = true;
    }

    function dispose(group) {
        group.traverse(o => {
            if (!o.isMesh) return;
            if (!Object.values(shared).includes(o.geometry) && !o.geometry.userData.shared) o.geometry.dispose();
            if (!o.material.map?.userData.shared) o.material.map?.dispose();
            o.material.dispose();
            if (o.isInstancedMesh) o.dispose();
        });
        scene.remove(group);
    }

    let shown, gone = false;
    function show(data) {
        shown = data;
        if (world) dispose(world);
        world = build(data, () => changed = true);
        scene.add(world);
        enlarge();
        light.set(data.month, data.night, ...extent(data));
        changed = true;
        if (!placed) placeCamera(data);
    }

    // pictures and models arrive later: build the garden again with them
    const rebuild = () => { if (!gone && shown) show(shown); };
    loadPlants(random).then(rebuild, () => { });
    loadModels().then(rebuild);

    return {
        render: show,
        run(on) {
            cancelAnimationFrame(frame);
            running = on;
            pressed.clear();
            if (!on) return;
            last = performance.now();
            frame = requestAnimationFrame(tick);
        },
        dispose() {
            gone = true;
            running = false;
            cancelAnimationFrame(frame);
            if (world) dispose(world);
            light.dispose();
            renderer.dispose();
        }
    };
}
