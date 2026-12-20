import * as THREE from '../lib/three/three.module.js';

// blades for the whole lawn: enough to look soft from eye height, few enough for a tablet
const MOST = 240000;

function inside(points, x, y) {
    let c = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const a = points[i], b = points[j];
        if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) c = !c;
    }
    return c;
}

const box = points => {
    const xs = points.map(p => p.x), ys = points.map(p => p.y);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};

// Grass blades on the lawn inside the boundary, none where something else covers the ground; taller in meadows.
// height(x, north) gives the ground there.
export function lawn(boundary, holes, meadows, color, height, rnd) {
    const [west, south, east, north] = box(boundary);
    const area = (east - west) * (north - south);
    const step = Math.max(Math.sqrt(area / MOST), 0.045);
    const cut = holes.map(points => ({ points, box: box(points) }));
    const tall = meadows.map(points => ({ points, box: box(points) }));
    const hit = (list, x, y) => list.some(({ points, box: [a, b, c, d] }) => x >= a && x <= c && y >= b && y <= d && inside(points, x, y));
    const position = [], shade = [], normal = [];
    for (let y = south; y < north; y += step)
        for (let x = west; x < east; x += step) {
            const px = x + rnd() * step, py = y + rnd() * step;
            if (!inside(boundary, px, py) || hit(cut, px, py)) continue;
            const meadow = hit(tall, px, py);
            const h = meadow ? 0.18 + rnd() * 0.3 : 0.04 + rnd() * 0.06, w = meadow ? 0.008 : 0.006 + rnd() * 0.004;
            const turn = rnd() * Math.PI, lean = (rnd() - 0.5) * h * 0.9, lean2 = (rnd() - 0.5) * h * 0.9;
            const cx = Math.cos(turn) * w, cz = Math.sin(turn) * w, ground = height(px, py);
            position.push(px - cx, ground, -py - cz, px + cx, ground, -py + cz, px + lean, ground + h, -py + lean2);
            const light = 0.8 + rnd() * 0.35, dry = rnd() < 0.08 ? 1.25 : 1;
            shade.push(0.6, 0.62, 0.55, 0.6, 0.62, 0.55, light * dry, light, light * (dry > 1 ? 0.7 : 0.92));
            // the light falls as on the ground, a little towards where the blade leans
            const n = new THREE.Vector3(lean * 2, 1, lean2 * 2).normalize();
            for (let k = 0; k < 3; k++) normal.push(n.x, n.y, n.z);
        }
    if (!position.length) return null;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
    geometry.userData.flat = true;
    const blades = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
        color, roughness: 0.85, vertexColors: true, side: THREE.DoubleSide
    }));
    // both faces of a blade take the light as its front does
    blades.material.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
            THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
    };
    blades.material.customProgramCacheKey = () => 'blades';
    return blades;
}

// large soft patches, so that the lawn picture does not repeat visibly
export function patches(material) {
    material.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader
            .replace('void main() {', `
float patchHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float patchNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(patchHash(i), patchHash(i + vec2(1, 0)), f.x), mix(patchHash(i + vec2(0, 1)), patchHash(i + 1.0), f.x), f.y);
}
void main() {`)
            .replace('#include <map_fragment>', `#include <map_fragment>
    #ifdef USE_MAP
    float patchy = patchNoise(vMapUv * 0.45) * 0.6 + patchNoise(vMapUv * 1.7 + 3.0) * 0.4;
    diffuseColor.rgb *= mix(vec3(0.8, 0.86, 0.78), vec3(1.12, 1.07, 0.9), patchy);
    #endif`);
    };
    material.customProgramCacheKey = () => 'patches';
}
