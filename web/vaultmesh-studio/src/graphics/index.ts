export {
  DisposableRegistry,
  normalizeWorldBoxUvs,
  createBrushedMetalPbr,
  createForgedCarbonPbr,
  createOpticalBreadboardPbr,
  createCopperPcbPbr,
  type PbrTextureStack,
  type BrushedMetalPreset
} from "./proceduralPbrFoundry";

export {
  ObsidianLabPMREM,
  CHAMBER_LIGHTING_PALETTES,
  type ChamberAtmospherePreset,
  type ChamberLightingPalette
} from "./proceduralPmrem";

export {
  createFheNoiseFluidMaterial,
  createQuartzCryoGlassMaterial,
  createSectionCutawayMaterial,
  updateSectionCutawayUniforms,
  createVolumetricFieldMaterial,
  createLatticeCorePrismMaterial,
  type VolumetricFieldMode
} from "./glslShaderLibrary";

export {
  StudioStageRuntime,
  detectRenderTier,
  createScratchPool,
  clampDeltaTime,
  dampFactor,
  dampValue,
  dampVector3,
  formatCredibleHudFps,
  inspectSceneTelemetry,
  publishStageMetrics,
  type RenderTier,
  type RenderTierProfile,
  type TvtStageMetrics,
  type StageScratchPool
} from "./studioStageRuntime";

export {
  createLazyBloomPipeline,
  isIntegratedGpuRenderer,
  shouldEnableLazyBloom,
  type LazyBloomPipeline
} from "./lazyPostProcessing";

export {
  HoverCalloutManager,
  projectWorldToViewport,
  type CalloutAnchor,
  type ProjectedCalloutPin,
  type Vec3Tuple
} from "./spatialToolsOverlay";

export { LivingFheActorsAssembly } from "./livingFheActors";
