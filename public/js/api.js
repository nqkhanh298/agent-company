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
