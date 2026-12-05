import * as THREE from "three";

export type ChamberAtmospherePreset = "amethyst-lab" | "copper-forge" | "cryo-indigo";

interface EnvPanelSpec {
  readonly position: readonly [number, number, number];
  readonly lookAt: readonly [number, number, number];
  readonly size: readonly [number, number];
  readonly colorHex: string;
  readonly intensity: number;
}

function buildPmremFromStudioScene(
  pmrem: THREE.PMREMGenerator,
  zenithHex: string,
  horizonHex: string,
  groundHex: string,
  panels: readonly EnvPanelSpec[],
  sigma = 0.025
): THREE.WebGLRenderTarget {
  const envScene = new THREE.Scene();
  const disposables: Array<{ dispose(): void }> = [];

  const domeGeo = new THREE.SphereGeometry(48, 28, 18);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color(zenithHex) },
      uHorizon: { value: new THREE.Color(horizonHex) },
      uGround: { value: new THREE.Color(groundHex) }
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      varying vec3 vWorldDir;
      void main() {
        float h = vWorldDir.y;
        vec3 col = h >= 0.0
          ? mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.55))
          : mix(uHorizon * 0.72, uGround, pow(clamp(-h, 0.0, 1.0), 0.45));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  envScene.add(dome);
  disposables.push(domeGeo, domeMat);

  const planeGeo = new THREE.PlaneGeometry(1, 1);
  disposables.push(planeGeo);

  for (const spec of panels) {
    const col = new THREE.Color(spec.colorHex).multiplyScalar(spec.intensity);
    const panelMat = new THREE.MeshBasicMaterial({
      color: col,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const mesh = new THREE.Mesh(planeGeo, panelMat);
    mesh.position.set(spec.position[0], spec.position[1], spec.position[2]);
    mesh.scale.set(spec.size[0], spec.size[1], 1);
    mesh.lookAt(spec.lookAt[0], spec.lookAt[1], spec.lookAt[2]);
    envScene.add(mesh);
    disposables.push(panelMat);
  }

  const target = pmrem.fromScene(envScene, sigma);
  for (const item of disposables) {
    item.dispose();
  }
  return target;
}

export interface ChamberLightingPalette {
  readonly preset: ChamberAtmospherePreset;
  readonly bgHex: string;
  readonly fogHex: string;
  readonly fogDensity: number;
  readonly keyColorHex: string;
  readonly keyIntensity: number;
  readonly keyPos: readonly [number, number, number];
  readonly rimColorHex: string;
  readonly rimIntensity: number;
  readonly rimPos: readonly [number, number, number];
  readonly hemiSkyHex: string;
  readonly hemiGroundHex: string;
  readonly hemiIntensity: number;
  readonly envIntensity: number;
  readonly exposure: number;
  readonly shaderTintHex: string;
}

export const CHAMBER_LIGHTING_PALETTES: Readonly<Record<ChamberAtmospherePreset, ChamberLightingPalette>> = {
  "amethyst-lab": {
    preset: "amethyst-lab",
    bgHex: "#100c19",
    fogHex: "#120d1d",
    fogDensity: 0.022,
    keyColorHex: "#f6dcc6",
    keyIntensity: 2.55,
    keyPos: [7.5, 11.5, 6.5],
    rimColorHex: "#b88cff",
    rimIntensity: 1.55,
    rimPos: [-8.0, 5.5, -6.5],
    hemiSkyHex: "#7b66a8",
    hemiGroundHex: "#241815",
    hemiIntensity: 0.72,
    envIntensity: 1.05,
    exposure: 1.12,
    shaderTintHex: "#a855f7"
  },
  "copper-forge": {
    preset: "copper-forge",
    bgHex: "#18100d",
    fogHex: "#1c120f",
    fogDensity: 0.024,
    keyColorHex: "#ffcaa0",
    keyIntensity: 2.85,
    keyPos: [8.5, 9.0, 5.0],
    rimColorHex: "#5eead4",
    rimIntensity: 1.25,
    rimPos: [-7.5, 6.0, -7.0],
    hemiSkyHex: "#c08562",
    hemiGroundHex: "#261611",
    hemiIntensity: 0.78,
    envIntensity: 1.12,
    exposure: 1.15,
    shaderTintHex: "#d98a5f"
  },
  "cryo-indigo": {
    preset: "cryo-indigo",
    bgHex: "#0a111f",
    fogHex: "#0b1424",
    fogDensity: 0.02,
    keyColorHex: "#d6f2ff",
    keyIntensity: 2.65,
    keyPos: [-6.5, 12.0, 7.5],
    rimColorHex: "#67e8f9",
    rimIntensity: 1.7,
    rimPos: [8.0, 5.0, -6.0],
    hemiSkyHex: "#5289b8",
    hemiGroundHex: "#11192a",
    hemiIntensity: 0.76,
    envIntensity: 1.08,
    exposure: 1.14,
    shaderTintHex: "#38bdf8"
  }
};

/**
 * Pre-baked multi-atmosphere ObsidianLabPMREM controller for VaultMesh FHE.
 * Rule 10 compliant: bakes once on init and dirty-checks scene.environment on switches (0ms rAF cost).
 */
export class ObsidianLabPMREM {
  private readonly targets: Record<ChamberAtmospherePreset, THREE.WebGLRenderTarget>;
  private activePreset: ChamberAtmospherePreset | null = null;
  private isDisposed = false;

  public constructor(renderer: THREE.WebGLRenderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    // 1. Signature DARK #3: Smoked-Amethyst, Frosted Quartz & Burnished-Copper
    const amethyst = buildPmremFromStudioScene(
      pmrem,
      "#130d21",
      "#231936",
      "#0b0812",
      [
        { position: [-7, 22, 1], lookAt: [-7, 0, 0], size: [3.6, 26], colorHex: "#efe2ff", intensity: 4.5 },
        { position: [7, 22, -1], lookAt: [7, 0, 0], size: [3.6, 26], colorHex: "#ffe6d1", intensity: 4.2 },
        { position: [-20, 7, -12], lookAt: [0, 2, 0], size: [18, 5.0], colorHex: "#a870ff", intensity: 3.1 },
        { position: [20, 6, 12], lookAt: [0, 2, 0], size: [16, 4.8], colorHex: "#e69a68", intensity: 3.0 },
        { position: [0, 12, -20], lookAt: [0, 2, 0], size: [22, 4.0], colorHex: "#7ee8ff", intensity: 2.0 }
      ],
      0.022
    );

    // 2. Burnished-Copper Forge atmosphere (warm alchemical highlight contrast)
    const copper = buildPmremFromStudioScene(
      pmrem,
      "#1e1310",
      "#362118",
      "#100908",
      [
        { position: [0, 22, 2], lookAt: [0, 0, 0], size: [18, 9], colorHex: "#ffe3c4", intensity: 4.6 },
        { position: [19, 8, 10], lookAt: [0, 2, 0], size: [16, 6], colorHex: "#f5a264", intensity: 3.8 },
        { position: [-19, 8, -10], lookAt: [0, 2, 0], size: [16, 5], colorHex: "#7ee6df", intensity: 2.3 }
      ],
      0.024
    );

    // 3. Cryo-Indigo Optical Lab atmosphere (crisp quartz & cyan laser reflections)
    const cryo = buildPmremFromStudioScene(
      pmrem,
      "#071022",
      "#12243f",
      "#050a14",
      [
        { position: [-7, 22, 0], lookAt: [-7, 0, 0], size: [3.4, 28], colorHex: "#d8f4ff", intensity: 4.8 },
        { position: [7, 22, 0], lookAt: [7, 0, 0], size: [3.4, 28], colorHex: "#b3dcff", intensity: 4.4 },
        { position: [-20, 7, -12], lookAt: [0, 2, 0], size: [18, 4.8], colorHex: "#38bdf8", intensity: 3.2 },
        { position: [20, 6, 12], lookAt: [0, 2, 0], size: [15, 4.2], colorHex: "#c084fc", intensity: 2.5 }
      ],
      0.02
    );

    pmrem.dispose();
    this.targets = {
      "amethyst-lab": amethyst,
      "copper-forge": copper,
      "cryo-indigo": cryo
    };
  }

  public applyToScene(
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    preset: ChamberAtmospherePreset,
    rig?: {
      keyLight?: THREE.DirectionalLight;
      rimLight?: THREE.DirectionalLight;
      hemiLight?: THREE.HemisphereLight;
      fog?: THREE.FogExp2;
    }
  ): ChamberLightingPalette {
    const palette = CHAMBER_LIGHTING_PALETTES[preset];

    // Rule 10: Strictly dirty-check scene.environment so materials are NEVER re-invalidated per frame
    if (!this.isDisposed && this.activePreset !== preset) {
      scene.environment = this.targets[preset].texture;
      scene.background = new THREE.Color(palette.bgHex);
      this.activePreset = preset;
    }

    scene.environmentIntensity = palette.envIntensity;
    renderer.toneMappingExposure = palette.exposure;

    if (rig) {
      if (rig.keyLight) {
        rig.keyLight.color.set(palette.keyColorHex);
        rig.keyLight.intensity = palette.keyIntensity;
        rig.keyLight.position.set(palette.keyPos[0], palette.keyPos[1], palette.keyPos[2]);
      }
      if (rig.rimLight) {
        rig.rimLight.color.set(palette.rimColorHex);
        rig.rimLight.intensity = palette.rimIntensity;
        rig.rimLight.position.set(palette.rimPos[0], palette.rimPos[1], palette.rimPos[2]);
      }
      if (rig.hemiLight) {
        rig.hemiLight.color.set(palette.hemiSkyHex);
        rig.hemiLight.groundColor.set(palette.hemiGroundHex);
        rig.hemiLight.intensity = palette.hemiIntensity;
      }
      if (rig.fog) {
        rig.fog.color.set(palette.fogHex);
        rig.fog.density = palette.fogDensity;
      }
    }

    return palette;
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.targets["amethyst-lab"].dispose();
    this.targets["copper-forge"].dispose();
    this.targets["cryo-indigo"].dispose();
  }
}
