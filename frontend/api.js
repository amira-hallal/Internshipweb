
const API = 'https://internest-tdtz.onrender.com';

const getToken = () => localStorage.getItem('token');
const setToken = (t) => localStorage.setItem('token', t);
const clearToken = () => localStorage.removeItem('token');

async function api(path, { method = 'GET', body, form } = {}) {
  const headers = {};
  const token = getToken();

  if (token) {
    headers.Authorization = 'Bearer ' + token;
  }

  let payload;

  if (form) {
    payload = form;
  } else if (body) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  try {
    const res = await fetch(API + path, {
      method,
      headers,
      body: payload
    });

    let data;

    try {
      data = await res.json();
    } catch (e) {
      data = {
        error: 'Server error (status ' + res.status + ').'
      };
    }

    return {
      ok: res.ok,
      status: res.status,
      data
    };

  } catch (e) {
    return {
      ok: false,
      status: 0,
      data: {
        error: 'Cannot reach the server. Please try again.'
      }
    };
  }
}

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
