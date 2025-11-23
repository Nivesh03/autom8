import { PAGINATION } from "@/config/constants";
import { db } from "@/db/drizzle";
import { connection, node, workflow } from "@/db/schema";
import { sendWorkflowExecution } from "@/inngest/utils";

import {
  createTRPCRouter,
  premiumProcedure,
  protectedProcedure,
} from "@/trpc/init";
import { NodeType } from "@/types";
import type { Edge, Node } from "@xyflow/react";
import { and, count, desc, eq, ilike } from "drizzle-orm";
import { generateSlug } from "random-word-slugs";
import z from "zod";

export const workflowsRouter = createTRPCRouter({
  execute: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const [workflowData] = await db
        .select()
        .from(workflow)
        .where(
          and(eq(workflow.id, input.id), eq(workflow.userId, ctx.auth.user.id))
        );
      if (!workflowData) throw new Error("Workflow not found");
      await sendWorkflowExecution({
        workflowId: input.id,
      });
      return workflowData;
    }),
  create: premiumProcedure.mutation(async ({ ctx }) => {
    return await db.transaction(async (tx) => {
      const [workflowData] = await tx
        .insert(workflow)
        .values({
          name: generateSlug(3),
          userId: ctx.auth.user.id,
        })
        .returning();
      console.log(workflowData);
      await tx.insert(node).values({
        type: NodeType.INITIAL,
        position: { x: 0, y: 0 },
        name: NodeType.INITIAL,
        workflowId: workflowData.id,
      });
      return workflowData;
    });
  }),
  remove: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const [data] = await db
        .delete(workflow)
        .where(
          and(eq(workflow.id, input.id), eq(workflow.userId, ctx.auth.user.id))
        )
        .returning();
      return data;
    }),
  update: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        nodes: z.array(
          z.object({
            id: z.string(),
            type: z.string().nullish(),
            position: z.object({ x: z.number(), y: z.number() }),
            data: z.record(z.string(), z.any().optional()),
          })
        ),
        edges: z.array(
          z.object({
            source: z.string(),
            target: z.string(),
            sourceHandle: z.string().nullish(),
            targetHandle: z.string().nullish(),
          })
        ),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { edges, id, nodes } = input;
      const workflowData = await db.query.workflow.findFirst({
        where: and(eq(workflow.id, id), eq(workflow.userId, ctx.auth.user.id)),
      });
      if (!workflowData) throw new Error("Workflow not found");
      return await db.transaction(async (tx) => {
        await tx.delete(node).where(eq(node.workflowId, id));
        await tx.insert(node).values(
          nodes.map((node) => ({
            id: node.id,
            workflowId: id,
            name: node.type || "unknown",
            type: node.type as NodeType,
            position: node.position,
            data: node.data || {},
          }))
        );
        await tx.delete(connection).where(eq(connection.workflowId, id));
        await tx.insert(connection).values(
          edges.map((edge) => ({
            workflowId: id,
            fromNodeId: edge.source,
            toNodeId: edge.target,
            fromOutput: edge.sourceHandle || "main",
            toInput: edge.targetHandle || "main",
          }))
        );
        await tx
          .update(workflow)
          .set({
            updatedAt: new Date(),
          })
          .where(eq(workflow.id, id));
        return workflowData;
      });
    }),
  updateName: protectedProcedure
    .input(z.object({ id: z.string(), name: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const [data] = await db
        .update(workflow)
        .set({
          name: input.name,
        })
        .where(
          and(eq(workflow.id, input.id), eq(workflow.userId, ctx.auth.user.id))
        )
        .returning();

      if (!data) throw new Error("Workflow not found");
      return data;
    }),
  getOne: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const workflowData = await db.query.workflow.findFirst({
        where: and(
          eq(workflow.id, input.id),
          eq(workflow.userId, ctx.auth.user.id)
        ),
        with: {
          nodes: true,
          connections: true,
        },
      });
      if (!workflowData) throw new Error("Workflow not found");
      const nodes: Node[] = workflowData.nodes.map((node) => ({
        id: node.id,
        type: node.type,
        data: (node.data as Record<string, unknown>) || {},
        position: node.position as { x: number; y: number },
      }));

      const edges: Edge[] = workflowData.connections.map((connection) => ({
        id: connection.id,
        source: connection.fromNodeId,
        target: connection.toNodeId,
        sourceHandle: connection.fromOutput,
        targetHandle: connection.toInput,
      }));

      return {
        id: workflowData.id,
        name: workflowData.name,
        nodes,
        edges,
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
    .query(async ({ ctx, input: { page, pageSize, search } }) => {
      const [items, [totalCount]] = await Promise.all([
        db.query.workflow.findMany({
          limit: pageSize,
          offset: (page - 1) * pageSize,
          where: and(
            eq(workflow.userId, ctx.auth.user.id),
            ilike(workflow.name, `%${search}%`)
          ),
          orderBy: desc(workflow.updatedAt),
        }),
        db
          .select({ count: count() })
          .from(workflow)
          .where(ilike(workflow.name, `%${search}%`)),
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
