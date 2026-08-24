// Thin fetch wrapper around the REST API with friendly error messages.

async function request(path, options = {}) {
  const opts = { ...options };
  if (opts.body && !(opts.body instanceof FormData)) {
    opts.headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  }
  let res;
  try {
    res = await fetch(path, opts);
  } catch {
    throw new Error('Cannot reach the server. Check your connection.');
  }
  if (!res.ok) {
    let message = res.statusText || 'Request failed';
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch { /* non-JSON error body */ }
    throw new Error(message);
  }
  return res.status === 204 ? null : res.json();
}

const json = (body) => JSON.stringify(body);

export const api = {
  // Alarms
  getAlarms: () => request('/api/alarms'),
  getAlarm: (id) => request(`/api/alarms/${id}`),
  createAlarm: (alarm) => request('/api/alarms', { method: 'POST', body: json(alarm) }),
  updateAlarm: (id, patch) => request(`/api/alarms/${id}`, { method: 'PUT', body: json(patch) }),
  deleteAlarm: (id) => request(`/api/alarms/${id}`, { method: 'DELETE' }),
  duplicateAlarm: (id) => request(`/api/alarms/${id}/duplicate`, { method: 'POST' }),

  // Ringtones
  getRingtones: () => request('/api/ringtones'),
  uploadRingtone: (formData) => request('/api/ringtones', { method: 'POST', body: formData }),
  deleteRingtone: (id) => request(`/api/ringtones/${id}`, { method: 'DELETE' }),

  // Settings
  getSettings: () => request('/api/settings'),
  updateSettings: (patch) => request('/api/settings', { method: 'PUT', body: json(patch) }),

  // Quiz questions
  getQuizQuestions: () => request('/api/quiz-questions'),
  createQuizQuestion: (q) => request('/api/quiz-questions', { method: 'POST', body: json(q) }),
  updateQuizQuestion: (id, q) => request(`/api/quiz-questions/${id}`, { method: 'PUT', body: json(q) }),
  deleteQuizQuestion: (id) => request(`/api/quiz-questions/${id}`, { method: 'DELETE' }),
};
