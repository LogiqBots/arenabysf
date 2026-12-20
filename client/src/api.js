// Fetch wrapper: JSON or FormData, sends the CSRF token, turns errors into ApiError.
let csrf = '';
export const setCsrf = t => { csrf = t || ''; };

export class ApiError extends Error {
  constructor(status, data) {
    super((data && data.message) || `Request failed (${status})`);
    this.status = status;
    this.data = data || {};
    this.errors = (data && data.errors) || null;
    this.code = data && data.code;
  }
}

export async function api(path, opts = {}) {
  try { return await request(path, opts); }
  catch (e) {
    // the session (and its CSRF token) was renewed elsewhere, e.g. after a login in another tab: get a fresh token and retry once
    if (e.status === 403 && e.code === 'csrf' && !opts._retried) {
      const s = await request('/session').catch(() => null);
      if (s?.csrf) { setCsrf(s.csrf); return request(path, { ...opts, _retried: true }); }
    }
    throw e;
  }
}

async function request(path, { method = 'GET', body, form } = {}) {
  const headers = { Accept: 'application/json' };
  let payload;
  if (form) payload = form instanceof FormData ? form : toFormData(form);
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  if (method !== 'GET') headers['X-CSRF-Token'] = csrf;
  const res = await fetch('/api' + path, { method, headers, body: payload, credentials: 'same-origin' });
  let data = null;
  const type = res.headers.get('content-type') || '';
  if (type.includes('application/json')) data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 413) throw new ApiError(413, { message: 'The files you sent are too large. Please choose fewer or smaller images.' });
    throw new ApiError(res.status, data || { message: res.status >= 500 ? 'Something went wrong. Please try again in a moment.' : `Request failed (${res.status})` });
  }
  return data;
}

export const get = (p) => api(p);
export const post = (p, body) => api(p, { method: 'POST', body: body || {} });
export const put = (p, body) => api(p, { method: 'PUT', body: body || {} });
export const del = (p) => api(p, { method: 'DELETE' });
export const postForm = (p, form, method = 'POST') => api(p, { method, form });

export function toFormData(obj) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    if (Array.isArray(v)) v.forEach(x => fd.append(k, x));
    else fd.append(k, v);
  }
  return fd;
}

/** Read a <form> into a plain object (checkbox groups named x[] become arrays under x). */
export function formToObject(formEl) {
  const fd = new FormData(formEl);
  const out = {};
  for (const [k, v] of fd.entries()) {
    if (v instanceof File) continue;
    if (k.endsWith('[]')) { const key = k.slice(0, -2); (out[key] = out[key] || []).push(v); }
    else out[k] = v;
  }
  return out;
}
