import * as THREE from '../lib/three/three.module.js';
import { wind } from './garden-3d-wind.js';

const material = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...options });
const skinned = (color, skin, options = {}) => material(color, { ...options, userData: { skin } });
const v = (x, y, z) => new THREE.Vector3(x, y, z);

// a box with rounded edges; puff lets the middle of its top swell like a cushion
function soft(w, h, d, radius, puff = 0) {
    const g = new THREE.BoxGeometry(w, h, d, 16, 6, 24), p = g.getAttribute('position');
    const inner = v(w / 2 - radius, h / 2 - radius, d / 2 - radius), at = v(0, 0, 0), core = v(0, 0, 0);
    for (let i = 0; i < p.count; i++) {
        at.fromBufferAttribute(p, i);
        core.copy(at).clamp(inner.clone().negate(), inner);
        at.sub(core).setLength(radius).add(core);
        if (at.y > 0) at.y += puff * Math.cos(at.x / w * Math.PI) * Math.sqrt(Math.max(0, Math.cos(at.z / d * Math.PI)));
        p.setXYZ(i, at.x, at.y, at.z);
    }
    g.computeVertexNormals();
    return g;
}

// stripes of cloth along the y direction of the picture
function striped(color) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 16;
    const g = canvas.getContext('2d');
    g.fillStyle = color;
    g.fillRect(0, 0, 256, 16);
    g.fillStyle = 'rgba(255,255,255,0.75)';
    for (const [x, width] of [[34, 22], [64, 5], [187, 5], [200, 22]]) g.fillRect(x, 0, width, 16);
    for (let x = 0; x < 256; x += 2) {
        g.fillStyle = `rgba(0,0,0,${x % 4 ? 0.07 : 0.02})`;
        g.fillRect(x, 0, 1, 16);
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    return map;
}

// water that moves with the time: rings run over a pool, streaks run down a fall
function water(falling) {
    const m = material(falling ? '#dff2fa' : '#4d8f9c', { roughness: 0.05, metalness: 0.1, envMapIntensity: 1.8,
        transparent: true, opacity: falling ? 0.75 : 0.85, depthWrite: !falling, side: falling ? THREE.DoubleSide : THREE.FrontSide });
    m.onBeforeCompile = shader => {
        shader.uniforms.windTime = wind.time;
        shader.vertexShader = shader.vertexShader
            .replace('void main() {', 'varying vec3 spot;\nvarying vec2 flow;\nvoid main() {')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\n spot = position; flow = uv;');
        shader.fragmentShader = shader.fragmentShader
            .replace('void main() {', 'uniform float windTime;\nvarying vec3 spot;\nvarying vec2 flow;\nvoid main() {')
            .replace(falling ? '#include <alphamap_fragment>' : '#include <normal_fragment_maps>', falling ? `
    float lane = floor(flow.x * 260.0), own = fract(sin(lane * 12.9898) * 43758.5453);
    float streak = pow(0.5 + 0.5 * sin((flow.y * (0.8 + own * 0.8) - windTime * (1.2 + own) + own) * 6.2832), 2.0);
    float thread = sin(fract(flow.x * 260.0) * 3.1416) * step(0.35, own);
    diffuseColor.a *= 0.1 + 0.9 * thread * (0.35 + 0.65 * streak);
    diffuseColor.rgb += 0.15 * streak;` : `#include <normal_fragment_maps>
    float r = length(spot.xy), ring = cos(r * 46.0 - windTime * 6.0) * 0.5 + cos(r * 23.0 - windTime * 3.3 + spot.x * 9.0) * 0.3;
    vec2 out2 = spot.xy / max(r, 0.001);
    normal = normalize(normal + (viewMatrix * vec4(out2.x, 0.0, -out2.y, 0.0)).xyz * ring * 0.12);`);
    };
    m.customProgramCacheKey = () => `water ${falling}`;
    return m;
}

// Furniture built from parts, in the item's own frame: x across, y up, z to the front; null if unknown.
export function thing(item) {
    const w = item.size, d = item.depth || item.size, h = item.height || 1, group = new THREE.Group();
    const part = (geometry, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
        const m = new THREE.Mesh(geometry, mat);
        m.position.set(x, y, z);
        m.rotation.set(rx, ry, rz);
        group.add(m);
        return m;
    };
    const box = (mat, x, y, z, bw, bh, bd, rx = 0) => part(new THREE.BoxGeometry(bw, bh, bd), mat, x, y, z, rx);
    const rod = (mat, from, to, radius, sides = 8) => {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, from.distanceTo(to), sides), mat);
        m.position.copy(from).lerp(to, 0.5);
        m.quaternion.setFromUnitVectors(v(0, 1, 0), to.clone().sub(from).normalize());
        group.add(m);
    };
    const iron = material('#26292c', { roughness: 0.55, metalness: 0.6 });
    const steel = material('#b9bcc0', { roughness: 0.35, metalness: 0.85 });
    switch (item.type) {
        case 'bench': {
            // park bench: cast iron sides, wooden slats on seat and back
            const seat = Math.min(0.45, h * 0.5), slats = skinned(item.color, 'planks', { roughness: 0.8 });
            for (const x of [-w / 2 + 0.06, w / 2 - 0.06]) {
                box(iron, x, seat / 2, d / 2 - 0.08, 0.05, seat, 0.05);
                box(iron, x, h / 2, -d / 2 + 0.1, 0.05, h, 0.05, -0.12);
                box(iron, x, seat - 0.02, 0, 0.05, 0.05, d - 0.1);
                box(iron, x, seat + 0.22, d / 2 - 0.1, 0.05, 0.04, d * 0.6);
                box(iron, x, seat + 0.11, d / 2 - 0.05, 0.04, 0.22, 0.04);
            }
            for (let i = 0; i < 4; i++) box(slats, 0, seat + 0.02, d / 2 - 0.1 - i * (d - 0.2) / 3.6, w, 0.035, (d - 0.2) / 4.5);
            for (let i = 0; i < 3; i++) box(slats, 0, seat + 0.17 + i * (h - seat - 0.2) / 3, -d / 2 + 0.13 - i * 0.03, w - 0.04, (h - seat - 0.2) / 4, 0.03, -0.12);
            return group;
        }
        case 'lounger': {
            // teak frame on spoked wheels, thick striped cushions and a rolled towel
            const y = Math.max(0.26, h * 0.6), hinge = -d / 2 + 0.66;
            const teak = skinned('#9a6a40', 'planks', { roughness: 0.6 });
            const cloth = material('#ffffff', { map: striped(item.color), roughness: 0.95 });
            const towel = material('#2f6f73', { roughness: 1 });
            for (const x of [-w / 2 + 0.035, w / 2 - 0.035]) {
                part(soft(0.06, 0.1, d, 0.015), teak, x, y - 0.05, 0);
                for (const z of [d / 2 - 0.12, hinge - 0.1]) part(soft(0.065, y - 0.08, 0.075, 0.012), teak, x, (y - 0.08) / 2, z, z > 0 ? 0.08 : 0);
                // curved armrest on two posts
                const arm = new THREE.CatmullRomCurve3([v(x, y + 0.2, -d / 2 + 0.42), v(x, y + 0.235, -d / 2 + 0.75), v(x, y + 0.21, -d / 2 + 1.05), v(x, y + 0.14, -d / 2 + 1.14)]);
                part(new THREE.TubeGeometry(arm, 20, 0.028, 8), teak, 0, 0, 0);
                for (const z of [-d / 2 + 0.5, -d / 2 + 1.02]) rod(teak, v(x, y - 0.02, z), v(x, y + 0.22, z), 0.022);
                const side = x + Math.sign(x) * 0.055, r = Math.min(0.11, y * 0.45), z = -d / 2 + 0.24;
                part(new THREE.TorusGeometry(r - 0.015, 0.018, 8, 32), iron, side, r, z, 0, Math.PI / 2);
                for (let i = 0; i < 4; i++) box(teak, side, r, z, 0.018, (r - 0.02) * 2, 0.022, i * Math.PI / 4);
                part(new THREE.CylinderGeometry(0.025, 0.025, 0.05, 12), steel, side, r, z, 0, 0, Math.PI / 2);
            }
            for (let z = hinge + 0.03; z < d / 2 - 0.03; z += 0.095) box(teak, 0, y - 0.02, z, w - 0.12, 0.02, 0.07);
            rod(teak, v(-w / 2 - 0.02, Math.min(0.11, y * 0.45), -d / 2 + 0.24), v(w / 2 + 0.02, Math.min(0.11, y * 0.45), -d / 2 + 0.24), 0.018);
            const long = d / 2 - hinge;
            part(soft(w - 0.13, 0.11, long, 0.045, 0.012), cloth, 0, y + 0.045, hinge + long / 2);
            const back = new THREE.Group();
            back.position.set(0, y + 0.035, hinge);
            back.rotation.x = 0.8;
            const add = (geometry, mat, px, py, pz, rz = 0) => {
                const m = new THREE.Mesh(geometry, mat);
                m.position.set(px, py, pz);
                m.rotation.z = rz;
                back.add(m);
            };
            add(soft(w - 0.13, 0.11, 0.7, 0.045, 0.012), cloth, 0, 0.01, -0.35);
            add(new THREE.BoxGeometry(w - 0.12, 0.025, 0.66), teak, 0, -0.06, -0.34);
            add(soft(w - 0.22, 0.11, 0.2, 0.055, 0.02), material('#f4efe4', { roughness: 0.95 }), 0, 0.095, -0.56);
            group.add(back);
            const roll = new THREE.CylinderGeometry(0.065, 0.065, w - 0.2, 24);
            part(roll, towel, 0, y + 0.175, d / 2 - 0.22, 0, 0, Math.PI / 2);
            for (const x of [-0.11, 0.11]) part(new THREE.TorusGeometry(0.066, 0.006, 6, 24), material('#f4efe4'), x, y + 0.175, d / 2 - 0.22, 0, Math.PI / 2);
            return group;
        }
        case 'parasol': {
            // domed cloth in two colours over ribs, scalloped edge, wooden pole on a stone foot
            const r = Math.max(w, d) / 2, top = h + 0.1, drop = Math.min(0.55, r * 0.4), gores = 8;
            const cream = '#f3ead6';
            const cloth = color => material(color, { roughness: 0.95, side: THREE.DoubleSide, emissive: color, emissiveIntensity: 0.07 });
            const fabrics = [cloth(item.color), cloth(cream)];
            const wood = skinned('#a9744a', 'planks', { roughness: 0.55 });
            const rim = a => v(Math.sin(a) * r, 0, Math.cos(a) * r);
            // s runs from one rib to the next, t from the tip to the edge
            const spot = (gore, s, t) => {
                const a = gore * Math.PI * 2 / gores, b = (gore + 1) * Math.PI * 2 / gores, hang = Math.sin(s * Math.PI);
                const p = rim(a).lerp(rim(b), s).multiplyScalar(t * (1 - 0.05 * hang * t));
                p.y = top - drop * Math.pow(t, 1.7) - 0.06 * hang * Math.sin(t * Math.PI * 0.85);
                return p;
            };
            const sheet = (mat, columns, rows, place) => {
                const g = new THREE.PlaneGeometry(1, 1, columns, rows), p = g.getAttribute('position'), uv = g.getAttribute('uv');
                for (let i = 0; i < p.count; i++) p.setXYZ(i, ...place(uv.getX(i), 1 - uv.getY(i)).toArray());
                g.computeVertexNormals();
                part(g, mat, 0, 0, 0);
            };
            for (let gore = 0; gore < gores; gore++) {
                const mat = fabrics[gore % 2], a = gore * Math.PI * 2 / gores;
                sheet(mat, 8, 10, (s, t) => spot(gore, s, Math.max(t, 0.001)));
                sheet(fabrics[(gore + 1) % 2], 16, 1, (s, t) => {
                    const p = spot(gore, s, 1);
                    p.y -= t * (0.05 + 0.09 * Math.abs(Math.sin(s * Math.PI * 2)));
                    return p;
                });
                const rib = new THREE.CatmullRomCurve3([0.02, 0.35, 0.7, 1.02].map(t => spot(gore, 0, t).add(v(0, -0.012, 0))));
                part(new THREE.TubeGeometry(rib, 16, 0.009, 5), wood, 0, 0, 0);
                part(new THREE.SphereGeometry(0.022, 8, 6), wood, ...spot(gore, 0, 1.02).add(v(0, -0.012, 0)).toArray());
                rod(wood, v(0, top - drop - 0.22, 0), spot(gore, 0, 0.55).add(v(0, -0.02, 0)), 0.008, 5);
            }
            rod(wood, v(0, 0.08, 0), v(0, top, 0), 0.028, 16);
            for (const [y, size, tall] of [[top - drop - 0.22, 0.05, 0.09], [top - 0.05, 0.055, 0.07], [0.95, 0.036, 0.12]])
                part(new THREE.CylinderGeometry(size, size, tall, 16), steel, 0, y, 0);
            const finial = [[0, 0], [0.05, 0.005], [0.025, 0.035], [0.045, 0.075], [0.02, 0.115], [0, 0.15]];
            part(new THREE.LatheGeometry(finial.map(p => new THREE.Vector2(...p)), 16), wood, 0, top, 0);
            const foot = [[0, 0], [0.3, 0], [0.3, 0.06], [0.27, 0.085], [0.09, 0.1], [0.05, 0.26], [0.042, 0.27]];
            part(new THREE.LatheGeometry(foot.map(p => new THREE.Vector2(...p)), 24), skinned('#8d8a82', 'plaster', { roughness: 0.9 }), 0, 0, 0);
            return group;
        }
        case 'fountain': {
            // two stone bowls on a turned column; water rises from the top and falls back down
            const stone = skinned(item.color, 'plaster', { roughness: 0.75, side: THREE.DoubleSide });
            const r = w / 2, tall = Math.max(h, 0.8), pool = 0.34, low = 0.34 + tall * 0.38, high = tall + 0.08;
            const turned = (points, segments, y = 0) =>
                part(new THREE.LatheGeometry(points.map(([x, py]) => new THREE.Vector2(x, py)), segments), stone, 0, y, 0);
            turned([[r * 1.02, 0], [r * 1.02, 0.06], [r * 0.95, 0.09], [r * 0.93, 0.3], [r, 0.34], [r, 0.4], [r * 0.95, 0.43],
                [r * 0.86, 0.41], [r * 0.84, 0.12], [0, 0.1]], 8);
            turned([[r * 0.3, 0.1], [r * 0.3, 0.17], [r * 0.16, 0.22], [r * 0.12, 0.34], [r * 0.19, 0.46], [r * 0.11, low - 0.12],
                [r * 0.15, low - 0.06]], 24);
            const bowl = (size, y) => turned([[r * 0.12, y - 0.1], [size * 0.6, y - 0.085], [size * 0.93, y - 0.035], [size, y],
                [size * 0.98, y + 0.028], [size * 0.9, y + 0.022], [size * 0.8, y - 0.02], [0, y - 0.04]], 40);
            bowl(r * 0.55, low);
            turned([[r * 0.14, low - 0.04], [r * 0.09, low + 0.06], [r * 0.12, low + 0.14], [r * 0.065, high - 0.08], [r * 0.1, high - 0.05]], 20);
            bowl(r * 0.3, high);
            turned([[r * 0.08, high - 0.04], [r * 0.05, high + 0.05], [r * 0.08, high + 0.09], [r * 0.025, high + 0.13], [0, high + 0.13]], 16);
            const still = water(false), fall = water(true);
            const disc = (radius, y, sides) => part(new THREE.CircleGeometry(radius, sides, sides === 8 ? Math.PI / 8 * 4 : 0), still, 0, y, 0, -Math.PI / 2);
            disc(r * 0.855, pool, 8);
            disc(r * 0.51, low, 40);
            disc(r * 0.27, high, 32);
            // a curtain over each rim, curving outwards as it drops
            const curtain = (radius, from, to) => {
                const path = Array.from({ length: 10 }, (_, i) => new THREE.Vector2(radius + 0.09 * Math.sqrt(i / 9), from - (from - to) * i / 9));
                part(new THREE.LatheGeometry(path, 48), fall, 0, 0, 0);
            };
            curtain(r * 0.55, low + 0.015, pool);
            curtain(r * 0.3, high + 0.015, low);
            for (let i = 0; i < 6; i++) {
                const a = i * Math.PI / 3, out = v(Math.sin(a), 0, Math.cos(a));
                const jet = new THREE.QuadraticBezierCurve3(v(0, high + 0.12, 0), v(0, high + 0.55, 0).addScaledVector(out, r * 0.14),
                    v(0, high, 0).addScaledVector(out, r * 0.26));
                part(new THREE.TubeGeometry(jet, 20, 0.008, 6), fall, 0, 0, 0);
            }
            return group;
        }
        case 'barbecue': {
            // kettle grill on three legs
            const enamel = material(item.color, { roughness: 0.3, metalness: 0.4 }), r = Math.min(w, d) / 2 * 0.9, y = h * 0.62;
            part(new THREE.SphereGeometry(r, 32, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), enamel, 0, y, 0);
            const lid = part(new THREE.SphereGeometry(r * 1.01, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), enamel, 0, y, 0);
            lid.scale.y = 0.85;
            part(new THREE.TorusGeometry(r, 0.012, 6, 32), steel, 0, y, 0, Math.PI / 2);
            rod(iron, v(-0.1, y + r * 0.85 + 0.05, 0), v(0.1, y + r * 0.85 + 0.05, 0), 0.015);
            for (let i = 0; i < 3; i++) {
                const a = i * Math.PI * 2 / 3 + 0.5;
                rod(steel, v(Math.sin(a) * r * 0.55, y - r * 0.7, Math.cos(a) * r * 0.55), v(Math.sin(a) * r * 0.85, 0.04, Math.cos(a) * r * 0.85), 0.014);
            }
            part(new THREE.CylinderGeometry(r * 0.5, r * 0.4, 0.08, 20), steel, 0, h * 0.2, 0);
            for (const s of [-1, 1]) part(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 16), iron, s * r * 0.8, 0.07, -r * 0.45, 0, 0, Math.PI / 2);
            return group;
        }
        case 'pool': {
            const water = material('#2f86b4', { roughness: 0.04, metalness: 0.05, envMapIntensity: 1.4, transparent: true, opacity: 0.88 });
            const liner = material('#bfe3f2', { roughness: 0.6 }), wall = material(item.color, { roughness: 0.5 });
            if (item.round) {
                const r = w / 2;
                part(new THREE.CylinderGeometry(r, r, h, 64, 1, true), wall, 0, h / 2, 0);
                part(new THREE.CylinderGeometry(r - 0.02, r - 0.02, h, 64, 1, true), Object.assign(liner.clone(), { side: THREE.BackSide }), 0, h / 2, 0);
                part(new THREE.TorusGeometry(r, 0.045, 8, 64), material('#dfe3e6', { roughness: 0.4 }), 0, h, 0, Math.PI / 2);
                for (let i = 0; i < 16; i++) {
                    const a = i * Math.PI / 8;
                    box(material('#dfe3e6', { roughness: 0.4 }), Math.sin(a) * (r + 0.03), h / 2, Math.cos(a) * (r + 0.03), 0.06, h, 0.06).rotation.y = a;
                }
                part(new THREE.CircleGeometry(r - 0.02, 64), water, 0, h - 0.12, 0, -Math.PI / 2);
            } else {
                box(wall, 0, h / 2, 0, w, h, d);
                part(new THREE.PlaneGeometry(w - 0.2, d - 0.2), water, 0, h + 0.005, 0, -Math.PI / 2);
            }
            // ladder over the edge
            const side = item.round ? w / 2 : d / 2;
            for (const x of [-0.22, 0.22]) {
                rod(steel, v(x, 0, side + 0.45), v(x, h + 0.25, side + 0.05), 0.02);
                rod(steel, v(x, h + 0.25, side + 0.05), v(x, h - 0.3, side - 0.35), 0.02);
            }
            for (let i = 1; i < 4; i++) box(steel, 0, i * h / 4, side + 0.45 - i * 0.4 / 4 * 1.0, 0.44, 0.03, 0.1);
            return group;
        }
        default: return null;
    }
}
