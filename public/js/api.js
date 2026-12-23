async function request(path, data) {
  const options = data
    ? {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      }
    : {};

  const response = await fetch(path, options);
  const result = await response.json();

  if (!response.ok) throw new Error(result.error);
  return result;
}

export const missionApi = {
  organization() {
    return request('/api/organization');
  },
  saveOrganization(kind, input) {
    return request('/api/organization/' + kind, input);
  },
  executive(input) {
    return request('/api/executive', input);
  },
  studio() {
    return request('/api/studio');
  },
  saveProfile(input) {
    return request('/api/studio/profiles', input);
  },
  activateProfile(id) {
    return request('/api/studio/activate', { id });
  },
  saveMemory(input) {
    return request('/api/studio/memories', input);
  },
  saveTemplate(input) {
    return request('/api/studio/templates', input);
  },
  deleteMemory(id) {
    return request('/api/studio/delete-memory', { id });
  },
  list() {
    return request('/api/missions');
  },

  create(input) {
    return request('/api/missions', input);
  },

  selectFolder(initialPath) {
    return request('/api/projects/select-folder', { initialPath });
  },

  action(missionId, action, feedback) {
    const path = '/api/missions/' + encodeURIComponent(missionId) + '/action';
    return request(path, { action, feedback });
  },

  communicate(missionId, input) {
    return request('/api/missions/' + encodeURIComponent(missionId) + '/messages', input);
  }
};
