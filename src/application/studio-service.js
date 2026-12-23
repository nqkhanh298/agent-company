import { randomUUID } from 'node:crypto';
import {
  defaultProfiles,
  validateProfile,
  boundedText,
  projectKey,
  memoryApplies
} from '../domain/studio.js';
import { builtInTemplates, validateTemplate } from '../domain/operations.js';

export class StudioService {
  constructor(repository, missions) {
    this.repository = repository;
    this.missions = missions;
  }

  profileState() {
    const saved = this.repository.list('profile');
    const profiles = [
      ...defaultProfiles().filter((profile) => !saved.some(({ id }) => id === profile.id)),
      ...saved
    ];
    const active = Object.fromEntries(
      this.repository.list('active').map(({ id, profileId }) => [id, profileId])
    );
    for (const profile of defaultProfiles()) active[profile.role] ||= profile.id;
    return { profiles, active };
  }

  state() {
    return {
      ...this.profileState(),
      memories: this.repository.list('memory'),
      templates: this.templates()
    };
  }

  templates() {
    return [...builtInTemplates, ...this.repository.list('template')];
  }

  template(id) {
    if (!id || id === 'auto') return null;
    const template = this.templates().find((item) => item.id === id);
    if (!template) throw new Error('Team template not found');
    return template;
  }

  saveTemplate(input) {
    const existing = this.repository.list('template').find(({ id }) => id === input.id);
    if (input.id && !existing) throw new Error('Custom team template not found');
    const template = validateTemplate(input, this.profileState().profiles);
    this.repository.save('template', { ...template, id: existing?.id || randomUUID() });
    return this.state();
  }

  saveProfile(input) {
    const profile = validateProfile(input);
    const existing = this.state().profiles.find(({ id }) => id === input.id);
    if (input.id && (!existing || existing.role !== profile.role))
      throw new Error('Invalid profile');
    const saved = { ...profile, id: existing?.id || randomUUID() };
    this.repository.save('profile', saved);
    this.organization?.syncProfile(saved);
    return this.state();
  }

  activateProfile(id) {
    const profile = this.state().profiles.find((item) => item.id === id);
    if (!profile) throw new Error('Profile not found');
    this.repository.save('active', { id: profile.role, profileId: id });
    this.organization?.syncProfile(profile, true);
    return this.state();
  }

  assignProfiles(mission) {
    if (this.organization) this.organization.assign(mission);
    const { profiles, active } = this.profileState();
    for (const task of mission.tasks) {
      const id = mission.teamTemplate?.profiles[task.role] || active[task.role];
      task.profile ||= profiles.find((profile) => profile.id === id);
    }
  }

  saveMemory(input) {
    const { scope } = input;
    const state = this.state();
    let target = '';
    if (scope === 'project') {
      const mission = this.missions.get(input.target);
      target = projectKey(mission.project);
    } else if (scope === 'mission') {
      target = this.missions.get(input.target).id;
    } else if (scope === 'employee') {
      if (!this.organization?.state().employees.some(({ id }) => id === input.target))
        throw Error('Employee not found');
      target = input.target;
    } else if (scope === 'agent') {
      if (!state.profiles.some(({ id }) => id === input.target))
        throw new Error('Profile not found');
      target = input.target;
    } else if (scope !== 'company') {
      throw new Error('Invalid memory scope');
    }
    const existing = state.memories.find(({ id }) => id === input.id);
    if (input.id && !existing) throw new Error('Memory not found');
    this.repository.save('memory', {
      id: existing?.id || randomUUID(),
      scope,
      target,
      text: boundedText(input.text, 4000, true),
      updated: new Date().toISOString()
    });
    return this.state();
  }

  deleteMemory(id) {
    this.repository.delete('memory', id);
    return this.state();
  }

  memoriesFor(mission, task) {
    const notes = this.repository
      .list('memory')
      .filter((note) => memoryApplies(note, mission, task));
    const history = this.missions
      .list()
      .filter(
        (candidate) =>
          candidate.status === 'Accepted' &&
          candidate.id !== mission.id &&
          projectKey(candidate.project) === projectKey(mission.project)
      )
      .slice(0, 5)
      .map((candidate) => ({
        id: 'accepted-' + candidate.id,
        scope: 'project',
        text: (
          'Accepted mission: ' +
          candidate.goal +
          '\nPublished files: ' +
          candidate.files.join(', ')
        ).slice(0, 4000)
      }));
    return [...notes, ...history];
  }
}
