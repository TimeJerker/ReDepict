// src/App.tsx
import { useState, useEffect, useRef } from 'react';
import { HomeScreen } from './screens/HomeScreen';
import { AnalysisScreen } from './screens/AnalysisScreen';
import { LoginScreen } from './screens/LoginScreen';
import { worksApi } from './api/works';
import type { DrawingResponse } from './api/types';
import { Toast } from './components/ui/Toast';
import type { Screen } from './components/layout/Header';

export interface ActiveWork {
  id: number | string;
  imageUrl: string;
  aiFeedback: string | null;
  isUploading: boolean;
  serverFilePath?: string | null;
}

export default function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [activeWork, setActiveWork] = useState<ActiveWork | null>(null);
  const [works, setWorks] = useState<DrawingResponse[]>([]);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [error, setError] = useState<string | null>(null);

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(
    !!localStorage.getItem('access_token')
  );

  const currentBlobUrl = useRef<string | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    return () => {
      if (currentBlobUrl.current) {
        URL.revokeObjectURL(currentBlobUrl.current);
      }
    };
  }, []);

  const fetchMyDrawings = async () => {
    try {
      const list = await worksApi.getMyDrawings();
      setWorks(list);
      return list;
    } catch (err) {
      console.error('Ошибка загрузки списка работ:', err);
      return [];
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      fetchMyDrawings();
    }
  }, [isAuthenticated]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };
  const handleLogout = () => {
  localStorage.removeItem('access_token');
  if (currentBlobUrl.current) {
    URL.revokeObjectURL(currentBlobUrl.current);
    currentBlobUrl.current = null;
  }
  setWorks([]);
  setActiveWork(null);
  setScreen('home');
  setIsAuthenticated(false);
};

  const handleSelectWork = async (drawing: DrawingResponse) => {
    setError(null);
    setScreen('analysis');

    setActiveWork({
      id: drawing.id,
      imageUrl: drawing.image_url || '',
      aiFeedback: null,
      isUploading: true,
    });

    try {
      const analysis = await worksApi.analyze(drawing.id);
      const formattedFeedback = `**Оценка: ${analysis.score}/10**\n\n${analysis.summary}`;

      setActiveWork({
        id: drawing.id,
        imageUrl: drawing.image_url || '',
        aiFeedback: formattedFeedback,
        isUploading: false,
      });
    } catch (err: any) {
      console.error('Ошибка загрузки анализа:', err);
      setError(err.message || 'Не удалось загрузить разбор работы.');
      setActiveWork((prev) => (prev ? { ...prev, isUploading: false } : null));
    }
  };

  const handleNavigate = (targetScreen: Screen) => {
    setScreen(targetScreen);
    if (targetScreen === 'analysis' && !activeWork && works.length > 0) {
      handleSelectWork(works[0]);
    }
  };

  const handleFileSelected = async (file: File) => {
    setError(null);

    if (currentBlobUrl.current) {
      URL.revokeObjectURL(currentBlobUrl.current);
    }

    const localUrl = URL.createObjectURL(file);
    currentBlobUrl.current = localUrl;

    setActiveWork({
      id: 'temp',
      imageUrl: localUrl,
      aiFeedback: null,
      isUploading: true,
    });
    setScreen('analysis');

    try {
      const uploaded = await worksApi.upload(file);

      setActiveWork({
        id: uploaded.id,
        imageUrl: localUrl,
        serverFilePath: uploaded.image_url,
        aiFeedback: null,
        isUploading: true,
      });

      const analysis = await worksApi.analyze(uploaded.id);
      const formattedFeedback = `**Оценка: ${analysis.score}/10**\n\n${analysis.summary}`;


      setActiveWork({
        id: uploaded.id,
        imageUrl: localUrl,
        serverFilePath: uploaded.image_url,
        aiFeedback: formattedFeedback,
        isUploading: false,
      });

      // Обновляем список работ в сайдбаре
      await fetchMyDrawings();
    } catch (err: any) {
      console.error('Ошибка загрузки или анализа:', err);
      setError(err.message || 'Не удалось обработать файл.');
      setScreen('home');
      setActiveWork(null);
      URL.revokeObjectURL(localUrl);
      currentBlobUrl.current = null;
    }
  };

  if (!isAuthenticated) {
    return (
      <LoginScreen
        onLoginSuccess={() => setIsAuthenticated(true)}
        theme={theme}
        toggleTheme={toggleTheme}
      />
    );
  }

  return (
    <>
    {screen === 'home' ? (
      <HomeScreen
        onNavigate={handleNavigate}
        onFileSelected={handleFileSelected}
        theme={theme}
        toggleTheme={toggleTheme}
        onLogout={handleLogout}
      />
    ) : (
      <AnalysisScreen
        activeWork={activeWork}
        works={works}
        onSelectWork={handleSelectWork}
        onNavigate={handleNavigate}
        onFileSelected={handleFileSelected}
        theme={theme}
        toggleTheme={toggleTheme}
        onLogout={handleLogout}
      />
    )}

      {error && (
        <Toast
          message={error}
          type="error"
          onClose={() => setError(null)}
        />
      )}
    </>
  );
}
