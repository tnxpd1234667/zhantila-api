import { z } from "zod";

const getDeletedUsersSchema = z.preprocess(
  (value) => {
    if (typeof value === "string") {
      if (value === "true") return true;
      if (value === "false") return false;
    }

    return value;
  },
  z.boolean().default(false),
);

export const getOneUserSchema = z.object({
  id: z.uuid(),
  getDeletedUsers: getDeletedUsersSchema,
});

export const getAllUsersSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().max(100).optional(),
  order: z.enum(["asc", "desc"]).default("desc"),
  location_id: z.uuid().optional(),
  getDeletedUsers: getDeletedUsersSchema,
});

export type GetOneUser = z.infer<typeof getOneUserSchema>;
export type GetAllUsers = z.infer<typeof getAllUsersSchema>;
