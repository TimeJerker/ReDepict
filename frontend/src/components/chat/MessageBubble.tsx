// src/components/chat/MessageBubble.tsx
import { useState, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import { Maximize2, X } from 'lucide-react';

export interface ChatMessage {
  id: string;
  role: 'user' | 'ai';
  text: string;
  imageUrl?: string;
}

interface MessageBubbleProps {
  message: ChatMessage;
}

export const MessageBubble = ({ message }: MessageBubbleProps) => {
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const isUser = message.role === 'user';

  // Закрытие полноэкранного просмотра по клавише Esc
  useEffect(() => {
    if (!isLightboxOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsLightboxOpen(false);
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [isLightboxOpen]);

  if (isUser) {
    return (
      <>
        <div className="self-end flex flex-col gap-3 p-4 rounded-xl bg-[var(--color-bg-lite)] max-w-[480px]">
          {message.imageUrl && (
            <button
              type="button"
              onClick={() => setIsLightboxOpen(true)}
              className="group relative w-[260px] max-w-full aspect-[4/3] rounded-lg overflow-hidden border border-[var(--color-border-default)] cursor-zoom-in focus:outline-none"
              aria-label="Увеличить рисунок"
            >
              <img
                src={message.imageUrl}
                alt="Загруженный рисунок"
                className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
              />
              {/* Иконка лупы при наведении */}
              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-center justify-center">
                <span className="opacity-0 group-hover:opacity-100 transition-opacity p-2 rounded-full bg-black/60 text-white">
                  <Maximize2 size={18} />
                </span>
              </div>
            </button>
          )}

          <p className="text-base font-medium leading-relaxed text-[var(--color-text-primary)] whitespace-pre-line">
            {message.text}
          </p>
        </div>

        {/* Полноэкранное модальное окно с рисунком */}
        {isLightboxOpen && message.imageUrl && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4 sm:p-8"
            onClick={() => setIsLightboxOpen(false)}
          >
            <button
              type="button"
              onClick={() => setIsLightboxOpen(false)}
              aria-label="Закрыть просмотр"
              className="absolute top-5 right-5 p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
            >
              <X size={24} />
            </button>

            <img
              src={message.imageUrl}
              alt="Рисунок в полном размере"
              onClick={(e) => e.stopPropagation()}
              className="max-w-[92vw] max-h-[90vh] object-contain rounded-xl shadow-2xl select-none"
            />
          </div>
        )}
      </>
    );
  }

  return (
    <div className="self-start w-[720px] max-w-full p-5 rounded-xl bg-[var(--color-bg-secondary)] text-base font-normal leading-relaxed text-[var(--color-text-primary)]">
      <ReactMarkdown
        components={{
          p: ({ children }) => <p className="mb-3 last:mb-0">{children}</p>,
          strong: ({ children }) => (
            <strong className="font-bold text-[var(--color-text-primary)]">
              {children}
            </strong>
          ),
          ul: ({ children }) => (
            <ul className="list-disc pl-6 mb-3 space-y-1.5">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal pl-6 mb-3 space-y-1.5">{children}</ol>
          ),
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          h1: ({ children }) => (
            <h1 className="text-xl font-bold mt-4 mb-2">{children}</h1>
          ),
          h2: ({ children }) => (
            <h2 className="text-lg font-bold mt-4 mb-2">{children}</h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-base font-bold mt-3 mb-1.5">{children}</h3>
          ),
        }}
      >
        {message.text}
      </ReactMarkdown>
    </div>
  );
};
