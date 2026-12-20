import * as THREE from '../lib/three/three.module.js';

const UP = new THREE.Vector3(0, 1, 0);
const v = (x, y, z) => new THREE.Vector3(x, y, z);
export const DAISY = 'daisy', TULIP = 'tulip', TRUMPET = 'trumpet', ROSE = 'rose', ANEMONE = 'anemone', CLUSTER = 'cluster', SPIKE = 'spike',
    BELL = 'bell', BALL = 'ball', STAR = 'star', BLOSSOM = 'blossom', PLUME = 'plume';

// a flower of radius about 1 that opens upwards, as triangles: petals in the colour of the bloom, heart in its own
function draft(rnd) {
    const petals = [], heart = [];
    const turn = new THREE.Matrix4(), spin = new THREE.Matrix3();

    // a surface given by place(u, s) with u from 0 to 1 and s from -1 to 1
    function surface(out, place, rows, columns, shade) {
        const grid = [];
        for (let i = 0; i <= rows; i++)
            grid.push(Array.from({ length: columns + 1 }, (_, j) => {
                // rows lie closer together near the end, so that it comes out round
                const u = Math.sin(i / rows * Math.PI / 2), s = j / columns * 2 - 1, p = place(u, s);
                const along = place(Math.min(1, u + 0.02), s).sub(place(Math.max(0, u - 0.02), s));
                const across = place(u, s + 0.02).sub(place(u, s - 0.02));
                const n = across.cross(along);
                if (n.lengthSq() < 1e-12) n.copy(UP);
                // tipped towards the sky, so that steep petals do not turn black
                n.normalize().addScaledVector(UP, 0.7).normalize();
                return [p.applyMatrix4(turn), n.applyMatrix3(spin).normalize(), shade(u, s)];
            }));
        for (let i = 0; i < rows; i++)
            for (let j = 0; j < columns; j++) {
                const c = [grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]];
                for (const k of [0, 1, 2, 0, 2, 3]) out.push(c[k]);
            }
    }

    // a rounded petal that leaves the middle at angle lift and bends by curl on its way out
    function petal(angle, { length = 1, width = 0.4, lift = 0.2, curl = 0, cup = 0.2, start = 0.08, y = 0, rows = 5, light = 1 }) {
        const out = v(Math.cos(angle), 0, Math.sin(angle)), side = v(-out.z, 0, out.x);
        const spine = [v(out.x * start, y, out.z * start)];
        for (let i = 0; i < 16; i++) {
            const e = lift + curl * (i + 0.5) / 16;
            spine.push(spine[i].clone().addScaledVector(out, Math.cos(e) * length / 16).addScaledVector(UP, Math.sin(e) * length / 16));
        }
        surface(petals, (u, s) => {
            const k = Math.min(15, Math.floor(u * 16)), f = u * 16 - k;
            const half = width / 2 * Math.sqrt(Math.max(0, 1 - ((Math.min(u, 1) - 0.54) / 0.475) ** 2));
            return spine[k].clone().lerp(spine[k + 1], f).addScaledVector(side, s * half).addScaledVector(UP, cup * s * s * half);
        }, rows, cup > 0.4 ? 4 : 2, (u, s) => light * (0.55 + 0.55 * Math.sqrt(u) - 0.08 * (1 - Math.abs(s))));
    }

    const ring = (count, offset, options) => {
        for (let i = 0; i < count; i++)
            petal(offset + (i + (rnd() - 0.5) * 0.25) * Math.PI * 2 / count,
                { ...options, length: (options.length ?? 1) * (0.9 + rnd() * 0.2), lift: (options.lift ?? 0.2) + (rnd() - 0.5) * 0.15 });
    };

    // a bumpy cushion in the middle
    function dome(radius, height, y = 0, around = 12, up = 4) {
        surface(heart, (u, s) => {
            const a = -(s + 1) * Math.PI, e = u * Math.PI / 2;
            return v(Math.cos(a) * Math.cos(e) * radius, y + Math.sin(e) * height, Math.sin(a) * Math.cos(e) * radius);
        }, up, around, (u, s) => 0.7 + 0.35 * u + (Math.round((s + 1) * around / 2 + u * up) % 2 ? 0.18 : -0.08));
    }

    function stamens(count, reach, y) {
        for (let i = 0; i < count; i++) {
            const a = i * 2.4, d = reach * Math.sqrt((i + 0.5) / count);
            turn.makeTranslation(Math.cos(a) * d, y + rnd() * 0.06, Math.sin(a) * d);
            dome(0.055, 0.08, 0, 5, 2);
        }
        turn.identity();
    }

    // moves everything that follows to a spot, leaning towards dir
    function place(at, dir, size) {
        turn.compose(at, new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize()), v(size, size, size));
        spin.getNormalMatrix(turn);
    }

    function floret(at, dir, size, count = 5, rows = 3, light = 1) {
        place(at, dir, size);
        ring(count, rnd() * 6, { lift: 0.3, curl: -0.2, width: 0.95, rows, light });
        dome(0.2, 0.16, 0, 5, 1);
        turn.identity();
        spin.identity();
    }

    return { petals, heart, petal, ring, dome, stamens, floret, surface, place, reset: () => { turn.identity(); spin.identity(); } };
}

const build = {
    [DAISY](d, rnd) {
        d.ring(17, 0, { width: 0.27, lift: 0.22, curl: -0.5, cup: 0.35 });
        d.ring(13, 0.2, { length: 0.78, width: 0.25, lift: 0.5, curl: -0.45, cup: 0.35, y: 0.03 });
        d.dome(0.3, 0.24, 0.03, 14, 4);
    },
    [TULIP](d) {
        d.ring(3, 0, { length: 1.6, width: 1.25, lift: 0.5, curl: 1.35, cup: 0.7, y: -0.35, rows: 7 });
        d.ring(3, Math.PI / 3, { length: 1.5, width: 1.15, lift: 0.7, curl: 1.1, cup: 0.65, y: -0.32, light: 0.92, rows: 7 });
        d.stamens(5, 0.16, 0.25);
    },
    [TRUMPET](d) {
        d.ring(3, 0, { width: 0.7, lift: 0.15, curl: 0.1, cup: 0.25 });
        d.ring(3, Math.PI / 3, { width: 0.65, lift: 0.2, curl: 0.1, cup: 0.25, y: 0.02 });
        // the tube in the middle with its wavy rim
        d.surface(d.heart, (u, s) => {
            const a = s * Math.PI, r = 0.2 + 0.1 * u + 0.08 * u ** 4;
            return v(Math.cos(a) * r, 0.05 + u * 0.55 + (u > 0.9 ? 0.04 * Math.cos(a * 9) : 0), Math.sin(a) * r);
        }, 4, 18, u => 0.7 + 0.35 * u);
    },
    [ROSE](d) {
        d.ring(7, 0, { length: 1, width: 0.85, lift: 0.1, curl: 0.55, cup: 0.45 });
        d.ring(6, 0.4, { length: 0.82, width: 0.75, lift: 0.5, curl: 0.55, cup: 0.6, y: 0.05 });
        d.ring(5, 0.9, { length: 0.62, width: 0.6, lift: 0.85, curl: 0.55, cup: 0.7, y: 0.1, light: 0.92 });
        d.ring(4, 1.5, { length: 0.42, width: 0.45, lift: 1.15, curl: 0.55, cup: 0.8, y: 0.12, light: 0.85 });
        d.ring(3, 2.2, { length: 0.28, width: 0.34, lift: 1.35, curl: 0.5, cup: 0.8, start: 0.02, y: 0.14, light: 0.8 });
    },
    [ANEMONE](d) {
        d.ring(5, 0, { width: 0.95, lift: 0.25, curl: 0.35, cup: 0.35 });
        d.ring(5, 0.62, { length: 0.85, width: 0.8, lift: 0.45, curl: 0.35, cup: 0.35, y: 0.02 });
        d.dome(0.2, 0.2, 0.05, 10, 3);
        d.stamens(14, 0.38, 0.1);
    },
    [CLUSTER](d, rnd) {
        for (let i = 0; i < 24; i++) {
            const a = i * 2.4, f = Math.sqrt((i + 0.5) / 24), dir = v(Math.cos(a) * f * 0.9, 1, Math.sin(a) * f * 0.9);
            d.floret(v(Math.cos(a) * f * 1.05, 0.5 * (1 - f * f) + rnd() * 0.08, Math.sin(a) * f * 1.05), dir, 0.3, 5, 2, 0.9 + rnd() * 0.2);
        }
    },
    [SPIKE](d, rnd) {
        for (let i = 0; i < 46; i++) {
            const t = i / 46, a = i * 2.4, out = v(Math.cos(a), 0, Math.sin(a)), r = 0.2 * (1 - t * 0.75);
            d.place(out.clone().multiplyScalar(r * 0.5).add(v(0, t * 2.4, 0)), out.clone().add(v(0, 0.8, 0)), 0.34 * (1 - t * 0.55));
            d.ring(3, rnd() * 6, { lift: 0.55, curl: -0.6, width: 0.7, cup: 0.4, rows: 2, light: 0.85 + t * 0.25 + rnd() * 0.1 });
        }
        d.reset();
    },
    [BELL](d, rnd) {
        for (let i = 0; i < 5; i++) {
            const t = i / 4, x = -0.7 + t * 1.6, y = 0.55 - Math.pow(t - 0.35, 2) * 1.1, size = 0.5 - t * 0.14;
            d.place(v(x, y, (rnd() - 0.5) * 0.3), v((rnd() - 0.5) * 0.3, 1, (rnd() - 0.5) * 0.3), size);
            d.surface(d.petals, (u, s) => {
                const a = s * Math.PI, flare = 0.55 * Math.pow(Math.sin(Math.min(1, u * 1.5) * Math.PI / 2), 0.6) + 0.28 * Math.pow(u, 5);
                const lobe = u > 0.9 ? 0.12 * Math.cos(a * 6) : 0;
                return v(Math.cos(a) * flare, -u * 1.25 - lobe, Math.sin(a) * flare);
            }, 7, 18, (u, s) => 0.7 + 0.4 * u);
        }
        d.reset();
    },
    [BALL](d, rnd) {
        for (let i = 0; i < 46; i++) {
            const y = 1 - (i + 0.5) / 46 * 1.85, r = Math.sqrt(1 - y * y), a = i * 2.4, dir = v(Math.cos(a) * r, y, Math.sin(a) * r);
            d.floret(dir.clone().multiplyScalar(0.8 + rnd() * 0.15).add(v(0, 0.3, 0)), dir, 0.27, 5, 2, 0.75 + 0.35 * (y + 1) / 2);
        }
    },
    [STAR](d, rnd) {
        d.floret(v(0, 0, 0), UP, 1, 5, 3);
    },
    [BLOSSOM](d, rnd) {
        for (let i = 0; i < 3; i++) {
            const a = i * 2.1 + rnd(), dir = v(Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5);
            d.floret(v(Math.cos(a) * 0.55, rnd() * 0.25, Math.sin(a) * 0.55), dir, 0.62, 5, 3, 0.95 + rnd() * 0.15);
        }
    },
    [PLUME](d, rnd) {
        for (let i = 0; i < 90; i++) {
            const t = rnd(), a = rnd() * 6.3, y = t * 2;
            d.petal(a, { length: 0.25 + 0.35 * Math.sin(t * Math.PI), width: 0.07, lift: 0.7, curl: -0.9, cup: 0, start: 0, y, rows: 2, light: 0.8 + rnd() * 0.35 });
        }
    }
};

const made = new Map();

// a few variants of every flower, so that neighbours differ
export function flower(type, variant) {
    const key = `${type} ${variant % 3}`;
    if (!made.has(key)) {
        let seed = 977 + (variant % 3) * 131 + type.length * 17 + type.charCodeAt(0);
        const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        const d = draft(rnd);
        build[type](d, rnd);
        made.set(key, d);
    }
    return made.get(key);
}
