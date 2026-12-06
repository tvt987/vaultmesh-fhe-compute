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

export class LivingFheActorsAssembly {
  public readonly root = new THREE.Group();
  public readonly pickTargets: THREE.Object3D[] = [];

  // Privacy Cryptography Engineer articulated parts
  private readonly engineerGroup = new THREE.Group();
  private readonly torsoGroup = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly leftEyeGroup = new THREE.Group();
  private readonly rightEyeGroup = new THREE.Group();
  private readonly leftBrow: THREE.Mesh;
  private readonly rightBrow: THREE.Mesh;
  private readonly leftShoulder = new THREE.Group();
  private readonly leftElbow = new THREE.Group();
  private readonly rightShoulder = new THREE.Group();
  private readonly rightElbow = new THREE.Group();
  private readonly badgeLedMat: THREE.MeshStandardMaterial;

  // Illuminated Noise-Budget Console parts
  private readonly consoleGroup = new THREE.Group();
  private readonly consoleBars: ConsoleBarRig[] = [];
  private readonly consoleAccentMat: THREE.MeshStandardMaterial;
  private readonly bootstrapKeyMat: THREE.MeshStandardMaterial;
  private readonly emitterRingMat: THREE.MeshStandardMaterial;
  private readonly consoleSealGroup = new THREE.Group();
  private readonly consoleSealMat: THREE.MeshStandardMaterial;

  // Encrypted Ciphertext Orbs & Blind-Compute Beam
  private readonly cipherOrbs: CipherOrbRig[] = [];
  private readonly launchCurve: THREE.CatmullRomCurve3;
  private readonly returnCurve: THREE.CatmullRomCurve3;
  private readonly beamMat: THREE.MeshBasicMaterial;
  private readonly returnBeamMat: THREE.MeshBasicMaterial;

  // Homomorphic Arithmetic Fusion Rings, Noise-Level Rings & Bootstrap Laser Wave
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

  // Smoothed animation state & zero-allocation scratch values
  private smoothFusion = 0.25;
  private smoothNoise = 0.26;
  private smoothScrub = 0.0;
  private smoothCrown = 0.35;
  private smoothHeadYaw = 0.12;
  private smoothHeadPitch = -0.06;
  private smoothRightArmX = -0.72;
  private smoothRightArmZ = 0.54;
  private smoothLeftArmX = -0.22;
  private smoothLeftArmZ = -0.22;

  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpColorA = new THREE.Color();
  private readonly tmpColorB = new THREE.Color();
  private readonly colorEmerald = new THREE.Color("#10b981");
  private readonly colorEmeraldBright = new THREE.Color("#34d399");
  private readonly colorAmber = new THREE.Color("#f59e0b");
  private readonly colorOrange = new THREE.Color("#fb923c");
  private readonly colorViolet = new THREE.Color("#9333ea");
  private readonly colorVioletEmissive = new THREE.Color("#a855f7");
  private readonly colorGold = new THREE.Color("#f59e0b");
  private readonly colorGoldEmissive = new THREE.Color("#fbbf24");
  private readonly colorCyan = new THREE.Color("#22d3ee");

  public constructor(registry: DisposableRegistry) {
    this.root.name = "living-fhe-actors-root";

    // ----------------------------------------------------------------------
    // 1. Grounded Operator Platform & Structural Copper-PCB Bridge to Reactor
    // ----------------------------------------------------------------------
    const obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x1b152a,
      metalness: 0.72,
      roughness: 0.36
    });
    const titaniumMat = new THREE.MeshStandardMaterial({
      color: 0x7a8599,
      metalness: 0.85,
      roughness: 0.28
    });
    const copperMat = new THREE.MeshStandardMaterial({
      color: 0xd98a5f,
      metalness: 0.88,
      roughness: 0.28
    });

    const platformGroup = new THREE.Group();
    platformGroup.position.set(-4.38, DECK_SURFACE_Y, 1.02);
    platformGroup.rotation.y = 0.36;

    const plinthGeo = new THREE.CylinderGeometry(1.56, 1.7, PLATFORM_HEIGHT, 8);
    const plinth = new THREE.Mesh(plinthGeo, obsidianMat);
    plinth.position.y = PLATFORM_HEIGHT * 0.5;
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    platformGroup.add(plinth);

    const trimRing = new THREE.Mesh(new THREE.TorusGeometry(1.56, 0.036, 10, 32), copperMat);
    trimRing.rotation.x = Math.PI / 2;
    trimRing.position.y = PLATFORM_HEIGHT - 0.02;
    platformGroup.add(trimRing);

    this.consoleAccentMat = new THREE.MeshStandardMaterial({
      color: 0xc084fc,
      emissive: new THREE.Color(0xc084fc),
      emissiveIntensity: 0.95,
      metalness: 0.35,
      roughness: 0.25
    });
    const ledPerimeter = new THREE.Mesh(
      new THREE.TorusGeometry(1.65, 0.02, 8, 32),
      this.consoleAccentMat
    );
    ledPerimeter.rotation.x = Math.PI / 2;
    ledPerimeter.position.y = 0.04;
    platformGroup.add(ledPerimeter);

    this.root.add(platformGroup);

    // Structural deck bridge linking Operator Platform directly into central reactor pedestal
    const bridgeStart = new THREE.Vector3(-3.32, DECK_SURFACE_Y + 0.055, 0.72);
    const bridgeEnd = new THREE.Vector3(-1.95, DECK_SURFACE_Y + 0.055, 0.32);
    const bridgeLen = bridgeStart.distanceTo(bridgeEnd);
    const bridgeMid = bridgeStart.clone().add(bridgeEnd).multiplyScalar(0.5);
    const deckBridge = new THREE.Mesh(new THREE.BoxGeometry(bridgeLen, 0.11, 0.48), obsidianMat);
    deckBridge.position.copy(bridgeMid);
    deckBridge.rotation.y = -Math.atan2(bridgeEnd.z - bridgeStart.z, bridgeEnd.x - bridgeStart.x);
    deckBridge.receiveShadow = true;
    this.root.add(deckBridge);

    const bridgeStrip = new THREE.Mesh(
      new THREE.BoxGeometry(bridgeLen * 0.92, 0.024, 0.1),
      this.consoleAccentMat
    );
    bridgeStrip.position.set(bridgeMid.x, DECK_SURFACE_Y + 0.12, bridgeMid.z);
    bridgeStrip.rotation.y = deckBridge.rotation.y;
    this.root.add(bridgeStrip);

    // ----------------------------------------------------------------------
    // 2. Illuminated Ciphertext Noise-Budget Console (100% clear of MULT pod conduit!)
    // ----------------------------------------------------------------------
    this.consoleGroup.position.set(-3.94, PLATFORM_TOP_Y, 0.78);
    this.consoleGroup.rotation.y = 0.36;

    const consoleBase = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.12, 0.68), obsidianMat);
    consoleBase.position.y = 0.06;
    consoleBase.castShadow = true;
    consoleBase.receiveShadow = true;
    this.consoleGroup.add(consoleBase);

    const legGeo = new THREE.BoxGeometry(0.18, 0.92, 0.42);
    for (const lx of [-0.42, 0.42]) {
      const leg = new THREE.Mesh(legGeo, titaniumMat);
      leg.position.set(lx, 0.54, -0.04);
      leg.castShadow = true;
      this.consoleGroup.add(leg);
    }

    const backCore = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.78, 0.3), obsidianMat);
    backCore.position.set(0, 0.52, -0.08);
    backCore.userData.pickId = "noise-console";
    this.consoleGroup.add(backCore);
    this.pickTargets.push(backCore);

    // Ergonomic tilted cryptographic control desk
    const deskMesh = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.1, 0.74), obsidianMat);
    deskMesh.position.set(0, 1.02, 0.04);
    deskMesh.rotation.x = 0.14;
    deskMesh.castShadow = true;
    deskMesh.receiveShadow = true;
    deskMesh.userData.pickId = "noise-console";
    this.consoleGroup.add(deskMesh);
    this.pickTargets.push(deskMesh);

    const deskTrim = new THREE.Mesh(new THREE.BoxGeometry(1.31, 0.025, 0.77), copperMat);
    deskTrim.position.set(0, 0.975, 0.045);
    deskTrim.rotation.x = 0.14;
    this.consoleGroup.add(deskTrim);

    // Tactile backlit keybank on left/center of console desk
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

    // Prominent Cyan Bootstrap Refresh Trigger Switch on console right deck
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

    // Angled Illuminated Noise-Budget Monitor (faces 3/4 toward camera & engineer!)
    const screenPivot = new THREE.Group();
    screenPivot.position.set(-0.02, 1.54, -0.22);
    screenPivot.rotation.x = -0.22;

    const monitorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.76, 0.07), obsidianMat);
    monitorFrame.castShadow = true;
    monitorFrame.userData.pickId = "noise-console";
    screenPivot.add(monitorFrame);
    this.pickTargets.push(monitorFrame);

    const monitorBezelTop = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.036, 0.085), copperMat);
    monitorBezelTop.position.y = 0.385;
    screenPivot.add(monitorBezelTop);

    const monitorBezelBot = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.036, 0.085), copperMat);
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

    // 8 Live 3D Illuminated Noise-Budget Bars in front of monitor screen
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

    const emitterStem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.34, 14), titaniumMat);
    emitterGroup.add(emitterStem);

    const emitterDish = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.11, 0.16, 20), copperMat);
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

    // Mini Emerald Privacy Seal hovering cleanly above console during Zero-Exposure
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
    // 3. Sculpted Expressive 3D Privacy Cryptography Engineer (Grounded!)
    //    Tailored midnight-indigo lab coat, silver-grey turtleneck, emerald optical specs,
    //    open bright smiling 3D face with catchlights, back-tilted hair NEVER covering face!
    // ----------------------------------------------------------------------
    this.engineerGroup.position.set(-4.86, PLATFORM_TOP_Y, 1.24);
    this.engineerGroup.rotation.y = 0.62;

    const bootMat = new THREE.MeshStandardMaterial({ color: 0x161824, roughness: 0.42, metalness: 0.32 });
    const trouserMat = new THREE.MeshStandardMaterial({ color: 0x283044, roughness: 0.68, metalness: 0.1 });
    const turtleneckMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      emissive: new THREE.Color(0x334155),
      emissiveIntensity: 0.24,
      roughness: 0.62,
      metalness: 0.08
    });
    const labCoatMat = new THREE.MeshStandardMaterial({
      color: 0x1f2d54,
      emissive: new THREE.Color(0x131d3b),
      emissiveIntensity: 0.28,
      roughness: 0.48,
      metalness: 0.14,
      side: THREE.DoubleSide
    });
    const lapelMat = new THREE.MeshStandardMaterial({
      color: 0x15203f,
      emissive: new THREE.Color(0x0f172a),
      emissiveIntensity: 0.2,
      roughness: 0.44,
      metalness: 0.18
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xf4c7a8,
      emissive: new THREE.Color(0x4a2a19),
      emissiveIntensity: 0.26,
      roughness: 0.56,
      metalness: 0.02
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: 0x1c1626,
      emissive: new THREE.Color(0x0f0b17),
      emissiveIntensity: 0.18,
      roughness: 0.44,
      metalness: 0.18
    });
    const scleraMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: new THREE.Color(0xe2e8f0),
      emissiveIntensity: 0.42,
      roughness: 0.2
    });
    const irisMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.22,
      metalness: 0.1
    });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x05070d });
    const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const smileMat = new THREE.MeshStandardMaterial({
      color: 0xc96468,
      emissive: new THREE.Color(0x5c2026),
      emissiveIntensity: 0.28,
      roughness: 0.4
    });
    const blushMat = new THREE.MeshBasicMaterial({
      color: 0xf29c94,
      transparent: true,
      opacity: 0.26,
      depthWrite: false
    });
    const specsFrameMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: new THREE.Color(0x10b981),
      emissiveIntensity: 0.68,
      metalness: 0.72,
      roughness: 0.22
    });
    const specsLensMat = new THREE.MeshBasicMaterial({
      color: 0x6ee7b7,
      transparent: true,
      opacity: 0.14,
      depthWrite: false
    });

    // Grounded boots & tailored legs (planted squarely at y = 0)
    const footGeo = new THREE.BoxGeometry(0.16, 0.11, 0.28);
    const calfGeo = new THREE.CylinderGeometry(0.088, 0.074, 0.52, 14);
    const thighGeo = new THREE.CylinderGeometry(0.112, 0.09, 0.54, 14);
    for (const side of [-1, 1]) {
      const lx = side * 0.145;
      const boot = new THREE.Mesh(footGeo, bootMat);
      boot.position.set(lx, 0.055, 0.045);
      boot.castShadow = true;
      this.engineerGroup.add(boot);

      const heelTrim = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.025, 0.285), copperMat);
      heelTrim.position.set(lx, 0.015, 0.045);
      this.engineerGroup.add(heelTrim);

      const calf = new THREE.Mesh(calfGeo, trouserMat);
      calf.position.set(lx, 0.36, 0);
      calf.castShadow = true;
      this.engineerGroup.add(calf);

      const thigh = new THREE.Mesh(thighGeo, trouserMat);
      thigh.position.set(lx, 0.87, 0);
      thigh.castShadow = true;
      this.engineerGroup.add(thigh);
    }

    // Pelvis & articulated upper body
    const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.25, 0.22, 18), trouserMat);
    hips.position.y = 1.15;
    this.engineerGroup.add(hips);

    this.torsoGroup.position.set(0, 1.24, 0);
    this.engineerGroup.add(this.torsoGroup);

    // Silver-grey turtleneck inner torso + high ribbed collar
    const innerChest = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.2, 0.68, 18), turtleneckMat);
    innerChest.position.y = 0.34;
    innerChest.scale.set(1.06, 1.0, 0.82);
    innerChest.castShadow = true;
    innerChest.userData.pickId = "privacy-engineer";
    this.torsoGroup.add(innerChest);
    this.pickTargets.push(innerChest);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.15, 18), turtleneckMat);
    collar.position.y = 0.74;
    this.torsoGroup.add(collar);

    // Tailored Midnight-Indigo Privacy-Lab Coat (open front showing silver-grey turtleneck!)
    const coatBack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.258, 0.245, 0.72, 20, 1, false, Math.PI * 0.24, Math.PI * 1.52),
      labCoatMat
    );
    coatBack.position.y = 0.35;
    coatBack.scale.set(1.08, 1.0, 0.88);
    coatBack.castShadow = true;
    coatBack.userData.pickId = "privacy-engineer";
    this.torsoGroup.add(coatBack);
    this.pickTargets.push(coatBack);

    // Draping lower lab coat skirt panels (open front V-slit over trousers)
    const coatSkirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.35, 0.68, 20, 1, false, Math.PI * 0.22, Math.PI * 1.56),
      labCoatMat
    );
    coatSkirt.position.y = -0.32;
    coatSkirt.scale.set(1.06, 1.0, 0.88);
    coatSkirt.castShadow = true;
    this.torsoGroup.add(coatSkirt);

    // Tailored notched lapels framing the silver-grey turtleneck
    const lapelGeo = new THREE.BoxGeometry(0.11, 0.44, 0.05);
    for (const side of [-1, 1]) {
      const lapel = new THREE.Mesh(lapelGeo, lapelMat);
      lapel.position.set(side * 0.145, 0.46, 0.19);
      lapel.rotation.z = side * 0.22;
      lapel.rotation.y = -side * 0.18;
      this.torsoGroup.add(lapel);
    }

    // Security clearance ID badge on left lapel
    const idCard = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.125, 0.018), titaniumMat);
    idCard.position.set(-0.175, 0.42, 0.222);
    this.torsoGroup.add(idCard);

    this.badgeLedMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: new THREE.Color(0x10b981),
      emissiveIntensity: 1.3
    });
    const idLed = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.022, 0.022), this.badgeLedMat);
    idLed.position.set(-0.175, 0.455, 0.226);
    this.torsoGroup.add(idLed);

    // Shoulder pads
    const shoulderGeo = new THREE.SphereGeometry(0.118, 14, 12);
    for (const side of [-1, 1]) {
      const pad = new THREE.Mesh(shoulderGeo, labCoatMat);
      pad.position.set(side * 0.31, 0.64, 0);
      this.torsoGroup.add(pad);
    }

    // Articulated Left Arm (gesture / tablet / reactor monitoring)
    this.leftShoulder.position.set(-0.32, 0.63, 0.01);
    const upperArmGeo = new THREE.CylinderGeometry(0.076, 0.068, 0.36, 12);
    const forearmGeo = new THREE.CylinderGeometry(0.066, 0.056, 0.34, 12);
    const cuffGeo = new THREE.CylinderGeometry(0.062, 0.062, 0.055, 12);
    const handGeo = new THREE.SphereGeometry(0.056, 12, 10);

    const lUpper = new THREE.Mesh(upperArmGeo, labCoatMat);
    lUpper.position.y = -0.18;
    lUpper.castShadow = true;
    this.leftShoulder.add(lUpper);

    this.leftElbow.position.set(0, -0.36, 0);
    const lFore = new THREE.Mesh(forearmGeo, labCoatMat);
    lFore.position.y = -0.17;
    lFore.castShadow = true;
    this.leftElbow.add(lFore);

    const lCuff = new THREE.Mesh(cuffGeo, turtleneckMat);
    lCuff.position.y = -0.33;
    this.leftElbow.add(lCuff);

    const lHand = new THREE.Mesh(handGeo, skinMat);
    lHand.position.y = -0.39;
    lHand.scale.set(0.95, 1.15, 0.72);
    this.leftElbow.add(lHand);
    this.leftShoulder.add(this.leftElbow);
    this.torsoGroup.add(this.leftShoulder);

    // Articulated Right Arm (reaches gracefully onto Noise-Budget Console & Bootstrap Trigger!)
    this.rightShoulder.position.set(0.32, 0.63, 0.01);
    const rUpper = new THREE.Mesh(upperArmGeo, labCoatMat);
    rUpper.position.y = -0.18;
    rUpper.castShadow = true;
    this.rightShoulder.add(rUpper);

    this.rightElbow.position.set(0, -0.36, 0);
    const rFore = new THREE.Mesh(forearmGeo, labCoatMat);
    rFore.position.y = -0.17;
    rFore.castShadow = true;
    this.rightElbow.add(rFore);

    const rCuff = new THREE.Mesh(cuffGeo, turtleneckMat);
    rCuff.position.y = -0.33;
    this.rightElbow.add(rCuff);

    const rHand = new THREE.Mesh(handGeo, skinMat);
    rHand.position.y = -0.39;
    rHand.scale.set(0.95, 1.15, 0.72);
    this.rightElbow.add(rHand);
    this.rightShoulder.add(this.rightElbow);
    this.torsoGroup.add(this.rightShoulder);

    // Neck & Expressive 3D Head
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.092, 0.16, 14), skinMat);
    neck.position.y = 0.85;
    this.torsoGroup.add(neck);

    this.headGroup.position.set(0, 0.92, 0);
    this.torsoGroup.add(this.headGroup);

    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.245, 28, 22), skinMat);
    headMesh.position.y = 0.22;
    headMesh.scale.set(0.92, 1.05, 0.96);
    headMesh.castShadow = true;
    headMesh.userData.pickId = "privacy-engineer";
    this.headGroup.add(headMesh);
    this.pickTargets.push(headMesh);

    // Sculpted ears
    const earGeo = new THREE.SphereGeometry(0.044, 10, 10);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, skinMat);
      ear.position.set(side * 0.222, 0.21, -0.015);
      ear.scale.set(0.58, 1.15, 0.8);
      this.headGroup.add(ear);
    }

    // Subtle sculpted nose
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), skinMat);
    nose.position.set(0, 0.198, 0.240);
    nose.scale.set(0.85, 1.12, 1.0);
    this.headGroup.add(nose);

    // Soft blush cheeks flush with facial ellipsoid surface
    const cheekGeo = new THREE.CircleGeometry(0.042, 14);
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(cheekGeo, blushMat);
      cheek.position.set(side * 0.128, 0.180, 0.196);
      cheek.rotation.y = side * 0.56;
      this.headGroup.add(cheek);
    }

    // Distinct 3D Eyes (White Sclera + Dark Iris + Pupil + Bright White Catchlight!)
    const buildEye = (target: THREE.Group, xPos: number) => {
      target.position.set(xPos, 0.244, 0.206);
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.041, 16, 12), scleraMat);
      sclera.scale.set(1.06, 0.92, 0.56);
      target.add(sclera);

      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.025, 14, 10), irisMat);
      iris.position.set(0, 0, 0.017);
      iris.scale.set(1.0, 1.0, 0.46);
      target.add(iris);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 10), pupilMat);
      pupil.position.set(0, 0, 0.024);
      pupil.scale.set(1.0, 1.0, 0.42);
      target.add(pupil);

      const catchlight = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 8, 8), catchlightMat);
      catchlight.position.set(0.01, 0.01, 0.031);
      target.add(catchlight);
      this.headGroup.add(target);
    };
    buildEye(this.leftEyeGroup, -0.082);
    buildEye(this.rightEyeGroup, 0.082);

    // Arched expressive eyebrows cleanly on brow ridge
    const browGeo = new THREE.TorusGeometry(0.056, 0.0095, 8, 16, Math.PI * 0.62);
    this.leftBrow = new THREE.Mesh(browGeo, hairMat);
    this.leftBrow.position.set(-0.084, 0.268, 0.214);
    this.leftBrow.rotation.z = Math.PI * 0.19;
    this.headGroup.add(this.leftBrow);

    this.rightBrow = new THREE.Mesh(browGeo, hairMat);
    this.rightBrow.position.set(0.084, 0.268, 0.214);
    this.rightBrow.rotation.z = Math.PI * 0.19;
    this.headGroup.add(this.rightBrow);

    // Warm open smiling mouth proud of facial surface (corners upturned cleanly!)
    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(0.052, 0.0115, 8, 18, Math.PI * 0.78),
      smileMat
    );
    smile.position.set(0, 0.172, 0.222);
    smile.rotation.z = Math.PI + Math.PI * 0.11;
    this.headGroup.add(smile);

    // Emerald-Rimmed Optical Specs (proud of eyes at z=0.254, crystal clear, zero face clipping)
    const rimGeo = new THREE.TorusGeometry(0.064, 0.0088, 10, 26);
    const lensGeo = new THREE.CircleGeometry(0.061, 20);
    const templeGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.24, 8);
    for (const side of [-1, 1]) {
      const rim = new THREE.Mesh(rimGeo, specsFrameMat);
      rim.position.set(side * 0.084, 0.244, 0.254);
      this.headGroup.add(rim);

      const lens = new THREE.Mesh(lensGeo, specsLensMat);
      lens.position.set(side * 0.084, 0.244, 0.253);
      this.headGroup.add(lens);

      const temple = new THREE.Mesh(templeGeo, specsFrameMat);
      temple.position.set(side * 0.184, 0.244, 0.136);
      temple.rotation.x = Math.PI / 2;
      temple.rotation.z = -side * 0.28;
      this.headGroup.add(temple);
    }
    const bridgeBar = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.042, 8), specsFrameMat);
    bridgeBar.position.set(0, 0.252, 0.256);
    bridgeBar.rotation.z = Math.PI / 2;
    this.headGroup.add(bridgeBar);

    // Back-Tilted Sculpted Hair Dome (thetaLength <= 0.46*PI, tilted back -0.58 rad, z = -0.076 -> 100% OPEN FACE!)
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.264, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.46),
      hairMat
    );
    hairCap.position.set(0, 0.266, -0.076);
    hairCap.rotation.x = -0.58;
    hairCap.castShadow = true;
    this.headGroup.add(hairCap);

    // Rear hair shell strictly covering -Z back half (phi in [1.05*PI, 1.95*PI] -> ZERO vertices in +Z!)
    const hairBack = new THREE.Mesh(
      new THREE.SphereGeometry(0.252, 20, 14, Math.PI * 1.05, Math.PI * 0.9, Math.PI * 0.2, Math.PI * 0.65),
      hairMat
    );
    hairBack.position.set(0, 0.215, -0.045);
    this.headGroup.add(hairBack);

    const labBun = new THREE.Mesh(new THREE.SphereGeometry(0.114, 16, 14), hairMat);
    labBun.position.set(0, 0.195, -0.275);
    labBun.scale.set(1.08, 0.96, 0.92);
    this.headGroup.add(labBun);

    const hairPin = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.26, 8), copperMat);
    hairPin.position.set(0, 0.215, -0.275);
    hairPin.rotation.z = 0.68;
    this.headGroup.add(hairPin);

    this.root.add(this.engineerGroup);

    // ----------------------------------------------------------------------
    // 4. Animated Encrypted Ciphertext Orbs & Blind-Compute Optical Arcs
    // ----------------------------------------------------------------------
    this.launchCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-3.26, -0.74, 0.62),
      new THREE.Vector3(-2.45, 0.44, 0.72),
      new THREE.Vector3(-1.48, 1.08, 0.68),
      new THREE.Vector3(-0.62, 0.66, 0.38),
      new THREE.Vector3(0.0, 0.28, 0.0)
    ]);

    this.returnCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, 0.72, 0.0),
      new THREE.Vector3(-0.98, 1.42, -0.14),
      new THREE.Vector3(-2.22, 1.08, 0.12),
      new THREE.Vector3(-3.24, 0.22, 0.46),
      new THREE.Vector3(-3.82, -0.64, 0.66)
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
    // 5. Golden Homomorphic Arithmetic Rings + 5 Rising Amber->Emerald Noise Rings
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

    // 5 Concentric Noise-Level Rings around Quartz Tower (scrubbed amber -> emerald!)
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

    // Vertical Cyan Homomorphic Bootstrapping Laser Sweep Assembly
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

    // 4 Vertical Cyan Laser Emitter Blades sweeping down the tower perimeter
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
      blade.position.set(Math.cos(a) * 1.62, 0, Math.sin(a) * 1.62);
      blade.renderOrder = 6;
      this.root.add(blade);
      blade.position.y = TOWER_BASE_Y + TOWER_HEIGHT * 0.5;
    }
    this.root.add(this.scrubWaveGroup);

    // ----------------------------------------------------------------------
    // 6. Zero-Plaintext Exposure Crown (Emerald Privacy Seal above Reactor!)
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

    // 1. Privacy Cryptography Engineer breathing, gaze, natural blinking & posture choreography
    const breath = Math.sin(elapsedSec * 2.1);
    this.torsoGroup.position.y = 1.24 + breath * 0.014;
    this.torsoGroup.scale.set(1.0 + breath * 0.008, 1.0, 1.0 + breath * 0.01);

    let tgtHeadYaw = 0.14;
    let tgtHeadPitch = -0.04;
    let tgtRArmX = -0.62;
    let tgtRArmZ = 0.46;
    let tgtLArmX = -0.18;
    let tgtLArmZ = -0.18;

    if (sample.posture === "encrypt-dispatch") {
      // Right hand reaches out over illuminated console keybank; left hand open confident stance
      tgtHeadYaw = 0.18 + Math.sin(elapsedSec * 1.15) * 0.14;
      tgtHeadPitch = -0.05 + Math.sin(elapsedSec * 0.9) * 0.04;
      tgtRArmX = -0.72 + Math.sin(elapsedSec * 5.2) * 0.08;
      tgtRArmZ = 0.54;
      tgtLArmX = -0.22 + Math.cos(elapsedSec * 2.4) * 0.05;
      tgtLArmZ = -0.22;
    } else if (sample.posture === "monitor-compute") {
      // Monitoring golden homomorphic rings & noise gauge with open analytical posture
      tgtHeadYaw = 0.34 + Math.sin(elapsedSec * 0.85) * 0.1;
      tgtHeadPitch = 0.06 + Math.sin(elapsedSec * 1.1) * 0.04;
      tgtRArmX = -0.66 + Math.sin(elapsedSec * 2.6) * 0.05;
      tgtRArmZ = 0.52;
      tgtLArmX = -0.58 + Math.sin(elapsedSec * 1.7) * 0.06;
      tgtLArmZ = -0.34;
    } else if (sample.posture === "trigger-bootstrap") {
      // Pressing glowing Cyan Bootstrap Refresh Switch on console & gesturing cleanly!
      tgtHeadYaw = 0.28 + Math.sin(elapsedSec * 1.4) * 0.08;
      tgtHeadPitch = 0.04 + (sample.scrubLaserYNorm - 0.5) * 0.2;
      tgtRArmX = -0.82 + Math.sin(elapsedSec * 3.8) * 0.06;
      tgtRArmZ = 0.64;
      tgtLArmX = -0.46 + Math.sin(elapsedSec * 2.0) * 0.07;
      tgtLArmZ = -0.32;
    } else {
      // "verify-seal": Proud confident stance beside emerald Zero-Exposure seal!
      tgtHeadYaw = 0.04 + Math.sin(elapsedSec * 0.8) * 0.1;
      tgtHeadPitch = 0.04 + Math.sin(elapsedSec * 1.6) * 0.035;
      tgtRArmX = -0.48 + Math.sin(elapsedSec * 1.5) * 0.05;
      tgtRArmZ = 0.44;
      tgtLArmX = -0.24 + Math.cos(elapsedSec * 1.3) * 0.05;
      tgtLArmZ = -0.26;
    }

    this.smoothHeadYaw = damp(this.smoothHeadYaw, tgtHeadYaw, 5.0);
    this.smoothHeadPitch = damp(this.smoothHeadPitch, tgtHeadPitch, 5.0);
    this.smoothRightArmX = damp(this.smoothRightArmX, tgtRArmX, 6.0);
    this.smoothRightArmZ = damp(this.smoothRightArmZ, tgtRArmZ, 6.0);
    this.smoothLeftArmX = damp(this.smoothLeftArmX, tgtLArmX, 6.0);
    this.smoothLeftArmZ = damp(this.smoothLeftArmZ, tgtLArmZ, 6.0);

    this.headGroup.rotation.y = this.smoothHeadYaw;
    this.headGroup.rotation.x = this.smoothHeadPitch;

    this.rightShoulder.rotation.x = this.smoothRightArmX;
    this.rightShoulder.rotation.z = this.smoothRightArmZ;
    this.rightElbow.rotation.x = -0.52 + Math.sin(elapsedSec * 3.1) * 0.06;

    this.leftShoulder.rotation.x = this.smoothLeftArmX;
    this.leftShoulder.rotation.z = this.smoothLeftArmZ;
    this.leftElbow.rotation.x = -0.46 + Math.cos(elapsedSec * 2.3) * 0.05;

    // Periodic natural eye blink (every ~3.8s, brief 140ms dip)
    const blinkCycle = elapsedSec % 3.8;
    const blinkScaleY = blinkCycle > 3.66 ? Math.max(0.14, Math.abs(blinkCycle - 3.73) / 0.07) : 1.0;
    this.leftEyeGroup.scale.y = blinkScaleY;
    this.rightEyeGroup.scale.y = blinkScaleY;

    // Expressive eyebrow lift during bootstrap scrub & zero-exposure verification
    const browLift =
      sample.posture === "trigger-bootstrap" || sample.posture === "verify-seal" ? 0.008 : 0.0;
    this.leftBrow.position.y = 0.268 + browLift;
    this.rightBrow.position.y = 0.268 + browLift;

    // 2. Console accent, Bootstrap trigger pulse & 8 live 3D Noise-Budget Bars
    this.tmpColorA.set(sample.consoleGlowHex);
    this.consoleAccentMat.color.copy(this.tmpColorA);
    this.consoleAccentMat.emissive.copy(this.tmpColorA);
    this.consoleAccentMat.emissiveIntensity = 0.85 + 0.3 * Math.sin(elapsedSec * 3.2);

    this.emitterRingMat.color.copy(this.tmpColorA);
    this.emitterRingMat.emissive.copy(this.tmpColorA);
    this.emitterRingMat.emissiveIntensity = 0.9 + 0.65 * sample.orbLaunchIntensity;

    const bootPulse = sample.scrubLaserActive ? 2.1 + 0.55 * Math.sin(elapsedSec * 8.5) : 0.72;
    this.bootstrapKeyMat.emissiveIntensity = bootPulse;
    this.badgeLedMat.emissiveIntensity = 0.9 + 0.5 * this.smoothCrown;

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

    // Mini Console Emerald Seal
    const consoleSealScale = 0.45 + 0.65 * this.smoothCrown;
    this.consoleSealGroup.scale.setScalar(consoleSealScale);
    this.consoleSealGroup.rotation.y = elapsedSec * 1.1;
    this.consoleSealGroup.position.y = 2.18 + Math.sin(elapsedSec * 2.2) * 0.05;
    this.consoleSealMat.opacity = 0.22 + 0.76 * this.smoothCrown;
    this.consoleSealMat.emissiveIntensity = 0.55 + 1.15 * this.smoothCrown;

    // 3. Blind-Compute Conduit Beams & 6 Encrypted Violet-Gold Ciphertext Orbs
    this.beamMat.color.copy(this.tmpColorA);
    this.beamMat.opacity = 0.14 + 0.36 * sample.orbLaunchIntensity + 0.18 * this.smoothFusion;
    this.returnBeamMat.opacity = 0.08 + 0.44 * sample.orbReturnIntensity;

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
        // Dual converging ciphertext orbits fusing inside the Golden Arithmetic Rings!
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
        // Orbs orbit reactor while vertical cyan laser scrubs them clean to emerald!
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
        orb.group.scale.setScalar(scrubbed ? 1.04 : 0.92);
      } else {
        // "zero-exposure": Sealed emerald-gold verified result orbs glide back to console dock!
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

    // 4. Golden Homomorphic Arithmetic Fusion Rings
    this.fusionRingA.rotation.z = elapsedSec * (0.45 + 1.15 * this.smoothFusion);
    this.fusionRingB.rotation.z = -elapsedSec * (0.38 + 1.05 * this.smoothFusion);
    this.fusionRingMat.emissiveIntensity = 0.28 + 1.35 * this.smoothFusion;
    this.fusionRingMat.opacity = 0.3 + 0.65 * this.smoothFusion;
    const fScale = 0.96 + 0.08 * this.smoothFusion;
    this.fusionGroup.scale.setScalar(fScale);

    // 5. 5 Concentric Noise-Level Rings & Vertical Cyan Bootstrapping Laser Sweep
    const scrubYWorld = TOWER_BASE_Y + 0.2 + sample.scrubLaserYNorm * (TOWER_HEIGHT - 0.4);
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
        // "blind-encrypt"
        const active = ringThreshold <= this.smoothNoise + 0.2;
        this.tmpColorB.lerpColors(this.colorEmeraldBright, this.colorVioletEmissive, active ? 0.65 : 0.25);
        nr.mat.color.copy(this.tmpColorB);
        nr.mat.emissive.copy(this.tmpColorB);
        nr.mat.emissiveIntensity = active ? 0.95 : 0.38;
        nr.mesh.scale.setScalar(1.0);
      }
    }

    // 6. Zero-Plaintext Exposure Crown above Reactor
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
