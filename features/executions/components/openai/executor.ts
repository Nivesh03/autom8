import type { NodeExecutor } from '@/features/executions/types'
import { openaiChannel } from '@/inngest/channels/openai'
import { decrypt } from '@/lib/encryption'
import { createOpenAI } from '@ai-sdk/openai'
import { generateText } from 'ai'
import handlebars from 'handlebars'
import { NonRetriableError } from 'inngest'
import type { AVAILABLE_MODELS } from './openai-dialog'
import { and, eq } from 'drizzle-orm'
import { credential } from '@/db/schema'
import { db } from '@/db/drizzle'
handlebars.registerHelper('json', (context) => {
  const json = JSON.stringify(context, null, 2)
  return new handlebars.SafeString(json)
})

type OpenAiData = {
  variableName?: string
  credentialId?: string
  model?: (typeof AVAILABLE_MODELS)[number]
  userPrompt?: string
  systemPrompt?: string
}

export const openAiExecutor: NodeExecutor<OpenAiData> = async ({
  data,
  nodeId,
  context,
  step,
  publish,
  userId,
}) => {
  await publish(
    openaiChannel().status({
      nodeId,
      status: 'loading',
    }),
  )
  if (!data.variableName || !data.userPrompt || !data.credentialId) {
    await publish(
      openaiChannel().status({
        nodeId,
        status: 'error',
      }),
    )
    throw new NonRetriableError(
      'OpenAI Node: Missing properties. Variable name, user prompt, credentialId are required',
    )
  }
  const systemPrompt = data.systemPrompt
    ? handlebars.compile(data.systemPrompt)(context)
    : 'You are a helpful assistant.'
  const userPrompt = handlebars.compile(data.userPrompt)(context)
  const credentialData = await step.run('get-credential', () => {
    return db.query.credential.findFirst({
      where: and(eq(credential.id, data.credentialId!), eq(credential.userId, userId))
    })
  })
  if (!credentialData)
    throw new NonRetriableError('OpenAI Node: Credential not found')
  const openai = createOpenAI({
    apiKey: decrypt(credentialData.value),
  })

  try {
    const { steps } = await step.ai.wrap('openai-generate-text', generateText, {
      model: openai(data.model || 'gpt-4o'),
      system: systemPrompt,
      prompt: userPrompt,
    })
    const text =
      steps[0].content[0].type === 'text' ? steps[0].content[0].text : ''

    await publish(
      openaiChannel().status({
        nodeId,
        status: 'success',
      }),
    )
    return {
      ...context,
      [data.variableName]: {
        text,
      },
    }
  } catch (error) {
    await publish(
      openaiChannel().status({
        nodeId,
        status: 'error',
      }),
    )
    throw error
  }
}
