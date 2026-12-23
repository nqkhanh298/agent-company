import { randomUUID } from 'node:crypto';
import { boundedText } from './studio.js';

export const organizationRoles = [
  'COO',
  'CTO',
  'CPO',
  'CFO',
  'HR',
  'Tech Lead',
  'FE',
  'BE',
  'DevOps',
  'PM',
  'BA',
  'Designer',
  'QA',
  'Reviewer'
];

export function initialOrganization(profiles, active) {
  const departments = ['Executive', 'Engineering', 'Product', 'Quality', 'Finance', 'People'].map(
    (name) => ({ id: name.toLowerCase(), name, responsibilities: name + ' operations' })
  );
  const groups = {
    Executive: ['COO', 'CTO', 'CPO'],
    Engineering: ['Tech Lead', 'FE', 'BE', 'DevOps'],
    Product: ['PM', 'BA', 'Designer'],
    Quality: ['QA', 'Reviewer'],
    Finance: ['CFO'],
    People: ['HR']
  };
  const supervisors = {
    'Tech Lead': 'CTO',
    FE: 'Tech Lead',
    BE: 'Tech Lead',
    DevOps: 'CTO',
    PM: 'CPO',
    BA: 'CPO',
    Designer: 'CPO',
    QA: 'COO',
    Reviewer: 'COO'
  };
  const responsibilities = {
    COO: 'Coordinate missions, priorities and delivery',
    CTO: 'Guide technical strategy and architecture',
    CPO: 'Guide product strategy and requirements',
    CFO: 'Advise on budgets and spending',
    HR: 'Maintain staffing and employee records',
    'Tech Lead': 'Coordinate engineering implementation',
    FE: 'Implement frontend and user experience',
    BE: 'Implement backend services and data persistence',
    DevOps: 'Maintain infrastructure and deployment guidance',
    PM: 'Define requirements and integration contracts',
    BA: 'Analyze business requirements',
    Designer: 'Design user experiences and interfaces',
    QA: 'Verify integrated behavior and report defects',
    Reviewer: 'Independently review integrated changes and evidence'
  };
  const positions = Object.entries(groups).flatMap(([name, roles]) =>
    roles.map((role) => ({
      id: 'position-' + role,
      name: role,
      departmentId: name.toLowerCase(),
      role,
      responsibilities: responsibilities[role],
      authority: 'Advise and perform CEO-approved assignments',
      reportsToPositionId: supervisors[role] ? 'position-' + supervisors[role] : null
    }))
  );
  const employees = [];
  for (const role of ['COO', 'PM', 'FE', 'BE', 'QA', 'Reviewer']) {
    const profile = profiles.find((item) => item.id === active[role]);
    employees.push(
      employeeRecord(
        {
          name: role,
          positionId: 'position-' + role,
          managerId: ['QA', 'Reviewer'].includes(role) ? 'employee-COO' : null,
          profileId: profile?.id,
          skills: profile?.skills,
          instructions: profile?.instructions,
          model: profile?.model,
          runtime: profile?.runtime
        },
        null,
        { departments, positions, employees },
        profiles,
        'employee-' + role
      )
    );
  }
  return { schemaVersion: 1, departments, positions, employees, roles: organizationRoles };
}

export function departmentRecord(input, existing) {
  const value = { ...existing, ...input };
  return {
    id: existing?.id || randomUUID(),
    name: boundedText(value.name, 80, true),
    responsibilities: boundedText(value.responsibilities ?? '', 4000)
  };
}

export function positionRecord(input, existing, state) {
  const value = { ...existing, ...input };
  const id = existing?.id || randomUUID();
  if (!state.departments.some((item) => item.id === value.departmentId))
    throw Error('Department not found');
  if (!organizationRoles.includes(value.role)) throw Error('Invalid role');
  if (
    existing &&
    existing.role !== value.role &&
    state.employees.some((item) => item.positionId === existing.id)
  )
    throw Error('Cannot change role of an occupied position');
  const reportsToPositionId = value.reportsToPositionId || null;
  const visited = new Set([id]);
  let supervisorId = reportsToPositionId;
  while (supervisorId) {
    if (visited.has(supervisorId)) throw Error('Position reporting relationship cycle');
    visited.add(supervisorId);
    const supervisor = state.positions.find((item) => item.id === supervisorId);
    if (!supervisor) throw Error('Manager position not found');
    supervisorId = supervisor.reportsToPositionId;
  }
  return {
    id,
    departmentId: value.departmentId,
    role: value.role,
    name: boundedText(value.name, 80, true),
    responsibilities: boundedText(value.responsibilities ?? '', 4000),
    authority: boundedText(value.authority ?? '', 4000),
    reportsToPositionId
  };
}

export function employeeRecord(
  input,
  existing,
  state,
  profiles,
  id = existing?.id || randomUUID()
) {
  const value = { ...existing, ...input };
  const position = state.positions.find((item) => item.id === value.positionId);
  if (!position) throw Error('Position not found');
  if (existing?.status === 'retired') throw Error('Employee is retired');
  const profile = profiles.find((item) => item.id === value.profileId);
  if (value.profileId && profile?.role !== position.role)
    throw Error('Invalid profile for position');
  if (profile && existing?.profileId !== profile.id) {
    for (const field of ['skills', 'instructions', 'model', 'runtime']) {
      value[field] = input[field] ?? profile[field];
    }
  }
  const managerId = value.managerId || null;
  if (managerId) {
    let manager = state.employees.find((item) => item.id === managerId);
    if (!manager || manager.status !== 'active') throw Error('Active manager not found');
    const visited = new Set([id]);
    while (manager) {
      if (visited.has(manager.id)) throw Error('Reporting relationship cycle');
      visited.add(manager.id);
      manager = state.employees.find((item) => item.id === manager.managerId);
    }
  }
  const runtime = value.runtime || profile?.runtime || 'codex';
  if (!['codex', 'claude', 'gemini'].includes(runtime)) throw Error('Unknown runtime');
  const model = boundedText(value.model ?? profile?.model ?? '', 100);
  if (model && !/^[a-zA-Z0-9][a-zA-Z0-9._:/-]*$/.test(model)) throw Error('Invalid model');
  return {
    id,
    name: boundedText(value.name, 80, true),
    positionId: position.id,
    managerId,
    status: 'active',
    hiredAt: existing?.hiredAt || new Date().toISOString(),
    retiredAt: null,
    profileId: profile?.id ?? null,
    seniority: boundedText(value.seniority ?? '', 80),
    appearance: boundedText(value.appearance ?? '', 2000),
    skills: boundedText(value.skills ?? profile?.skills ?? '', 2000),
    instructions: boundedText(value.instructions ?? profile?.instructions ?? '', 8000),
    communicationStyle: boundedText(value.communicationStyle ?? '', 2000),
    model,
    runtime
  };
}

export function employeeView(employee, state) {
  const position = state.positions.find((item) => item.id === employee.positionId);
  return { ...employee, role: position.role, departmentId: position.departmentId };
}
