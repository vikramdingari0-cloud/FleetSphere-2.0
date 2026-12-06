import { z } from 'zod';

const coordPointSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

export const calculateRouteSchema = z.object({
  origin: coordPointSchema,
  destination: coordPointSchema,
  waypoints: z.array(coordPointSchema).optional().default([]),
});
