const BASE = '';

async function request(path, options = {}) {
  let res;
  try {
    res = await fetch(BASE + path, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    });
  } catch (networkErr) {
    const err = new Error('Tidak bisa menghubungi server. Pastikan `npm start` sedang berjalan.');
    err.isNetwork = true;
    throw err;
  }

  let body = null;
  try { body = await res.json(); } catch (_) { /* respons kosong / bukan JSON */ }

  if (!res.ok) {
    const pesan = body?.pesan || `Permintaan gagal (HTTP ${res.status}).`;
    const err = new Error(pesan);
    err.status = res.status;
    err.detail = body?.detail;
    throw err;
  }
  return body;
}

export const api = {
  me: () => request('/api/auth/me'),
  login: (payload) => request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  registerMahasiswa: (payload) => request('/api/auth/register/mahasiswa', { method: 'POST', body: JSON.stringify(payload) }),
  registerDosen: (payload) => request('/api/auth/register/dosen', { method: 'POST', body: JSON.stringify(payload) }),

  health: () => request('/health'),

  listTemplate: ({ jenis, semester, aktif } = {}) => {
    const qs = new URLSearchParams();
    if (jenis) qs.set('jenis', jenis);
    if (semester) qs.set('semester', semester);
    if (aktif !== undefined) qs.set('aktif', String(aktif));
    const q = qs.toString();
    return request(`/api/templates${q ? `?${q}` : ''}`);
  },
  getTemplate: (id) => request(`/api/templates/${id}`),
  buatTemplate: (payload) => request('/api/templates', {
    method: 'POST', body: JSON.stringify(payload),
  }),
  perbaruiPertanyaan: (id, pertanyaan) => request(`/api/templates/${id}/pertanyaan`, {
    method: 'PUT', body: JSON.stringify({ pertanyaan }),
  }),
  hapusTemplate: (id) => request(`/api/templates/${id}`, { method: 'DELETE' }),

  cekStatus: (templateId) => request(`/api/responses/status?templateId=${templateId}`),
  submitJawaban: (payload) => request('/api/responses', {
    method: 'POST', body: JSON.stringify(payload),
  }),

  ratingDosen: (dosenId, templateId) => request(`/api/summary/dosen/${dosenId}/template/${templateId}`),

  ringkasanSentimen: (templateId) => request(`/api/summary/sentimen/template/${templateId}`),
  keluhanNegatif: (templateId, kategori) => request(`/api/summary/sentimen/template/${templateId}/kategori/${kategori}/negatif`),
  clusterKomentar: (templateId, k = 3) => request(`/api/summary/sentimen/template/${templateId}/cluster?k=${k}`),
  komentarMirip: (responseId) => request(`/api/summary/sentimen/response/${responseId}/mirip`),

  listDosen: () => request('/api/dosen'),
  buatDosen: (payload) => request('/api/dosen', { method: 'POST', body: JSON.stringify(payload) }),
  perbaruiDosen: (id, payload) => request(`/api/dosen/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  hapusDosen: (id) => request(`/api/dosen/${id}`, { method: 'DELETE' }),
};