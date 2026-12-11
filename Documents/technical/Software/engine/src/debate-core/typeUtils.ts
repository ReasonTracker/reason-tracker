import { z } from "zod";

export const idSchema = z.string().min(12).regex(/\S/, "ID cannot be blank.");

export type CreateWithOptionalId<T extends { id: unknown }> = Omit<T, "id"> & { id?: T["id"] };

export type PatchWithRequiredId<T extends { id: unknown; }> = {
	[K in Exclude<keyof T, "id">]?: {} extends Pick<T, K> ? T[K] | null : T[K]
} & { id: T["id"] };
