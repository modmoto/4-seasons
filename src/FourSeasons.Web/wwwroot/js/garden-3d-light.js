import * as THREE from '../lib/three/three.module.js';
import { wind } from './garden-3d-wind.js';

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
uniform vec3 zenith, horizon, earth, sunColor, sunDirection, cloudColor, hills;
uniform float clouds, stars, disc, moon;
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
    float up = max(d.y, 0.0), sun = max(dot(d, sunDirection), 0.0);
    // haze is thicker towards the horizon and warmer around the sun
    vec3 color = mix(horizon, zenith, pow(up, 0.45));
    color = mix(color, horizon * vec3(1.06, 1.0, 0.92), pow(sun, 3.0) * 0.5 * (1.0 - up));
    color += sunColor * (pow(sun, 12.0) * 0.25 + pow(sun, 64.0) * 0.4);
    color += sunColor * disc * (smoothstep(0.99965, 0.9998, sun) * 40.0);
    color += vec3(0.75, 0.8, 1.0) * moon * smoothstep(0.99975, 0.9999, dot(d, normalize(vec3(-0.45, 0.5, -0.7))));
    if (stars > 0.0 && d.y > 0.0) {
        vec2 cell = floor(d.xz / (d.y + 0.6) * 300.0);
        color += stars * step(0.996, hash(cell)) * hash(cell + 3.0) * 1.5 * smoothstep(0.02, 0.3, d.y);
    }
    // clouds: thicker ones are darker underneath, lit at the edge facing the sun
    vec2 at = d.xz / (up + 0.12) * 1.4;
    float shape = fbm(at), cover = smoothstep(clouds, clouds + 0.28, shape);
    float thick = smoothstep(clouds + 0.05, clouds + 0.5, fbm(at + sunDirection.xz * 0.12));
    vec3 cloud = cloudColor * (1.08 - 0.38 * thick) + sunColor * pow(sun, 6.0) * 0.6 * (1.0 - thick);
    color = mix(color, cloud, cover * smoothstep(0.0, 0.18, d.y) * 0.95);
    // a row of far hills and woods in the haze all around
    float azimuth = atan(d.z, d.x);
    float ridge = 0.012 + 0.02 * fbm(vec2(azimuth * 3.0, 1.0)) + 0.012 * fbm(vec2(azimuth * 18.0, 4.0));
    color = mix(color, hills, smoothstep(ridge + 0.002, ridge - 0.002, d.y) * smoothstep(-0.05, 0.0, d.y));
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
    gl_FragColor = vec4(vec3(clamp(1.0 - sum / 16.0 * 2.4, 0.0, 1.0)), 1.0);
}`;

// the bright parts, smaller and smaller; the first step keeps only what shines
const downShader = /* glsl */`
uniform sampler2D source;
uniform vec2 texel;
uniform float threshold;
varying vec2 vUv;
vec3 at(vec2 o) {
    vec3 c = texture2D(source, vUv + o * texel).rgb;
    if (threshold > 0.0) {
        float bright = max(c.r, max(c.g, c.b));
        c *= clamp((bright - threshold) / max(bright, 1e-4), 0.0, 1.0);
        c = min(c, vec3(40.0));
    }
    return c;
}
void main() {
    vec3 sum = at(vec2(0.0)) * 4.0 + at(vec2(-1.0, -1.0)) + at(vec2(1.0, -1.0)) + at(vec2(-1.0, 1.0)) + at(vec2(1.0, 1.0));
    gl_FragColor = vec4(sum / 8.0, 1.0);
}`;

const upShader = /* glsl */`
uniform sampler2D source;
uniform vec2 texel;
varying vec2 vUv;
void main() {
    vec3 sum = vec3(0.0);
    sum += texture2D(source, vUv + vec2(-2.0, 0.0) * texel).rgb + texture2D(source, vUv + vec2(2.0, 0.0) * texel).rgb;
    sum += texture2D(source, vUv + vec2(0.0, -2.0) * texel).rgb + texture2D(source, vUv + vec2(0.0, 2.0) * texel).rgb;
    sum += (texture2D(source, vUv + vec2(-1.0, -1.0) * texel).rgb + texture2D(source, vUv + vec2(1.0, -1.0) * texel).rgb
        + texture2D(source, vUv + vec2(-1.0, 1.0) * texel).rgb + texture2D(source, vUv + vec2(1.0, 1.0) * texel).rgb) * 2.0;
    gl_FragColor = vec4(sum / 12.0, 1.0);
}`;

const compositeShader = /* glsl */`
uniform sampler2D color, occlusion, depth, glow;
uniform vec2 texel;
uniform float near, far, bloom, saturation, contrast, vignette;
uniform vec3 shadows, highlights;
varying vec2 vUv;

float distanceAt(vec2 uv) { return near * far / (far - texture2D(depth, uv).x * (far - near)); }

void main() {
    float here = distanceAt(vUv), sum = 0.0, weights = 0.0;
    // smooths the grain without bleeding over edges
    // four taps between texels: the linear filter averages sixteen
    for (int x = 0; x < 2; x++)
        for (int y = 0; y < 2; y++) {
            vec2 uv = vUv + (vec2(x, y) * 2.0 - 1.0) * texel;
            float weight = 1.0 / (0.02 + abs(distanceAt(uv) - here) / here * 20.0);
            sum += texture2D(occlusion, uv).x * weight;
            weights += weight;
        }
    float shade = mix(sum / weights, 1.0, smoothstep(25.0, 60.0, here));
    gl_FragColor = vec4(texture2D(color, vUv).rgb * shade + texture2D(glow, vUv).rgb * bloom, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    // grading: a little contrast and colour, cool shadows, warm light, darker corners
    vec3 c = gl_FragColor.rgb;
    float grey = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(grey), c, saturation);
    c = mix(c * shadows, c * highlights, smoothstep(0.0, 1.0, grey));
    c = clamp((c - 0.5) * contrast + 0.5, 0.0, 1.0);
    vec2 edge = vUv - 0.5;
    c *= 1.0 - vignette * dot(edge, edge) * 1.6;
    gl_FragColor = vec4(c, 1.0);
}`;

// sky, sun with soft shadows, ambient light from the sky, ambient occlusion, glow around bright light, colour grading
export function lighting(renderer, scene) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false; // the garden stands still, one shadow picture per change is enough
    renderer.toneMapping = THREE.ACESFilmicToneMapping;

    const sun = new THREE.DirectionalLight();
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    sun.shadow.bias = -0.0002;
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 2.5;
    scene.add(sun, sun.target);
    scene.fog = new THREE.Fog('#ffffff', 45, 240);

    const uniform = value => ({ value });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), new THREE.ShaderMaterial({
        ...skyShader, side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth,
        uniforms: {
            zenith: uniform(new THREE.Color()), horizon: uniform(new THREE.Color()), earth: uniform(new THREE.Color()),
            sunColor: uniform(new THREE.Color()), cloudColor: uniform(new THREE.Color()), sunDirection: uniform(new THREE.Vector3()),
            hills: uniform(new THREE.Color()), clouds: uniform(0.5), stars: uniform(0), disc: uniform(1), moon: uniform(0)
        }
    }));
    // drawn after everything solid, so that only the open sky costs its clouds
    sky.renderOrder = 1000;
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
    const glows = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
    const pass = (fragmentShader, uniforms, toneMapped, blending = THREE.NoBlending) =>
        new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader, uniforms, toneMapped, depthTest: false, depthWrite: false, blending });
    const occlusion = pass(occlusionShader, {
        depth: uniform(depthTexture), projection: uniform(new THREE.Matrix4()), inverseProjection: uniform(new THREE.Matrix4()),
        texel: uniform(new THREE.Vector2()), radius: uniform(0.7)
    }, false);
    const down = pass(downShader, { source: uniform(null), texel: uniform(new THREE.Vector2()), threshold: uniform(0) }, false);
    const up = pass(upShader, { source: uniform(null), texel: uniform(new THREE.Vector2()) }, false, THREE.AdditiveBlending);
    const composite = pass(compositeShader, {
        color: uniform(picture.texture), occlusion: uniform(shade.texture), depth: uniform(depthTexture), glow: uniform(glows[0].texture),
        texel: uniform(new THREE.Vector2()), near: uniform(0.1), far: uniform(400), bloom: uniform(0.06),
        saturation: uniform(1.06), contrast: uniform(1.06), vignette: uniform(0.35),
        shadows: uniform(new THREE.Vector3(0.97, 0.99, 1.04)), highlights: uniform(new THREE.Vector3(1.03, 1.0, 0.96))
    }, true);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), occlusion);
    const flat = new THREE.Scene(), still = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    flat.add(quad);
    const draw = (material, target) => {
        quad.material = material;
        renderer.setRenderTarget(target);
        renderer.render(flat, still);
    };

    return {
        // centre and reach describe the part of the world that gets shadows
        set(month, night, centre, reach) {
            const winter = month <= 2 || month >= 11;
            const u = sky.material.uniforms;
            // from the south west in the afternoon, higher in summer
            const elevation = 0.38 + 0.42 * Math.max(0, Math.cos((month - 6) * Math.PI / 6));
            const direction = new THREE.Vector3(-0.55, Math.tan(elevation), 0.85).normalize();
            u.zenith.value.set(night ? '#030714' : winter ? '#6f8fb8' : '#3f79c8');
            u.horizon.value.set(night ? '#1a2440' : winter ? '#d5dde6' : '#d4e2ef');
            u.earth.value.set(night ? '#07090c' : '#7d8265');
            u.hills.value.set(night ? '#0c1220' : winter ? '#a7b2bc' : '#8fa3a8');
            u.sunColor.value.set(night ? '#2c3a66' : '#ffe2b5');
            u.cloudColor.value.set(night ? '#10172a' : winter ? '#e9ecef' : '#ffffff');
            u.sunDirection.value.copy(direction);
            u.clouds.value = winter ? 0.36 : 0.5;
            u.stars.value = night ? 1 : 0;
            u.moon.value = night ? 1 : 0;

            u.disc.value = 0; // the sun itself is the directional light
            const before = environment;
            environment = pmrem.fromScene(skyAlone, 0, 0.1, 1000);
            before?.dispose();
            scene.environment = environment.texture;
            scene.environmentIntensity = night ? 2.2 : winter ? 0.8 : 0.7;
            u.disc.value = night ? 0 : 1;

            scene.fog.color.copy(u.horizon.value).lerp(u.hills.value, 0.3);
            sun.color.set(night ? '#7f9cff' : winter ? '#ffeedd' : '#ffe0b8');
            sun.intensity = night ? 0.5 : winter ? 2.4 : 3.6;
            // the moon stands where the sky paints it
            if (night) direction.set(-0.45, 0.5, -0.7).normalize();
            sun.target.position.copy(centre);
            sun.position.copy(centre).addScaledVector(direction, reach * 2);
            Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.5, far: reach * 4 });
            sun.shadow.camera.updateProjectionMatrix();
            renderer.shadowMap.needsUpdate = true;
            renderer.toneMappingExposure = night ? 1.5 : 1.0;
            const c = composite.uniforms;
            c.bloom.value = night ? 0.35 : 0.06;
            c.saturation.value = night ? 0.9 : winter ? 0.98 : 1.06;
        },
        resize() {
            const size = renderer.getDrawingBufferSize(new THREE.Vector2());
            const half = [Math.ceil(size.x / 2), Math.ceil(size.y / 2)];
            picture.setSize(size.x, size.y);
            shade.setSize(...half);
            glows.forEach((t, i) => t.setSize(Math.max(1, size.x >> (i + 1)), Math.max(1, size.y >> (i + 1))));
            occlusion.uniforms.texel.value.set(1 / size.x, 1 / size.y);
            composite.uniforms.texel.value.set(1 / half[0], 1 / half[1]);
        },
        render(camera) {
            sky.position.copy(camera.position);
            wind.sun.value.copy(sun.position).sub(sun.target.position).normalize().transformDirection(camera.matrixWorldInverse);
            renderer.setRenderTarget(picture);
            renderer.render(scene, camera);
            occlusion.uniforms.projection.value.copy(camera.projectionMatrix);
            occlusion.uniforms.inverseProjection.value.copy(camera.projectionMatrixInverse);
            composite.uniforms.near.value = camera.near;
            composite.uniforms.far.value = camera.far;
            draw(occlusion, shade);
            let source = picture;
            glows.forEach((target, i) => {
                down.uniforms.source.value = source.texture;
                down.uniforms.texel.value.set(1 / source.width, 1 / source.height);
                down.uniforms.threshold.value = i ? 0 : 1;
                draw(down, target);
                source = target;
            });
            for (let i = glows.length - 1; i > 0; i--) {
                up.uniforms.source.value = glows[i].texture;
                up.uniforms.texel.value.set(0.5 / glows[i].width, 0.5 / glows[i].height);
                draw(up, glows[i - 1]);
            }
            draw(composite, null);
        },
        dispose() {
            for (const o of [environment, pmrem, picture, shade, ...glows, depthTexture, sun.shadow, occlusion, down, up, composite,
                quad.geometry, sky.geometry, sky.material]) o?.dispose();
        }
    };
}
