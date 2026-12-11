import { z } from "zod";

export const generateQrRequestSchema = z.object({
  sessionId: z.string().uuid(),
});

export const qrLocationSchema = z
  .object({
    latitude: z.number().finite().min(-90).max(90),
    longitude: z.number().finite().min(-180).max(180),
    accuracy: z.number().finite().positive().max(100_000),
  })
  .strict();

export const qrCheckInRequestSchema = z
  .object({
    payload: z
      .string()
      .trim()
      .min(10, "Invalid QR code payload")
      .max(512, "QR code payload exceeds maximum length"),
    location: qrLocationSchema,
  })
  .strict();

export type QrLocationInput = z.infer<typeof qrLocationSchema>;
export type QrCheckInRequestInput = z.infer<typeof qrCheckInRequestSchema>;
