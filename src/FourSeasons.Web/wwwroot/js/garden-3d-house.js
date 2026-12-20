import * as THREE from '../lib/three/three.module.js';

const material = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.92, ...options });
const skinned = (color, skin, options = {}) => material(color, { ...options, userData: { skin } });
const v = (x, y, z) => new THREE.Vector3(x, y, z);
const unit = new THREE.BoxGeometry(1, 1, 1);
unit.userData.shared = true;

// wall colour and picture, roof colour and picture
const LOOKS = {
    House: ['#e8ddc8', 'plaster', '#8a4b3b', 'tiles-clay'], NeighbourBuilding: ['#d8d3ca', 'plaster', '#6f6a66', 'tiles-grey'],
    Garage: ['#b9bec4', 'plaster', '#777d84', 'asphalt'], Building: ['#a9825c', 'planks', '#5e4a38', 'tiles-grey']
};

const signedArea = points => points.reduce((s, a, i) => {
    const b = points[(i + 1) % points.length];
    return s + a.x * b.y - b.x * a.y;
}, 0) / 2;

// the polygon moved outwards by d on every side
function grow(points, d) {
    const turn = Math.sign(signedArea(points)) || 1;
    const normal = (a, b) => {
        const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        return { x: (b.y - a.y) / l * turn, y: -(b.x - a.x) / l * turn };
    };
    return points.map((p, i) => {
        const before = points[(i + points.length - 1) % points.length], after = points[(i + 1) % points.length];
        const n1 = normal(before, p), n2 = normal(p, after), m = { x: n1.x + n2.x, y: n1.y + n2.y };
        const k = d / Math.max(0.3, (m.x * n1.x + m.y * n1.y));
        return { x: p.x + m.x * k, y: p.y + m.y * k };
    });
}

function prism(parent, points, from, to, mat) {
    const shape = new THREE.Shape(points.map(p => new THREE.Vector2(p.x, p.y)));
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: to - from, bevelEnabled: false }).rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geometry, mat);
    m.position.y = from;
    parent.add(m);
    return m;
}

// boxes that share one material, drawn at once
class Boxes {
    constructor(mat) { this.mat = mat; this.list = []; }
    add(position, turn, size, tilt = 0) {
        this.list.push(new THREE.Matrix4().compose(position, new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, turn, 0, 'YXZ')), size));
    }
    into(parent) {
        if (!this.list.length) return;
        const m = new THREE.InstancedMesh(unit, this.mat, this.list.length);
        this.list.forEach((matrix, i) => m.setMatrixAt(i, matrix));
        parent.add(m);
    }
}

function tube(parent, from, to, radius, mat) {
    const length = from.distanceTo(to);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 10), mat);
    m.position.copy(from).lerp(to, 0.5);
    m.quaternion.setFromUnitVectors(v(0, 1, 0), to.clone().sub(from).normalize());
    parent.add(m);
}

// Gable roof over the rectangle that follows the longest wall, with eaves, gutters and gable walls.
function gable(parent, points, base, height, roofMat, wallMat, trim, gutter, kind) {
    let best = 0, ux = 1, uy = 0;
    points.forEach((a, i) => {
        const b = points[(i + 1) % points.length], l = Math.hypot(b.x - a.x, b.y - a.y);
        if (l > best) [best, ux, uy] = [l, (b.x - a.x) / l, (b.y - a.y) / l];
    });
    const along = points.map(p => p.x * ux + p.y * uy), across = points.map(p => p.y * ux - p.x * uy);
    const [a0, a1, c0, c1] = [Math.min(...along), Math.max(...along), Math.min(...across), Math.max(...across)];
    const mid = (c0 + c1) / 2, half = (c1 - c0) / 2, rise = half * 0.75, top = base + height;
    const eave = 0.45, verge = 0.3, slope = rise / half;
    const p = (a, c, up) => v(a * ux - c * uy, up, -(a * uy + c * ux));
    // walls up to the roof at both ends
    const gableWall = new THREE.BufferGeometry().setFromPoints([
        p(a0, c0, top), p(a0, mid, top + rise), p(a0, c1, top), p(a1, c1, top), p(a1, mid, top + rise), p(a1, c0, top)]);
    gableWall.computeVertexNormals();
    parent.add(new THREE.Mesh(gableWall, Object.assign(wallMat.clone(), { side: THREE.DoubleSide })));
    const ridge = top + rise + 0.03;
    for (const side of [-1, 1]) {
        const edge = mid + side * (half + eave), low = top - eave * slope;
        const q = [p(a0 - verge, mid, ridge), p(a1 + verge, mid, ridge), p(a1 + verge, edge, low), p(a0 - verge, edge, low)];
        if (side > 0) q.reverse();
        const thick = 0.14, down = v(0, -thick, 0);
        const slab = new THREE.BufferGeometry().setFromPoints([q[0], q[1], q[2], q[0], q[2], q[3]]);
        slab.computeVertexNormals();
        parent.add(new THREE.Mesh(slab, roofMat));
        const under = new THREE.BufferGeometry().setFromPoints([q[0], q[2], q[1], q[0], q[3], q[2]].map(x => x.clone().add(down)));
        under.computeVertexNormals();
        parent.add(new THREE.Mesh(under, trim));
        // fascia board along the eaves and the verges
        const fascia = (from, to) => {
            const quad = [from, to, to.clone().add(down), from.clone().add(down)];
            const g = new THREE.BufferGeometry().setFromPoints([quad[0], quad[1], quad[2], quad[0], quad[2], quad[3], quad[0], quad[2], quad[1], quad[0], quad[3], quad[2]]);
            g.computeVertexNormals();
            parent.add(new THREE.Mesh(g, trim));
        };
        fascia(q[2], q[3]);
        fascia(q[0], q[3]);
        fascia(q[1], q[2]);
        if (kind !== 'Building') {
            const gutterAt = (a) => p(a, edge + side * 0.06, low - 0.1);
            tube(parent, gutterAt(a0 - verge), gutterAt(a1 + verge), 0.06, gutter);
            for (const a of [a0 + 0.2, a1 - 0.2]) {
                // out of the gutter, back under the eaves to the wall, then down along it
                const wallSide = mid + side * (half + 0.08), bend = low - 0.26;
                const run = [gutterAt(a), p(a, edge + side * 0.06, bend), p(a, wallSide, bend - 0.4), p(a, wallSide, base)];
                for (let i = 1; i < run.length; i++) tube(parent, run[i - 1], run[i], 0.045, gutter);
                for (const elbow of run.slice(1, 3)) {
                    const joint = new THREE.Mesh(new THREE.SphereGeometry(0.047, 10, 8), gutter);
                    joint.position.copy(elbow);
                    parent.add(joint);
                }
            }
        }
    }
    tube(parent, p(a0 - verge, mid, ridge + 0.02), p(a1 + verge, mid, ridge + 0.02), 0.09, roofMat);
    if (kind === 'House') {
        const c = p(a0 + (a1 - a0) * 0.7, mid + half * 0.3, 0);
        const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.5, rise + 1.1, 0.5), skinned('#8a6d5e', 'plaster'));
        chimney.position.set(c.x, top + rise * 0.6 + 0.2, c.z);
        chimney.rotation.y = Math.atan2(uy, ux);
        parent.add(chimney);
    }
}

// Houses, neighbours, garages and sheds: walls on a plinth, roof with eaves, windows with frames and sills, a door
// towards the garden and a garage door towards the street. toward(x, y) is where the garden lies.
export function building(parent, item, night, base, garden, street) {
    const [wallColor, wallSkin, roofColor, roofSkin] = LOOKS[item.kind];
    const points = item.points, height = item.height || 3, group = new THREE.Group();
    const wall = skinned(wallColor, wallSkin), trim = material(item.kind === 'Building' ? '#4f3d2d' : '#f1efe9', { roughness: 0.7, side: THREE.DoubleSide });
    const gutter = material('#8d9196', { roughness: 0.45, metalness: 0.6 });
    prism(group, points, base, base + height, wall);
    if (item.kind !== 'Building') prism(group, grow(points, 0.035), base - 0.05, base + 0.45, skinned('#8f8a82', 'plaster'));
    if (item.kind === 'Garage') {
        prism(group, grow(points, 0.08), base + height, base + height + 0.18, skinned(roofColor, roofSkin));
        prism(group, grow(points, 0.1), base + height + 0.1, base + height + 0.28, trim);
    } else gable(group, points, base, height, skinned(roofColor, roofSkin, { side: THREE.DoubleSide }), wall, trim, gutter, item.kind);

    const turn = Math.sign(signedArea(points)) || 1;
    const frames = new Boxes(material('#f4f3ef', { roughness: 0.5 })), sills = new Boxes(material('#a7a39b', { roughness: 0.7 }));
    const dark = new Boxes(material('#1b2329', { roughness: 0.04, metalness: 0.1, envMapIntensity: 1.6 }));
    const lit = new Boxes(night ? new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc977').multiplyScalar(2.2) }) : dark.mat);
    const wood = new Boxes(material('#5b3f2b', { roughness: 0.6 }));
    const walls = points.map((a, i) => {
        const b = points[(i + 1) % points.length], length = Math.hypot(b.x - a.x, b.y - a.y);
        const out = { x: (b.y - a.y) / length * turn, y: -(b.x - a.x) / length * turn }, middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        return { a, b, length, out, middle, angle: Math.atan2(b.y - a.y, b.x - a.x) + (turn > 0 ? 0 : Math.PI) };
    });
    const closest = (target, list) => list.length && target ? list.reduce((best, w) =>
        Math.hypot(w.middle.x - target.x, w.middle.y - target.y) < Math.hypot(best.middle.x - target.x, best.middle.y - target.y) ? w : best) : null;
    const facing = target => walls.filter(w => w.length > 2 && (target.x - w.middle.x) * w.out.x + (target.y - w.middle.y) * w.out.y > 0);
    const doorWall = item.kind === 'House' ? closest(garden, facing(garden)) : null;
    const gateWall = item.kind === 'Garage' && street ? closest(street, walls.filter(w => w.length > 2.4)) : null;
    const place = (w, s, up, out = 0) => v(w.a.x + (w.b.x - w.a.x) * s / w.length + w.out.x * out, base + up,
        -(w.a.y + (w.b.y - w.a.y) * s / w.length + w.out.y * out));
    let rnd = 1;
    const random = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
    for (const w of walls) {
        const door = w === doorWall ? w.length / 2 : null;
        if (w === gateWall) {
            const width = Math.min(2.6, w.length - 0.6), tall = Math.min(2.2, height - 0.3);
            frames.add(place(w, w.length / 2, tall / 2, 0.02), w.angle, v(width + 0.16, tall + 0.08, 0.06));
            const panel = material('#c9ccd0', { roughness: 0.5, metalness: 0.3 });
            const panels = new Boxes(panel);
            for (let k = 0; k < 5; k++) panels.add(place(w, w.length / 2, tall * (k + 0.5) / 5, 0.05), w.angle, v(width, tall / 5 - 0.025, 0.04));
            panels.into(group);
            continue;
        }
        if (item.kind === 'Garage' || item.kind === 'Building') continue;
        for (let s = 1.5; s < w.length - 1; s += 2.8)
            for (let floor = 1.45; floor < height - 0.6; floor += 2.6) {
                if (door !== null && floor < 2.6 && Math.abs(s - door) < 1.3) continue;
                const ww = 1.0, wh = 1.2;
                (random() < 0.65 ? lit : dark).add(place(w, s, floor, 0.01), w.angle, v(ww - 0.1, wh - 0.1, 0.02));
                for (const [dx, dy, sx, sy] of [[0, wh / 2, ww, 0.07], [0, -wh / 2, ww, 0.07], [ww / 2, 0, 0.07, wh], [-ww / 2, 0, 0.07, wh], [0, 0.1, ww, 0.05], [0, 0, 0.05, wh]])
                    frames.add(place(w, s + dx, floor + dy, 0.04), w.angle, v(sx, sy, 0.07));
                sills.add(place(w, s, floor - wh / 2 - 0.05, 0.08), w.angle, v(ww + 0.12, 0.05, 0.18));
            }
        if (door !== null) {
            wood.add(place(w, door, 1.05 + 0.45, 0.03), w.angle, v(1.0, 2.1, 0.06));
            for (const [dx, dy, sx, sy] of [[0, 2.1 + 0.04, 1.16, 0.08], [0.54, 1.05, 0.08, 2.1], [-0.54, 1.05, 0.08, 2.1]])
                frames.add(place(w, door + dx, dy + 0.45, 0.05), w.angle, v(sx, sy, 0.09));
            sills.add(place(w, door, 0.2, 0.35), w.angle, v(1.6, 0.4, 0.7));
            sills.add(place(w, door, 0.43, 0.25), w.angle, v(1.4, 0.06, 0.5));
            // a lamp beside the door
            const lamp = place(w, door + 0.85, 2.3, 0.1);
            const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), night
                ? new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd28a').multiplyScalar(6) }) : material('#f3f1ea', { roughness: 0.2 }));
            bulb.position.copy(lamp);
            group.add(bulb);
            if (night) {
                const light = new THREE.PointLight('#ffc98a', 4, 7, 1.6);
                light.position.copy(place(w, door + 0.85, 2.3, 0.4));
                group.add(light);
            }
        }
    }
    for (const b of [frames, sills, dark, lit, wood]) b.into(group);
    parent.add(group);
    return group;
}
