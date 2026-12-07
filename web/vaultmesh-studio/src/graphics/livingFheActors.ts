import * as THREE from "three";
import type { FheChoreographySample } from "../engines/fheActivityDirector";
import { DisposableRegistry, dampValue } from "./index";

const DECK_SURFACE_Y = -2.38;
const PLATFORM_HEIGHT = 0.18;
const PLATFORM_TOP_Y = DECK_SURFACE_Y + PLATFORM_HEIGHT; // -2.20
const TOWER_BASE_Y = -1.95;
const TOWER_HEIGHT = 4.4;
const CIPHER_ORB_COUNT = 6;
const NOISE_RING_COUNT = 5;
const CONSOLE_BAR_COUNT = 8;
const SCRUBBER_POD_COUNT = 3;

interface CipherOrbRig {
  readonly group: THREE.Group;
  readonly coreMat: THREE.MeshStandardMaterial;
  readonly bandMat: THREE.MeshStandardMaterial;
  readonly haloMat: THREE.MeshBasicMaterial;
  readonly phaseOffset: number;
}

interface NoiseRingRig {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.MeshStandardMaterial;
  readonly normHeight: number;
}

interface ConsoleBarRig {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.MeshStandardMaterial;
  readonly index: number;
}

interface CryoLaserArmRig {
  readonly id: "cryo-laser-alpha" | "cryo-laser-beta";
  readonly root: THREE.Group;
  readonly yawGroup: THREE.Group;
  readonly shoulderPivot: THREE.Group;
  readonly elbowPivot: THREE.Group;
  readonly emitterHeadPivot: THREE.Group;
  readonly muzzleTip: THREE.Object3D;
  readonly statusRingMat: THREE.MeshStandardMaterial;
  readonly cryoCoilMat: THREE.MeshStandardMaterial;
  readonly opticCoreMat: THREE.MeshStandardMaterial;
  readonly beamGroup: THREE.Group;
  readonly beamCoreMat: THREE.MeshBasicMaterial;
  readonly beamSheathMat: THREE.MeshBasicMaterial;
  readonly impactGroup: THREE.Group;
  readonly impactRingMat: THREE.MeshBasicMaterial;
  readonly impactCoreMat: THREE.MeshBasicMaterial;
  smoothYaw: number;
  smoothShoulderX: number;
  smoothElbowX: number;
  smoothHeadX: number;
}

interface ScrubberSatelliteRig {
  readonly group: THREE.Group;
  readonly chassisMat: THREE.MeshStandardMaterial;
  readonly opticMat: THREE.MeshStandardMaterial;
  readonly containmentHex: THREE.Mesh;
  readonly containmentOuter: THREE.Mesh;
  readonly containmentMat: THREE.MeshBasicMaterial;
  readonly orbitRadius: number;
  readonly orbitYCenter: number;
  readonly tiltX: number;
  readonly phaseOffset: number;
  readonly directionSign: number;
}

interface CiphertextShuttleRig {
  readonly group: THREE.Group;
  readonly payloadGroup: THREE.Group;
  readonly payloadCoreMat: THREE.MeshStandardMaterial;
  readonly containmentRingA: THREE.Mesh;
  readonly containmentRingB: THREE.Mesh;
  readonly containmentMat: THREE.MeshBasicMaterial;
  readonly thrusterMat: THREE.MeshBasicMaterial;
  readonly thrusterLeft: THREE.Mesh;
  readonly thrusterRight: THREE.Mesh;
}

interface SharedMaterials {
  readonly obsidianMat: THREE.MeshStandardMaterial;
  readonly titaniumMat: THREE.MeshStandardMaterial;
  readonly copperMat: THREE.MeshStandardMaterial;
  readonly goldMat: THREE.MeshStandardMaterial;
}

function createConsoleHudTexture(registry: DisposableRegistry): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#0b0816";
  ctx.fillRect(0, 0, 256, 160);

  // Subtle cryptographic grid
  ctx.strokeStyle = "rgba(168, 85, 247, 0.24)";
  ctx.lineWidth = 1;
  for (let x = 16; x < 256; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 26);
    ctx.lineTo(x, 134);
    ctx.stroke();
  }
  for (let y = 32; y < 136; y += 22) {
    ctx.beginPath();
    ctx.moveTo(12, y);
    ctx.lineTo(244, y);
    ctx.stroke();
  }

  // Header bar
  ctx.fillStyle = "rgba(34, 211, 238, 0.22)";
  ctx.fillRect(10, 8, 236, 18);
  ctx.fillStyle = "#67e8f9";
  ctx.font = "bold 11px monospace";
  ctx.fillText("RLWE NOISE BUDGET // PBS", 16, 20);

  // Q/2 threshold dashed line
  ctx.strokeStyle = "#fb7185";
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(14, 42);
  ctx.lineTo(242, 42);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = "#fda4af";
  ctx.font = "bold 9px monospace";
  ctx.fillText("Q/2 CEILING", 174, 38);

  // Footer status line
  ctx.fillStyle = "rgba(16, 185, 129, 0.22)";
  ctx.fillRect(10, 136, 236, 16);
  ctx.fillStyle = "#6ee7b7";
  ctx.font = "bold 10px monospace";
  ctx.fillText("ZERO PLAINTEXT  |  CKKS/TFHE", 16, 148);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  registry.track(tex);
  return tex;
}

function wrapAngleDelta(current: number, target: number): number {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export class LivingFheActorsAssembly {
  public readonly root = new THREE.Group();
  public readonly pickTargets: THREE.Object3D[] = [];

  // Primary Non-Human Actors: Twin Articulated Cryo-Laser Bootstrapping Emitter Arms
  private readonly cryoLaserArms: CryoLaserArmRig[] = [];

  // Secondary Non-Human Actors: Orbiting Noise-Scrubber Micro-Satellites & Ciphertext Transport Shuttle
  private readonly scrubberPods: ScrubberSatelliteRig[] = [];
  private readonly shuttle: CiphertextShuttleRig;

  // Illuminated RLWE Noise-Budget Telemetry Monolith
  private readonly consoleGroup = new THREE.Group();
  private readonly consoleBars: ConsoleBarRig[] = [];
  private readonly consoleAccentMat: THREE.MeshStandardMaterial;
  private readonly bootstrapKeyMat: THREE.MeshStandardMaterial;
  private readonly emitterRingMat: THREE.MeshStandardMaterial;
  private readonly consoleSealGroup = new THREE.Group();
  private readonly consoleSealMat: THREE.MeshStandardMaterial;

  // Encrypted Ciphertext Orbs & Blind-Compute Optical Conduits
  private readonly cipherOrbs: CipherOrbRig[] = [];
  private readonly launchCurve: THREE.CatmullRomCurve3;
  private readonly returnCurve: THREE.CatmullRomCurve3;
  private readonly beamMat: THREE.MeshBasicMaterial;
  private readonly returnBeamMat: THREE.MeshBasicMaterial;

  // Homomorphic Arithmetic Fusion Rings, Noise-Level Rings & Bootstrap Laser Sweep
  private readonly fusionGroup = new THREE.Group();
  private readonly fusionRingA: THREE.Mesh;
  private readonly fusionRingB: THREE.Mesh;
  private readonly fusionRingMat: THREE.MeshStandardMaterial;
  private readonly noiseRings: NoiseRingRig[] = [];
  private readonly scrubWaveGroup = new THREE.Group();
  private readonly scrubRingMat: THREE.MeshStandardMaterial;
  private readonly scrubCurtainMat: THREE.MeshBasicMaterial;
  private readonly scrubBeamMat: THREE.MeshBasicMaterial;

  // Zero-Plaintext Exposure Crown above Reactor
  private readonly crownSealGroup = new THREE.Group();
  private readonly crownSealInner = new THREE.Group();
  private readonly crownHaloMat: THREE.MeshStandardMaterial;
  private readonly crownGemMat: THREE.MeshStandardMaterial;
  private readonly crownPulseMat: THREE.MeshBasicMaterial;

  // Smoothed animation state & zero-allocation scratch pool
  private smoothFusion = 0.25;
  private smoothNoise = 0.26;
  private smoothScrub = 0.0;
  private smoothCrown = 0.35;
  private smoothLaserPower = 0.42;
  private scrubberAngleAccum = 0.0;

  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpLook = new THREE.Vector3();
  private readonly tmpHeadWorld = new THREE.Vector3();
  private readonly tmpMuzzleWorld = new THREE.Vector3();
  private readonly tmpTargetWorld = new THREE.Vector3();
  private readonly tmpArmBaseWorld = new THREE.Vector3();
  private readonly tmpColorA = new THREE.Color();
  private readonly tmpColorB = new THREE.Color();
  private readonly tmpBeamColor = new THREE.Color();

  private readonly colorEmerald = new THREE.Color("#10b981");
  private readonly colorEmeraldBright = new THREE.Color("#34d399");
  private readonly colorAmber = new THREE.Color("#f59e0b");
  private readonly colorOrange = new THREE.Color("#fb923c");
  private readonly colorViolet = new THREE.Color("#9333ea");
  private readonly colorVioletEmissive = new THREE.Color("#c084fc");
  private readonly colorGold = new THREE.Color("#f59e0b");
  private readonly colorGoldEmissive = new THREE.Color("#fbbf24");
  private readonly colorCyan = new THREE.Color("#22d3ee");
  private readonly colorCyanBright = new THREE.Color("#67e8f9");

  public constructor(registry: DisposableRegistry) {
    this.root.name = "living-fhe-actors-root";

    // Shared sculptural obsidian / titanium / burnished copper-gold hardware materials
    const mats: SharedMaterials = {
      obsidianMat: new THREE.MeshStandardMaterial({
        color: 0x1b152a,
        metalness: 0.76,
        roughness: 0.34
      }),
      titaniumMat: new THREE.MeshStandardMaterial({
        color: 0x8490a6,
        metalness: 0.86,
        roughness: 0.26
      }),
      copperMat: new THREE.MeshStandardMaterial({
        color: 0xd98a5f,
        metalness: 0.9,
        roughness: 0.26
      }),
      goldMat: new THREE.MeshStandardMaterial({
        color: 0xf0b86e,
        emissive: new THREE.Color(0x52310c),
        emissiveIntensity: 0.24,
        metalness: 0.92,
        roughness: 0.22
      })
    };

    this.consoleAccentMat = new THREE.MeshStandardMaterial({
      color: 0xc084fc,
      emissive: new THREE.Color(0xc084fc),
      emissiveIntensity: 0.95,
      metalness: 0.35,
      roughness: 0.25
    });

    // ----------------------------------------------------------------------
    // 1. Grounded West Telemetry Plinth + East Turret Plinth & Structural Bridges
    // ----------------------------------------------------------------------
    this.buildDeckPlatform(
      new THREE.Vector3(-4.38, DECK_SURFACE_Y, 1.02),
      1.66,
      0.36,
      new THREE.Vector3(-3.24, DECK_SURFACE_Y + 0.055, 0.70),
      new THREE.Vector3(-1.95, DECK_SURFACE_Y + 0.055, 0.32),
      mats
    );

    this.buildDeckPlatform(
      new THREE.Vector3(4.38, DECK_SURFACE_Y, -0.22),
      1.04,
      -0.25,
      new THREE.Vector3(3.48, DECK_SURFACE_Y + 0.055, -0.18),
      new THREE.Vector3(1.95, DECK_SURFACE_Y + 0.055, -0.10),
      mats
    );

    // ----------------------------------------------------------------------
    // 2. Illuminated RLWE Noise-Budget Telemetry Monolith (West Deck)
    // ----------------------------------------------------------------------
    this.consoleGroup.position.set(-3.84, PLATFORM_TOP_Y, 0.72);
    this.consoleGroup.rotation.y = 0.36;

    const consoleBase = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.12, 0.68), mats.obsidianMat);
    consoleBase.position.y = 0.06;
    consoleBase.castShadow = true;
    consoleBase.receiveShadow = true;
    this.consoleGroup.add(consoleBase);

    const legGeo = new THREE.BoxGeometry(0.18, 0.92, 0.42);
    for (const lx of [-0.42, 0.42]) {
      const leg = new THREE.Mesh(legGeo, mats.titaniumMat);
      leg.position.set(lx, 0.54, -0.04);
      leg.castShadow = true;
      this.consoleGroup.add(leg);
    }

    const backCore = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.78, 0.3), mats.obsidianMat);
    backCore.position.set(0, 0.52, -0.08);
    backCore.userData.pickId = "noise-console";
    this.consoleGroup.add(backCore);
    this.pickTargets.push(backCore);

    const deskMesh = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.1, 0.74), mats.obsidianMat);
    deskMesh.position.set(0, 1.02, 0.04);
    deskMesh.rotation.x = 0.14;
    deskMesh.castShadow = true;
    deskMesh.receiveShadow = true;
    deskMesh.userData.pickId = "noise-console";
    this.consoleGroup.add(deskMesh);
    this.pickTargets.push(deskMesh);

    const deskTrim = new THREE.Mesh(new THREE.BoxGeometry(1.31, 0.025, 0.77), mats.copperMat);
    deskTrim.position.set(0, 0.975, 0.045);
    deskTrim.rotation.x = 0.14;
    this.consoleGroup.add(deskTrim);

    const keybankMat = new THREE.MeshStandardMaterial({
      color: 0x312e81,
      emissive: new THREE.Color(0x818cf8),
      emissiveIntensity: 0.72,
      roughness: 0.35
    });
    const keybank = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.03, 0.24), keybankMat);
    keybank.position.set(-0.22, 1.08, 0.12);
    keybank.rotation.x = 0.14;
    this.consoleGroup.add(keybank);

    this.bootstrapKeyMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: new THREE.Color(0x06b6d4),
      emissiveIntensity: 1.15,
      metalness: 0.25,
      roughness: 0.2
    });
    const bootstrapPad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.125, 0.048, 20),
      this.bootstrapKeyMat
    );
    bootstrapPad.position.set(0.32, 1.08, 0.14);
    bootstrapPad.rotation.x = 0.14;
    bootstrapPad.userData.pickId = "noise-console";
    this.consoleGroup.add(bootstrapPad);
    this.pickTargets.push(bootstrapPad);

    // Angled Illuminated Noise-Budget Telemetry Screen
    const screenPivot = new THREE.Group();
    screenPivot.position.set(-0.02, 1.54, -0.22);
    screenPivot.rotation.x = -0.22;

    const monitorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.76, 0.07), mats.obsidianMat);
    monitorFrame.castShadow = true;
    monitorFrame.userData.pickId = "noise-console";
    screenPivot.add(monitorFrame);
    this.pickTargets.push(monitorFrame);

    const monitorBezelTop = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.036, 0.085), mats.copperMat);
    monitorBezelTop.position.y = 0.385;
    screenPivot.add(monitorBezelTop);

    const monitorBezelBot = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.036, 0.085), mats.copperMat);
    monitorBezelBot.position.y = -0.385;
    screenPivot.add(monitorBezelBot);

    const screenTex = createConsoleHudTexture(registry);
    const screenMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: screenTex ?? undefined,
      emissiveMap: screenTex ?? undefined,
      emissive: new THREE.Color(0xc4b5fd),
      emissiveIntensity: 0.92,
      roughness: 0.22,
      metalness: 0.1
    });
    const screenFace = new THREE.Mesh(new THREE.PlaneGeometry(1.14, 0.66), screenMat);
    screenFace.position.z = 0.04;
    screenPivot.add(screenFace);

    const barGeo = new THREE.BoxGeometry(0.085, 1.0, 0.028);
    for (let i = 0; i < CONSOLE_BAR_COUNT; i++) {
      const bMat = new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: new THREE.Color(0x10b981),
        emissiveIntensity: 1.05,
        roughness: 0.25,
        metalness: 0.2
      });
      const bar = new THREE.Mesh(barGeo, bMat);
      bar.position.set(-0.41 + i * 0.118, -0.22, 0.06);
      bar.scale.set(1, 0.16, 1);
      screenPivot.add(bar);
      this.consoleBars.push({ mesh: bar, mat: bMat, index: i });
    }
    this.consoleGroup.add(screenPivot);

    // Right-shoulder Ciphertext Launch Emitter Dish pointing toward FHE Reactor Core
    const emitterGroup = new THREE.Group();
    emitterGroup.position.set(0.68, 1.24, -0.08);
    emitterGroup.rotation.z = -0.62;
    emitterGroup.rotation.y = -0.35;

    const emitterStem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.34, 14), mats.titaniumMat);
    emitterGroup.add(emitterStem);

    const emitterDish = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.11, 0.16, 20), mats.copperMat);
    emitterDish.position.y = 0.22;
    emitterGroup.add(emitterDish);

    this.emitterRingMat = new THREE.MeshStandardMaterial({
      color: 0xc084fc,
      emissive: new THREE.Color(0xa855f7),
      emissiveIntensity: 1.35,
      roughness: 0.2
    });
    const emitterAperture = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.03, 10, 24), this.emitterRingMat);
    emitterAperture.rotation.x = Math.PI / 2;
    emitterAperture.position.y = 0.29;
    emitterGroup.add(emitterAperture);
    this.consoleGroup.add(emitterGroup);

    // Mini Emerald Integrity Seal hovering above telemetry monolith
    this.consoleSealGroup.position.set(0.02, 2.22, -0.18);
    this.consoleSealMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: new THREE.Color(0x10b981),
      emissiveIntensity: 1.25,
      metalness: 0.35,
      roughness: 0.2,
      transparent: true,
      opacity: 0.85
    });
    const miniSealHalo = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.022, 10, 6), this.consoleSealMat);
    this.consoleSealGroup.add(miniSealHalo);
    const miniSealGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), this.consoleSealMat);
    this.consoleSealGroup.add(miniSealGem);
    this.consoleGroup.add(this.consoleSealGroup);

    this.root.add(this.consoleGroup);

    // ----------------------------------------------------------------------
    // 3. PRIMARY NON-HUMAN ACTORS: Twin Articulated Cryo-Laser Bootstrapping Emitter Arms
    //    Copper-gold & obsidian multi-axis cryogenic laser turrets bolted to the outer deck
    //    tracking orbiting ciphertext orbs & firing emerald-cyan bootstrapping beams!
    // ----------------------------------------------------------------------
    const sharedArmGeos = {
      baseLathe: new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.01, 0.0),
          new THREE.Vector2(0.46, 0.0),
          new THREE.Vector2(0.44, 0.11),
          new THREE.Vector2(0.36, 0.16),
          new THREE.Vector2(0.34, 0.30),
          new THREE.Vector2(0.29, 0.38),
          new THREE.Vector2(0.01, 0.38)
        ],
        24
      ),
      statusRing: new THREE.TorusGeometry(0.38, 0.024, 10, 28),
      bolt: new THREE.CylinderGeometry(0.026, 0.032, 0.07, 8),
      yokePlate: new THREE.CylinderGeometry(0.30, 0.33, 0.10, 16),
      trunnion: new THREE.BoxGeometry(0.10, 0.46, 0.24),
      coolantTank: new THREE.CylinderGeometry(0.12, 0.12, 0.46, 16),
      coolantCoil: new THREE.TorusGeometry(0.145, 0.018, 8, 20),
      boomSpar: new THREE.BoxGeometry(0.075, 0.92, 0.13),
      boomBrace: new THREE.BoxGeometry(0.36, 0.08, 0.11),
      pistonRod: new THREE.CylinderGeometry(0.036, 0.044, 0.72, 12),
      jointDrum: new THREE.CylinderGeometry(0.13, 0.13, 0.38, 16),
      jointCap: new THREE.CylinderGeometry(0.085, 0.085, 0.42, 14),
      forearmChassis: new THREE.BoxGeometry(0.20, 0.52, 0.18),
      barrelHousing: new THREE.CylinderGeometry(0.115, 0.145, 0.74, 16),
      focusBaffle: new THREE.TorusGeometry(0.155, 0.022, 10, 24),
      opticCoreRod: new THREE.CylinderGeometry(0.048, 0.056, 0.78, 12),
      muzzleCollar: new THREE.CylinderGeometry(0.145, 0.115, 0.14, 18),
      muzzleLens: new THREE.SphereGeometry(0.072, 14, 10),
      rangeFin: new THREE.BoxGeometry(0.024, 0.11, 0.26),
      beamCore: (() => {
        const g = new THREE.CylinderGeometry(0.019, 0.028, 1.0, 10, 1, true);
        g.rotateX(Math.PI / 2);
        g.translate(0, 0, 0.5);
        return g;
      })(),
      beamSheath: (() => {
        const g = new THREE.CylinderGeometry(0.056, 0.082, 1.0, 10, 1, true);
        g.rotateX(Math.PI / 2);
        g.translate(0, 0, 0.5);
        return g;
      })(),
      impactRing: new THREE.TorusGeometry(0.24, 0.018, 8, 24),
      impactCore: new THREE.SphereGeometry(0.095, 12, 10)
    };

    // Arm Alpha: Mounted cleanly on the West Telemetry Plinth beside the RLWE Noise Console
    this.cryoLaserArms.push(
      this.buildCryoLaserEmitterArm(
        "cryo-laser-alpha",
        new THREE.Vector3(-4.98, PLATFORM_TOP_Y, 1.32),
        1.15,
        sharedArmGeos,
        mats
      )
    );

    // Arm Beta: Mounted cleanly on the East Bootstrap Turret Plinth opposite the core
    this.cryoLaserArms.push(
      this.buildCryoLaserEmitterArm(
        "cryo-laser-beta",
        new THREE.Vector3(4.38, PLATFORM_TOP_Y, -0.22),
        -1.52,
        sharedArmGeos,
        mats
      )
    );

    // ----------------------------------------------------------------------
    // 4. Encrypted Ciphertext Orbs & Blind-Compute Optical Conduit Arcs
    // ----------------------------------------------------------------------
    this.launchCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-3.22, -0.74, 0.56),
      new THREE.Vector3(-2.45, 0.44, 0.72),
      new THREE.Vector3(-1.48, 1.08, 0.68),
      new THREE.Vector3(-0.62, 0.66, 0.38),
      new THREE.Vector3(0.0, 0.28, 0.0)
    ]);

    this.returnCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, 0.72, 0.0),
      new THREE.Vector3(-0.98, 1.42, -0.14),
      new THREE.Vector3(-2.22, 1.08, 0.12),
      new THREE.Vector3(-3.22, 0.22, 0.44),
      new THREE.Vector3(-3.76, -0.64, 0.62)
    ]);

    this.beamMat = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const launchBeam = new THREE.Mesh(
      new THREE.TubeGeometry(this.launchCurve, 40, 0.032, 8, false),
      this.beamMat
    );
    launchBeam.renderOrder = 3;
    this.root.add(launchBeam);

    this.returnBeamMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.12,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const returnBeam = new THREE.Mesh(
      new THREE.TubeGeometry(this.returnCurve, 40, 0.026, 8, false),
      this.returnBeamMat
    );
    returnBeam.renderOrder = 3;
    this.root.add(returnBeam);

    // 6 Glowing Opaque Violet-Gold Sealed Encrypted Ciphertext Capsules
    const orbCoreGeo = new THREE.IcosahedronGeometry(0.135, 1);
    const orbBandGeo = new THREE.TorusGeometry(0.172, 0.021, 8, 22);
    const orbHaloGeo = new THREE.SphereGeometry(0.21, 12, 10);

    for (let i = 0; i < CIPHER_ORB_COUNT; i++) {
      const grp = new THREE.Group();
      const coreMat = new THREE.MeshStandardMaterial({
        color: 0x9333ea,
        emissive: new THREE.Color(0xa855f7),
        emissiveIntensity: 1.15,
        metalness: 0.42,
        roughness: 0.2
      });
      const bandMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: new THREE.Color(0xfbbf24),
        emissiveIntensity: 0.85,
        metalness: 0.88,
        roughness: 0.22
      });
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0xc084fc,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });

      const core = new THREE.Mesh(orbCoreGeo, coreMat);
      grp.add(core);

      const bandA = new THREE.Mesh(orbBandGeo, bandMat);
      bandA.rotation.x = Math.PI / 2;
      grp.add(bandA);

      const bandB = new THREE.Mesh(orbBandGeo, bandMat);
      bandB.rotation.y = Math.PI / 2;
      grp.add(bandB);

      const halo = new THREE.Mesh(orbHaloGeo, haloMat);
      grp.add(halo);

      this.root.add(grp);
      this.cipherOrbs.push({
        group: grp,
        coreMat,
        bandMat,
        haloMat,
        phaseOffset: i / CIPHER_ORB_COUNT
      });
    }

    // ----------------------------------------------------------------------
    // 5. SECONDARY NON-HUMAN ACTORS:
    //    (a) 3 Autonomous Faceted Amethyst-Gold Noise-Scrubber Micro-Satellites
    //    (b) Autonomous Ciphertext Transport Shuttle with Magnetic Containment Cradle
    // ----------------------------------------------------------------------
    const podChassisGeo = new THREE.OctahedronGeometry(0.18, 0);
    const podCollarGeo = new THREE.TorusGeometry(0.225, 0.022, 8, 22);
    const podWingGeo = new THREE.BoxGeometry(0.24, 0.022, 0.14);
    const podNoseGeo = new THREE.ConeGeometry(0.078, 0.15, 6);
    const podHexGeo = new THREE.TorusGeometry(0.32, 0.016, 8, 6);
    const podOuterGeo = new THREE.TorusGeometry(0.41, 0.011, 6, 24);

    const podConfigs = [
      { radius: 3.36, yCenter: 0.82, tiltX: 0.28, phaseOffset: 0.08, dir: 1 },
      { radius: 3.48, yCenter: 0.14, tiltX: -0.32, phaseOffset: 0.42, dir: -1 },
      { radius: 3.24, yCenter: -0.46, tiltX: 0.18, phaseOffset: 0.74, dir: 1 }
    ];

    for (let i = 0; i < SCRUBBER_POD_COUNT; i++) {
      const cfg = podConfigs[i];
      const grp = new THREE.Group();

      const chassisMat = new THREE.MeshStandardMaterial({
        color: 0x3b1f5e,
        emissive: new THREE.Color(0x581c87),
        emissiveIntensity: 0.45,
        metalness: 0.78,
        roughness: 0.24
      });
      const opticMat = new THREE.MeshStandardMaterial({
        color: 0x67e8f9,
        emissive: new THREE.Color(0x22d3ee),
        emissiveIntensity: 1.5,
        metalness: 0.3,
        roughness: 0.15
      });
      const containmentMat = new THREE.MeshBasicMaterial({
        color: 0xc084fc,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });

      const chassis = new THREE.Mesh(podChassisGeo, chassisMat);
      chassis.scale.set(0.96, 0.78, 1.38);
      chassis.castShadow = true;
      chassis.userData.pickId = "scrubber-satellite";
      grp.add(chassis);
      this.pickTargets.push(chassis);

      const collar = new THREE.Mesh(podCollarGeo, mats.goldMat);
      collar.rotation.x = Math.PI / 2;
      grp.add(collar);

      for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(podWingGeo, mats.copperMat);
        wing.position.set(side * 0.23, 0, -0.02);
        wing.rotation.z = side * 0.18;
        wing.rotation.y = -side * 0.22;
        grp.add(wing);
      }

      const nose = new THREE.Mesh(podNoseGeo, opticMat);
      nose.rotation.x = Math.PI / 2;
      nose.position.z = 0.24;
      grp.add(nose);

      const containmentHex = new THREE.Mesh(podHexGeo, containmentMat);
      containmentHex.renderOrder = 4;
      grp.add(containmentHex);

      const containmentOuter = new THREE.Mesh(podOuterGeo, containmentMat);
      containmentOuter.rotation.x = Math.PI / 2;
      containmentOuter.renderOrder = 4;
      grp.add(containmentOuter);

      this.root.add(grp);
      this.scrubberPods.push({
        group: grp,
        chassisMat,
        opticMat,
        containmentHex,
        containmentOuter,
        containmentMat,
        orbitRadius: cfg.radius,
        orbitYCenter: cfg.yCenter,
        tiltX: cfg.tiltX,
        phaseOffset: cfg.phaseOffset,
        directionSign: cfg.dir
      });
    }

    // Autonomous Ciphertext Transport Shuttle
    this.shuttle = this.buildCiphertextShuttle(mats);

    // ----------------------------------------------------------------------
    // 6. Golden Homomorphic Arithmetic Rings + 5 Rising Amber->Emerald Noise Rings
    //    + Vertical Cyan Homomorphic Bootstrapping Laser Sweep
    // ----------------------------------------------------------------------
    this.fusionGroup.position.set(0, 0.28, 0);
    this.fusionRingMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: new THREE.Color(0xfbbf24),
      emissiveIntensity: 0.65,
      metalness: 0.86,
      roughness: 0.22,
      transparent: true,
      opacity: 0.85
    });
    this.fusionRingA = new THREE.Mesh(new THREE.TorusGeometry(1.76, 0.036, 10, 48), this.fusionRingMat);
    this.fusionRingA.rotation.set(Math.PI / 2 + 0.42, 0, 0.24);
    this.fusionGroup.add(this.fusionRingA);

    this.fusionRingB = new THREE.Mesh(new THREE.TorusGeometry(1.88, 0.03, 10, 48), this.fusionRingMat);
    this.fusionRingB.rotation.set(Math.PI / 2 - 0.44, 0, -0.26);
    this.fusionGroup.add(this.fusionRingB);
    this.root.add(this.fusionGroup);

    const noiseRingGeo = new THREE.TorusGeometry(1.48, 0.028, 10, 44);
    for (let i = 0; i < NOISE_RING_COUNT; i++) {
      const normHeight = 0.14 + (i / (NOISE_RING_COUNT - 1)) * 0.72;
      const mat = new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: new THREE.Color(0x10b981),
        emissiveIntensity: 0.75,
        metalness: 0.55,
        roughness: 0.25,
        transparent: true,
        opacity: 0.88
      });
      const ring = new THREE.Mesh(noiseRingGeo, mat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = TOWER_BASE_Y + normHeight * TOWER_HEIGHT;
      this.root.add(ring);
      this.noiseRings.push({ mesh: ring, mat, normHeight });
    }

    this.scrubWaveGroup.position.set(0, TOWER_BASE_Y + TOWER_HEIGHT * 0.5, 0);
    this.scrubRingMat = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: new THREE.Color(0x22d3ee),
      emissiveIntensity: 1.85,
      roughness: 0.15,
      transparent: true,
      opacity: 0.0
    });
    const scrubRing = new THREE.Mesh(new THREE.TorusGeometry(1.66, 0.052, 12, 52), this.scrubRingMat);
    scrubRing.rotation.x = Math.PI / 2;
    this.scrubWaveGroup.add(scrubRing);

    this.scrubCurtainMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const scrubCurtain = new THREE.Mesh(
      new THREE.CylinderGeometry(1.64, 1.64, 0.86, 40, 1, true),
      this.scrubCurtainMat
    );
    scrubCurtain.renderOrder = 6;
    this.scrubWaveGroup.add(scrubCurtain);

    this.scrubBeamMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const bladeGeo = new THREE.CylinderGeometry(0.022, 0.022, TOWER_HEIGHT * 0.94, 8);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const blade = new THREE.Mesh(bladeGeo, this.scrubBeamMat);
      blade.position.set(Math.cos(a) * 1.62, TOWER_BASE_Y + TOWER_HEIGHT * 0.5, Math.sin(a) * 1.62);
      blade.renderOrder = 6;
      this.root.add(blade);
    }
    this.root.add(this.scrubWaveGroup);

    // ----------------------------------------------------------------------
    // 7. Zero-Plaintext Exposure Crown (Emerald Privacy Seal above Reactor)
    // ----------------------------------------------------------------------
    this.crownSealGroup.position.set(0, TOWER_BASE_Y + TOWER_HEIGHT + 0.8, 0);
    this.crownHaloMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: new THREE.Color(0x10b981),
      emissiveIntensity: 1.0,
      metalness: 0.45,
      roughness: 0.2,
      transparent: true,
      opacity: 0.72
    });
    this.crownGemMat = new THREE.MeshStandardMaterial({
      color: 0x6ee7b7,
      emissive: new THREE.Color(0x10b981),
      emissiveIntensity: 1.3,
      metalness: 0.35,
      roughness: 0.18,
      transparent: true,
      opacity: 0.82
    });
    this.crownPulseMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.25,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    const hexHalo = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.038, 10, 6), this.crownHaloMat);
    hexHalo.rotation.x = Math.PI / 2;
    this.crownSealGroup.add(hexHalo);

    const outerHalo = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.022, 8, 36), this.crownPulseMat);
    outerHalo.rotation.x = Math.PI / 2;
    this.crownSealGroup.add(outerHalo);

    const lockArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.032, 10, 24, Math.PI),
      this.crownHaloMat
    );
    lockArc.position.y = 0.08;
    this.crownSealInner.add(lockArc);

    const shieldGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), this.crownGemMat);
    shieldGem.scale.set(1.0, 1.28, 0.55);
    shieldGem.position.y = -0.02;
    this.crownSealInner.add(shieldGem);

    this.crownSealGroup.add(this.crownSealInner);
    this.root.add(this.crownSealGroup);
  }

  private buildDeckPlatform(
    center: THREE.Vector3,
    radius: number,
    rotY: number,
    bridgeStart: THREE.Vector3,
    bridgeEnd: THREE.Vector3,
    mats: SharedMaterials
  ): void {
    const platformGroup = new THREE.Group();
    platformGroup.position.copy(center);
    platformGroup.rotation.y = rotY;

    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius + 0.14, PLATFORM_HEIGHT, 8),
      mats.obsidianMat
    );
    plinth.position.y = PLATFORM_HEIGHT * 0.5;
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    platformGroup.add(plinth);

    const trimRing = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.036, 10, 32),
      mats.copperMat
    );
    trimRing.rotation.x = Math.PI / 2;
    trimRing.position.y = PLATFORM_HEIGHT - 0.02;
    platformGroup.add(trimRing);

    const ledPerimeter = new THREE.Mesh(
      new THREE.TorusGeometry(radius + 0.09, 0.02, 8, 32),
      this.consoleAccentMat
    );
    ledPerimeter.rotation.x = Math.PI / 2;
    ledPerimeter.position.y = 0.04;
    platformGroup.add(ledPerimeter);

    this.root.add(platformGroup);

    const bridgeLen = bridgeStart.distanceTo(bridgeEnd);
    const bridgeMid = bridgeStart.clone().add(bridgeEnd).multiplyScalar(0.5);
    const deckBridge = new THREE.Mesh(new THREE.BoxGeometry(bridgeLen, 0.11, 0.44), mats.obsidianMat);
    deckBridge.position.copy(bridgeMid);
    deckBridge.rotation.y = -Math.atan2(bridgeEnd.z - bridgeStart.z, bridgeEnd.x - bridgeStart.x);
    deckBridge.receiveShadow = true;
    this.root.add(deckBridge);

    const bridgeStrip = new THREE.Mesh(
      new THREE.BoxGeometry(bridgeLen * 0.92, 0.024, 0.09),
      this.consoleAccentMat
    );
    bridgeStrip.position.set(bridgeMid.x, DECK_SURFACE_Y + 0.12, bridgeMid.z);
    bridgeStrip.rotation.y = deckBridge.rotation.y;
    this.root.add(bridgeStrip);
  }

  private buildCryoLaserEmitterArm(
    id: "cryo-laser-alpha" | "cryo-laser-beta",
    basePos: THREE.Vector3,
    initialYaw: number,
    geos: {
      baseLathe: THREE.LatheGeometry;
      statusRing: THREE.TorusGeometry;
      bolt: THREE.CylinderGeometry;
      yokePlate: THREE.CylinderGeometry;
      trunnion: THREE.BoxGeometry;
      coolantTank: THREE.CylinderGeometry;
      coolantCoil: THREE.TorusGeometry;
      boomSpar: THREE.BoxGeometry;
      boomBrace: THREE.BoxGeometry;
      pistonRod: THREE.CylinderGeometry;
      jointDrum: THREE.CylinderGeometry;
      jointCap: THREE.CylinderGeometry;
      forearmChassis: THREE.BoxGeometry;
      barrelHousing: THREE.CylinderGeometry;
      focusBaffle: THREE.TorusGeometry;
      opticCoreRod: THREE.CylinderGeometry;
      muzzleCollar: THREE.CylinderGeometry;
      muzzleLens: THREE.SphereGeometry;
      rangeFin: THREE.BoxGeometry;
      beamCore: THREE.CylinderGeometry;
      beamSheath: THREE.CylinderGeometry;
      impactRing: THREE.TorusGeometry;
      impactCore: THREE.SphereGeometry;
    },
    mats: SharedMaterials
  ): CryoLaserArmRig {
    const armRoot = new THREE.Group();
    armRoot.position.copy(basePos);

    const statusRingMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: new THREE.Color(0x06b6d4),
      emissiveIntensity: 1.15,
      metalness: 0.4,
      roughness: 0.22
    });
    const cryoCoilMat = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: new THREE.Color(0x22d3ee),
      emissiveIntensity: 1.25,
      metalness: 0.35,
      roughness: 0.2
    });
    const opticCoreMat = new THREE.MeshStandardMaterial({
      color: 0x6ee7b7,
      emissive: new THREE.Color(0x22d3ee),
      emissiveIntensity: 1.65,
      metalness: 0.25,
      roughness: 0.12
    });

    // 1. Heavy Machined Obsidian-Copper Pedestal Base (planted at y = 0)
    const baseMesh = new THREE.Mesh(geos.baseLathe, mats.obsidianMat);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    baseMesh.userData.pickId = id;
    armRoot.add(baseMesh);
    this.pickTargets.push(baseMesh);

    const statusRing = new THREE.Mesh(geos.statusRing, statusRingMat);
    statusRing.rotation.x = Math.PI / 2;
    statusRing.position.y = 0.17;
    armRoot.add(statusRing);

    const baseCollar = new THREE.Mesh(geos.statusRing, mats.copperMat);
    baseCollar.rotation.x = Math.PI / 2;
    baseCollar.scale.set(0.84, 0.84, 1.15);
    baseCollar.position.y = 0.37;
    armRoot.add(baseCollar);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bolt = new THREE.Mesh(geos.bolt, mats.goldMat);
      bolt.position.set(Math.cos(a) * 0.41, 0.12, Math.sin(a) * 0.41);
      armRoot.add(bolt);
    }

    // 2. Azimuth Turret Yoke (rotates around Y so local +Z aims toward tracked ciphertext!)
    const yawGroup = new THREE.Group();
    yawGroup.position.set(0, 0.40, 0);
    yawGroup.rotation.y = initialYaw;
    armRoot.add(yawGroup);

    const yokePlate = new THREE.Mesh(geos.yokePlate, mats.copperMat);
    yokePlate.position.y = 0.05;
    yokePlate.castShadow = true;
    yawGroup.add(yokePlate);

    for (const side of [-1, 1]) {
      const trunnion = new THREE.Mesh(geos.trunnion, mats.obsidianMat);
      trunnion.position.set(side * 0.22, 0.28, 0.0);
      trunnion.castShadow = true;
      trunnion.userData.pickId = id;
      yawGroup.add(trunnion);
      this.pickTargets.push(trunnion);
    }

    // Rear Cryogenic Liquid-Helium Counterweight Canister & Cooling Coils
    const coolantTank = new THREE.Mesh(geos.coolantTank, mats.titaniumMat);
    coolantTank.position.set(0, 0.28, -0.30);
    coolantTank.rotation.x = 0.24;
    coolantTank.castShadow = true;
    yawGroup.add(coolantTank);

    for (const cy of [0.16, 0.28, 0.40]) {
      const coil = new THREE.Mesh(geos.coolantCoil, cryoCoilMat);
      coil.position.set(0, cy, -0.30 + (cy - 0.28) * 0.24);
      coil.rotation.x = Math.PI / 2 + 0.24;
      yawGroup.add(coil);
    }

    // 3. Lower Articulated Twin-Truss Cryo Boom (Shoulder Pitch Pivot)
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(0, 0.44, 0);
    shoulderPivot.rotation.x = -0.26;
    yawGroup.add(shoulderPivot);

    const shoulderDrum = new THREE.Mesh(geos.jointDrum, mats.copperMat);
    shoulderDrum.rotation.z = Math.PI / 2;
    shoulderPivot.add(shoulderDrum);

    const shoulderCap = new THREE.Mesh(geos.jointCap, mats.goldMat);
    shoulderCap.rotation.z = Math.PI / 2;
    shoulderPivot.add(shoulderCap);

    for (const side of [-1, 1]) {
      const spar = new THREE.Mesh(geos.boomSpar, mats.obsidianMat);
      spar.position.set(side * 0.145, 0.46, 0);
      spar.castShadow = true;
      spar.userData.pickId = id;
      shoulderPivot.add(spar);
      this.pickTargets.push(spar);
    }

    for (const by of [0.28, 0.64]) {
      const brace = new THREE.Mesh(geos.boomBrace, mats.copperMat);
      brace.position.set(0, by, 0);
      shoulderPivot.add(brace);
    }

    // Copper hydraulic actuator piston & glowing cryo conduit spine
    const piston = new THREE.Mesh(geos.pistonRod, mats.goldMat);
    piston.position.set(0, 0.40, 0.12);
    piston.rotation.x = -0.14;
    shoulderPivot.add(piston);

    const cryoLine = new THREE.Mesh(geos.pistonRod, cryoCoilMat);
    cryoLine.scale.set(0.42, 0.96, 0.42);
    cryoLine.position.set(0, 0.45, -0.11);
    shoulderPivot.add(cryoLine);

    // 4. Upper Articulated Forearm & Precision Multi-Stage Cryo-Laser Optical Cannon
    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, 0.92, 0);
    elbowPivot.rotation.x = 0.56;
    shoulderPivot.add(elbowPivot);

    const elbowDrum = new THREE.Mesh(geos.jointDrum, mats.copperMat);
    elbowDrum.rotation.z = Math.PI / 2;
    elbowPivot.add(elbowDrum);

    const elbowCap = new THREE.Mesh(geos.jointCap, mats.goldMat);
    elbowCap.rotation.z = Math.PI / 2;
    elbowPivot.add(elbowCap);

    const forearm = new THREE.Mesh(geos.forearmChassis, mats.obsidianMat);
    forearm.position.set(0, 0.26, 0.08);
    forearm.rotation.x = 0.24;
    forearm.castShadow = true;
    forearm.userData.pickId = id;
    elbowPivot.add(forearm);
    this.pickTargets.push(forearm);

    // Emitter Head Pivot (fine-aims optical collimator cannon straight at tracked ciphertext!)
    const emitterHeadPivot = new THREE.Group();
    emitterHeadPivot.position.set(0, 0.52, 0.18);
    elbowPivot.add(emitterHeadPivot);

    const headGimbal = new THREE.Mesh(geos.jointDrum, mats.titaniumMat);
    headGimbal.scale.set(0.82, 0.72, 0.82);
    headGimbal.rotation.z = Math.PI / 2;
    emitterHeadPivot.add(headGimbal);

    const barrelHousing = new THREE.Mesh(geos.barrelHousing, mats.obsidianMat);
    barrelHousing.rotation.x = Math.PI / 2;
    barrelHousing.position.set(0, 0, 0.26);
    barrelHousing.castShadow = true;
    barrelHousing.userData.pickId = id;
    emitterHeadPivot.add(barrelHousing);
    this.pickTargets.push(barrelHousing);

    const opticRod = new THREE.Mesh(geos.opticCoreRod, opticCoreMat);
    opticRod.rotation.x = Math.PI / 2;
    opticRod.position.set(0, 0, 0.28);
    emitterHeadPivot.add(opticRod);

    // 3 Stacked Burnished Copper-Gold Collimating Baffle Rings along the laser barrel
    for (const bz of [0.12, 0.34, 0.54]) {
      const baffle = new THREE.Mesh(geos.focusBaffle, bz === 0.34 ? mats.goldMat : mats.copperMat);
      baffle.position.set(0, 0, bz);
      emitterHeadPivot.add(baffle);
    }

    // Flared Copper-Gold Aperture Muzzle & Glowing Precision Emitter Lens
    const muzzleCollar = new THREE.Mesh(geos.muzzleCollar, mats.goldMat);
    muzzleCollar.rotation.x = Math.PI / 2;
    muzzleCollar.position.set(0, 0, 0.66);
    emitterHeadPivot.add(muzzleCollar);

    const muzzleLens = new THREE.Mesh(geos.muzzleLens, opticCoreMat);
    muzzleLens.position.set(0, 0, 0.72);
    emitterHeadPivot.add(muzzleLens);

    for (const side of [-1, 1]) {
      const fin = new THREE.Mesh(geos.rangeFin, mats.copperMat);
      fin.position.set(side * 0.145, 0, 0.54);
      emitterHeadPivot.add(fin);
    }

    const muzzleTip = new THREE.Object3D();
    muzzleTip.position.set(0, 0, 0.76);
    emitterHeadPivot.add(muzzleTip);

    this.root.add(armRoot);

    // 5. Dynamic World-Space Cryo-Laser Beam + Target Impact Flare (zero per-frame allocs!)
    const beamGroup = new THREE.Group();
    const beamCoreMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const beamSheathMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    const beamCoreMesh = new THREE.Mesh(geos.beamCore, beamCoreMat);
    beamCoreMesh.renderOrder = 6;
    beamGroup.add(beamCoreMesh);

    const beamSheathMesh = new THREE.Mesh(geos.beamSheath, beamSheathMat);
    beamSheathMesh.renderOrder = 6;
    beamGroup.add(beamSheathMesh);
    this.root.add(beamGroup);

    const impactGroup = new THREE.Group();
    const impactRingMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const impactCoreMat = new THREE.MeshBasicMaterial({
      color: 0xa7f3d0,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const impactRing = new THREE.Mesh(geos.impactRing, impactRingMat);
    impactRing.renderOrder = 6;
    impactGroup.add(impactRing);
    const impactCore = new THREE.Mesh(geos.impactCore, impactCoreMat);
    impactCore.renderOrder = 6;
    impactGroup.add(impactCore);
    this.root.add(impactGroup);

    return {
      id,
      root: armRoot,
      yawGroup,
      shoulderPivot,
      elbowPivot,
      emitterHeadPivot,
      muzzleTip,
      statusRingMat,
      cryoCoilMat,
      opticCoreMat,
      beamGroup,
      beamCoreMat,
      beamSheathMat,
      impactGroup,
      impactRingMat,
      impactCoreMat,
      smoothYaw: initialYaw,
      smoothShoulderX: -0.26,
      smoothElbowX: 0.56,
      smoothHeadX: -0.3
    };
  }

  private buildCiphertextShuttle(mats: SharedMaterials): CiphertextShuttleRig {
    const group = new THREE.Group();

    const hull = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), mats.obsidianMat);
    hull.scale.set(0.92, 0.56, 1.62);
    hull.castShadow = true;
    hull.userData.pickId = "ciphertext-shuttle";
    group.add(hull);
    this.pickTargets.push(hull);

    const dorsalSpine = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, 0.54), mats.copperMat);
    dorsalSpine.position.set(0, 0.11, -0.02);
    group.add(dorsalSpine);

    // Swept copper-gold stabilizer wings
    const wingGeo = new THREE.BoxGeometry(0.30, 0.028, 0.22);
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(wingGeo, mats.goldMat);
      wing.position.set(side * 0.24, -0.01, -0.08);
      wing.rotation.z = side * 0.16;
      wing.rotation.y = -side * 0.34;
      group.add(wing);
    }

    // Twin forward magnetic containment cradle prongs
    const prongGeo = new THREE.BoxGeometry(0.042, 0.048, 0.32);
    for (const side of [-1, 1]) {
      const prong = new THREE.Mesh(prongGeo, mats.copperMat);
      prong.position.set(side * 0.145, 0, 0.34);
      prong.rotation.y = -side * 0.14;
      group.add(prong);
    }

    // Carried Sealed Ciphertext Payload & Dual Protective Containment Rings
    const payloadGroup = new THREE.Group();
    payloadGroup.position.set(0, 0, 0.44);

    const payloadCoreMat = new THREE.MeshStandardMaterial({
      color: 0x9333ea,
      emissive: new THREE.Color(0xc084fc),
      emissiveIntensity: 1.35,
      metalness: 0.45,
      roughness: 0.18
    });
    const payloadCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 1), payloadCoreMat);
    payloadCore.userData.pickId = "ciphertext-shuttle";
    payloadGroup.add(payloadCore);
    this.pickTargets.push(payloadCore);

    const containmentMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const containmentRingA = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.016, 8, 24), containmentMat);
    containmentRingA.renderOrder = 5;
    payloadGroup.add(containmentRingA);

    const containmentRingB = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.012, 6, 6), containmentMat);
    containmentRingB.rotation.x = Math.PI / 2;
    containmentRingB.renderOrder = 5;
    payloadGroup.add(containmentRingB);

    group.add(payloadGroup);

    // Aft Twin Copper Thruster Nozzles & Glowing Ion Vernier Cones
    const thrusterMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const nozzleGeo = new THREE.CylinderGeometry(0.044, 0.058, 0.10, 10);
    const flameGeo = new THREE.ConeGeometry(0.046, 0.24, 8);

    const makeThruster = (xOff: number): THREE.Mesh => {
      const nozzle = new THREE.Mesh(nozzleGeo, mats.titaniumMat);
      nozzle.rotation.x = Math.PI / 2;
      nozzle.position.set(xOff, 0, -0.37);
      group.add(nozzle);

      const flame = new THREE.Mesh(flameGeo, thrusterMat);
      flame.rotation.x = -Math.PI / 2;
      flame.position.set(xOff, 0, -0.52);
      flame.renderOrder = 5;
      group.add(flame);
      return flame;
    };

    const thrusterLeft = makeThruster(-0.10);
    const thrusterRight = makeThruster(0.10);

    this.root.add(group);
    return {
      group,
      payloadGroup,
      payloadCoreMat,
      containmentRingA,
      containmentRingB,
      containmentMat,
      thrusterMat,
      thrusterLeft,
      thrusterRight
    };
  }

  public update(
    dt: number,
    elapsedSec: number,
    sample: FheChoreographySample,
    reactorNoiseRatio: number
  ): void {
    const safeDt = Math.min(0.05, Math.max(0, dt));
    const damp = (cur: number, tgt: number, spd: number) =>
      safeDt > 0 ? dampValue(cur, tgt, spd, safeDt) : tgt;

    this.smoothFusion = damp(this.smoothFusion, sample.fusionRingIntensity, 5.5);
    this.smoothNoise = damp(this.smoothNoise, sample.noiseRingLevel, 5.0);
    this.smoothScrub = damp(this.smoothScrub, sample.scrubLaserIntensity, 6.5);
    this.smoothCrown = damp(this.smoothCrown, sample.zeroExposureCrownIntensity, 5.2);
    this.smoothLaserPower = damp(this.smoothLaserPower, sample.laserBeamIntensity, 6.0);
    this.scrubberAngleAccum += (safeDt > 0 ? safeDt : 0.016) * sample.scrubberOrbitSpeed;

    // ----------------------------------------------------------------------
    // 1. Console Accent, Bootstrap Crystal Switch & 8 Live 3D Noise-Budget Bars
    // ----------------------------------------------------------------------
    this.tmpColorA.set(sample.consoleGlowHex);
    this.consoleAccentMat.color.copy(this.tmpColorA);
    this.consoleAccentMat.emissive.copy(this.tmpColorA);
    this.consoleAccentMat.emissiveIntensity = 0.85 + 0.3 * Math.sin(elapsedSec * 3.2);

    this.emitterRingMat.color.copy(this.tmpColorA);
    this.emitterRingMat.emissive.copy(this.tmpColorA);
    this.emitterRingMat.emissiveIntensity = 0.9 + 0.65 * sample.orbLaunchIntensity;

    const bootPulse = sample.scrubLaserActive ? 2.1 + 0.55 * Math.sin(elapsedSec * 8.5) : 0.78;
    this.bootstrapKeyMat.emissiveIntensity = bootPulse;

    const blendedNoise = Math.min(1, Math.max(0.1, this.smoothNoise * 0.75 + reactorNoiseRatio * 0.25));
    for (let i = 0; i < this.consoleBars.length; i++) {
      const b = this.consoleBars[i];
      const wave = 0.07 * Math.sin(elapsedSec * 3.4 + i * 0.75);
      const frac = Math.min(0.95, Math.max(0.12, blendedNoise * (0.68 + (i / CONSOLE_BAR_COUNT) * 0.52) + wave));
      const h = frac * 0.44;
      b.mesh.scale.y = h;
      b.mesh.position.y = -0.24 + h * 0.5;

      if (sample.scrubLaserActive && i / CONSOLE_BAR_COUNT > sample.scrubLaserYNorm) {
        b.mat.color.copy(this.colorEmeraldBright);
        b.mat.emissive.copy(this.colorEmerald);
      } else if (frac > 0.66) {
        b.mat.color.copy(this.colorAmber);
        b.mat.emissive.copy(this.colorOrange);
      } else if (sample.phaseId === "blind-encrypt") {
        b.mat.color.copy(this.colorVioletEmissive);
        b.mat.emissive.copy(this.colorViolet);
      } else {
        b.mat.color.copy(this.colorEmeraldBright);
        b.mat.emissive.copy(this.colorEmerald);
      }
    }

    const consoleSealScale = 0.45 + 0.65 * this.smoothCrown;
    this.consoleSealGroup.scale.setScalar(consoleSealScale);
    this.consoleSealGroup.rotation.y = elapsedSec * 1.1;
    this.consoleSealGroup.position.y = 2.18 + Math.sin(elapsedSec * 2.2) * 0.05;
    this.consoleSealMat.opacity = 0.22 + 0.76 * this.smoothCrown;
    this.consoleSealMat.emissiveIntensity = 0.55 + 1.15 * this.smoothCrown;

    // ----------------------------------------------------------------------
    // 2. Blind-Compute Conduit Beams & 6 Encrypted Violet-Gold Ciphertext Orbs
    // ----------------------------------------------------------------------
    this.beamMat.color.copy(this.tmpColorA);
    this.beamMat.opacity = 0.14 + 0.36 * sample.orbLaunchIntensity + 0.18 * this.smoothFusion;
    this.returnBeamMat.opacity = 0.08 + 0.44 * sample.orbReturnIntensity;

    const scrubYWorld = TOWER_BASE_Y + 0.2 + sample.scrubLaserYNorm * (TOWER_HEIGHT - 0.4);

    for (let i = 0; i < this.cipherOrbs.length; i++) {
      const orb = this.cipherOrbs[i];
      if (sample.phaseId === "blind-encrypt") {
        const u = (elapsedSec * 0.28 + orb.phaseOffset) % 1.0;
        this.launchCurve.getPointAt(u, this.tmpPos);
        this.tmpPos.y += Math.sin(elapsedSec * 4.0 + i * 1.4) * 0.07;
        orb.group.position.copy(this.tmpPos);
        orb.coreMat.color.copy(this.colorViolet);
        orb.coreMat.emissive.copy(this.colorVioletEmissive);
        orb.bandMat.color.copy(this.colorGold);
        orb.bandMat.emissive.copy(this.colorGoldEmissive);
        orb.haloMat.color.copy(this.colorVioletEmissive);
        orb.group.scale.setScalar(0.95 + 0.18 * Math.sin(u * Math.PI));
      } else if (sample.phaseId === "homomorphic-op") {
        const pairAngle = elapsedSec * (1.25 + (i % 2) * 0.35) + orb.phaseOffset * Math.PI * 2;
        const fusePulse = 1.0 - 0.28 * Math.abs(Math.sin(elapsedSec * 2.4 + i));
        const r = 1.72 * fusePulse;
        const tilt = i % 2 === 0 ? 0.42 : -0.44;
        orb.group.position.set(
          Math.cos(pairAngle) * r,
          0.28 + Math.sin(pairAngle) * r * Math.sin(tilt),
          Math.sin(pairAngle) * r
        );
        orb.coreMat.color.lerpColors(this.colorViolet, this.colorAmber, 0.55);
        orb.coreMat.emissive.copy(this.colorGoldEmissive);
        orb.bandMat.color.copy(this.colorGoldEmissive);
        orb.bandMat.emissive.copy(this.colorOrange);
        orb.haloMat.color.copy(this.colorAmber);
        orb.group.scale.setScalar(1.02 + 0.22 * (1 - fusePulse));
      } else if (sample.phaseId === "bootstrap-scrub") {
        const theta = elapsedSec * 0.9 + orb.phaseOffset * Math.PI * 2;
        const yOrb = TOWER_BASE_Y + 0.65 + ((i + 0.5) / CIPHER_ORB_COUNT) * (TOWER_HEIGHT - 1.2);
        const normY = (yOrb - TOWER_BASE_Y) / TOWER_HEIGHT;
        const scrubbed = normY >= sample.scrubLaserYNorm;
        orb.group.position.set(Math.cos(theta) * 1.64, yOrb, Math.sin(theta) * 1.64);
        orb.coreMat.color.copy(scrubbed ? this.colorEmeraldBright : this.colorAmber);
        orb.coreMat.emissive.copy(scrubbed ? this.colorCyan : this.colorOrange);
        orb.bandMat.color.copy(scrubbed ? this.colorCyan : this.colorGold);
        orb.bandMat.emissive.copy(scrubbed ? this.colorEmeraldBright : this.colorGoldEmissive);
        orb.haloMat.color.copy(scrubbed ? this.colorCyan : this.colorAmber);
        orb.group.scale.setScalar(scrubbed ? 1.06 : 0.94);
      } else {
        const u = (elapsedSec * 0.26 + orb.phaseOffset) % 1.0;
        this.returnCurve.getPointAt(u, this.tmpPos);
        this.tmpPos.y += Math.sin(elapsedSec * 3.4 + i) * 0.06;
        orb.group.position.copy(this.tmpPos);
        orb.coreMat.color.copy(this.colorEmerald);
        orb.coreMat.emissive.copy(this.colorEmeraldBright);
        orb.bandMat.color.copy(this.colorGold);
        orb.bandMat.emissive.copy(this.colorGoldEmissive);
        orb.haloMat.color.copy(this.colorEmeraldBright);
        orb.group.scale.setScalar(1.0);
      }

      orb.group.rotation.y = elapsedSec * 1.6 + i;
      orb.group.rotation.x = elapsedSec * 0.9 + i * 0.7;
    }

    // ----------------------------------------------------------------------
    // 3. Autonomous Ciphertext Transport Shuttle (Escorting Sealed Payloads)
    // ----------------------------------------------------------------------
    if (sample.phaseId === "blind-encrypt") {
      const u = 0.16 + sample.shuttleProgress * 0.54;
      this.launchCurve.getPointAt(u, this.tmpPos);
      this.launchCurve.getPointAt(Math.min(0.98, u + 0.04), this.tmpLook);
      this.tmpPos.y += 0.24 + Math.sin(elapsedSec * 3.0) * 0.05;
      this.tmpLook.y += 0.24;
      this.shuttle.group.position.copy(this.tmpPos);
      this.shuttle.group.lookAt(this.tmpLook);
      this.shuttle.payloadCoreMat.color.copy(this.colorViolet);
      this.shuttle.payloadCoreMat.emissive.copy(this.colorVioletEmissive);
      this.shuttle.containmentMat.color.copy(this.colorGoldEmissive);
      this.shuttle.thrusterMat.color.copy(this.colorVioletEmissive);
    } else if (sample.phaseId === "homomorphic-op") {
      const a = 2.35 + Math.sin(elapsedSec * 0.65) * 0.55;
      const r = 2.48;
      this.tmpPos.set(Math.cos(a) * r, 0.72 + Math.sin(elapsedSec * 2.2) * 0.12, Math.sin(a) * r);
      this.shuttle.group.position.copy(this.tmpPos);
      this.tmpLook.set(0, 0.35, 0);
      this.shuttle.group.lookAt(this.tmpLook);
      this.shuttle.payloadCoreMat.color.copy(this.colorAmber);
      this.shuttle.payloadCoreMat.emissive.copy(this.colorGoldEmissive);
      this.shuttle.containmentMat.color.copy(this.colorAmber);
      this.shuttle.thrusterMat.color.copy(this.colorGoldEmissive);
    } else if (sample.phaseId === "bootstrap-scrub") {
      const hoverY = Math.max(-0.55, Math.min(1.55, scrubYWorld * 0.65 + 0.35));
      this.tmpPos.set(-2.32, hoverY, 1.05 + Math.sin(elapsedSec * 1.8) * 0.18);
      this.shuttle.group.position.copy(this.tmpPos);
      this.tmpLook.set(0, scrubYWorld, 0);
      this.shuttle.group.lookAt(this.tmpLook);
      this.shuttle.payloadCoreMat.color.copy(this.colorEmeraldBright);
      this.shuttle.payloadCoreMat.emissive.copy(this.colorCyan);
      this.shuttle.containmentMat.color.copy(this.colorCyanBright);
      this.shuttle.thrusterMat.color.copy(this.colorCyan);
    } else {
      const u = 0.24 + sample.shuttleProgress * 0.60;
      this.returnCurve.getPointAt(u, this.tmpPos);
      this.returnCurve.getPointAt(Math.min(0.98, u + 0.04), this.tmpLook);
      this.tmpPos.y += 0.22 + Math.sin(elapsedSec * 2.6) * 0.05;
      this.tmpLook.y += 0.22;
      this.shuttle.group.position.copy(this.tmpPos);
      this.shuttle.group.lookAt(this.tmpLook);
      this.shuttle.payloadCoreMat.color.copy(this.colorEmerald);
      this.shuttle.payloadCoreMat.emissive.copy(this.colorEmeraldBright);
      this.shuttle.containmentMat.color.copy(this.colorEmeraldBright);
      this.shuttle.thrusterMat.color.copy(this.colorEmeraldBright);
    }

    const shuttlePulse = 0.92 + 0.18 * sample.containmentRingPulse;
    this.shuttle.payloadGroup.rotation.z = elapsedSec * 1.6;
    this.shuttle.containmentRingA.rotation.x = elapsedSec * 2.4;
    this.shuttle.containmentRingA.rotation.y = elapsedSec * 1.5;
    this.shuttle.containmentRingA.scale.setScalar(shuttlePulse);
    this.shuttle.containmentRingB.rotation.z = -elapsedSec * 2.1;
    this.shuttle.containmentRingB.scale.setScalar(1.0 + 0.22 * Math.sin(elapsedSec * 4.2));
    this.shuttle.containmentMat.opacity = 0.45 + 0.45 * sample.containmentRingPulse;

    const flameScale = 0.78 + 0.38 * Math.abs(Math.sin(elapsedSec * 11.0));
    this.shuttle.thrusterLeft.scale.set(1, flameScale, 1);
    this.shuttle.thrusterRight.scale.set(1, flameScale, 1);

    // ----------------------------------------------------------------------
    // 4. 3 Autonomous Orbiting Noise-Scrubber Micro-Satellites
    // ----------------------------------------------------------------------
    for (let i = 0; i < this.scrubberPods.length; i++) {
      const pod = this.scrubberPods[i];
      const baseAngle = this.scrubberAngleAccum * pod.directionSign + pod.phaseOffset * Math.PI * 2;
      const isBootstrap = sample.phaseId === "bootstrap-scrub";
      const targetR = isBootstrap ? 2.28 : pod.orbitRadius;
      const targetY = isBootstrap
        ? Math.max(-0.95, Math.min(1.85, scrubYWorld + (i - 1) * 0.42))
        : sample.phaseId === "zero-exposure"
          ? 1.15 + Math.sin(baseAngle) * 0.45
          : pod.orbitYCenter + Math.sin(baseAngle) * targetR * Math.sin(pod.tiltX);

      this.tmpPos.set(Math.cos(baseAngle) * targetR, targetY, Math.sin(baseAngle) * targetR);
      pod.group.position.copy(this.tmpPos);

      if (isBootstrap) {
        this.tmpLook.set(0, scrubYWorld, 0);
        pod.group.lookAt(this.tmpLook);
      } else {
        const nextAngle = baseAngle + 0.18 * pod.directionSign;
        this.tmpLook.set(
          Math.cos(nextAngle) * targetR,
          targetY + Math.cos(baseAngle) * 0.18 * pod.directionSign,
          Math.sin(nextAngle) * targetR
        );
        pod.group.lookAt(this.tmpLook);
      }

      const ringPulse = 0.92 + 0.24 * Math.sin(elapsedSec * 4.2 + i * 2.1);
      pod.containmentHex.rotation.z = elapsedSec * (1.8 + i * 0.35);
      pod.containmentHex.scale.setScalar(ringPulse);
      pod.containmentOuter.rotation.z = -elapsedSec * 1.4;
      pod.containmentOuter.scale.setScalar(0.95 + 0.16 * sample.containmentRingPulse);

      if (isBootstrap) {
        pod.opticMat.color.copy(this.colorCyanBright);
        pod.opticMat.emissive.copy(this.colorEmeraldBright);
        pod.containmentMat.color.copy(this.colorCyanBright);
        pod.containmentMat.opacity = 0.85;
      } else if (sample.phaseId === "homomorphic-op") {
        pod.opticMat.color.copy(this.colorGoldEmissive);
        pod.opticMat.emissive.copy(this.colorAmber);
        pod.containmentMat.color.copy(this.colorGoldEmissive);
        pod.containmentMat.opacity = 0.68;
      } else if (sample.phaseId === "zero-exposure") {
        pod.opticMat.color.copy(this.colorEmeraldBright);
        pod.opticMat.emissive.copy(this.colorEmerald);
        pod.containmentMat.color.copy(this.colorEmeraldBright);
        pod.containmentMat.opacity = 0.72;
      } else {
        pod.opticMat.color.copy(this.colorVioletEmissive);
        pod.opticMat.emissive.copy(this.colorViolet);
        pod.containmentMat.color.copy(this.colorVioletEmissive);
        pod.containmentMat.opacity = 0.62;
      }
    }

    // ----------------------------------------------------------------------
    // 5. Twin Articulated Cryo-Laser Bootstrapping Emitter Arms (Multi-Axis Tracking!)
    // ----------------------------------------------------------------------
    this.root.updateMatrixWorld(true);

    for (let aIdx = 0; aIdx < this.cryoLaserArms.length; aIdx++) {
      const arm = this.cryoLaserArms[aIdx];

      // Assign distinct real-time target for Arm Alpha (West) vs Arm Beta (East)
      if (sample.phaseId === "bootstrap-scrub") {
        // Lock onto orbiting ciphertext orbs aligned with sweeping laser height!
        const orbIdx = aIdx === 0 ? 1 : 4;
        this.tmpTargetWorld.copy(this.cipherOrbs[orbIdx].group.position);
        this.tmpTargetWorld.y = this.tmpTargetWorld.y * 0.45 + scrubYWorld * 0.55;
      } else if (sample.phaseId === "blind-encrypt") {
        // Arm Alpha tracks incoming shuttle/ciphertext; Arm Beta tracks outer core orb
        if (aIdx === 0) {
          this.tmpTargetWorld.copy(this.shuttle.group.position);
        } else {
          this.tmpTargetWorld.copy(this.cipherOrbs[3].group.position);
        }
      } else if (sample.phaseId === "homomorphic-op") {
        const orbIdx = aIdx === 0 ? 0 : 3;
        this.tmpTargetWorld.copy(this.cipherOrbs[orbIdx].group.position);
      } else {
        // "zero-exposure": track returning verified orb (Alpha) & emerald crown (Beta)
        if (aIdx === 0) {
          this.tmpTargetWorld.copy(this.shuttle.group.position);
        } else {
          this.tmpTargetWorld.set(0, TOWER_BASE_Y + TOWER_HEIGHT + 0.78, 0);
        }
      }

      // Compute horizontal azimuth from arm pedestal to target
      this.tmpArmBaseWorld.copy(arm.root.position);
      const dx = this.tmpTargetWorld.x - this.tmpArmBaseWorld.x;
      const dz = this.tmpTargetWorld.z - this.tmpArmBaseWorld.z;
      const targetYaw = Math.atan2(dx, dz);
      const yawDelta = wrapAngleDelta(arm.smoothYaw, targetYaw);
      arm.smoothYaw = safeDt > 0 ? arm.smoothYaw + yawDelta * (1 - Math.exp(-5.8 * safeDt)) : targetYaw;
      arm.yawGroup.rotation.y = arm.smoothYaw;

      // Expressive multi-axis boom articulation per choreography phase
      let tgtShoulderX = -0.24;
      let tgtElbowX = 0.54;
      if (sample.turretMode === "encrypt-dispatch") {
        tgtShoulderX = -0.22 + Math.sin(elapsedSec * 1.4 + aIdx) * 0.05;
        tgtElbowX = 0.50 + Math.cos(elapsedSec * 1.2 + aIdx) * 0.06;
      } else if (sample.turretMode === "track-homomorphic") {
        tgtShoulderX = -0.14 + Math.sin(elapsedSec * 1.9 + aIdx) * 0.07;
        tgtElbowX = 0.44 + Math.sin(elapsedSec * 1.5 + aIdx) * 0.08;
      } else if (sample.turretMode === "laser-bootstrap") {
        // Aggressive forward brace during full-power bootstrapping fire!
        tgtShoulderX = -0.06 + (sample.scrubLaserYNorm - 0.5) * 0.24;
        tgtElbowX = 0.34 - (sample.scrubLaserYNorm - 0.5) * 0.18;
      } else {
        // Serene elevated verification stance
        tgtShoulderX = -0.30 + Math.sin(elapsedSec * 1.0 + aIdx) * 0.04;
        tgtElbowX = 0.58;
      }

      arm.smoothShoulderX = damp(arm.smoothShoulderX, tgtShoulderX, 5.5);
      arm.smoothElbowX = damp(arm.smoothElbowX, tgtElbowX, 5.5);
      arm.shoulderPivot.rotation.x = arm.smoothShoulderX;
      arm.elbowPivot.rotation.x = arm.smoothElbowX;

      // Update world matrices so emitter head aims directly at target orb
      arm.root.updateMatrixWorld(true);
      arm.emitterHeadPivot.getWorldPosition(this.tmpHeadWorld);
      const horizD = Math.max(
        0.1,
        Math.hypot(this.tmpTargetWorld.x - this.tmpHeadWorld.x, this.tmpTargetWorld.z - this.tmpHeadWorld.z)
      );
      const vertD = this.tmpTargetWorld.y - this.tmpHeadWorld.y;
      const desiredWorldPitch = -Math.atan2(vertD, horizD);
      const localHeadPitch = desiredWorldPitch - arm.smoothShoulderX - arm.smoothElbowX;
      arm.smoothHeadX = damp(arm.smoothHeadX, localHeadPitch, 9.0);
      arm.emitterHeadPivot.rotation.x = arm.smoothHeadX;

      // Refresh muzzle tip world transform & align laser beam from muzzle straight to target
      arm.root.updateMatrixWorld(true);
      arm.muzzleTip.getWorldPosition(this.tmpMuzzleWorld);
      const beamDist = Math.max(0.25, this.tmpMuzzleWorld.distanceTo(this.tmpTargetWorld));

      arm.beamGroup.position.copy(this.tmpMuzzleWorld);
      arm.beamGroup.lookAt(this.tmpTargetWorld);

      const isFiringBootstrap = sample.scrubLaserActive;
      const beamWidth = isFiringBootstrap
        ? 1.45 + 0.25 * Math.sin(elapsedSec * 14.0 + aIdx * 1.7)
        : 0.62 + 0.12 * Math.sin(elapsedSec * 5.0 + aIdx);
      arm.beamGroup.scale.set(beamWidth, beamWidth, beamDist);

      if (isFiringBootstrap) {
        this.tmpBeamColor.copy(this.colorCyanBright);
        arm.beamCoreMat.color.copy(this.colorCyanBright);
        arm.beamSheathMat.color.copy(this.colorEmeraldBright);
        arm.beamCoreMat.opacity = 0.92;
        arm.beamSheathMat.opacity = 0.48;
        arm.statusRingMat.color.copy(this.colorCyanBright);
        arm.statusRingMat.emissive.copy(this.colorCyan);
        arm.statusRingMat.emissiveIntensity = 1.9;
        arm.cryoCoilMat.color.copy(this.colorEmeraldBright);
        arm.cryoCoilMat.emissive.copy(this.colorCyan);
        arm.cryoCoilMat.emissiveIntensity = 1.85;
        arm.opticCoreMat.color.copy(this.colorCyanBright);
        arm.opticCoreMat.emissive.copy(this.colorEmeraldBright);
        arm.opticCoreMat.emissiveIntensity = 2.4;
      } else if (sample.phaseId === "homomorphic-op") {
        this.tmpBeamColor.copy(this.colorGoldEmissive);
        arm.beamCoreMat.color.copy(this.colorGoldEmissive);
        arm.beamSheathMat.color.copy(this.colorAmber);
        arm.beamCoreMat.opacity = 0.44 * this.smoothLaserPower + 0.16;
        arm.beamSheathMat.opacity = 0.22 * this.smoothLaserPower;
        arm.statusRingMat.color.copy(this.colorGoldEmissive);
        arm.statusRingMat.emissive.copy(this.colorAmber);
        arm.statusRingMat.emissiveIntensity = 1.25;
        arm.cryoCoilMat.color.copy(this.colorCyan);
        arm.cryoCoilMat.emissive.copy(this.colorCyan);
        arm.cryoCoilMat.emissiveIntensity = 1.1;
        arm.opticCoreMat.color.copy(this.colorGoldEmissive);
        arm.opticCoreMat.emissive.copy(this.colorAmber);
        arm.opticCoreMat.emissiveIntensity = 1.5;
      } else if (sample.phaseId === "zero-exposure") {
        this.tmpBeamColor.copy(this.colorEmeraldBright);
        arm.beamCoreMat.color.copy(this.colorEmeraldBright);
        arm.beamSheathMat.color.copy(this.colorEmerald);
        arm.beamCoreMat.opacity = 0.36;
        arm.beamSheathMat.opacity = 0.18;
        arm.statusRingMat.color.copy(this.colorEmeraldBright);
        arm.statusRingMat.emissive.copy(this.colorEmerald);
        arm.statusRingMat.emissiveIntensity = 1.35;
        arm.cryoCoilMat.color.copy(this.colorEmeraldBright);
        arm.cryoCoilMat.emissive.copy(this.colorEmerald);
        arm.cryoCoilMat.emissiveIntensity = 1.2;
        arm.opticCoreMat.color.copy(this.colorEmeraldBright);
        arm.opticCoreMat.emissive.copy(this.colorEmerald);
        arm.opticCoreMat.emissiveIntensity = 1.55;
      } else {
        // "blind-encrypt": crisp amethyst-cyan optical calibration tracking beam
        this.tmpBeamColor.copy(this.colorVioletEmissive);
        arm.beamCoreMat.color.copy(this.colorCyanBright);
        arm.beamSheathMat.color.copy(this.colorVioletEmissive);
        arm.beamCoreMat.opacity = 0.42;
        arm.beamSheathMat.opacity = 0.22;
        arm.statusRingMat.color.copy(this.colorVioletEmissive);
        arm.statusRingMat.emissive.copy(this.colorViolet);
        arm.statusRingMat.emissiveIntensity = 1.25;
        arm.cryoCoilMat.color.copy(this.colorCyanBright);
        arm.cryoCoilMat.emissive.copy(this.colorCyan);
        arm.cryoCoilMat.emissiveIntensity = 1.25;
        arm.opticCoreMat.color.copy(this.colorCyanBright);
        arm.opticCoreMat.emissive.copy(this.colorVioletEmissive);
        arm.opticCoreMat.emissiveIntensity = 1.6;
      }

      // Position impact reticle halo right on the tracked ciphertext orb!
      arm.impactGroup.position.copy(this.tmpTargetWorld);
      arm.impactGroup.lookAt(this.tmpMuzzleWorld);
      arm.impactGroup.rotation.z = elapsedSec * (isFiringBootstrap ? 4.2 : 1.6);
      const impactScale = isFiringBootstrap
        ? 1.15 + 0.35 * Math.sin(elapsedSec * 10.0 + aIdx)
        : 0.65 + 0.15 * Math.sin(elapsedSec * 4.5 + aIdx);
      arm.impactGroup.scale.setScalar(impactScale);
      arm.impactRingMat.color.copy(this.tmpBeamColor);
      arm.impactCoreMat.color.copy(arm.beamCoreMat.color);
      arm.impactRingMat.opacity = isFiringBootstrap ? 0.85 : 0.36;
      arm.impactCoreMat.opacity = isFiringBootstrap ? 0.92 : 0.32;
    }

    // ----------------------------------------------------------------------
    // 6. Golden Homomorphic Arithmetic Fusion Rings
    // ----------------------------------------------------------------------
    this.fusionRingA.rotation.z = elapsedSec * (0.45 + 1.15 * this.smoothFusion);
    this.fusionRingB.rotation.z = -elapsedSec * (0.38 + 1.05 * this.smoothFusion);
    this.fusionRingMat.emissiveIntensity = 0.28 + 1.35 * this.smoothFusion;
    this.fusionRingMat.opacity = 0.3 + 0.65 * this.smoothFusion;
    const fScale = 0.96 + 0.08 * this.smoothFusion;
    this.fusionGroup.scale.setScalar(fScale);

    // ----------------------------------------------------------------------
    // 7. 5 Concentric Noise-Level Rings & Vertical Cyan Bootstrapping Laser Sweep
    // ----------------------------------------------------------------------
    this.scrubWaveGroup.position.y = scrubYWorld;
    this.scrubWaveGroup.rotation.y = elapsedSec * 1.8;
    this.scrubRingMat.opacity = Math.min(1, this.smoothScrub * 0.98);
    this.scrubRingMat.emissiveIntensity = 1.45 + 1.65 * this.smoothScrub;
    this.scrubCurtainMat.opacity = this.smoothScrub * 0.44;
    this.scrubBeamMat.opacity = this.smoothScrub * 0.52;

    for (let i = 0; i < this.noiseRings.length; i++) {
      const nr = this.noiseRings[i];
      const ringThreshold = nr.normHeight;
      if (sample.scrubLaserActive) {
        const isScrubbedClean = ringThreshold >= sample.scrubLaserYNorm;
        const distToLaser = Math.abs(ringThreshold - sample.scrubLaserYNorm);
        if (distToLaser < 0.14) {
          nr.mat.color.copy(this.colorCyan);
          nr.mat.emissive.copy(this.colorCyan);
          nr.mat.emissiveIntensity = 1.95;
          nr.mesh.scale.setScalar(1.07);
        } else if (isScrubbedClean) {
          nr.mat.color.copy(this.colorEmeraldBright);
          nr.mat.emissive.copy(this.colorEmerald);
          nr.mat.emissiveIntensity = 1.15;
          nr.mesh.scale.setScalar(1.02);
        } else {
          nr.mat.color.copy(this.colorAmber);
          nr.mat.emissive.copy(this.colorOrange);
          nr.mat.emissiveIntensity = 1.25;
          nr.mesh.scale.setScalar(1.03);
        }
      } else if (sample.phaseId === "homomorphic-op") {
        const active = ringThreshold <= this.smoothNoise + 0.12;
        nr.mat.color.copy(active ? this.colorAmber : this.colorVioletEmissive);
        nr.mat.emissive.copy(active ? this.colorOrange : this.colorViolet);
        nr.mat.emissiveIntensity = active ? 1.35 + 0.25 * Math.sin(elapsedSec * 4 + i) : 0.35;
        nr.mesh.scale.setScalar(active ? 1.04 : 0.98);
      } else if (sample.phaseId === "zero-exposure") {
        nr.mat.color.copy(this.colorEmeraldBright);
        nr.mat.emissive.copy(this.colorEmerald);
        nr.mat.emissiveIntensity = 1.05 + 0.2 * Math.sin(elapsedSec * 2.5 + i);
        nr.mesh.scale.setScalar(1.01);
      } else {
        const active = ringThreshold <= this.smoothNoise + 0.2;
        this.tmpColorB.lerpColors(this.colorEmeraldBright, this.colorVioletEmissive, active ? 0.65 : 0.25);
        nr.mat.color.copy(this.tmpColorB);
        nr.mat.emissive.copy(this.tmpColorB);
        nr.mat.emissiveIntensity = active ? 0.95 : 0.38;
        nr.mesh.scale.setScalar(1.0);
      }
    }

    // ----------------------------------------------------------------------
    // 8. Zero-Plaintext Exposure Crown above Reactor
    // ----------------------------------------------------------------------
    const crownScale = 0.62 + 0.48 * this.smoothCrown;
    this.crownSealGroup.scale.setScalar(crownScale);
    this.crownSealGroup.position.y = TOWER_BASE_Y + TOWER_HEIGHT + 0.78 + Math.sin(elapsedSec * 2.0) * 0.05;
    this.crownSealGroup.rotation.y = elapsedSec * 0.45;
    this.crownSealInner.rotation.y = -elapsedSec * 1.15;
    this.crownHaloMat.opacity = 0.28 + 0.72 * this.smoothCrown;
    this.crownHaloMat.emissiveIntensity = 0.45 + 1.45 * this.smoothCrown;
    this.crownGemMat.opacity = 0.32 + 0.68 * this.smoothCrown;
    this.crownGemMat.emissiveIntensity = 0.55 + 1.55 * this.smoothCrown;
    this.crownPulseMat.opacity = 0.1 + 0.36 * this.smoothCrown * (0.7 + 0.3 * Math.sin(elapsedSec * 3.2));
  }
}
