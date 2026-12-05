// frontend/src/api/works.ts
import { request } from './clients';
import type {
  DrawingResponse,
  AnalysisResponse,
  ChatMessageResponse,
} from './types';

export const worksApi = {
  upload: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<DrawingResponse>('/upload-drawing/upload-drawing', {
      method: 'POST',
      body: form,
    });
  },

  analyze: (drawingId: number | string) => {
    return request<AnalysisResponse>(
      `/upload-drawing/drawings/${drawingId}/analyze`,
      { method: 'POST' }
    );
  },

  getChatHistory: (drawingId: number | string) => {
    return request<ChatMessageResponse[]>(
      `/upload-drawing/drawings/${drawingId}/chat`
    );
  },

  sendChatMessage: (drawingId: number | string, content: string) => {
    return request<ChatMessageResponse>(
      `/upload-drawing/drawings/${drawingId}/chat`,
      {
        method: 'POST',
        body: JSON.stringify({ content }),
      }
    );
  },

  getMyDrawings: () => {
    return request<DrawingResponse[]>('/drawings/my');
  },
};
