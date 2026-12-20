import * as THREE from '../lib/three/three.module.js';
import { GLTFLoader } from '../lib/three/addons/loaders/GLTFLoader.js';

// folder in models/, where a file holds several things the name of the one meant, and the turn that makes it face +z
const FILES = { chair: ['bistro', 'chair_01', Math.PI], table: ['bistro', 'table'], 'rain-barrel': ['barrel'] };
const models = new Map();

// the mean colour of the model's picture, to paint it in the chosen colour
function mean(image) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 16;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    g.drawImage(image, 0, 0, 16, 16);
    const data = g.getImageData(0, 0, 16, 16).data, sum = [0, 0, 0];
    for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) sum[c] += data[i + c] / 255;
    return new THREE.Color().setRGB(sum[0] / 256, sum[1] / 256, sum[2] / 256, THREE.SRGBColorSpace);
}

// each model on its own: one that fails leaves its simple shape in place
export function loadModels() {
    const loader = new GLTFLoader(), files = new Map();
    return Promise.allSettled(Object.entries(FILES).map(async ([type, [folder, part, turn = 0]]) => {
        if (!files.has(folder)) files.set(folder, loader.loadAsync(new URL(`../models/${folder}/model.gltf`, import.meta.url).href));
        const { scene: file } = await files.get(folder);
        const scene = part ? new THREE.Group().add(file.getObjectByName(part).clone()) : file;
        const inner = scene.children[0];
        scene.traverse(o => {
            if (o === inner && part) o.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn);
            if (!o.isMesh) return;
            o.geometry.userData.shared = true;
            for (const t of [o.material.map, o.material.normalMap, o.material.roughnessMap]) if (t) t.userData.shared = true;
            o.material.userData.mean = mean(o.material.map.image);
        });
        scene.updateMatrixWorld(true);
        models.set(type, { scene, box: new THREE.Box3().setFromObject(scene) });
    }));
}

// the model stretched to the measures of the item, standing on the ground; null without one
export function model(item) {
    const source = models.get(item.type);
    if (!source) return null;
    const { min, max } = source.box, scene = source.scene.clone();
    const scale = new THREE.Vector3(item.size / (max.x - min.x), (item.height || 1) / (max.y - min.y),
        (item.depth || item.size) / (max.z - min.z));
    scene.scale.copy(scale);
    scene.position.set(-(min.x + max.x) / 2 * scale.x, -min.y * scale.y, -(min.z + max.z) / 2 * scale.z);
    scene.traverse(o => {
        if (!o.isMesh) return;
        const wanted = new THREE.Color(item.color), { mean } = o.material.userData;
        o.material = o.material.clone();
        o.material.color.setRGB(wanted.r / mean.r, wanted.g / mean.g, wanted.b / mean.b);
    });
    return scene;
}
