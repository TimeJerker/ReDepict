// src/screens/AnalysisScreen.tsx
import { useState, useEffect } from 'react';
import { Header, type Screen } from '../components/layout/Header';
import { Sidebar } from '../components/layout/Sidebar';
import { ChatArea } from '../components/chat/ChatArea';
import { ChatInput } from '../components/chat/ChatInput';
import type { ChatMessage } from '../components/chat/MessageBubble';
import type { ActiveWork } from '../App';
import type { DrawingResponse } from '../api/types';
import { worksApi } from '../api/works';

interface AnalysisScreenProps {
  activeWork: ActiveWork | null;
  works: DrawingResponse[];
  onSelectWork: (drawing: DrawingResponse) => void;
  onNavigate: (screen: Screen) => void;
  onFileSelected: (file: File) => void;
  theme?: 'light' | 'dark';
  toggleTheme?: () => void;
  onLogout?: () => void;
}

export const AnalysisScreen = ({
  activeWork,
  works,
  onSelectWork,
  onNavigate,
  onFileSelected,
  theme,
  toggleTheme,
  onLogout,
}: AnalysisScreenProps) =>  {
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [isSending, setIsSending] = useState(false);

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

  const initialMessages: ChatMessage[] = activeWork
    ? [
        {
          id: 'initial-user',
          role: 'user',
          text: 'Оцени композицию и подскажи, что улучшить в работе',
          imageUrl: activeWork.imageUrl,
        },
      ]
    : [];

  if (activeWork && !activeWork.isUploading && activeWork.aiFeedback) {
    initialMessages.push({
      id: 'initial-ai',
      role: 'ai',
      text: activeWork.aiFeedback,
    });
  }

  const allMessages = [...initialMessages, ...chatHistory];

  const handleSendMessage = async (text: string) => {
    if (!activeWork || activeWork.id === 'temp' || isSending) return;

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

  const isBusy = Boolean(activeWork?.isUploading || isSending);

  return (
    <div className="h-screen flex flex-col bg-[var(--color-bg-primary)]">
      <Header
        active="analysis"
        onNavigate={onNavigate}
        theme={theme}
        toggleTheme={toggleTheme}
        onLogout={onLogout}
      />

      <div className="flex flex-1 min-h-0">
        <Sidebar
          works={works}
          activeWorkId={activeWork?.id}
          onSelectWork={onSelectWork}
          onUpload={onFileSelected}
        />

        <main className="flex-1 flex flex-col min-h-0 min-w-0">
          {activeWork ? (
            <>
              <ChatArea messages={allMessages} isLoading={isBusy} />
              <ChatInput
                onSend={handleSendMessage}
                onFileSelected={onFileSelected}
                disabled={isBusy}
              />
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center p-8 text-center">
              <p className="text-lg font-bold text-[var(--color-text-secondary)]">
                Выберите работу из списка слева или загрузите новую
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
