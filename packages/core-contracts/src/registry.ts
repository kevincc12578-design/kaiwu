import { z } from 'zod';
import { ParamValueSchema, RecipeIdSchema, SpatialTierSchema } from './contract.js';

export const ComponentCategorySchema = z.enum([
  'primitives',
  'tactile-3d',
  'narrative-blocks',
  'shell-patterns',
]);
export type ComponentCategory = z.infer<typeof ComponentCategorySchema>;

export const PhysicsPresetIdSchema = z.enum(['snappy', 'heavy-glass', 'silk']);
export type PhysicsPresetId = z.infer<typeof PhysicsPresetIdSchema>;

export const PHYSICS_PRESETS: Record<
  PhysicsPresetId,
  { stiffness: number; damping: number; mass: number; durationMs: number; easing: string }
> = {
  snappy: {
    stiffness: 420,
    damping: 32,
    mass: 0.85,
    durationMs: 220,
    easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
  },
  'heavy-glass': {
    stiffness: 220,
    damping: 26,
    mass: 1.35,
    durationMs: 420,
    easing: 'cubic-bezier(0.18, 0.82, 0.24, 1)',
  },
  silk: {
    stiffness: 150,
    damping: 24,
    mass: 1.0,
    durationMs: 560,
    easing: 'cubic-bezier(0.25, 0.9, 0.3, 1)',
  },
};

export const ParamSliderSchemaDef = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  type: z.enum(['range', 'boolean', 'select']),
  min: z.number().optional(),
  max: z.number().optional(),
  step: z.number().optional(),
  options: z.array(z.string()).optional(),
  defaultValue: ParamValueSchema,
  unit: z.string().optional(),
});
export type ParamSliderSchema = z.infer<typeof ParamSliderSchemaDef>;

export const ShellMetaSchema = z.object({
  selfContained: z.boolean(),
  styleId: z.string().min(1),
  styleFilename: z.string().min(1),
  layered: z.boolean(),
  htmlLang: z.string().min(1).default('en'),
  htmlAttrMap: z.record(z.string().min(1)).default({}),
  defaultHtmlAttrs: z.record(z.string()).default({}),
});
export type ShellMeta = z.infer<typeof ShellMetaSchema>;

export const ComponentManifestSchema = z.object({
  id: z.string().regex(/^@kaiwu\/[a-z0-9-]+$/),
  slug: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  version: z.string().min(1),
  category: ComponentCategorySchema,
  spatialTier: SpatialTierSchema,
  description: z.string().min(1),
  entryFile: z.string().min(1),
  dependencies: z.array(z.string()),
  registryDependencies: z.array(z.string()),
  tokensRequired: z.array(z.string().startsWith('--kw-')),
  controls: z.array(ParamSliderSchemaDef),
  physicsPresets: z.record(PhysicsPresetIdSchema, z.record(ParamValueSchema)),
  degradation: z.object({
    reducedMotion: z.string().min(1),
    lowGpu: z.string().min(1),
  }),
  assertions: z.array(z.string().min(1)),
  defaultEuRole: z.string().min(1),
  shellMeta: ShellMetaSchema.optional(),
  /** Read-only provenance for a reusable part extracted from an original HTML page. */
  sourceWorkId: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).optional(),
});
export type ComponentManifest = z.infer<typeof ComponentManifestSchema>;

export const ArtDirectionRecipeSchema = z.object({
  id: RecipeIdSchema,
  name: z.string().min(1),
  description: z.string().min(1),
  modes: z.object({
    light: z.record(z.string()),
    dark: z.record(z.string()),
  }),
  typography: z.object({
    displayFamily: z.string().min(1),
    bodyFamily: z.string().min(1),
    monoFamily: z.string().min(1),
    scalePx: z.object({
      display: z.number().positive(),
      h1: z.number().positive(),
      h2: z.number().positive(),
      body: z.number().positive(),
      caption: z.number().positive(),
    }),
  }),
  motion: z.object({
    defaultPreset: PhysicsPresetIdSchema,
    spring: z.object({
      stiffness: z.number().positive(),
      damping: z.number().positive(),
      mass: z.number().positive(),
    }),
    durationFastMs: z.number().positive(),
    durationBaseMs: z.number().positive(),
    easingStandard: z.string().min(1),
  }),
  guardrails: z.object({
    minContrastBody: z.number().positive(),
    maxElevationLevels: z.number().int().positive(),
    borderOpacityMax: z.number().min(0).max(1),
  }),
});
export type ArtDirectionRecipe = z.infer<typeof ArtDirectionRecipeSchema>;
