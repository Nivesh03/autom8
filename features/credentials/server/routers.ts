import { PAGINATION } from "@/config/constants";
import { db } from "@/db/drizzle";
import { credential } from "@/db/schema";
import { encrypt } from "@/lib/encryption";
import {
  createTRPCRouter,
  premiumProcedure,
  protectedProcedure,
} from "@/trpc/init";
import { CredentialType } from "@/types";
import { and, count, desc, eq, ilike } from "drizzle-orm";
import z from "zod";

export const credentialsRouter = createTRPCRouter({
  create: premiumProcedure
    .input(
      z.object({
        name: z.string().min(1, "name is required"),
        type: z.enum(CredentialType),
        value: z.string().min(1, "value is required"),
      })
    )
    .mutation(async ({ ctx, input: { name, type, value } }) => {
      const [data] = await db
        .insert(credential)
        .values({
          userId: ctx.auth.user.id,
          name,
          type,
          value: encrypt(value),
        })
        .returning();
      if (!data) throw new Error("Credential not found");
      return data;
    }),
  remove: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const [data] = await db
        .delete(credential)
        .where(
          and(
            eq(credential.id, input.id),
            eq(credential.userId, ctx.auth.user.id)
          )
        )
        .returning();
      if (!data) throw new Error("Credential not found");
      return data;
    }),
  update: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().min(1, "name is required"),
        type: z.enum(CredentialType),
        value: z.string().min(1, "value is required"),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { id, name, type, value } = input;
      const [data] = await db
        .update(credential)
        .set({
          name,
          type,
          value: encrypt(value),
        })
        .where(
          and(eq(credential.id, id), eq(credential.userId, ctx.auth.user.id))
        )
        .returning();
      if (!data) throw new Error("Credential not found");
      return data;
    }),
  getOne: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const [data] = await db
        .select()
        .from(credential)
        .where(
          and(
            eq(credential.id, input.id),
            eq(credential.userId, ctx.auth.user.id)
          )
        );
      if (!data) throw new Error("Credential not found");
      return data;
    }),
  getMany: protectedProcedure
    .input(
      z.object({
        page: z.number().default(PAGINATION.DEFAULT_PAGE),
        pageSize: z
          .number()
          .min(PAGINATION.MIN_PAGE_SIZE)
          .max(PAGINATION.MAX_PAGE_SIZE)
          .default(PAGINATION.DEFAULT_PAGE_SIZE),
        search: z.string().default(""),
      })
    )
    .query(async ({ ctx, input: { page, pageSize, search } }) => {
      const [items, [totalCount]] = await Promise.all([
        db
          .select()
          .from(credential)
          .where(
            and(
              eq(credential.userId, ctx.auth.user.id),
              ilike(credential.name, `%${search}%`)
            )
          )
          .limit(pageSize)
          .offset((page - 1) * pageSize),
        db
          .select({ count: count() })
          .from(credential)
          .where(
            and(
              eq(credential.userId, ctx.auth.user.id),
              ilike(credential.name, `%${search}%`)
            )
          ),
      ]);
      const totalPages = Math.ceil(totalCount.count / pageSize);
      const hasNextPage = page < totalPages;
      const hasPrevPage = page > 1;

      return {
        items,
        page,
        pageSize,
        totalCount,
        totalPages,
        hasNextPage,
        hasPrevPage,
      };
    }),
  getByType: protectedProcedure
    .input(
      z.object({
        type: z.enum(CredentialType),
      })
    )
    .query(({ ctx, input: { type } }) => {
      return db
        .select()
        .from(credential)
        .where(
          and(
            eq(credential.type, type),
            eq(credential.userId, ctx.auth.user.id)
          )
        )
        .orderBy(desc(credential.updatedAt));
    }),
});
