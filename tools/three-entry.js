// The parts of three.js (MIT licence, https://threejs.org) used by the 3D view and the tactic board (4.0: all of
// the core, plus bloom, the studio light, rounded boxes and geometry merging from the add-ons).
// Rebuild renderer/vendor/three.min.js with:
//   npm i --no-save three@0.187.0 esbuild && npx esbuild tools/three-entry.js --bundle --minify --format=esm --outfile=renderer/vendor/three.min.js
export * from 'three';
export { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
export { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
export { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
export { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
export { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
export { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';
export { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
export { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
export { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
