import * as THREE from '../lib/three/three.module.js';

const material = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...options });
const skinned = (color, skin, options = {}) => material(color, { ...options, userData: { skin } });
const v = (x, y, z) => new THREE.Vector3(x, y, z);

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
            const frame = steel, cushion = material(item.color, { roughness: 0.95 }), y = Math.max(0.28, h * 0.75);
            for (const x of [-w / 2 + 0.03, w / 2 - 0.03]) {
                rod(frame, v(x, y, d / 2 - 0.05), v(x, y, -d / 2 + 0.55), 0.018);
                rod(frame, v(x, 0.02, d / 2 - 0.08), v(x, y, d / 2 - 0.1), 0.016);
                rod(frame, v(x, 0.05, -d / 2 + 0.6), v(x, y, -d / 2 + 0.6), 0.016);
                part(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 16), iron, x, 0.07, -d / 2 + 0.6, 0, 0, Math.PI / 2);
            }
            const mattress = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.08, d - 0.6, 1, 1, 1), cushion);
            mattress.position.set(0, y + 0.05, 0.27);
            group.add(mattress);
            const back = new THREE.Group();
            back.position.set(0, y + 0.03, -d / 2 + 0.6);
            back.rotation.x = 0.75;
            const rest = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.08, 0.62), cushion);
            rest.position.set(0, 0.02, -0.31);
            back.add(rest);
            const pillow = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, w - 0.12, 16), cushion);
            pillow.rotation.z = Math.PI / 2;
            pillow.position.set(0, 0.1, -0.5);
            back.add(pillow);
            group.add(back);
            return group;
        }
        case 'parasol': {
            const r = Math.max(w, d) / 2, top = h, sag = Math.min(0.5, r * 0.28);
            const fabric = material(item.color, { roughness: 1, side: THREE.DoubleSide });
            rod(steel, v(0, 0.05, 0), v(0, top + 0.1, 0), 0.022, 12);
            for (const a of [0, Math.PI / 2]) part(new THREE.BoxGeometry(0.9, 0.06, 0.08), iron, 0, 0.03, 0, 0, a);
            // eight cloth panels that hang a little between the ribs
            const profile = [];
            for (let i = 0; i <= 8; i++) {
                const t = i / 8;
                profile.push(new THREE.Vector2(Math.max(0.03, r * t), top - sag * Math.pow(t, 1.4)));
            }
            const canopy = new THREE.LatheGeometry(profile.reverse(), 8);
            part(canopy, fabric, 0, 0, 0, 0, Math.PI / 8);
            part(new THREE.CylinderGeometry(r * 0.98, r * 0.98, 0.14, 8, 1, true), fabric, 0, top - sag - 0.07, 0, 0, Math.PI / 8);
            for (let i = 0; i < 8; i++) {
                const a = i * Math.PI / 4, out = v(Math.sin(a), 0, Math.cos(a));
                rod(steel, v(0, top - 0.02, 0).addScaledVector(out, 0.05), v(0, top - sag - 0.03, 0).addScaledVector(out, r * 0.98), 0.008, 4);
                rod(steel, v(0, top - 0.6, 0), v(0, top - sag * 0.4 - 0.05, 0).addScaledVector(out, r * 0.5), 0.006, 4);
            }
            part(new THREE.SphereGeometry(0.05, 12, 8), steel, 0, top + 0.12, 0);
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
