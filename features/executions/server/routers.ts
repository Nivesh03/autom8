import { PAGINATION } from "@/config/constants";
import { db } from "@/db/drizzle";
import { execution, workflow } from "@/db/schema";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";
import { and, count, desc, eq } from "drizzle-orm";
import z from "zod";

export const executionsRouter = createTRPCRouter({
  getOne: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const [executionData] = await db
        .select({
          executionData: execution,
          workflowId: workflow.id,
          workflowName: workflow.name,
        })
        .from(execution)
        .leftJoin(workflow, eq(execution.workflowId, workflow.id))
        .where(
          and(eq(execution.id, input.id), eq(workflow.userId, ctx.auth.user.id))
        );
      if (!executionData) throw new Error("Execution not found");
      return {
        ...executionData.executionData,
        workflow: {
          id: executionData.workflowId,
          name: executionData.workflowName,
        },
      };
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
    .query(async ({ ctx, input: { page, pageSize } }) => {
      const [items, [totalCount]] = await Promise.all([
        db.query.execution.findMany({
          offset: (page - 1) * pageSize,
          limit: pageSize,
          orderBy: desc(execution.startedAt),
          with: {
            workflow: {
              columns: { id: true, name: true },
            },
          },
        }),
        db
          .select({ count: count() })
          .from(execution)
          .innerJoin(workflow, eq(execution.workflowId, workflow.id))
          .where(eq(workflow.userId, ctx.auth.user.id)),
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
});
