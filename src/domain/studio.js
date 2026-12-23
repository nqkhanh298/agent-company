import { resolve } from 'node:path';
import { agents, AgentRole } from './agents.js';

/**
 * @typedef {object} SpecialistProfile
 * @property {string} id
 * @property {string} role
 * @property {string} name
 * @property {string} model
 * @property {string} [runtime]
 * @property {string} instructions
 * @property {string} skills
 * @property {{input: number, cachedInput: number, output: number}|null} rates USD per million tokens.
 */

export const specialistRoles = agents
  .map(([role]) => role)
  .filter((role) => role !== AgentRole.COO);

export function defaultProfiles() {
  return agents
    .filter(([role]) => specialistRoles.includes(role))
    .map(([role]) => ({
      id: 'default-' + role,
      role,
      name: role,
      instructions: '',
      skills: '',
      model: '',
      runtime: 'codex',
      rates: null
    }));
}

export function boundedText(value, limit, required = false) {
  if (typeof value !== 'string' || value.length > limit || (required && !value.trim())) {
    throw new Error('Invalid text (maximum ' + limit + ' characters)');
  }
  return value.trim();
}

export function validateProfile(input) {
  if (!specialistRoles.includes(input.role)) throw new Error('Invalid specialist role');
  const model = boundedText(input.model || '', 100);
  const runtime = input.runtime || 'codex';
  if (!['codex', 'claude', 'gemini'].includes(runtime)) throw new Error('Unknown runtime');
  if (model && !/^[a-zA-Z0-9][a-zA-Z0-9._:/-]*$/.test(model)) throw new Error('Invalid model');
  let rates = null;
  if (input.rates != null) {
    if (!model) throw new Error('Select an explicit model before setting rates');
    rates = {};
    for (const key of ['input', 'cachedInput', 'output']) {
      const value = input.rates[key];
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
        throw new Error('Invalid USD rate');
      }
      rates[key] = value;
    }
  }
  return {
    role: input.role,
    name: boundedText(input.name, 80, true),
    instructions: boundedText(input.instructions || '', 8000),
    skills: boundedText(input.skills || '', 2000),
    model,
    runtime,
    rates
  };
}

export function projectKey(project) {
  const path = resolve(project);
  return process.platform === 'win32' ? path.toLowerCase() : path;
}

export function memoryApplies(note, mission, task) {
  switch (note.scope) {
    case 'company':
      return true;
    case 'project':
      return note.target === projectKey(mission.project);
    case 'employee':
      return note.target === task.employeeId;
    case 'agent':
      return note.target === task.profile?.id;
    case 'mission':
      return note.target === mission.id;
    default:
      return false;
  }
}
