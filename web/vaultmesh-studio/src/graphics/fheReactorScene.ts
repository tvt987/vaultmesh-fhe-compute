import * as THREE from "three";
import type { AluGateId, CameraPreset, FheScheme, RingDegree } from "../engine/types";
import {
  createInitialFheActivityState,
  sampleFheChoreography,
  type FheActivityDirectorState
} from "../engines/fheActivityDirector";
import {
  createInitialFheTourState,
  sampleFheTourCamera,
  type FheGuidedTourState,
  type Vec3Tuple
} from "../engines/fheGuidedTour";
import {
  createBrushedMetalPbr,
  createCopperPcbPbr,
  createFheNoiseFluidMaterial,
  createForgedCarbonPbr,
  createLatticeCorePrismMaterial,
  createOpticalBreadboardPbr,
  createQuartzCryoGlassMaterial,
  createSectionCutawayMaterial,
  createVolumetricFieldMaterial,
  dampValue,
  dampVector3,
  DisposableRegistry,
  HoverCalloutManager,
  LivingFheActorsAssembly,
  normalizeWorldBoxUvs,
  ObsidianLabPMREM,
  updateSectionCutawayUniforms,
  type CalloutAnchor,
  type ChamberAtmospherePreset,
  type ProjectedCalloutPin,
  type StageScratchPool
} from "./index";

export interface FheReactorSceneState {
  scheme: FheScheme;
  ringDegreeN: RingDegree;
  targetDepth: number;
  noisePercent: number;
  remainingBudgetBits: number;
  effectiveLog2Q: number;
  bootstrapCount: number;
  overflowed: boolean;
  cameraPreset: CameraPreset;
  atmosphere: ChamberAtmospherePreset;
  cutawayEnabled: boolean;
  activeGate: AluGateId;
  activityState?: FheActivityDirectorState;
}

export interface FheReactorPickAction {
  targetId: string;
  gateId: AluGateId;
  action: "bootstrap" | "stepMult" | "stepAdd" | "toggleCutaway" | "focusGate";
}

export const CAMERA_PRESET_VIEWS: Readonly<
  Record<CameraPreset, { pos: readonly [number, number, number]; look: readonly [number, number, number] }>
> = {
  HERO: { pos: [0.22, 2.62, 11.45], look: [-0.38, 0.22, 0.05] },
  NOISE_MACRO: { pos: [3.35, 2.55, 4.45], look: [0, 0.85, 0] },
  ALU_CIRCUIT: { pos: [6.85, 4.15, 5.75], look: [0, 0.15, 0] },
  TOP_RING: { pos: [0.08, 10.2, 2.35], look: [0, 0, 0] }
};

const TOWER_BASE_Y = -1.95;
const TOWER_HEIGHT = 4.4;
const PACKET_COUNT = 48;

interface AluPodVisual {
  readonly id: AluGateId;
  readonly pickId: string;
  readonly angleRad: number;
  readonly worldPos: readonly [number, number, number];
  readonly crystalMesh: THREE.Mesh;
  readonly crystalMat: THREE.ShaderMaterial;
  readonly ringMesh: THREE.Mesh;
}

export class FheCryoReactorController {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  private readonly pmrem: ObsidianLabPMREM;
  private readonly registry: DisposableRegistry;
  private readonly calloutManager = new HoverCalloutManager();

  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly fog: THREE.FogExp2;

  private readonly fluidMat: THREE.ShaderMaterial;
  private readonly quartzMat: THREE.ShaderMaterial;
  private readonly cutawayMat: THREE.ShaderMaterial;
  private readonly bootstrapBarrierMat: THREE.ShaderMaterial;
  private readonly conduitMat: THREE.ShaderMaterial;
  private readonly coreSpineMat: THREE.ShaderMaterial;

  private readonly noiseFluidMesh: THREE.Mesh;
  private readonly noiseMeniscusMesh: THREE.Mesh;
  private readonly coreSpineGroup: THREE.Group;
  private readonly bootstrapRingGroup: THREE.Group;
  private readonly frontCutawayArcGroup: THREE.Group;
  private readonly qHalfRingMat: THREE.MeshStandardMaterial;

  private readonly ringGroups: THREE.Group[] = [];
  private readonly aluPods: AluPodVisual[] = [];
  private readonly packetInstanced: THREE.InstancedMesh;
  private readonly circuitCurve: THREE.CatmullRomCurve3;
  private readonly pickTargets: THREE.Object3D[] = [];
  private readonly livingActors: LivingFheActorsAssembly;
  private readonly fallbackActivityState = createInitialFheActivityState();
  private tourState: FheGuidedTourState = createInitialFheTourState();

  private readonly currentCamPos = new THREE.Vector3(...CAMERA_PRESET_VIEWS.HERO.pos);
  private readonly currentLookAt = new THREE.Vector3(...CAMERA_PRESET_VIEWS.HERO.look);

  private currentNoiseRatio = 0.28;
  private currentCutHeight = 6.0;
  private bootstrapSweepProgress = 1.6;
  private lastAtmosphere: ChamberAtmospherePreset | null = null;
  private lastCutaway: boolean | null = null;

  public yawOffset = 0;
  public pitchOffset = 0;
  public zoomScale = 1.0;
  public hoveredPickId: string | null = null;
  public selectedPickId: string | null = null;

  private state: FheReactorSceneState;

  public constructor(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    renderer: THREE.WebGLRenderer,
    registry: DisposableRegistry,
    shadowMapSize: number,
    initialState: FheReactorSceneState
  ) {
    this.registry = registry;
    this.state = { ...initialState };
    this.currentNoiseRatio = Math.max(0.08, Math.min(1.0, initialState.noisePercent / 100));

    this.scene = scene;
    this.fog = new THREE.FogExp2(0x120d1d, 0.022);
    this.scene.fog = this.fog;

    this.camera = camera;
    this.camera.position.copy(this.currentCamPos);
    this.camera.lookAt(this.currentLookAt);

    // Pre-baked ObsidianLabPMREM (3 distinct dark cryo-vault atmospheres)
    this.pmrem = new ObsidianLabPMREM(renderer);
    this.registry.track(this.pmrem);

    // Rule 10: Strictly DirectionalLight + HemisphereLight (ZERO PointLights!)
    this.hemiLight = new THREE.HemisphereLight(0x7b66a8, 0x241815, 0.72);
    this.scene.add(this.hemiLight);

    const clampedShadowSize = Math.min(1024, Math.max(256, Math.floor(shadowMapSize)));
    this.keyLight = new THREE.DirectionalLight(0xf6dcc6, 2.55);
    this.keyLight.position.set(7.5, 11.5, 6.5);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(clampedShadowSize, clampedShadowSize);
    this.keyLight.shadow.camera.near = 1.0;
    this.keyLight.shadow.camera.far = 32.0;
    const d = 6.8;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0xb88cff, 1.55);
    this.rimLight.position.set(-8.0, 5.5, -6.5);
    this.rimLight.castShadow = false;
    this.scene.add(this.rimLight);

    // ----------------------------------------------------------------------
    // 1. Procedural PBR Texture Foundry (>= 26 unique PBR textures, Rule 2 caps)
    // ----------------------------------------------------------------------
    const copperPbr = createBrushedMetalPbr({
      preset: "burnished-copper",
      size: 128,
      repeatX: 2,
      repeatY: 1,
      normalStrength: 0.48,
      registry
    });
    const bronzePbr = createBrushedMetalPbr({
      preset: "fluted-bronze",
      flutedRibs: 20,
      size: 128,
      repeatX: 3,
      repeatY: 1,
      normalStrength: 0.6,
      registry
    });
    const titaniumPbr = createBrushedMetalPbr({
      preset: "brushed-titanium",
      size: 128,
      repeatX: 2,
      repeatY: 2,
      normalStrength: 0.44,
      registry
    });
    const obsidianPbr = createBrushedMetalPbr({
      preset: "smoked-amethyst-obsidian",
      size: 128,
      repeatX: 2,
      repeatY: 2,
      normalStrength: 0.46,
      registry
    });
    const carbonPbr = createForgedCarbonPbr({
      pattern: "twill",
      size: 128,
      repeatX: 2,
      repeatY: 2,
      normalStrength: 0.48,
      registry
    });
    const breadboardPbr = createOpticalBreadboardPbr({
      holesPerTile: 6,
      size: 128,
      repeatX: 6,
      repeatY: 6,
      normalStrength: 0.54,
      registry
    });
    const pcbPbr = createCopperPcbPbr({
      solderMask: "amethyst-obsidian",
      size: 128,
      repeatX: 3,
      repeatY: 3,
      normalStrength: 0.56,
      registry
    });

    const copperMat = new THREE.MeshStandardMaterial({
      map: copperPbr.map,
      normalMap: copperPbr.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: copperPbr.roughnessMap,
      metalnessMap: copperPbr.metalnessMap,
      metalness: 0.92,
      roughness: 0.3
    });
    const bronzeMat = new THREE.MeshStandardMaterial({
      map: bronzePbr.map,
      normalMap: bronzePbr.normalMap,
      normalScale: new THREE.Vector2(0.26, 0.26),
      roughnessMap: bronzePbr.roughnessMap,
      metalnessMap: bronzePbr.metalnessMap,
      metalness: 0.9,
      roughness: 0.34
    });
    const titaniumMat = new THREE.MeshStandardMaterial({
      map: titaniumPbr.map,
      normalMap: titaniumPbr.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: titaniumPbr.roughnessMap,
      metalnessMap: titaniumPbr.metalnessMap,
      metalness: 0.92,
      roughness: 0.26
    });
    const obsidianMat = new THREE.MeshStandardMaterial({
      map: obsidianPbr.map,
      normalMap: obsidianPbr.normalMap,
      normalScale: new THREE.Vector2(0.2, 0.2),
      roughnessMap: obsidianPbr.roughnessMap,
      metalnessMap: obsidianPbr.metalnessMap,
      metalness: 0.78,
      roughness: 0.36
    });
    const carbonMat = new THREE.MeshStandardMaterial({
      map: carbonPbr.map,
      normalMap: carbonPbr.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: carbonPbr.roughnessMap,
      metalnessMap: carbonPbr.metalnessMap,
      metalness: 0.56,
      roughness: 0.42
    });
    const floorMat = new THREE.MeshStandardMaterial({
      map: breadboardPbr.map,
      normalMap: breadboardPbr.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: breadboardPbr.roughnessMap,
      metalnessMap: breadboardPbr.metalnessMap,
      metalness: 0.68,
      roughness: 0.46
    });
    const pcbMat = new THREE.MeshStandardMaterial({
      map: pcbPbr.map,
      normalMap: pcbPbr.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: pcbPbr.roughnessMap,
      metalnessMap: pcbPbr.metalnessMap,
      emissiveMap: pcbPbr.emissiveMap,
      emissive: new THREE.Color(0xc084fc),
      emissiveIntensity: 0.85,
      metalness: 0.64,
      roughness: 0.34
    });

    // ----------------------------------------------------------------------
    // 2. Architectural Cryo-Vault Deck & Contact Grounding (Rule 4)
    // ----------------------------------------------------------------------
    const deckGeo = normalizeWorldBoxUvs(new THREE.CylinderGeometry(9.4, 9.7, 0.26, 48), 0.22);
    const deck = new THREE.Mesh(deckGeo, floorMat);
    deck.position.y = TOWER_BASE_Y - 0.56;
    deck.receiveShadow = true;
    this.scene.add(deck);

    // Recessed copper calibration tracks embedded cleanly into deck
    const innerTrack = new THREE.Mesh(new THREE.TorusGeometry(3.85, 0.055, 10, 48), copperMat);
    innerTrack.rotation.x = Math.PI / 2;
    innerTrack.position.y = TOWER_BASE_Y - 0.42;
    innerTrack.receiveShadow = true;
    this.scene.add(innerTrack);

    const outerTrack = new THREE.Mesh(new THREE.TorusGeometry(6.3, 0.07, 10, 56), bronzeMat);
    outerTrack.rotation.x = Math.PI / 2;
    outerTrack.position.y = TOWER_BASE_Y - 0.41;
    outerTrack.receiveShadow = true;
    this.scene.add(outerTrack);

    // Sculpted perimeter chamber curb & 12 instanced architectural vault stanchions
    const curbProfile = [
      new THREE.Vector2(7.6, -0.15),
      new THREE.Vector2(7.72, 0.12),
      new THREE.Vector2(8.15, 0.28),
      new THREE.Vector2(9.1, 0.28),
      new THREE.Vector2(9.35, -0.15)
    ];
    const curbGeo = normalizeWorldBoxUvs(new THREE.LatheGeometry(curbProfile, 40), 0.35);
    const curb = new THREE.Mesh(curbGeo, carbonMat);
    curb.position.y = TOWER_BASE_Y - 0.36;
    curb.receiveShadow = true;
    this.scene.add(curb);

    // 12 perimeter cryo-vault rib stanchions (1 InstancedMesh)
    const stanchionGeo = normalizeWorldBoxUvs(new THREE.BoxGeometry(0.32, 3.2, 0.48), 0.5);
    const stanchionInst = new THREE.InstancedMesh(stanchionGeo, obsidianMat, 12);
    stanchionInst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + Math.PI / 12;
      dummy.position.set(Math.cos(a) * 8.15, TOWER_BASE_Y + 1.2, Math.sin(a) * 8.15);
      dummy.rotation.set(0, -a, 0.14);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      stanchionInst.setMatrixAt(i, dummy.matrix);
    }
    stanchionInst.instanceMatrix.needsUpdate = true;
    this.scene.add(stanchionInst);

    // Soft contact-shadow grounding disc under pedestal (Rule 4)
    const contactShadowMat = new THREE.MeshBasicMaterial({
      color: 0x05030a,
      transparent: true,
      opacity: 0.52,
      depthWrite: false
    });
    const contactDisc = new THREE.Mesh(new THREE.CircleGeometry(2.85, 48), contactShadowMat);
    contactDisc.rotation.x = -Math.PI / 2;
    contactDisc.position.y = TOWER_BASE_Y - 0.415;
    this.scene.add(contactDisc);

    // ----------------------------------------------------------------------
    // 3. Milled Copper-Obsidian Optical Pedestal (Continuous LatheGeometry)
    // ----------------------------------------------------------------------
    const pedestalProfile = [
      new THREE.Vector2(0.01, -0.42),
      new THREE.Vector2(2.42, -0.42),
      new THREE.Vector2(2.34, -0.26),
      new THREE.Vector2(2.12, -0.22),
      new THREE.Vector2(2.05, -0.08),
      new THREE.Vector2(1.74, -0.05),
      new THREE.Vector2(1.64, 0.04),
      new THREE.Vector2(1.42, 0.04),
      new THREE.Vector2(1.36, -0.02),
      new THREE.Vector2(0.01, -0.02)
    ];
    const pedestalGeo = normalizeWorldBoxUvs(new THREE.LatheGeometry(pedestalProfile, 48), 0.48);
    const pedestal = new THREE.Mesh(pedestalGeo, obsidianMat);
    pedestal.position.y = TOWER_BASE_Y;
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    this.scene.add(pedestal);

    // Fluted burnished-copper cryostat collar seated on pedestal
    const collarProfile = [
      new THREE.Vector2(1.22, 0.0),
      new THREE.Vector2(1.56, 0.0),
      new THREE.Vector2(1.52, 0.22),
      new THREE.Vector2(1.36, 0.34),
      new THREE.Vector2(1.25, 0.34)
    ];
    const collarGeo = normalizeWorldBoxUvs(new THREE.LatheGeometry(collarProfile, 40), 0.5);
    const lowerCollar = new THREE.Mesh(collarGeo, bronzeMat);
    lowerCollar.position.y = TOWER_BASE_Y - 0.02;
    lowerCollar.castShadow = true;
    lowerCollar.receiveShadow = true;
    this.scene.add(lowerCollar);

    // Inlaid Copper-PCB active bus ring around pedestal terrace
    const pcbDeckGeo = new THREE.RingGeometry(1.56, 2.1, 48, 2);
    const pcbDeck = new THREE.Mesh(pcbDeckGeo, pcbMat);
    pcbDeck.rotation.x = -Math.PI / 2;
    pcbDeck.position.y = TOWER_BASE_Y - 0.075;
    pcbDeck.receiveShadow = true;
    this.scene.add(pcbDeck);

    // 12 machined copper flange bolts anchoring pedestal & buttresses (1 InstancedMesh)
    const boltGeo = new THREE.CylinderGeometry(0.06, 0.072, 0.14, 12);
    const boltsInst = new THREE.InstancedMesh(boltGeo, copperMat, 12);
    boltsInst.castShadow = true;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * 2.22, TOWER_BASE_Y - 0.24, Math.sin(a) * 2.22);
      dummy.rotation.set(0, a, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      boltsInst.setMatrixAt(i, dummy.matrix);
    }
    boltsInst.instanceMatrix.needsUpdate = true;
    this.scene.add(boltsInst);

    // ----------------------------------------------------------------------
    // 4. Alchemical Quartz-Glass Cryo-Modulus Reactor Column (5 Custom Shaders!)
    // ----------------------------------------------------------------------
    // Shader #1: FheNoiseFluidGLSL swirling noise plasma core (openEnded avoids double-blend under meniscus)
    this.fluidMat = createFheNoiseFluidMaterial();
    const fluidGeo = new THREE.CylinderGeometry(0.95, 0.95, 1.0, 36, 12, true);
    this.noiseFluidMesh = new THREE.Mesh(fluidGeo, this.fluidMat);
    this.noiseFluidMesh.position.y = TOWER_BASE_Y + 0.5;
    this.noiseFluidMesh.renderOrder = 2;
    this.scene.add(this.noiseFluidMesh);

    const meniscusGeo = new THREE.SphereGeometry(0.945, 32, 10, 0, Math.PI * 2, 0, Math.PI * 0.34);
    this.noiseMeniscusMesh = new THREE.Mesh(meniscusGeo, this.fluidMat);
    this.noiseMeniscusMesh.scale.set(1, 0.28, 1);
    this.noiseMeniscusMesh.position.y = TOWER_BASE_Y + 1.0;
    this.noiseMeniscusMesh.renderOrder = 2;
    this.scene.add(this.noiseMeniscusMesh);

    // Shader #5: LatticeCorePrismGLSL internal plaintext-blind ciphertext crystal spine
    this.coreSpineMat = createLatticeCorePrismMaterial("#2563eb", "#c084fc");
    this.coreSpineGroup = new THREE.Group();
    this.coreSpineGroup.position.y = TOWER_BASE_Y + TOWER_HEIGHT * 0.5;
    const spineProfile = [
      new THREE.Vector2(0.01, -1.85),
      new THREE.Vector2(0.30, -1.35),
      new THREE.Vector2(0.16, -0.78),
      new THREE.Vector2(0.38, 0.0),
      new THREE.Vector2(0.16, 0.78),
      new THREE.Vector2(0.30, 1.35),
      new THREE.Vector2(0.01, 1.85)
    ];
    const spineGeo = new THREE.LatheGeometry(spineProfile, 8);
    const spineMesh = new THREE.Mesh(spineGeo, this.coreSpineMat);
    spineMesh.userData.pickId = "reactor-core";
    this.coreSpineGroup.add(spineMesh);

    // Internal plaintext-blind homomorphic ALU baffle rings mounted along the crystal spine (revealed on Cutaway!)
    const internalBaffleGeo = new THREE.TorusGeometry(0.56, 0.028, 8, 28);
    for (const yOff of [-1.05, 0.0, 1.05]) {
      const baffle = new THREE.Mesh(internalBaffleGeo, yOff === 0 ? copperMat : titaniumMat);
      baffle.rotation.x = Math.PI / 2;
      baffle.position.y = yOff;
      this.coreSpineGroup.add(baffle);
    }
    this.scene.add(this.coreSpineGroup);

    // Shader #2: QuartzCryoGlassGLSL frosted quartz modulus containment cylinder
    this.quartzMat = createQuartzCryoGlassMaterial();
    const quartzGeo = new THREE.CylinderGeometry(1.24, 1.24, TOWER_HEIGHT, 40, 4, true);
    const quartzColumn = new THREE.Mesh(quartzGeo, this.quartzMat);
    quartzColumn.position.y = TOWER_BASE_Y + TOWER_HEIGHT / 2;
    quartzColumn.renderOrder = 4;
    quartzColumn.userData.pickId = "reactor-core";
    quartzColumn.userData.isHeroReactor = true;
    this.scene.add(quartzColumn);
    this.pickTargets.push(quartzColumn);

    // Split front 112-deg cutaway wedge (abs(atan(x,z)) < 0.98) vs rear 248-deg structural arcs
    const WEDGE_HALF = 0.98;
    const FRONT_ARC = WEDGE_HALF * 2;
    const REAR_ARC = Math.PI * 2 - FRONT_ARC;

    const rearCutawayArcGroup = new THREE.Group();
    rearCutawayArcGroup.rotation.y = -WEDGE_HALF - Math.PI / 2;
    this.scene.add(rearCutawayArcGroup);

    this.frontCutawayArcGroup = new THREE.Group();
    this.frontCutawayArcGroup.rotation.y = WEDGE_HALF - Math.PI / 2;
    this.scene.add(this.frontCutawayArcGroup);

    // Modulus level rings (0%, 25%, 50%, 75%) + pulsing crimson Q/2 overflow ceiling ring
    const levelFracs = [0.06, 0.3, 0.55, 0.78];
    const tickRearGeo = new THREE.TorusGeometry(1.27, 0.022, 10, 34, REAR_ARC);
    const tickFrontGeo = new THREE.TorusGeometry(1.27, 0.022, 10, 14, FRONT_ARC);
    for (const frac of levelFracs) {
      const yPos = TOWER_BASE_Y + frac * TOWER_HEIGHT;
      const rearArc = new THREE.Mesh(tickRearGeo, copperMat);
      rearArc.rotation.x = Math.PI / 2;
      rearArc.position.y = yPos;
      rearArc.castShadow = true;
      rearArc.userData.isHeroReactor = true;
      rearCutawayArcGroup.add(rearArc);

      const frontArc = new THREE.Mesh(tickFrontGeo, copperMat);
      frontArc.rotation.x = Math.PI / 2;
      frontArc.position.y = yPos;
      frontArc.castShadow = true;
      frontArc.userData.isHeroReactor = true;
      this.frontCutawayArcGroup.add(frontArc);
    }

    this.qHalfRingMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: new THREE.Color(0xf43f5e),
      emissiveIntensity: 0.9,
      metalness: 0.55,
      roughness: 0.25
    });
    const qHalfRing = new THREE.Mesh(new THREE.TorusGeometry(1.285, 0.044, 10, 48), this.qHalfRingMat);
    qHalfRing.rotation.x = Math.PI / 2;
    qHalfRing.position.y = TOWER_BASE_Y + TOWER_HEIGHT * 0.96;
    this.scene.add(qHalfRing);

    // 6 vertical brushed-titanium & carbon tension buttresses bolted between pedestal & crown (1 InstancedMesh)
    const strutGeo = new THREE.CylinderGeometry(0.052, 0.064, TOWER_HEIGHT + 0.35, 12);
    const strutInst = new THREE.InstancedMesh(strutGeo, titaniumMat, 6);
    strutInst.castShadow = true;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      dummy.position.set(Math.cos(a) * 1.44, TOWER_BASE_Y + TOWER_HEIGHT * 0.5, Math.sin(a) * 1.44);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      strutInst.setMatrixAt(i, dummy.matrix);
    }
    strutInst.instanceMatrix.needsUpdate = true;
    this.scene.add(strutInst);

    // Shader #3: SectionCutawayGLSL armored outer smoked-amethyst & copper crown manifold & shroud
    this.cutawayMat = createSectionCutawayMaterial({
      baseColorHex: "#312448",
      pocheColorHex: "#181024",
      rimColorHex: "#e6945e",
      rimWidth: 0.22,
      cutHeight: 6.0,
      cutEnabled: false
    });
    const crownProfile = [
      new THREE.Vector2(1.20, 0.0),
      new THREE.Vector2(1.60, 0.0),
      new THREE.Vector2(1.60, 0.14),
      new THREE.Vector2(1.44, 0.18),
      new THREE.Vector2(1.44, 0.34),
      new THREE.Vector2(1.16, 0.40),
      new THREE.Vector2(1.16, 0.56),
      new THREE.Vector2(0.76, 0.62),
      new THREE.Vector2(0.70, 0.74),
      new THREE.Vector2(0.01, 0.74)
    ];
    const crownGeo = new THREE.LatheGeometry(crownProfile, 36);
    const crownManifold = new THREE.Mesh(crownGeo, this.cutawayMat);
    crownManifold.position.y = TOWER_BASE_Y + TOWER_HEIGHT - 0.04;
    crownManifold.castShadow = true;
    this.scene.add(crownManifold);

    // Armored rear-cryo pressure sleeve clipped smoothly by SectionCutawayGLSL
    const shroudGeo = new THREE.CylinderGeometry(1.36, 1.38, TOWER_HEIGHT * 0.88, 28, 2, true, Math.PI * 0.62, Math.PI * 0.76);
    const shroudMesh = new THREE.Mesh(shroudGeo, this.cutawayMat);
    shroudMesh.position.y = TOWER_BASE_Y + TOWER_HEIGHT * 0.48;
    shroudMesh.castShadow = true;
    this.scene.add(shroudMesh);

    // Stepped burnished-copper cryogenic heat-exchanger crown rings split on same 112-deg aperture
    const crownRingSpecs: Array<{ r: number; tube: number; yOff: number; segRear: number; segFront: number; mat: THREE.Material }> = [
      { r: 1.56, tube: 0.052, yOff: 0.06, segRear: 30, segFront: 14, mat: copperMat },
      { r: 1.34, tube: 0.042, yOff: 0.28, segRear: 28, segFront: 12, mat: bronzeMat },
      { r: 0.92, tube: 0.045, yOff: 0.56, segRear: 24, segFront: 12, mat: titaniumMat }
    ];
    for (const spec of crownRingSpecs) {
      const yPos = TOWER_BASE_Y + TOWER_HEIGHT + spec.yOff;
      const rearFin = new THREE.Mesh(new THREE.TorusGeometry(spec.r, spec.tube, 10, spec.segRear, REAR_ARC), spec.mat);
      rearFin.rotation.x = Math.PI / 2;
      rearFin.position.y = yPos;
      rearFin.castShadow = spec.yOff < 0.1;
      rearCutawayArcGroup.add(rearFin);

      const frontFin = new THREE.Mesh(new THREE.TorusGeometry(spec.r, spec.tube, 10, spec.segFront, FRONT_ARC), spec.mat);
      frontFin.rotation.x = Math.PI / 2;
      frontFin.position.y = yPos;
      frontFin.castShadow = spec.yOff < 0.1;
      this.frontCutawayArcGroup.add(frontFin);
    }

    // ----------------------------------------------------------------------
    // 5. Auto-Bootstrap Optical Refresh Laser Ring (Shader #4a)
    // ----------------------------------------------------------------------
    this.bootstrapRingGroup = new THREE.Group();
    this.bootstrapRingGroup.position.y = TOWER_BASE_Y + TOWER_HEIGHT - 0.25;

    const emitterRing = new THREE.Mesh(new THREE.TorusGeometry(1.56, 0.065, 12, 52), titaniumMat);
    emitterRing.rotation.x = Math.PI / 2;
    this.bootstrapRingGroup.add(emitterRing);

    this.bootstrapBarrierMat = createVolumetricFieldMaterial({
      mode: "fresnel-barrier",
      primaryColorHex: "#22d3ee",
      accentColorHex: "#34d399",
      opacity: 0.42,
      additive: true
    });
    const laserCurtain = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.5, 0.56, 40, 1, true),
      this.bootstrapBarrierMat
    );
    laserCurtain.renderOrder = 5;
    this.bootstrapRingGroup.add(laserCurtain);
    this.scene.add(this.bootstrapRingGroup);

    // ----------------------------------------------------------------------
    // 6. Sculpted Meshing Metallic Ring-LWE Polynomial Operator Rings (Z_q[X]/(X^N+1))
    // ----------------------------------------------------------------------
    const ringConfigs = [
      { radius: 2.18, tube: 0.048, tiltX: 0.34, tiltZ: 0.16, mat: copperMat, teeth: 24, pickId: "ring-lwe-0" },
      { radius: 2.74, tube: 0.044, tiltX: -0.30, tiltZ: 0.36, mat: titaniumMat, teeth: 28, pickId: "ring-lwe-1" },
      { radius: 3.16, tube: 0.036, tiltX: 0.16, tiltZ: -0.34, mat: bronzeMat, teeth: 24, pickId: "ring-lwe-2" }
    ];

    const toothGeo = new THREE.BoxGeometry(0.085, 0.12, 0.16);
    const basisPoints: number[] = [];

    for (let rIdx = 0; rIdx < ringConfigs.length; rIdx++) {
      const cfg = ringConfigs[rIdx];
      const grp = new THREE.Group();
      grp.position.y = 0.25;
      grp.rotation.set(cfg.tiltX, 0, cfg.tiltZ);

      const mainTorus = new THREE.Mesh(new THREE.TorusGeometry(cfg.radius, cfg.tube, 14, 56), cfg.mat);
      mainTorus.rotation.x = Math.PI / 2;
      mainTorus.castShadow = true;
      mainTorus.userData.pickId = cfg.pickId;
      grp.add(mainTorus);
      this.pickTargets.push(mainTorus);

      // Subtle inner brass rail
      const innerRail = new THREE.Mesh(new THREE.TorusGeometry(cfg.radius - 0.11, 0.014, 8, 40), copperMat);
      innerRail.rotation.x = Math.PI / 2;
      grp.add(innerRail);

      // Instanced gear/polynomial root lugs around each ring
      const teethInst = new THREE.InstancedMesh(toothGeo, rIdx === 1 ? copperMat : titaniumMat, cfg.teeth);
      for (let t = 0; t < cfg.teeth; t++) {
        const a = (t / cfg.teeth) * Math.PI * 2;
        dummy.position.set(Math.cos(a) * (cfg.radius + 0.085), 0, Math.sin(a) * (cfg.radius + 0.085));
        dummy.rotation.set(0, -a, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        teethInst.setMatrixAt(t, dummy.matrix);

        if (t % 3 === 0) {
          basisPoints.push(
            Math.cos(a) * cfg.radius,
            0.25 + Math.sin(a) * 0.35,
            Math.sin(a) * cfg.radius,
            Math.cos(a + 0.85) * 1.28,
            0.25 + ((rIdx - 1) * 0.9),
            Math.sin(a + 0.85) * 1.28
          );
        }
      }
      teethInst.instanceMatrix.needsUpdate = true;
      grp.add(teethInst);

      this.scene.add(grp);
      this.ringGroups.push(grp);
    }

    // 1 LineSegments cyclotomic lattice basis cage connecting polynomial roots to the reactor
    const basisGeo = new THREE.BufferGeometry();
    basisGeo.setAttribute("position", new THREE.Float32BufferAttribute(basisPoints, 3));
    const basisLines = new THREE.LineSegments(
      basisGeo,
      new THREE.LineBasicMaterial({ color: 0xa870ff, transparent: true, opacity: 0.24 })
    );
    this.scene.add(basisLines);

    // ----------------------------------------------------------------------
    // 7. 4 Plaintext-Blind Homomorphic ALU Gate Pods (ADD / MULT / RELIN / BOOTSTRAP)
    //    Anchored via cantilevered copper-PCB & forged-carbon bridges (Rule 4!)
    // ----------------------------------------------------------------------
    const aluSpecs: Array<{
      id: AluGateId;
      pickId: string;
      angleDeg: number;
      primaryHex: string;
      secondaryHex: string;
    }> = [
      { id: "ADD", pickId: "alu-add", angleDeg: 40, primaryHex: "#10b981", secondaryHex: "#6ee7b7" },
      { id: "MULT", pickId: "alu-mult", angleDeg: 135, primaryHex: "#9333ea", secondaryHex: "#e879f9" },
      { id: "RELIN", pickId: "alu-relin", angleDeg: 225, primaryHex: "#d97742", secondaryHex: "#fdba74" },
      { id: "BOOTSTRAP", pickId: "alu-bootstrap", angleDeg: 320, primaryHex: "#06b6d4", secondaryHex: "#67e8f9" }
    ];

    const podRadius = 3.85;
    const podBaseY = TOWER_BASE_Y - 0.14;
    const podCradleProfile = [
      new THREE.Vector2(0.01, -0.28),
      new THREE.Vector2(0.68, -0.28),
      new THREE.Vector2(0.62, -0.06),
      new THREE.Vector2(0.52, 0.08),
      new THREE.Vector2(0.42, 0.16),
      new THREE.Vector2(0.01, 0.16)
    ];
    const podCradleGeo = normalizeWorldBoxUvs(new THREE.LatheGeometry(podCradleProfile, 24), 0.5);
    const podBridgeGeo = normalizeWorldBoxUvs(new THREE.BoxGeometry(0.46, 0.18, 2.05), 0.5);
    const podRingGeo = new THREE.TorusGeometry(0.48, 0.036, 10, 32);
    const podCrystalGeo = new THREE.OctahedronGeometry(0.36, 1);

    const curveControlPts: THREE.Vector3[] = [];

    for (const spec of aluSpecs) {
      const a = (spec.angleDeg * Math.PI) / 180;
      const px = Math.cos(a) * podRadius;
      const pz = Math.sin(a) * podRadius;
      const py = podBaseY + 0.72;

      const podGroup = new THREE.Group();
      podGroup.position.set(px, podBaseY, pz);

      const cradle = new THREE.Mesh(podCradleGeo, carbonMat);
      cradle.castShadow = true;
      cradle.receiveShadow = true;
      podGroup.add(cradle);

      const copperRim = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.038, 10, 32), copperMat);
      copperRim.rotation.x = Math.PI / 2;
      copperRim.position.y = 0.08;
      podGroup.add(copperRim);

      // Structural mounting bridge bolted cleanly to central pedestal (zero floating props)
      const bridge = new THREE.Mesh(podBridgeGeo, pcbMat);
      bridge.position.set(-Math.cos(a) * 1.15, -0.14, -Math.sin(a) * 1.15);
      bridge.rotation.y = Math.atan2(px, pz);
      bridge.castShadow = true;
      bridge.receiveShadow = true;
      podGroup.add(bridge);

      const optRing = new THREE.Mesh(podRingGeo, titaniumMat);
      optRing.position.y = 0.72;
      optRing.rotation.y = -a + Math.PI / 2;
      optRing.castShadow = true;
      podGroup.add(optRing);

      const crystalMat = createLatticeCorePrismMaterial(spec.primaryHex, spec.secondaryHex);
      const crystal = new THREE.Mesh(podCrystalGeo, crystalMat);
      crystal.position.y = 0.72;
      crystal.userData.pickId = spec.pickId;
      podGroup.add(crystal);
      this.pickTargets.push(crystal);

      this.scene.add(podGroup);

      this.aluPods.push({
        id: spec.id,
        pickId: spec.pickId,
        angleRad: a,
        worldPos: [px, py, pz],
        crystalMesh: crystal,
        crystalMat,
        ringMesh: optRing
      });

      curveControlPts.push(new THREE.Vector3(px, py, pz));
      const midA = a + Math.PI / 4;
      curveControlPts.push(new THREE.Vector3(Math.cos(midA) * 2.95, 0.35 + (spec.id === "MULT" ? 0.55 : -0.2), Math.sin(midA) * 2.95));
    }

    // Shader #4b: VolumetricFieldGLSL streamline-ribbon optical flux conduit linking the 4 ALU gates
    this.circuitCurve = new THREE.CatmullRomCurve3(curveControlPts, true);
    this.conduitMat = createVolumetricFieldMaterial({
      mode: "streamline-ribbon",
      primaryColorHex: "#a855f7",
      accentColorHex: "#38bdf8",
      opacity: 0.78,
      additive: true
    });
    const conduitGeo = new THREE.TubeGeometry(this.circuitCurve, 84, 0.045, 8, true);
    const conduitMesh = new THREE.Mesh(conduitGeo, this.conduitMat);
    conduitMesh.renderOrder = 3;
    this.scene.add(conduitMesh);

    // ----------------------------------------------------------------------
    // 8. 1 InstancedMesh of 48 Faceted Glowing Lattice Ciphertext Capsules
    // ----------------------------------------------------------------------
    const packetGeo = new THREE.OctahedronGeometry(0.10, 1);
    const packetMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: new THREE.Color(0x6366f1),
      emissiveIntensity: 0.95,
      metalness: 0.55,
      roughness: 0.2
    });
    this.packetInstanced = new THREE.InstancedMesh(packetGeo, packetMat, PACKET_COUNT);
    const cTemp = new THREE.Color();
    for (let i = 0; i < PACKET_COUNT; i++) {
      if (i % 4 === 0) cTemp.set("#67e8f9");
      else if (i % 4 === 1) cTemp.set("#c084fc");
      else if (i % 4 === 2) cTemp.set("#f5b88a");
      else cTemp.set("#6ee7b7");
      this.packetInstanced.setColorAt(i, cTemp);
    }
    if (this.packetInstanced.instanceColor) {
      this.packetInstanced.instanceColor.needsUpdate = true;
    }
    this.scene.add(this.packetInstanced);

    // ----------------------------------------------------------------------
    // 9. Wave 21C Context-Authentic Non-Human Actors: Twin Articulated Cryo-Laser
    //    Bootstrapping Emitter Arms, Orbiting Noise-Scrubber Micro-Satellites,
    //    Ciphertext Transport Shuttle, Noise-Budget Monolith & Zero-Exposure Crown
    // ----------------------------------------------------------------------
    this.livingActors = new LivingFheActorsAssembly(this.registry);
    this.scene.add(this.livingActors.root);
    this.pickTargets.push(...this.livingActors.pickTargets);

    this.applyAtmosphere(renderer, initialState.atmosphere);
    this.syncStateToScene(initialState, renderer);
  }

  public syncStateToScene(next: FheReactorSceneState, renderer: THREE.WebGLRenderer): void {
    this.state = { ...next };

    if (this.lastAtmosphere !== next.atmosphere) {
      this.applyAtmosphere(renderer, next.atmosphere);
      this.lastAtmosphere = next.atmosphere;
    }

    if (this.lastCutaway !== next.cutawayEnabled) {
      this.quartzMat.uniforms.uCutEnabled.value = next.cutawayEnabled ? 1.0 : 0.0;
      this.frontCutawayArcGroup.visible = !next.cutawayEnabled;
      this.lastCutaway = next.cutawayEnabled;
      if (!renderer.shadowMap.autoUpdate) {
        renderer.shadowMap.needsUpdate = true;
      }
    }

    for (const pod of this.aluPods) {
      pod.crystalMat.uniforms.uActiveBoost.value = pod.id === next.activeGate ? 1.15 : 0.35;
    }
  }

  public triggerBootstrapSweep(): void {
    this.bootstrapSweepProgress = 0.0;
  }

  public setActivityState(next: FheActivityDirectorState): void {
    this.state.activityState = next;
  }

  public setTourState(next: FheGuidedTourState): void {
    this.tourState = next;
  }

  public getCameraPose(): { pos: Vec3Tuple; look: Vec3Tuple } {
    return {
      pos: [this.currentCamPos.x, this.currentCamPos.y, this.currentCamPos.z],
      look: [this.currentLookAt.x, this.currentLookAt.y, this.currentLookAt.z]
    };
  }

  public resetOrbit(): void {
    this.yawOffset = 0;
    this.pitchOffset = 0;
    this.zoomScale = 1.0;
  }

  public adjustZoom(delta: number): void {
    this.zoomScale = Math.max(0.62, Math.min(1.55, this.zoomScale + delta));
  }

  private applyAtmosphere(renderer: THREE.WebGLRenderer, preset: ChamberAtmospherePreset): void {
    const pal = this.pmrem.applyToScene(this.scene, renderer, preset, {
      keyLight: this.keyLight,
      rimLight: this.rimLight,
      hemiLight: this.hemiLight,
      fog: this.fog
    });
    (this.fluidMat.uniforms.uAtmosphereTint.value as THREE.Color).set(pal.shaderTintHex);
    (this.quartzMat.uniforms.uRimTint.value as THREE.Color).set(pal.rimColorHex);
    (this.cutawayMat.uniforms.uSunColor.value as THREE.Color).set(pal.keyColorHex);
    (this.cutawayMat.uniforms.uAmbientColor.value as THREE.Color).set(pal.hemiSkyHex);
    if (!renderer.shadowMap.autoUpdate) {
      renderer.shadowMap.needsUpdate = true;
    }
  }

  public raycastPick(ndcX: number, ndcY: number, scratch: StageScratchPool): FheReactorPickAction | null {
    scratch.vec2A.set(ndcX, ndcY);
    scratch.raycaster.setFromCamera(scratch.vec2A, this.camera);
    const hits = scratch.raycaster.intersectObjects(this.pickTargets, false);
    if (hits.length === 0) return null;

    const pickId = String(hits[0].object.userData.pickId ?? "");
    if (!pickId) return null;

    if (pickId === "reactor-core") {
      return { targetId: pickId, gateId: "CORE", action: "bootstrap" };
    }
    if (
      pickId === "alu-bootstrap" ||
      pickId === "noise-console" ||
      pickId === "cryo-laser-alpha" ||
      pickId === "cryo-laser-beta"
    ) {
      return { targetId: pickId, gateId: "BOOTSTRAP", action: "bootstrap" };
    }
    if (pickId === "scrubber-satellite") {
      return { targetId: pickId, gateId: "CORE", action: "focusGate" };
    }
    if (pickId === "ciphertext-shuttle") {
      return { targetId: pickId, gateId: "ADD", action: "stepAdd" };
    }
    if (pickId === "alu-mult" || pickId === "ring-lwe-0") {
      return { targetId: pickId, gateId: "MULT", action: "stepMult" };
    }
    if (pickId === "alu-add") {
      return { targetId: pickId, gateId: "ADD", action: "stepAdd" };
    }
    if (pickId === "alu-relin" || pickId === "ring-lwe-1" || pickId === "ring-lwe-2") {
      return { targetId: pickId, gateId: "RELIN", action: "toggleCutaway" };
    }
    return { targetId: pickId, gateId: "CORE", action: "focusGate" };
  }

  public projectActiveCallout(viewportW: number, viewportH: number): ProjectedCalloutPin | null {
    const activeId = this.hoveredPickId ?? this.selectedPickId;
    if (!activeId) return null;

    const anchor = this.buildDynamicAnchor(activeId);
    if (!anchor) return null;
    return this.calloutManager.projectActivePin(anchor, this.camera, viewportW, viewportH);
  }

  private buildDynamicAnchor(pickId: string): CalloutAnchor | null {
    const s = this.state;
    const budgetStr = `${s.remainingBudgetBits.toFixed(1)}/${s.effectiveLog2Q.toFixed(0)}b`;

    if (pickId === "cryo-laser-alpha" || pickId === "cryo-laser-beta") {
      const isAlpha = pickId === "cryo-laser-alpha";
      return {
        id: pickId,
        worldPos: isAlpha ? [-4.98, 0.25, 1.32] : [4.38, 0.25, -0.22],
        title: isAlpha ? "Cryo-Laser Emitter Arm Alpha" : "Cryo-Laser Emitter Arm Beta",
        subtitle: `Multi-axis ${s.scheme} PBS bootstrapping turret · Click to fire laser scrub`,
        badge: "OPTICAL PBS"
      };
    }

    if (pickId === "scrubber-satellite") {
      return {
        id: pickId,
        worldPos: [2.85, 0.85, 1.85],
        title: "Noise-Scrubber Micro-Satellite",
        subtitle: `Autonomous containment pod orbiting Z_q[X]/(X^${s.ringDegreeN}+1) rings`,
        badge: "ZERO PLAINTEXT"
      };
    }

    if (pickId === "ciphertext-shuttle") {
      return {
        id: pickId,
        worldPos: [-2.15, 0.65, 0.68],
        title: "Ciphertext Transport Shuttle",
        subtitle: `Magnetic-cradle courier escorting sealed ${s.scheme} payloads · Click +1 Add`,
        badge: "SEALED TRANSIT"
      };
    }

    if (pickId === "noise-console") {
      return {
        id: pickId,
        worldPos: [-3.84, -0.35, 0.72],
        title: "Ciphertext Noise-Budget Monolith",
        subtitle: `Budget ${budgetStr} · Click to fire TFHE/CKKS Bootstrap Scrub`,
        badge: "CLICK BOOTSTRAP"
      };
    }

    if (pickId === "reactor-core") {
      return {
        id: pickId,
        worldPos: [0, TOWER_BASE_Y + TOWER_HEIGHT * 0.62, 0],
        title: `Cryo-Modulus log2(Q) = ${s.effectiveLog2Q.toFixed(0)}b`,
        subtitle: `${s.scheme} · N=${s.ringDegreeN} · Budget ${budgetStr} · Click to Bootstrap`,
        badge: s.overflowed ? "Q/2 OVERFLOW" : `${s.noisePercent.toFixed(0)}% NOISE`
      };
    }

    if (pickId.startsWith("ring-lwe")) {
      return {
        id: pickId,
        worldPos: [2.2, 0.55, 1.4],
        title: `Ring-LWE Z_q[X]/(X^${s.ringDegreeN}+1)`,
        subtitle: `Depth L=${s.targetDepth} · ${s.scheme === "CKKS" ? `${s.ringDegreeN / 2} SIMD slots` : `${s.ringDegreeN} coeff slots`}`,
        badge: "CLICK +1 MULT"
      };
    }

    const pod = this.aluPods.find((p) => p.pickId === pickId);
    if (!pod) return null;

    const descriptions: Record<AluGateId, { title: string; subtitle: string; badge: string }> = {
      CORE: {
        title: "Ciphertext Modulus Core",
        subtitle: `Budget ${budgetStr}`,
        badge: s.scheme
      },
      ADD: {
        title: "Homomorphic ADD Gate",
        subtitle: `+1.0 bit additive noise · ${s.scheme} N=${s.ringDegreeN} · Click +1 Add`,
        badge: "ZERO PLAINTEXT"
      },
      MULT: {
        title: "Tensor MULT + Rescale Gate",
        subtitle: `Active Depth L=${s.targetDepth} · Budget ${budgetStr} · Click +1 Mult`,
        badge: "DEPTH STEP"
      },
      RELIN: {
        title: "Key-Switch RELIN Gate",
        subtitle: `Base-16 gadget relinearizer · Click to toggle Cutaway`,
        badge: s.cutawayEnabled ? "CUTAWAY ON" : "SHROUD SEALED"
      },
      BOOTSTRAP: {
        title: "Auto-Bootstrap Laser Chamber",
        subtitle: `${s.bootstrapCount}x refreshes · Click to fire optical noise reset`,
        badge: "OPTICAL PBS"
      }
    };

    const meta = descriptions[pod.id];
    return {
      id: pickId,
      worldPos: [pod.worldPos[0], pod.worldPos[1] + 0.55, pod.worldPos[2]],
      title: meta.title,
      subtitle: meta.subtitle,
      badge: meta.badge
    };
  }

  public updateFrame(dt: number, elapsedSec: number, scratch: StageScratchPool): void {
    const s = this.state;

    // 1. Smoothly damp noise fluid height & shader ratio
    const targetRatio = Math.max(0.08, Math.min(1.0, s.noisePercent / 100));
    this.currentNoiseRatio = dt > 0 ? dampValue(this.currentNoiseRatio, targetRatio, 6.0, dt) : targetRatio;

    const fillH = Math.max(0.28, this.currentNoiseRatio * (TOWER_HEIGHT - 0.14));
    this.noiseFluidMesh.scale.set(1, fillH, 1);
    this.noiseFluidMesh.position.y = TOWER_BASE_Y + fillH * 0.5 + 0.04;
    this.noiseMeniscusMesh.position.y = TOWER_BASE_Y + fillH + 0.04;

    this.fluidMat.uniforms.uTime.value = elapsedSec;
    this.fluidMat.uniforms.uNoiseRatio.value = this.currentNoiseRatio;
    this.fluidMat.uniforms.uFillHeight.value = fillH;

    this.quartzMat.uniforms.uTime.value = elapsedSec;
    this.quartzMat.uniforms.uNoiseRatio.value = this.currentNoiseRatio;

    // 2. Smooth angled front-wedge cutaway plane (SectionCutawayGLSL) keeping stepped crown + copper bevel visible
    const targetCutOffset = s.cutawayEnabled ? 0.68 : 6.0;
    this.currentCutHeight = dt > 0 ? dampValue(this.currentCutHeight, targetCutOffset, 7.5, dt) : targetCutOffset;
    const cutShaderOn = s.cutawayEnabled || this.currentCutHeight < 4.5;
    updateSectionCutawayUniforms(this.cutawayMat, this.currentCutHeight, cutShaderOn, [-0.52, -0.18, -0.835]);

    // 3. Auto-Bootstrap vertical cyan-emerald laser wash (manual pulse OR Living World Phase 3)
    const activeActivity = s.activityState ?? this.fallbackActivityState;
    const choreography = sampleFheChoreography(activeActivity, elapsedSec);

    if (this.bootstrapSweepProgress < 1.25) {
      if (dt > 0) {
        this.bootstrapSweepProgress += dt * 0.95;
      }
      const p = Math.min(1.0, this.bootstrapSweepProgress);
      const sweepNorm = 1.0 - p;
      const strength = Math.sin(p * Math.PI);
      this.bootstrapRingGroup.position.y = TOWER_BASE_Y + 0.18 + sweepNorm * (TOWER_HEIGHT - 0.36);
      const ringScale = 1.0 + strength * 0.14;
      this.bootstrapRingGroup.scale.set(ringScale, 1 + strength * 0.55, ringScale);
      this.bootstrapBarrierMat.uniforms.uOpacity.value = 0.36 + strength * 0.62;
      this.bootstrapBarrierMat.uniforms.uPulseRadius.value = p * 2.2;
      this.fluidMat.uniforms.uBootstrapSweepY.value = sweepNorm;
      this.fluidMat.uniforms.uBootstrapStrength.value = strength;
      this.quartzMat.uniforms.uBootstrapSweepY.value = sweepNorm;
      this.quartzMat.uniforms.uBootstrapStrength.value = strength;
    } else if (choreography.scrubLaserActive) {
      const sweepNorm = choreography.scrubLaserYNorm;
      const strength = choreography.scrubLaserIntensity;
      this.bootstrapRingGroup.position.y = TOWER_BASE_Y + 0.18 + sweepNorm * (TOWER_HEIGHT - 0.36);
      const ringScale = 1.0 + strength * 0.12;
      this.bootstrapRingGroup.scale.set(ringScale, 1 + strength * 0.45, ringScale);
      this.bootstrapBarrierMat.uniforms.uOpacity.value = 0.42 + strength * 0.5;
      this.bootstrapBarrierMat.uniforms.uPulseRadius.value = (1 - sweepNorm) * 2.1;
      this.fluidMat.uniforms.uBootstrapSweepY.value = sweepNorm;
      this.fluidMat.uniforms.uBootstrapStrength.value = strength * 0.92;
      this.quartzMat.uniforms.uBootstrapSweepY.value = sweepNorm;
      this.quartzMat.uniforms.uBootstrapStrength.value = strength * 0.92;
    } else {
      this.bootstrapRingGroup.position.y = TOWER_BASE_Y + TOWER_HEIGHT - 0.24;
      this.bootstrapRingGroup.scale.set(1, 1, 1);
      this.bootstrapBarrierMat.uniforms.uOpacity.value = 0.24;
      this.fluidMat.uniforms.uBootstrapStrength.value = 0.0;
      this.quartzMat.uniforms.uBootstrapStrength.value = 0.0;
    }
    this.bootstrapBarrierMat.uniforms.uTime.value = elapsedSec;

    // 3b. Update Wave 18 Living World Actors (zero per-frame allocations)
    this.livingActors.update(dt, elapsedSec, choreography, this.currentNoiseRatio);

    // 4. Q/2 warning ring pulse + internal core crystal spine rotation
    const warnSpeed = s.overflowed ? 7.5 : 2.2;
    this.qHalfRingMat.emissiveIntensity =
      (s.overflowed ? 1.55 : 0.72) + Math.sin(elapsedSec * warnSpeed) * (s.overflowed ? 0.55 : 0.16);
    this.coreSpineGroup.rotation.y = elapsedSec * 0.48;
    this.coreSpineMat.uniforms.uTime.value = elapsedSec;
    this.coreSpineMat.uniforms.uActiveBoost.value = s.overflowed ? 1.3 : 0.55;

    // 5. Meshing Ring-LWE polynomial operator rings (opposing phase)
    if (this.ringGroups.length >= 3) {
      this.ringGroups[0].rotation.y = elapsedSec * 0.34;
      this.ringGroups[1].rotation.y = -elapsedSec * 0.26;
      this.ringGroups[2].rotation.y = elapsedSec * 0.44;
    }

    // 6. ALU Gate crystal prisms & streamline flux conduits
    this.conduitMat.uniforms.uTime.value = elapsedSec;
    for (let i = 0; i < this.aluPods.length; i++) {
      const pod = this.aluPods[i];
      pod.crystalMesh.rotation.y = elapsedSec * (0.65 + i * 0.12);
      pod.crystalMesh.rotation.x = Math.sin(elapsedSec * 0.9 + i) * 0.25;
      pod.ringMesh.rotation.z = elapsedSec * (i % 2 === 0 ? 0.45 : -0.45);
      pod.crystalMat.uniforms.uTime.value = elapsedSec;
    }

    // 7. Update 48 instanced ciphertext capsules (zero allocations via scratch pool!)
    const pos = scratch.vec3A;
    const scale = scratch.vec3B;
    const quat = scratch.quatA;
    const mat4 = scratch.mat4A;
    const eulerAxis = scratch.vec3C.set(0.35, 1.0, 0.25).normalize();

    for (let i = 0; i < PACKET_COUNT; i++) {
      if (i < 24) {
        // 24 capsules streaming along the 4-gate homomorphic ALU optical circuit
        const u = (elapsedSec * 0.12 + i / 24) % 1;
        this.circuitCurve.getPointAt(u, pos);
        pos.y += Math.sin(elapsedSec * 3.0 + i) * 0.08;
      } else {
        // 24 capsules orbiting the Ring-LWE polynomial rings
        const ringIdx = (i - 24) % 3;
        const r = ringIdx === 0 ? 2.18 : ringIdx === 1 ? 2.74 : 3.16;
        const speed = ringIdx === 1 ? -0.35 : 0.45;
        const theta = ((i - 24) / 24) * Math.PI * 2 + elapsedSec * speed;
        const yTilt = ringIdx === 0 ? 0.34 : ringIdx === 1 ? -0.3 : 0.16;
        pos.set(Math.cos(theta) * r, 0.25 + Math.sin(theta) * r * Math.sin(yTilt), Math.sin(theta) * r);
      }

      quat.setFromAxisAngle(eulerAxis, elapsedSec * 1.4 + i * 0.4);
      const sFactor = 0.85 + 0.25 * Math.sin(elapsedSec * 2.5 + i);
      scale.set(sFactor, sFactor * 1.25, sFactor);
      mat4.compose(pos, quat, scale);
      this.packetInstanced.setMatrixAt(i, mat4);
    }
    this.packetInstanced.instanceMatrix.needsUpdate = true;

    // 8. Smooth framerate-independent camera transition (Guided C2 Tour OR Preset + Orbit/Zoom)
    if (this.tourState.active) {
      sampleFheTourCamera(this.tourState, elapsedSec, scratch.vec3D, scratch.vec3C);
      this.currentCamPos.copy(scratch.vec3D);
      this.currentLookAt.copy(scratch.vec3C);
    } else {
      const presetTarget = CAMERA_PRESET_VIEWS[s.cameraPreset];
      const baseR = Math.hypot(presetTarget.pos[0], presetTarget.pos[2]) * this.zoomScale;
      const sway = Math.sin(elapsedSec * 0.22) * 0.028;
      const orbitAngle = Math.atan2(presetTarget.pos[0], presetTarget.pos[2]) + this.yawOffset + sway;

      scratch.vec3D.set(
        Math.sin(orbitAngle) * baseR,
        Math.max(0.75, presetTarget.pos[1] * this.zoomScale + this.pitchOffset),
        Math.cos(orbitAngle) * baseR
      );
      const targetLook = scratch.vec3C.set(presetTarget.look[0], presetTarget.look[1], presetTarget.look[2]);

      if (dt > 0) {
        dampVector3(this.currentCamPos, scratch.vec3D, 5.2, dt);
        dampVector3(this.currentLookAt, targetLook, 5.2, dt);
      } else {
        this.currentCamPos.copy(scratch.vec3D);
        this.currentLookAt.copy(targetLook);
      }
    }

    this.camera.position.copy(this.currentCamPos);
    this.camera.lookAt(this.currentLookAt);
  }
}
