export interface FileItem {
  id: string;
  fileName: string;
  contentType: string;
  size: number;
  uploadedAtUtc: string;
}

export interface AuthResponse {
  token: string;
  email: string;
}

export type FileFilter = 'all' | 'images' | 'documents' | 'other';
