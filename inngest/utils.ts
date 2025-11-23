import { inngest } from '@/inngest/client'
import type { Connection, Node } from '@/db/schema'
import { createId } from '@paralleldrive/cuid2'
import toposort from 'toposort'
export const topologicalSort = (
  nodes: Node[],
  connections: Connection[],
): Node[] => {
  if (connections.length === 0) return nodes

  const edges: [string, string][] = connections.map(
    ({ fromNodeId, toNodeId }) => [fromNodeId, toNodeId],
  )
  const connectedNodeIds = new Set<string>()
  for (const conn of connections) {
    connectedNodeIds.add(conn.fromNodeId)
    connectedNodeIds.add(conn.toNodeId)
  }

  for (const node of nodes) {
    if (!connectedNodeIds.has(node.id)) {
      edges.push([node.id, node.id])
    }
  }
  let sortedNodeIds: string[]
  try {
    sortedNodeIds = toposort(edges)
    sortedNodeIds = [...new Set(sortedNodeIds)]
  } catch (error) {
    if (error instanceof Error && error.message.includes('Cyclic')) {
      console.error(error.message)
      throw new Error('Workflow contains a cycle')
    }
    throw error
  }

  const nodeMap = new Map(nodes.map((n) => [n.id, n]))
  return sortedNodeIds.map((id) => nodeMap.get(id)!).filter(Boolean)
}

export const sendWorkflowExecution = async (data: {
  workflowId: string
  [key: string]: unknown
}) => {
  await inngest.send({
    name: 'workflows/execute.workflow',
    data,
    id: createId(),
  })
}
