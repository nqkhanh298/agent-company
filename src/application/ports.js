/**
 * Structural contracts for dependency injection.
 * Adapters implement these contracts through ordinary JavaScript methods.
 *
 * @typedef {import('../domain/mission.js').Mission} Mission
 * @typedef {import('../domain/mission.js').FileChange} FileChange
 */

/**
 * @typedef {object} MissionRepositoryPort
 * @property {() => Mission[]} list
 * @property {(id: string) => Mission} get
 * @property {(mission: Mission) => void} save
 * @property {() => void} close
 */

/**
 * @typedef {object} RunWorkspace
 * @property {string} directory
 * @property {Record<string, string>} base
 */

/**
 * @typedef {object} MissionWorkspacePort
 * @property {(mission: Mission) => void} initialize
 * @property {(mission: Mission, runId: string) => RunWorkspace} createRunWorkspace
 * @property {(mission: Mission, workspace: RunWorkspace) => string[]} integrateRun
 * @property {(workspace: RunWorkspace) => void} verifyReadOnly
 * @property {(mission: Mission) => string[]} publish
 * @property {(mission: Mission) => string} fingerprint Identifier of the integrated file contents.
 * @property {(mission: Mission) => FileChange[]} report
 */

/**
 * @typedef {object} RuntimeEvent
 * @property {string} type
 * @property {string} [item]
 * @property {number} [exitCode]
 * @property {string} [threadId]
 * @property {object|null} [usage] Usage reported so far by the runtime.
 */

/**
 * @typedef {object} RuntimeOptions
 * @property {string} cwd
 * @property {string} prompt
 * @property {boolean} readonly
 * @property {string} [model] Optional model override.
 * @property {string} [runtime] Selected CLI adapter.
 * @property {{call: (name: string, args?: object) => unknown}} [communication] Run-scoped mailbox capability.
 * @property {AbortSignal} signal
 * @property {(event: RuntimeEvent) => void} onEvent
 */

/**
 * @callback AgentRuntime
 * @param {RuntimeOptions} options
 * @returns {Promise<{answer: string, usage: object|null}>}
 */

export {};
