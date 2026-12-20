import * as THREE from '../lib/three/three.module.js';

const vertex = /* glsl */`
varying vec2 vUv;
void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const skyShader = {
    vertexShader: /* glsl */`
varying vec3 vDirection;
void main() {
    vDirection = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: /* glsl */`
uniform vec3 zenith, horizon, earth, sunColor, sunDirection, cloudColor;
uniform float clouds, stars, disc;
varying vec3 vDirection;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
}
float fbm(vec2 p) {
    float sum = 0.0, weight = 0.5;
    for (int i = 0; i < 5; i++) { sum += weight * noise(p); p *= 2.1; weight *= 0.5; }
    return sum;
}

void main() {
    vec3 d = normalize(vDirection);
    float up = max(d.y, 0.0);
    vec3 color = mix(horizon, zenith, pow(up, 0.55));
    float sun = max(dot(d, sunDirection), 0.0);
    color += sunColor * (pow(sun, 8.0) * 0.12 + disc * (pow(sun, 2500.0) * 6.0 + pow(sun, 200.0) * 0.25));
    if (stars > 0.0 && d.y > 0.0) {
        vec2 cell = floor(d.xz / (d.y + 0.6) * 260.0);
        color += stars * step(0.997, hash(cell)) * hash(cell + 3.0) * smoothstep(0.02, 0.3, d.y);
    }
    float cover = smoothstep(clouds, clouds + 0.3, fbm(d.xz / (up + 0.18) * 1.6));
    color = mix(color, cloudColor, cover * smoothstep(0.0, 0.2, d.y));
    color = mix(color, earth, smoothstep(0.0, -0.08, d.y));
    gl_FragColor = vec4(color, 1.0);
}`
};

// darkens corners and contact points, computed from the depth of the picture
const occlusionShader = /* glsl */`
uniform sampler2D depth;
uniform mat4 projection, inverseProjection;
uniform vec2 texel;
uniform float radius;
varying vec2 vUv;

vec3 viewAt(vec2 uv) {
    // the middle of a depth pixel: half size pixels lie exactly between four, which paints stripes
    uv = (floor(uv / texel) + 0.5) * texel;
    vec4 p = inverseProjection * vec4(vec3(uv, texture2D(depth, uv).x) * 2.0 - 1.0, 1.0);
    return p.xyz / p.w;
}

void main() {
    // a fixed depth pixel: rounding between two of them paints stripes
    vec2 here = (floor(vUv / texel - 0.5) + 0.5) * texel;
    if (texture2D(depth, here).x >= 1.0) { gl_FragColor = vec4(1.0); return; }
    vec3 p = viewAt(here);
    // the nearer neighbour on each axis, so that edges do not bend the normal
    vec3 r = viewAt(here + vec2(texel.x, 0)) - p, l = p - viewAt(here - vec2(texel.x, 0));
    vec3 t = viewAt(here + vec2(0, texel.y)) - p, b = p - viewAt(here - vec2(0, texel.y));
    vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
    vec2 reach = min(radius * vec2(projection[0][0], projection[1][1]) / -p.z * 0.5, vec2(0.12));
    float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
    float sum = 0.0;
    for (int i = 0; i < 16; i++) {
        float f = (float(i) + 0.5) / 16.0, a = turn + float(i) * 2.39996;
        vec3 v = viewAt(here + vec2(cos(a), sin(a)) * reach * sqrt(f)) - p;
        float length2 = dot(v, v);
        sum += max(dot(v, n) * inversesqrt(length2 + 1e-5) - 0.12, 0.0) * max(1.0 - length2 / (radius * radius), 0.0);
    }
    gl_FragColor = vec4(vec3(clamp(1.0 - sum / 16.0 * 2.2, 0.0, 1.0)), 1.0);
}`;

const compositeShader = /* glsl */`
uniform sampler2D color, occlusion, depth;
uniform vec2 texel;
uniform float near, far;
varying vec2 vUv;

float distanceAt(vec2 uv) { return near * far / (far - texture2D(depth, uv).x * (far - near)); }

void main() {
    float here = distanceAt(vUv), sum = 0.0, weights = 0.0;
    // smooths the grain without bleeding over edges
    for (int x = -2; x < 2; x++)
        for (int y = -2; y < 2; y++) {
            vec2 uv = vUv + (vec2(x, y) + 0.5) * texel;
            float weight = 1.0 / (0.02 + abs(distanceAt(uv) - here) / here * 20.0);
            sum += texture2D(occlusion, uv).x * weight;
            weights += weight;
        }
    float shade = mix(sum / weights, 1.0, smoothstep(25.0, 60.0, here));
    gl_FragColor = vec4(texture2D(color, vUv).rgb * shade, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}`;

// sky, sun with soft shadows, ambient light from the sky and ambient occlusion
export function lighting(renderer, scene) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false; // the garden stands still, one shadow picture per change is enough
    renderer.toneMapping = THREE.NeutralToneMapping;

    const sun = new THREE.DirectionalLight();
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.025;
    sun.shadow.radius = 3;
    scene.add(sun, sun.target);
    scene.fog = new THREE.Fog('#ffffff', 40, 170);

    const uniform = value => ({ value });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({
        ...skyShader, side: THREE.BackSide, depthWrite: false,
        uniforms: {
            zenith: uniform(new THREE.Color()), horizon: uniform(new THREE.Color()), earth: uniform(new THREE.Color()),
            sunColor: uniform(new THREE.Color()), cloudColor: uniform(new THREE.Color()), sunDirection: uniform(new THREE.Vector3()),
            clouds: uniform(0.5), stars: uniform(0), disc: uniform(1)
        }
    }));
    sky.renderOrder = -1;
    sky.frustumCulled = false;
    scene.add(sky);
    const skyAlone = new THREE.Scene();
    const skyCopy = new THREE.Mesh(sky.geometry, sky.material);
    skyAlone.add(skyCopy);
    const pmrem = new THREE.PMREMGenerator(renderer);
    let environment;

    const depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    const picture = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture });
    const shade = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
    const pass = (fragmentShader, uniforms, toneMapped) =>
        new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader, uniforms, toneMapped, depthTest: false, depthWrite: false });
    const occlusion = pass(occlusionShader, {
        depth: uniform(depthTexture), projection: uniform(new THREE.Matrix4()), inverseProjection: uniform(new THREE.Matrix4()),
        texel: uniform(new THREE.Vector2()), radius: uniform(0.7)
    }, false);
    const composite = pass(compositeShader, {
        color: uniform(picture.texture), occlusion: uniform(shade.texture), depth: uniform(depthTexture),
        texel: uniform(new THREE.Vector2()), near: uniform(0.1), far: uniform(400)
    }, true);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), occlusion);
    const flat = new THREE.Scene(), still = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    flat.add(quad);

    return {
        // centre and reach describe the part of the world that gets shadows
        set(month, night, centre, reach) {
            const winter = month <= 2 || month >= 11;
            const u = sky.material.uniforms;
            // higher in summer, from the south
            const direction = new THREE.Vector3(20, 15 + 30 * Math.max(0, Math.cos((month - 6) * Math.PI / 6)), 30).normalize();
            u.zenith.value.set(night ? '#040818' : winter ? '#7f9bbd' : '#5b8fd0');
            u.horizon.value.set(night ? '#222c4a' : winter ? '#d3dbe2' : '#d8e2ea');
            u.earth.value.set(night ? '#0b0d10' : '#8a8468');
            u.sunColor.value.set(night ? '#31406b' : '#ffe9c4');
            u.cloudColor.value.set(night ? '#141b30' : winter ? '#e4e7ea' : '#ffffff');
            u.sunDirection.value.copy(direction);
            u.clouds.value = winter ? 0.38 : 0.52;
            u.stars.value = night ? 1 : 0;

            u.disc.value = 0; // the sun itself is the directional light
            const before = environment;
            environment = pmrem.fromScene(skyAlone, 0, 0.1, 1000);
            before?.dispose();
            scene.environment = environment.texture;
            scene.environmentIntensity = night ? 5 : 0.85;
            u.disc.value = night ? 0 : 1;

            scene.fog.color.copy(u.horizon.value);
            sun.color.set(night ? '#8fa6ff' : winter ? '#fff0da' : '#ffe9c6');
            sun.intensity = night ? 0.35 : winter ? 2.3 : 3.4;
            sun.target.position.copy(centre);
            sun.position.copy(centre).addScaledVector(direction, reach * 2);
            Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.5, far: reach * 4 });
            sun.shadow.camera.updateProjectionMatrix();
            renderer.shadowMap.needsUpdate = true;
        },
        resize() {
            const size = renderer.getDrawingBufferSize(new THREE.Vector2());
            const half = [Math.ceil(size.x / 2), Math.ceil(size.y / 2)];
            picture.setSize(size.x, size.y);
            shade.setSize(...half);
            occlusion.uniforms.texel.value.set(1 / size.x, 1 / size.y);
            composite.uniforms.texel.value.set(1 / half[0], 1 / half[1]);
        },
        render(camera) {
            sky.position.copy(camera.position);
            renderer.setRenderTarget(picture);
            renderer.render(scene, camera);
            occlusion.uniforms.projection.value.copy(camera.projectionMatrix);
            occlusion.uniforms.inverseProjection.value.copy(camera.projectionMatrixInverse);
            composite.uniforms.near.value = camera.near;
            composite.uniforms.far.value = camera.far;
            quad.material = occlusion;
            renderer.setRenderTarget(shade);
            renderer.render(flat, still);
            quad.material = composite;
            renderer.setRenderTarget(null);
            renderer.render(flat, still);
        },
        dispose() {
            for (const o of [environment, pmrem, picture, shade, depthTexture, sun.shadow, occlusion, composite, quad.geometry,
                sky.geometry, sky.material]) o?.dispose();
        }
    };
}
