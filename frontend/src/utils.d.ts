import type { FileItem } from './types';

export declare function formatBytes(bytes: number): string;
export declare function formatDate(value: string): string;
export declare function fileKind(file: FileItem): 'image' | 'document' | 'other';
