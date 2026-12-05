// src/api/types.ts
export interface DrawingResponse {
  id: number;
  user_id: number;
  minio_bucket: string;
  minio_object_key: string;
  image_url: string | null;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  technique: string | null;
  level: string | null;
  status: string;
  created_at: string;
}

export interface AnalysisResponse {
  id: number;
  drawing_id: number;
  model: string;
  score: number;
  summary: string;
  created_at: string;
}

export interface ChatMessageResponse {
  id: number;
  drawing_id: number;
  user_id: number;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
}
