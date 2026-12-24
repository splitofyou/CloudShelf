import type { AuthResponse, FileItem } from './types';

const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/$/, '');

type ErrorPayload = {
  error?: string;
  title?: string;
  detail?: string;
  message?: string;
};

async function readError(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as ErrorPayload;
    if (payload.error || payload.message || payload.detail || payload.title) {
      return payload.error || payload.message || payload.detail || payload.title || 'Request failed.';
    }
    return `Request failed (${response.status}).`;
  } catch {
    return `Request failed (${response.status}).`;
  }
}

async function request<T>(path: string, token?: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (!response.ok) throw new Error(await readError(response));
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export function login(email: string, password: string): Promise<AuthResponse> {
  return request<AuthResponse>('/auth/login', undefined, {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export function register(email: string, password: string): Promise<AuthResponse> {
  return request<AuthResponse>('/auth/register', undefined, {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export function getFiles(token: string): Promise<FileItem[]> {
  return request<FileItem[]>('/files', token);
}

export function uploadFile(token: string, file: File): Promise<FileItem> {
  const body = new FormData();
  body.append('file', file);
  return request<FileItem>('/files', token, { method: 'POST', body });
}

export async function downloadFile(token: string, file: FileItem): Promise<void> {
  const response = await fetch(`${API_BASE}/files/${file.id}/download`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error(await readError(response));

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = file.fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export function deleteFile(token: string, fileId: string): Promise<void> {
  return request<void>(`/files/${fileId}`, token, { method: 'DELETE' });
}
