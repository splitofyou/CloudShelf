export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} ГБ`;
}

export function formatDate(value) {
  return new Date(value).toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function fileKind(file) {
  if (file.contentType.startsWith('image/')) return 'image';
  if (
    file.contentType.startsWith('text/') ||
    file.contentType.includes('pdf') ||
    file.contentType.includes('document') ||
    file.contentType.includes('spreadsheet') ||
    file.contentType.includes('presentation') ||
    /\.(pdf|docx?|xlsx?|pptx?|txt|rtf)$/i.test(file.fileName)
  ) return 'document';
  return 'other';
}
