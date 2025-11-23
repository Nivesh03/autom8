import { getExecutorType } from '@/features/executions/lib/executor-registry'
import { NonRetriableError } from 'inngest'
import { anthropicChannel } from './channels/anthropic'
import { geminiChannel } from './channels/gemini'
import { googleFormTriggerChannel } from './channels/google-form-trigger'
import { httpRequestChannel } from './channels/http-request'
import { manualTriggerChannel } from './channels/manual-trigger'
import { openaiChannel } from './channels/openai'
import { stripeTriggerChannel } from './channels/stripe-trigger'
import { inngest } from './client'
import { topologicalSort } from './utils'
import { ExecutionStatus } from '@/types'
import { db } from '@/db/drizzle'
import { execution, workflow } from '@/db/schema'
import { eq } from 'drizzle-orm'

export const executeWorkflow = inngest.createFunction(
  {
    id: 'execute-workflow',
    retries: process.env.NODE_ENV === 'production' ? 3 : 0,
    onFailure: async ({ event }) => {
      return db.update(execution).set({
        status: ExecutionStatus.FAILED,
        error: event.data.error.message,
        errorStack: event.data.error.stack,
      }).where(eq(execution.inngestEventId, event.data.event.id!))
    },
  },
  {
    event: 'workflows/execute.workflow',
    channels: [
      httpRequestChannel(),
      manualTriggerChannel(),
      googleFormTriggerChannel(),
      stripeTriggerChannel(),
      geminiChannel(),
      openaiChannel(),
      anthropicChannel(),
    ],
  },
  async ({ event, step, publish }) => {
    const inngestEventId = event.id
    const workflowId = event.data.workflowId
    if (!workflowId || !inngestEventId) {
      throw new NonRetriableError('Event Id and Workflow Id are required')
    }
    await step.run('create-execution', async () => {
      return db.insert(execution).values({
        workflowId,
        inngestEventId,
      })
    })
    const sortedNodes = await step.run('prepare-workflow', async () => {
      const workflowData = await db.query.workflow.findFirst({
        where: (eq(workflow.id, workflowId)),
        with: {
          nodes: true,
          connections: true,
        },
      })
      if (!workflowData) {
        throw new NonRetriableError('Workflow not found')
      }
      return topologicalSort(workflowData.nodes, workflowData.connections)
    })
    const userId = await step.run('find-user-id', async () => {
      const workflowData = await db.query.workflow.findFirst({
        where: (eq(workflow.id, workflowId)),
        columns: {
          userId: true,
        },
      })
      if (!workflowData) {
        throw new NonRetriableError('Workflow not found')
      }
      return workflowData.userId
    })
    let context = event.data.initialData || {}
    for (const node of sortedNodes) {
      if (node.type === 'INITIAL') continue
      const executor = getExecutorType(node.type)
      context = await executor({
        data: node.data as Record<string, unknown>,
        nodeId: node.id,
        context,
        step,
        publish,
        userId,
      })
    }
    await step.run('update-execution', async () => {
      return db.update(execution).set({
        status: ExecutionStatus.SUCCESS,
        completedAt: new Date(),
        output: context,
      }).where(eq(execution.inngestEventId, inngestEventId))
    })
    return {
      workflowId,
      result: context,
    }
  },
)
