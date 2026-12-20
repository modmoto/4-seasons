import * as THREE from '../lib/three/three.module.js';

// shared by all swaying materials: the time in seconds and the direction to the sun in view space
export const wind = { time: { value: 0 }, sun: { value: new THREE.Vector3(0, 1, 0) }, still: matchMedia('(prefers-reduced-motion: reduce)').matches };

// Leaves and blades move in the wind as much as their attribute sway says (0 at the stem); leaves let the sun shine
// through when one looks towards it. bothSides lights the back of a face like its front.
export function sway(material, reach, glow = 0, bothSides = false) {
    material.onBeforeCompile = shader => {
        shader.uniforms.windTime = wind.time;
        shader.uniforms.sunView = wind.sun;
        shader.vertexShader = shader.vertexShader
            .replace('void main() {', `attribute float sway;
uniform float windTime;
void main() {`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
    float gust = 0.6 + 0.4 * sin(windTime * 0.7 + position.x * 0.05);
    transformed.x += (sin(windTime * 1.6 + position.x * 0.7 + position.z * 0.4) + 0.4 * sin(windTime * 3.7 + position.z * 2.3)) * ${reach.toFixed(3)} * sway * gust;
    transformed.z += (cos(windTime * 1.3 + position.z * 0.6 + position.x * 0.3) + 0.4 * sin(windTime * 4.1 + position.x * 2.7)) * ${(reach * 0.7).toFixed(3)} * sway * gust;`);
        if (bothSides)
            shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
                THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
        if (glow > 0)
            shader.fragmentShader = shader.fragmentShader
                .replace('void main() {', `uniform vec3 sunView;
void main() {`)
                .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.95, 0.7) * ${glow.toFixed(3)} * pow(max(dot(-normalize(vViewPosition), sunView), 0.0), 4.0);`);
    };
    material.customProgramCacheKey = () => `sway ${reach} ${glow} ${bothSides}`;
}
