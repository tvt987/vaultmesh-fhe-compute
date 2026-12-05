import * as THREE from "three";

// ============================================================================
// 1. FheNoiseFluidGLSL (Frontier Shader — squad_11f.md Section 1)
// Swirling 2-octave internal luminescent ciphertext noise-fluid rising cleanly
// inside the translucent quartz log2(Q) reactor cylinder:
//   - uNoiseRatio 0..1: calm crystalline indigo -> smoked amethyst -> boiling
//     amber-crimson near Q/2 overflow
//   - uBootstrapSweepY: vertical sweeping cyan-emerald Auto-Bootstrap Laser
//     Refresh Ring with luminous wake
// Rule 10 compliant: analytic 2-octave swirl (ZERO 5x fbm3 finite differences).
// ============================================================================

export const FHE_NOISE_FLUID_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uNoiseRatio;
  uniform float uFillHeight;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;
  varying float vLocalY;

  void main() {
    vUv = uv;
    vLocalY = clamp(position.y + 0.5, 0.0, 1.0);

    vec3 pos = position;
    // Gentle analytic meniscus & turbulence ripple near top of fluid column
    float boil = mix(0.008, 0.042, smoothstep(0.55, 1.0, uNoiseRatio));
    float angle = atan(pos.z, pos.x);
    float radialWave =
      sin(angle * 5.0 + uTime * (2.4 + uNoiseRatio * 4.2) + vLocalY * 8.0) * boil +
      cos(angle * 3.0 - uTime * (1.7 + uNoiseRatio * 3.0) + vLocalY * 13.0) * boil * 0.6;
    pos.x += normalize(vec2(pos.x, pos.z) + vec2(1e-5)).x * radialWave * smoothstep(0.05, 0.9, vLocalY);
    pos.z += normalize(vec2(pos.x, pos.z) + vec2(1e-5)).y * radialWave * smoothstep(0.05, 0.9, vLocalY);

    vec4 wp = modelMatrix * vec4(pos, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const FHE_NOISE_FLUID_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uNoiseRatio;
  uniform float uBootstrapSweepY;
  uniform float uBootstrapStrength;
  uniform vec3 uAtmosphereTint;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;
  varying float vLocalY;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.5);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  // Strictly 2-octave swirling fluid fBM (Rule 10 fast SwiftShader budget)
  float fbm2(vec2 p) {
    float v = 0.62 * vnoise(p);
    mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
    v += 0.38 * vnoise(rot * p * 2.15 + vec2(1.7, -2.3));
    return v;
  }

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.8);

    float boilFactor = smoothstep(0.54, 0.96, uNoiseRatio);
    float speed = mix(0.65, 2.3, boilFactor);

    // Helical cylindrical swirl coordinates
    float theta = vUv.x * 6.2831853;
    vec2 swirlUv = vec2(
      cos(theta + vLocalY * 4.2 - uTime * speed * 0.45) * 1.6,
      vLocalY * 4.8 - uTime * speed * 0.72
    );
    float n1 = fbm2(swirlUv * 1.75);
    float n2 = fbm2(swirlUv * 3.4 - vec2(uTime * speed * 0.42, -n1 * 1.65));
    float swirl = clamp(n1 * 0.55 + n2 * 0.45, 0.0, 1.0);
    float darkEddy = smoothstep(0.18, 0.65, swirl);

    // True linear-space jewel-toned spectral ciphertext noise palette (sRGB^2.2 -> zero milky washout!)
    vec3 deepIndigo = vec3(0.004, 0.012, 0.095);
    vec3 brightIndigo = vec3(0.018, 0.095, 0.56);
    vec3 deepAmethyst = vec3(0.032, 0.004, 0.115);
    vec3 vividAmethyst = vec3(0.24, 0.025, 0.62);
    vec3 deepCrimson = vec3(0.095, 0.004, 0.010);
    vec3 moltenAmber = vec3(0.84, 0.15, 0.008);
    vec3 hotCrimson = vec3(0.76, 0.015, 0.038);

    float midMix = smoothstep(0.26, 0.65, uNoiseRatio);
    vec3 shadowCol = mix(mix(deepIndigo, deepAmethyst, midMix), deepCrimson, boilFactor);
    vec3 bodyCol = mix(mix(brightIndigo, vividAmethyst, midMix), mix(moltenAmber, hotCrimson, smoothstep(0.76, 0.98, uNoiseRatio)), boilFactor);

    // High-contrast translucent swirling convection fluid with deep dark eddies
    vec3 col = mix(shadowCol, bodyCol, pow(darkEddy, 1.35) * 0.92);
    col = mix(col, uAtmosphereTint * 0.18, 0.10);

    // Crisp luminous cyan / molten-amber plasma filaments along narrow swirl crests
    float sharpRidge = pow(smoothstep(0.46, 0.92, swirl), 3.1);
    vec3 filamentTint = mix(vec3(0.03, 0.52, 0.94), vec3(0.95, 0.32, 0.03), boilFactor);
    col += filamentTint * sharpRidge * 0.58;

    // Subtle glowing meniscus rim at top of fluid column
    float meniscus = smoothstep(0.90, 1.0, vLocalY);
    col += mix(vec3(0.06, 0.36, 0.92), vec3(0.96, 0.24, 0.05), boilFactor) * meniscus * 0.32;

    // Restrained grazing Fresnel rim sheen (keeps center deep translucent jewel tone)
    col += mix(vec3(0.14, 0.20, 0.72), vec3(0.92, 0.12, 0.08), boilFactor) * fresnel * 0.30;

    // Auto-Bootstrap vertical sweeping cyan-emerald laser wash
    float laserDist = abs(vLocalY - uBootstrapSweepY);
    float laserBand = exp(-laserDist * laserDist * 145.0) * uBootstrapStrength;
    float coolWake = smoothstep(uBootstrapSweepY - 0.04, uBootstrapSweepY + 0.38, vLocalY) * uBootstrapStrength * 0.65;
    vec3 cyanEmerald = vec3(0.015, 0.78, 0.56);
    col = mix(col, vec3(0.015, 0.16, 0.68), coolWake * 0.55);
    col += cyanEmerald * laserBand * 1.15;

    float alpha = clamp(0.68 + fresnel * 0.18 + sharpRidge * 0.14 + laserBand * 0.22, 0.62, 0.94);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createFheNoiseFluidMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    vertexShader: FHE_NOISE_FLUID_VERTEX_SHADER,
    fragmentShader: FHE_NOISE_FLUID_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uNoiseRatio: { value: 0.32 },
      uFillHeight: { value: 1.5 },
      uBootstrapSweepY: { value: -0.35 },
      uBootstrapStrength: { value: 0.0 },
      uAtmosphereTint: { value: new THREE.Color("#a855f7") }
    }
  });
  mat.userData.tvtCustomShader = "FheNoiseFluidGLSL";
  return mat;
}

// ============================================================================
// 2. QuartzCryoGlassGLSL
// Frosted quartz containment column with Fresnel chromatic rim, volumetric
// log2(Q) graduation ticks, Q/2 danger band, and precision angular cutaway.
// ============================================================================

export const QUARTZ_CRYO_GLASS_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalPos;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vLocalPos = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const QUARTZ_CRYO_GLASS_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uNoiseRatio;
  uniform float uCutEnabled;
  uniform float uBootstrapSweepY;
  uniform float uBootstrapStrength;
  uniform vec3 uRimTint;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalPos;
  varying vec2 vUv;

  void main() {
    float angle = atan(vLocalPos.x, vLocalPos.z);
    // Cutaway carves a 112-degree front viewing wedge when uCutEnabled > 0.5
    float cutEdge = 0.0;
    if (uCutEnabled > 0.5) {
      float halfAperture = 0.98;
      if (abs(angle) < halfAperture) {
        discard;
      }
      cutEdge = 1.0 - smoothstep(halfAperture, halfAperture + 0.09, abs(angle));
    }

    vec3 N = normalize(gl_FrontFacing ? vWorldNormal : -vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float NdotV = max(dot(N, V), 0.001);
    float fresnel = 0.06 + 0.94 * pow(1.0 - NdotV, 3.2);

    // Etched quartz measurement graduations along reactor height
    float h = clamp(vUv.y, 0.0, 1.0);
    float majorTicks = smoothstep(0.96, 0.995, cos(h * 25.13274)); // 4 major divisions
    float minorTicks = smoothstep(0.98, 0.998, cos(h * 100.53096)) * smoothstep(0.15, 0.45, abs(sin(angle * 4.0)));
    float qHalfBand = smoothstep(0.935, 0.968, h) * (1.0 - smoothstep(0.978, 1.0, h));

    // Vertical studio lightbar specular streaks on quartz glass
    float bar1 = pow(max(0.0, cos(angle - 0.72)), 26.0);
    float bar2 = pow(max(0.0, cos(angle + 0.95)), 32.0);

    // Linear-space crystal-clear frosted quartz glass so internal noise plasma reads deeply
    vec3 quartzBase = vec3(0.045, 0.065, 0.13);
    vec3 chromaticRim = mix(uRimTint * 0.42, vec3(0.06, 0.44, 0.72), clamp(N.y * 0.5 + 0.5, 0.0, 1.0));
    vec3 col = mix(quartzBase, chromaticRim, fresnel * 0.85);

    // Subtle frosted micro-etching and calibration scale ticks
    col += vec3(0.42, 0.34, 0.68) * (majorTicks * 0.40 + minorTicks * 0.16);
    col += vec3(0.75, 0.58, 0.44) * (bar1 * 0.34 + bar2 * 0.24);

    // Q/2 critical modulus ceiling etching
    float warnPulse = 0.65 + 0.35 * sin(uTime * (uNoiseRatio > 0.82 ? 7.5 : 2.2));
    col = mix(col, vec3(0.88, 0.06, 0.14) * (1.25 * warnPulse), qHalfBand * 0.90);

    // Cutaway bevel highlight in burnished copper-quartz
    col += vec3(0.82, 0.32, 0.12) * cutEdge * 1.45;

    // Auto-Bootstrap laser sweep ring refraction on outer quartz wall
    float sweepGlow = exp(-pow((h - uBootstrapSweepY) * 14.0, 2.0)) * uBootstrapStrength;
    col += vec3(0.03, 0.82, 0.62) * sweepGlow * 1.5;

    float alpha = clamp(0.06 + fresnel * 0.34 + majorTicks * 0.18 + qHalfBand * 0.52 + cutEdge * 0.68 + sweepGlow * 0.42, 0.05, 0.86);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createQuartzCryoGlassMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: QUARTZ_CRYO_GLASS_VERTEX_SHADER,
    fragmentShader: QUARTZ_CRYO_GLASS_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uNoiseRatio: { value: 0.32 },
      uCutEnabled: { value: 0.0 },
      uBootstrapSweepY: { value: -0.35 },
      uBootstrapStrength: { value: 0.0 },
      uRimTint: { value: new THREE.Color("#c084fc") }
    }
  });
  mat.userData.tvtCustomShader = "QuartzCryoGlassGLSL";
  return mat;
}

// ============================================================================
// 3. SectionCutawayGLSL (vendored from wave11_graphics_kit)
// Solid architectural wall poche cap + burnished-copper cut-edge bevel rim.
// ============================================================================

export const SECTION_CUTAWAY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const SECTION_CUTAWAY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec4 uClipPlane;
  uniform float uCutEnabled;
  uniform float uRimWidth;
  uniform vec3 uBaseColor;
  uniform vec3 uPocheColor;
  uniform vec3 uRimColor;
  uniform vec3 uSunDirection;
  uniform vec3 uSunColor;
  uniform vec3 uAmbientColor;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    float clipDist = dot(vWorldPos, uClipPlane.xyz) + uClipPlane.w;
    if (uCutEnabled > 0.5 && clipDist < 0.0) {
      discard;
    }

    vec3 N = normalize(gl_FrontFacing ? vWorldNormal : -vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDirection);
    float rimMask = uCutEnabled > 0.5 ? (1.0 - smoothstep(0.0, max(uRimWidth, 0.02), clipDist)) : 0.0;

    vec3 col;
    if (!gl_FrontFacing && uCutEnabled > 0.5) {
      float hatch = 0.90 + 0.10 * sin((vWorldPos.x + vWorldPos.z) * 18.0);
      vec3 poche = uPocheColor * hatch;
      col = mix(poche, uRimColor * 1.2, rimMask * 0.92);
    } else {
      float diff = max(dot(N, L), 0.0);
      vec3 H = normalize(V + L);
      float spec = pow(max(dot(N, H), 0.0), 56.0) * 0.48;
      float hemi = 0.5 + 0.5 * N.y;
      float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
      float ribBand = smoothstep(0.84, 0.96, abs(sin(vWorldPos.y * 18.0)));
      vec3 lit = uBaseColor * (uAmbientColor * (0.42 + 0.48 * hemi) + uSunColor * diff * 0.92);
      lit += uRimColor * (ribBand * 0.22 + fresnel * 0.36) + uSunColor * spec;
      col = mix(lit, uRimColor * 1.35, rimMask);
    }

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface SectionCutawayOptions {
  readonly baseColorHex?: string;
  readonly pocheColorHex?: string;
  readonly rimColorHex?: string;
  readonly rimWidth?: number;
  readonly cutHeight?: number;
  readonly cutEnabled?: boolean;
}

export function createSectionCutawayMaterial(
  options: SectionCutawayOptions = {}
): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: SECTION_CUTAWAY_VERTEX_SHADER,
    fragmentShader: SECTION_CUTAWAY_FRAGMENT_SHADER,
    uniforms: {
      uClipPlane: { value: new THREE.Vector4(0, -1, 0, options.cutHeight ?? 10.0) },
      uCutEnabled: { value: options.cutEnabled ? 1.0 : 0.0 },
      uRimWidth: { value: options.rimWidth ?? 0.14 },
      uBaseColor: { value: new THREE.Color(options.baseColorHex ?? "#29203a") },
      uPocheColor: { value: new THREE.Color(options.pocheColorHex ?? "#1a1326") },
      uRimColor: { value: new THREE.Color(options.rimColorHex ?? "#e08c5c") },
      uSunDirection: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
      uSunColor: { value: new THREE.Color("#f6dcc6") },
      uAmbientColor: { value: new THREE.Color("#8b72ba") }
    }
  });
  mat.userData.tvtCustomShader = "SectionCutawayGLSL";
  return mat;
}

export function updateSectionCutawayUniforms(
  mat: THREE.ShaderMaterial,
  cutHeight: number,
  enabled: boolean,
  axisNormal?: readonly [number, number, number]
): void {
  const plane = mat.uniforms.uClipPlane.value as THREE.Vector4;
  if (axisNormal) {
    plane.set(axisNormal[0], axisNormal[1], axisNormal[2], cutHeight);
  } else {
    plane.set(0, -1, 0, cutHeight);
  }
  mat.uniforms.uCutEnabled.value = enabled ? 1.0 : 0.0;
}

// ============================================================================
// 4. VolumetricFieldGLSL (vendored from wave11_graphics_kit)
// Dual-mode shader: streamline-ribbon for encrypted ALU ciphertext conduits
// & fresnel-barrier for the annular optical bootstrapping chamber aura.
// ============================================================================

export type VolumetricFieldMode = "fresnel-barrier" | "streamline-ribbon";

const FIELD_MODE_INDEX: Readonly<Record<VolumetricFieldMode, number>> = {
  "fresnel-barrier": 0,
  "streamline-ribbon": 2
};

export const VOLUMETRIC_FIELD_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const VOLUMETRIC_FIELD_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform int uFieldMode;
  uniform vec3 uPrimaryColor;
  uniform vec3 uAccentColor;
  uniform float uOpacity;
  uniform vec3 uPulseOrigin;
  uniform float uPulseRadius;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  float hexLattice(vec2 p) {
    p *= 10.0;
    vec2 r = vec2(1.0, 1.7320508);
    vec2 h = r * 0.5;
    vec2 a = mod(p, r) - h;
    vec2 b = mod(p - h, r) - h;
    vec2 gv = dot(a, a) < dot(b, b) ? a : b;
    float edge = max(abs(gv.x), dot(abs(gv), normalize(r)));
    return smoothstep(0.42, 0.49, edge);
  }

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - abs(dot(N, V)), 2.3);

    vec3 col = uPrimaryColor;
    float alpha = uOpacity;

    if (uFieldMode == 0) {
      float grid = hexLattice(vUv * 2.4);
      float distPulse = abs(length(vWorldPos - uPulseOrigin) - uPulseRadius);
      float shock = exp(-distPulse * distPulse * 1.6);
      float scan = 0.5 + 0.5 * sin(vWorldPos.y * 5.0 - uTime * 3.4);
      col = mix(uPrimaryColor, uAccentColor, fresnel * 0.72 + shock * 0.9);
      col *= 0.85 + grid * 0.95 + shock * 1.85;
      alpha = clamp((fresnel * 0.72 + grid * 0.24 + shock * 0.65 + scan * 0.08) * uOpacity, 0.04, 0.95);
    } else {
      float flow = fract(vUv.x * 3.0 - uTime * 1.45);
      float head = smoothstep(0.0, 0.72, flow) * smoothstep(1.0, 0.82, flow);
      float edgeTaper = sin(vUv.y * 3.14159);
      col = mix(uPrimaryColor, uAccentColor, head) * (0.78 + head * 1.55);
      alpha = clamp(edgeTaper * (0.28 + head * 0.72) * uOpacity, 0.0, 0.95);
    }

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface VolumetricFieldOptions {
  readonly mode?: VolumetricFieldMode;
  readonly primaryColorHex?: string;
  readonly accentColorHex?: string;
  readonly opacity?: number;
  readonly additive?: boolean;
}

export function createVolumetricFieldMaterial(
  options: VolumetricFieldOptions = {}
): THREE.ShaderMaterial {
  const mode = options.mode ?? "fresnel-barrier";
  const isAdditive = options.additive ?? mode === "streamline-ribbon";

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: isAdditive ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: VOLUMETRIC_FIELD_VERTEX_SHADER,
    fragmentShader: VOLUMETRIC_FIELD_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uFieldMode: { value: FIELD_MODE_INDEX[mode] },
      uPrimaryColor: { value: new THREE.Color(options.primaryColorHex ?? "#22d3ee") },
      uAccentColor: { value: new THREE.Color(options.accentColorHex ?? "#c084fc") },
      uOpacity: { value: options.opacity ?? 0.82 },
      uPulseOrigin: { value: new THREE.Vector3(0, 0, 0) },
      uPulseRadius: { value: 0.0 }
    }
  });
  mat.userData.tvtCustomShader = `VolumetricFieldGLSL:${mode}`;
  return mat;
}

// ============================================================================
// 5. LatticeCorePrismGLSL
// Faceted ciphertext crystal spine & plaintext-blind ALU gate optical prisms.
// ============================================================================

export const LATTICE_CORE_PRISM_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const LATTICE_CORE_PRISM_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uActiveBoost;
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.4);

    float latticePlanes = 0.5 + 0.5 * sin(vWorldPos.y * 18.0 - uTime * 3.0 + (vWorldPos.x + vWorldPos.z) * 11.0);
    float facetSpec = pow(max(dot(reflect(-V, N), normalize(vec3(0.45, 0.78, 0.48))), 0.0), 42.0);
    float facetShade = 0.36 + 0.64 * max(dot(N, normalize(vec3(0.5, 0.7, 0.5))), 0.0);

    vec3 deepBody = uPrimaryColor * (0.48 * facetShade + 0.32 * latticePlanes);
    vec3 col = mix(deepBody, uSecondaryColor * 0.92, fresnel * 0.78);
    col *= 0.88 + uActiveBoost * 0.45;
    col += vec3(0.92, 0.96, 1.0) * facetSpec * (0.65 + uActiveBoost * 0.35);

    gl_FragColor = vec4(col, 0.94);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createLatticeCorePrismMaterial(
  primaryHex = "#818cf8",
  secondaryHex = "#e879f9"
): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    vertexShader: LATTICE_CORE_PRISM_VERTEX_SHADER,
    fragmentShader: LATTICE_CORE_PRISM_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uActiveBoost: { value: 0.4 },
      uPrimaryColor: { value: new THREE.Color(primaryHex) },
      uSecondaryColor: { value: new THREE.Color(secondaryHex) }
    }
  });
  mat.userData.tvtCustomShader = "LatticeCorePrismGLSL";
  return mat;
}
