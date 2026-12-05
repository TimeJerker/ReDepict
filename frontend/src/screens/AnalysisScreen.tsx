// src/screens/AnalysisScreen.tsx
import { useState, useEffect } from 'react';
import { Header, type Screen } from '../components/layout/Header';
import { Sidebar } from '../components/layout/Sidebar';
import { ChatArea } from '../components/chat/ChatArea';
import { ChatInput } from '../components/chat/ChatInput';
import type { ChatMessage } from '../components/chat/MessageBubble';
import type { ActiveWork } from '../App';
import { worksApi } from '../api/works';

interface AnalysisScreenProps {
  activeWork: ActiveWork | null;
  onNavigate: (screen: Screen) => void;
  onFileSelected: (file: File) => void;
  theme?: 'light' | 'dark';
  toggleTheme?: () => void;
  onLogout?: () => void;
}

export const AnalysisScreen = ({
  activeWork,
  onNavigate,
  onFileSelected,
  theme,
  toggleTheme,
}: AnalysisScreenProps) => {
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [isSending, setIsSending] = useState(false);

  // Подгружаем историю переписки с бэкенда, когда работа загружена и имеет числовой ID
  useEffect(() => {
    if (!activeWork || activeWork.id === 'temp' || activeWork.isUploading) {
      setChatHistory([]);
      return;
    }

    let isMounted = true;

    worksApi
      .getChatHistory(activeWork.id)
      .then((msgs) => {
        if (!isMounted) return;
        const mapped: ChatMessage[] = msgs.map((m) => ({
          id: String(m.id),
          role: m.role === 'assistant' ? 'ai' : 'user',
          text: m.content,
        }));
        setChatHistory(mapped);
      })
      .catch((err) => {
        console.error('Не удалось загрузить историю чата:', err);
      });

    return () => {
      isMounted = false;
    };
  }, [activeWork?.id, activeWork?.isUploading]);

  if (!activeWork) {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-[var(--color-bg-primary)]">
        <p className="text-lg text-[var(--color-text-secondary)] mb-4">
          Нет активной работы
        </p>
        <button
          onClick={() => onNavigate('home')}
          className="text-[var(--color-accent-primary)] hover:underline font-bold"
        >
          Вернуться на главную
        </button>
      </div>
    );
  }

  // Базовые сообщения: загруженный рисунок + первичный разбор от ИИ
  const initialMessages: ChatMessage[] = [
    {
      id: 'initial-user',
      role: 'user',
      text: 'Оцени композицию и подскажи, что улучшить в работе',
      imageUrl: activeWork.imageUrl,
    },
  ];

  if (!activeWork.isUploading && activeWork.aiFeedback) {
    initialMessages.push({
      id: 'initial-ai',
      role: 'ai',
      text: activeWork.aiFeedback,
    });
  }

  // Объединяем первичный разбор и последующие сообщения чата
  const allMessages = [...initialMessages, ...chatHistory];

  // Отправка нового сообщения в чат
  const handleSendMessage = async (text: string) => {
    if (activeWork.id === 'temp' || isSending) return;

    const tempUserMsg: ChatMessage = {
      id: `temp-${Date.now()}`,
      role: 'user',
      text,
    };

    setChatHistory((prev) => [...prev, tempUserMsg]);
    setIsSending(true);

    try {
      const aiReply = await worksApi.sendChatMessage(activeWork.id, text);
      setChatHistory((prev) => [
        ...prev,
        {
          id: String(aiReply.id),
          role: 'ai',
          text: aiReply.content,
        },
      ]);
    } catch (err: any) {
      console.error('Ошибка отправки сообщения:', err);
      setChatHistory((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'ai',
          text: `Ошибка при получении ответа: ${err.message || 'попробуйте ещё раз'}`,
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const isBusy = activeWork.isUploading || isSending;

  return (
    <div className="h-screen flex flex-col bg-[var(--color-bg-primary)]">
      <Header
        active="analysis"
        onNavigate={onNavigate}
        theme={theme}
        toggleTheme={toggleTheme}
      />

      <div className="flex flex-1 min-h-0">
        <Sidebar onUpload={onFileSelected} />

        <main className="flex-1 flex flex-col min-h-0 min-w-0">
          <ChatArea messages={allMessages} isLoading={isBusy} />

          <ChatInput
            onSend={handleSendMessage}
            onFileSelected={onFileSelected}
            disabled={isBusy}
          />
        </main>
      </div>
    </div>
  );
};
