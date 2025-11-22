import { relations } from 'drizzle-orm'
import {
  boolean,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'

export const NodeType = pgEnum('node_type', [
  'INITIAL',
  'MANUAL_TRIGGER',
  'HTTP_REQUEST',
  'GOOGLE_FORM_TRIGGER',
  'STRIPE_TRIGGER',
  'ANTHROPIC',
  'OPENAI',
  'GEMINI',
])

export const ExecutionStatus = pgEnum('execution_status', [
  'RUNNING',
  'SUCCESS',
  'FAILED',
])

export const CredentialType = pgEnum('credential_type', [
  'GEMINI',
  'OPENAI',
  'ANTHROPIC',
])

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').default(false).notNull(),
  image: text('image'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
})

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expires_at').notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
})

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at'),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
})

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
})

export const workflow = pgTable('workflow', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text().notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
})

export const node = pgTable('node', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  workflowId: uuid('workflow_id')
    .notNull()
    .references(() => workflow.id, { onDelete: 'cascade' }),
  type: NodeType('type'),
  position: jsonb('position').notNull(),
  data: jsonb('data').notNull().default('{}'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
})

export const connection = pgTable('connection', {
  id: uuid('id').primaryKey().defaultRandom(),
  workflowId: uuid('workflow_id')
    .notNull()
    .references(() => workflow.id, { onDelete: 'cascade' }),
  fromNodeId: uuid('from_node_id')
    .notNull()
    .references(() => node.id, { onDelete: 'cascade' }),
  toNodeId: uuid('to_node_id')
    .notNull()
    .references(() => node.id, { onDelete: 'cascade' }),
  fromOutput: text('from_output').notNull().default('main'),
  toInput: text('to_input').notNull().default('main'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
})

export const execution = pgTable('execution', {
  id: uuid('id').primaryKey().defaultRandom(),
  workflowId: uuid('workflow_id')
    .notNull()
    .references(() => workflow.id, { onDelete: 'cascade' }),
  inngestEventId: text('inngest_event_id').notNull().unique(),
  error: text('error'),
  errorStack: text('error_stack'),
  output: jsonb('output'),
  status: ExecutionStatus('status').default('RUNNING'),
  startedAt: timestamp('created_at').defaultNow().notNull(),
  completedAt: timestamp('updated_at'),
})

export const userRelations = relations(user, ({ many }) => ({
  workflows: many(workflow),
}))

export const workflowRelations = relations(workflow, ({ one, many }) => ({
  user: one(user, {
    fields: [workflow.userId],
    references: [user.id],
  }),
  nodes: many(node),
  connections: many(connection),
  executions: many(execution),
}))

export const nodeRelations = relations(node, ({ one, many }) => ({
  workflow: one(workflow, {
    fields: [node.workflowId],
    references: [workflow.id],
  }),
  connections: many(connection),
}))

export const connectionRelations = relations(connection, ({ one }) => ({
  workflow: one(workflow, {
    fields: [connection.workflowId],
    references: [workflow.id],
  }),
  fromNode: one(node, {
    fields: [connection.fromNodeId],
    references: [node.id],
  }),
  toNode: one(node, {
    fields: [connection.toNodeId],
    references: [node.id],
  }),
}))

export const executionRelations = relations(execution, ({ one }) => ({
  workflow: one(workflow, {
    fields: [execution.workflowId],
    references: [workflow.id],
  }),
}))
