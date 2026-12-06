/**
 * @file clientExtensions.ts
 * @date 06/12/2026
 * @brief API schema for torrent client extension capabilities and status.
 */

import {z} from 'zod';

export const clientExtensionsSchema = z.object({
  singleLabel: z.boolean(),
  labelPluginEnabled: z.boolean(),
  labels: z.array(z.string()),
  autoRemovePlus: z
    .object({
      active: z.boolean().nullable(),
      rules: z
        .object({
          exemptTrackers: z.array(z.string()).nullable(),
          exemptLabels: z.array(z.string()).nullable(),
          useLabelPlus: z.boolean(),
          removalCriteria: z.record(z.string(), z.unknown()),
        })
        .nullable(),
      torrents: z.array(
        z.object({
          hash: z.string(),
          name: z.string(),
          ignored: z.boolean().nullable(),
          exemption: z.enum(['Manually exempt', 'Rule exempt', 'Not exempt', 'Unknown']),
        }),
      ),
    })
    .nullable(),
});

/**
 * Validated response for client extension capabilities and status.
 */
export type ClientExtensions = z.infer<typeof clientExtensionsSchema>;
