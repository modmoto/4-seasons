import * as THREE from '../lib/three/three.module.js';

// metres that one picture covers
const SIZES = {
    asphalt: 3, cobble: 2, grass: 2, gravel: 2, mulch: 2, paving: 2, planks: 1.8, plaster: 1, sand: 1.5, slabs: 2.15,
    soil: 1.3, 'tiles-clay': 2.5, 'tiles-grey': 1.5
};

// only the relief: the colour picture looks stained on a house wall
const PLAIN = new Set(['plaster']);

const loaded = new Map();
const loader = new THREE.TextureLoader();

function texture(file, colorSpace) {
    return loader.loadAsync(new URL(`../textures/${file}.jpg`, import.meta.url).href).then(t => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.colorSpace = colorSpace;
        t.anisotropy = 8;
        t.userData.shared = true;
        return t;
    });
}

// the mean colour of a picture, in the linear space the light is computed in
function mean(image) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 16;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    g.drawImage(image, 0, 0, 16, 16);
    const data = g.getImageData(0, 0, 16, 16).data, sum = [0, 0, 0];
    for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) sum[c] += data[i + c] / 255;
    return new THREE.Color().setRGB(sum[0] / 256, sum[1] / 256, sum[2] / 256, THREE.SRGBColorSpace);
}

function skin(name) {
    if (!loaded.has(name)) {
        const colour = PLAIN.has(name) ? null : texture(name, THREE.SRGBColorSpace);
        const files = Promise.all([colour, texture(`${name}_n`, THREE.NoColorSpace)]).then(([map, normalMap]) => {
            map?.repeat.setScalar(1 / SIZES[name]);
            normalMap.repeat.setScalar(1 / SIZES[name]);
            return { map, normalMap, mean: map && mean(map.image) };
        });
        files.catch(() => loaded.delete(name)); // try again with the next picture
        loaded.set(name, files);
    }
    return loaded.get(name);
}

// lays the picture flat onto every face, in metres; rows run level on walls and roofs
function unwrap(mesh, upright) {
    const geometry = mesh.geometry.clone();
    const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal');
    const turn = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld), up = new THREE.Vector3(0, 1, 0);
    const p = new THREE.Vector3(), n = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3();
    const uv = new Float32Array(position.count * 2);
    for (let i = 0; i < position.count; i++) {
        p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
        n.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize();
        if (Math.abs(n.y) > 0.99) u.set(1, 0, 0);
        else u.crossVectors(up, n).normalize();
        v.crossVectors(n, u);
        uv.set(upright ? [p.dot(v), -p.dot(u)] : [p.dot(u), p.dot(v)], i * 2);
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    mesh.geometry = geometry;
}

// Puts pictures on all materials that name one. Their colour stays, and until a picture arrives (or if it never
// does) the plain colour is shown.
export function dress(world, redraw) {
    world.updateMatrixWorld(true);
    const materials = new Map();
    world.traverse(o => {
        const name = o.isMesh && o.material.userData.skin;
        if (!name) return;
        // the grain of a board follows its longer side
        const size = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
        unwrap(o, name === 'planks' && size.y > 1.5 * Math.max(size.x, size.z));
        materials.set(o.material, name);
    });
    for (const [material, name] of materials)
        skin(name).then(({ map, normalMap, mean }) => {
            if (map) {
                const wanted = material.userData.color ? new THREE.Color(material.userData.color) : material.color.clone();
                material.color.setRGB(wanted.r / mean.r, wanted.g / mean.g, wanted.b / mean.b);
                if (!material.map?.userData.shared) material.map?.dispose();
                material.map = map;
            }
            material.normalMap = normalMap;
            material.needsUpdate = true;
            redraw();
        }, () => { });
}
