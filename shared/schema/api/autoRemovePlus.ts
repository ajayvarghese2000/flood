import {z} from 'zod';

export const autoRemovePlusHashSchema = z.string().regex(/^[a-f0-9]{40}$/i);
export const autoRemovePlusUpdateLimit = 100;
export const autoRemovePlusStatusSchema = z.object({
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
});

export type AutoRemovePlusStatus = z.infer<typeof autoRemovePlusStatusSchema>;
