export const NodeType = {
  INITIAL: 'INITIAL',
  MANUAL_TRIGGER: 'MANUAL_TRIGGER',
  HTTP_REQUEST: 'HTTP_REQUEST',
  GOOGLE_FORM_TRIGGER: 'GOOGLE_FORM_TRIGGER',
  STRIPE_TRIGGER: 'STRIPE_TRIGGER',
  ANTHROPIC: 'ANTHROPIC',
  OPENAI: 'OPENAI',
  GEMINI: 'GEMINI'
} as const

export type NodeType = (typeof NodeType)[keyof typeof NodeType]


export const ExecutionStatus = {
  RUNNING: 'RUNNING',
  SUCCESS: 'SUCCESS',
  FAILED: 'FAILED'
} as const

export type ExecutionStatus = (typeof ExecutionStatus)[keyof typeof ExecutionStatus]


export const CredentialType = {
  GEMINI: 'GEMINI',
  OPENAI: 'OPENAI',
  ANTHROPIC: 'ANTHROPIC'
} as const

export type CredentialType = (typeof CredentialType)[keyof typeof CredentialType]
