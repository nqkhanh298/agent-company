import {
  initialOrganization,
  departmentRecord,
  positionRecord,
  employeeRecord,
  employeeView
} from '../domain/organization.js';
import { projectKey } from '../domain/studio.js';

const closed = new Set(['Accepted', 'Cancelled']);

export class OrganizationService {
  constructor(repository, studio, missions) {
    this.repository = repository;
    this.studio = studio;
    this.missions = missions;
    repository.transaction(() => {
      if (repository.get()) return;
      const { profiles, active } = studio.profileState();
      const state = initialOrganization(profiles, active);
      repository.save(state);
      for (const mission of missions.list()) {
        for (const task of [...mission.tasks, ...(mission.collaborations || [])]) {
          const employee = state.employees.find((item) => item.id === 'employee-' + task.role);
          if (!employee || task.employeeId) continue;
          task.employeeId = employee.id;
          task.employeeSnapshot = {
            ...employeeView(employee, state),
            ...(task.profile
              ? {
                  profileId: task.profile.id,
                  model: task.profile.model,
                  runtime: task.profile.runtime,
                  skills: task.profile.skills,
                  instructions: task.profile.instructions
                }
              : {})
          };
          for (const run of task.runs || []) {
            run.employeeId ||= employee.id;
            run.employeeSnapshot ||= { ...task.employeeSnapshot };
            if (run.profile) {
              Object.assign(run.employeeSnapshot, {
                profileId: run.profile.id,
                model: run.profile.model,
                runtime: run.profile.runtime,
                skills: run.profile.skills,
                instructions: run.profile.instructions
              });
            }
          }
        }
        missions.save(mission);
      }
    });
  }

  state() {
    const state = this.repository.get();
    const missions = this.missions.list();
    return {
      ...state,
      employees: state.employees.map((employee) => ({
        ...employeeView(employee, state),
        assignments: missions.flatMap((mission) =>
          [...mission.tasks, ...(mission.collaborations || [])]
            .filter((task) => task.employeeId === employee.id)
            .map((task) => ({
              missionId: mission.id,
              taskId: task.id,
              project: mission.project,
              status: task.status,
              missionStatus: mission.status
            }))
        )
      }))
    };
  }

  save(kind, input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('Invalid record');
    this.repository.transaction(() => {
      const state = this.repository.get();
      const existing = state[kind].find((item) => item.id === input.id);
      if (input.id != null && !existing) throw Error('Record not found');
      const record =
        kind === 'departments'
          ? departmentRecord(input, existing)
          : kind === 'positions'
            ? positionRecord(input, existing, state)
            : employeeRecord(input, existing, state, this.studio.profileState().profiles);
      if (
        kind === 'employees' &&
        existing &&
        employeeView(existing, state).role !== employeeView(record, state).role &&
        this.missions
          .list()
          .some(
            (mission) =>
              !closed.has(mission.status) &&
              [...mission.tasks, ...(mission.collaborations || [])].some(
                (task) => task.employeeId === existing.id
              )
          )
      ) {
        throw Error('Employee has open assignments in another role');
      }
      state[kind] = [...state[kind].filter((item) => item.id !== record.id), record];
      this.repository.save(state);
    });
    return this.state();
  }

  retire(id) {
    this.repository.transaction(() => {
      const state = this.repository.get();
      const employee = state.employees.find((item) => item.id === id);
      if (!employee) throw Error('Employee not found');
      if (employee.status === 'retired') return;
      if (state.employees.some((item) => item.managerId === id && item.status === 'active'))
        throw Error('Employee has active direct reports');
      employee.status = 'retired';
      employee.retiredAt = new Date().toISOString();
      this.repository.save(state);
    });
    return this.state();
  }

  assign(mission, tasks = mission.tasks) {
    const state = this.repository.get();
    const { profiles } = this.studio.profileState();
    const missions = this.missions
      .list()
      .filter((item) => item.id !== mission.id && !closed.has(item.status));
    for (const task of tasks) {
      const assigned = state.employees.find((employee) => employee.id === task.employeeId);
      if (
        task.employeeId &&
        (task.runs?.length || task.status === 'Done' || assigned?.status === 'active')
      )
        continue;
      const candidates = state.employees
        .map((employee) => employeeView(employee, state))
        .filter(
          (employee) =>
            employee.role === task.role &&
            employee.status === 'active' &&
            ![...mission.tasks, ...(mission.collaborations || [])].some(
              (other) => other.employeeId === employee.id && other.role !== task.role
            )
        );
      const load = (employee) =>
        missions.filter((item) => item.tasks.some((other) => other.employeeId === employee.id))
          .length;
      candidates.sort((a, b) => load(a) - load(b) || a.id.localeCompare(b.id));
      const employee = candidates[0];
      if (!employee) throw Error('No active employee for ' + task.role);
      const templateProfile = mission.teamTemplate?.profiles[task.role];
      const profile = profiles.find((item) => item.id === (templateProfile || employee.profileId));
      const replacing = !!task.employeeId;
      task.employeeId = employee.id;
      if (replacing || !task.profile)
        task.profile = {
          ...profile,
          id: profile?.id,
          role: task.role,
          name: profile?.name || employee.name,
          skills: employee.skills,
          instructions: employee.instructions,
          model: employee.model,
          rates: profile?.model === employee.model ? profile?.rates : null,
          runtime: employee.runtime
        };
      if (templateProfile && profile) task.profile = { ...profile };
      task.employeeSnapshot = {
        ...employee,
        project: projectKey(mission.project),
        profileId: task.profile.id ?? null,
        model: task.profile.model,
        runtime: task.profile.runtime,
        skills: task.profile.skills,
        instructions: task.profile.instructions
      };
    }
  }

  syncProfile(profile, activate = false) {
    const state = this.repository.get();
    let changed = false;
    for (const employee of state.employees) {
      if (employee.status !== 'active') continue;
      if (employeeView(employee, state).role !== profile.role) continue;
      if (
        employee.id !== 'employee-' + profile.role ||
        (!activate && employee.profileId !== profile.id)
      )
        continue;
      Object.assign(employee, {
        profileId: profile.id,
        skills: profile.skills,
        instructions: profile.instructions,
        runtime: profile.runtime,
        model: profile.model
      });
      changed = true;
    }
    if (changed) this.repository.save(state);
  }
}
