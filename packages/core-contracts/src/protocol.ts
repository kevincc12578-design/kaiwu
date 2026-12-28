import { z } from 'zod';
import { ParamValueSchema } from './contract.js';
import { KAIWU_FROZEN_SKINS, KAIWU_FROZEN_THEMES } from './eu3/types.js';

export const KAIWU_VERSION = '3.6.0';
export const KAIWU_PROTOCOL_VERSION = 'kaiwu-3.6' as const;
export const DEFAULT_CONTROL_PORT = 4360;
export const DEFAULT_PREVIEW_PORT = 4361;
export const SESSION_HEADER_NAME = 'x-kaiwu-session';

export interface ApiSuccess<T> {
  ok: true;
  data: T;
}

export interface ApiFailure {
  ok: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

export const ParentToPreviewMessageSchema = z.discriminatedUnion('type', [
  z.object({
    proto: z.literal(KAIWU_PROTOCOL_VERSION),
    rev: z.string().min(1),
    type: z.literal('HANDSHAKE_INIT'),
  }),
  z.object({
    proto: z.literal(KAIWU_PROTOCOL_VERSION),
    rev: z.string().min(1),
    type: z.literal('HIGHLIGHT_EU'),
    euId: z.string().nullable(),
  }),
  z.object({
    proto: z.literal(KAIWU_PROTOCOL_VERSION),
    rev: z.string().min(1),
    type: z.literal('SET_PARAMS'),
    euId: z.string().min(1),
    params: z.record(ParamValueSchema),
  }),
  z.object({
    proto: z.literal(KAIWU_PROTOCOL_VERSION),
    rev: z.string().min(1),
    type: z.literal('SET_SIMULATION'),
    theme: z.enum(['light', 'dark']),
    reducedMotion: z.boolean(),
    lowGpu: z.boolean(),
  }),
]);
export type ParentToPreviewMessage = z.infer<typeof ParentToPreviewMessageSchema>;

export const PreviewToParentMessageSchema = z.discriminatedUnion('type', [
  z.object({
    proto: z.literal(KAIWU_PROTOCOL_VERSION),
    rev: z.string().min(1),
    type: z.literal('HANDSHAKE_ACK'),
  }),
  z.object({
    proto: z.literal(KAIWU_PROTOCOL_VERSION),
    rev: z.string().min(1),
    type: z.literal('SELECT_EU'),
    euId: z.string().min(1),
  }),
  z.object({
    proto: z.literal(KAIWU_PROTOCOL_VERSION),
    rev: z.string().min(1),
    type: z.literal('RUNTIME_TELEMETRY'),
    activeWebGLContexts: z.number().int().nonnegative(),
    scrollProgress: z.number().min(0).max(1),
    skin: z.enum(KAIWU_FROZEN_SKINS).optional(),
    theme: z.enum(KAIWU_FROZEN_THEMES).optional(),
  }),
]);
export type PreviewToParentMessage = z.infer<typeof PreviewToParentMessageSchema>;
