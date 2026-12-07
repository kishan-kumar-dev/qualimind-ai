import { z } from "zod";

export const EvaluationResponseSchema = z
  .object({
    summary: z.string().trim().min(1).max(2000),

    criteria: z
      .array(
        z
          .object({
            criterionId: z.string().trim().min(1).max(100),

            score: z.number().finite().min(0).max(100),

            explanation: z.string().trim().min(1).max(2000),

            evidence: z.array(z.string().trim().min(1).max(1000)).max(10),

            verdict: z.enum([
              "VERIFIED",
              "UNSUPPORTED",
              "CONTRADICTORY",
              "POTENTIAL_VIOLATION",
              "INSUFFICIENT_EVIDENCE",
            ]),
          })
          .strict(),
      )
      .min(1)
      .max(100)
      .refine(
        (criteria) =>
          new Set(criteria.map((item) => item.criterionId)).size ===
          criteria.length,
        {
          message: "Duplicate criterion IDs are not allowed.",
        },
      ),
  })
  .strict();

export type EvaluationResponse = z.infer<typeof EvaluationResponseSchema>;
