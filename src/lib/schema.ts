import { z } from "zod";

export const FAMILY_IDS = [
  "root",
  "debian",
  "redhat",
  "suse",
  "slackware",
  "arch",
  "gentoo",
  "independent",
  "embedded",
] as const;

export const EDGE_TYPES = [
  "kernel",
  "derive",
  "fork",
  "rebuild",
  "continuation",
  "based",
  "origin",
  "legacy",
] as const;

export const distroSchema = z.object({
  id: z
    .string()
    .regex(/^[a-z0-9-]+$/, "id must be lowercase kebab-case")
    .max(32),
  name: z.string().min(2).max(64),
  label: z.string().min(2).max(28).optional(),
  born: z.number().int().min(1991).max(2026),
  family: z.enum(FAMILY_IDS),
  kind: z.enum(["kernel", "distro", "platform", "project"]),
  status: z.enum(["active", "archived"]),
  tagline: z.string().min(8).max(95),
  summary: z.string().min(45).max(420),
  history: z.string().min(90).max(1000),
  why: z.string().min(30).max(380),
  parents: z
    .array(
      z.object({
        id: z.string().min(2),
        type: z.enum(EDGE_TYPES),
      }),
    )
    .max(2),
  official: z.url().optional(),
  wikipedia: z.url(),
  tags: z.array(z.string().min(2).max(28)).min(2).max(8),
  major: z.boolean().optional(),
});

export type Distro = z.infer<typeof distroSchema>;
export type FamilyId = (typeof FAMILY_IDS)[number];
export type EdgeType = (typeof EDGE_TYPES)[number];
