// src/components/layout/Sidebar.tsx
import { FilePicker } from '../ui/FilePicker';
import type { DrawingResponse } from '../../api/types';

interface SidebarProps {
  works: DrawingResponse[];
  activeWorkId?: number | string | null;
  onSelectWork: (drawing: DrawingResponse) => void;
  onUpload?: (file: File) => void;
}

export const Sidebar = ({
  works,
  activeWorkId,
  onSelectWork,
  onUpload,
}: SidebarProps) => {
  const formatTitle = (work: DrawingResponse) => {
    if (work.original_name && work.original_name !== 'unnamed') {
      return work.original_name;
    }
    const date = new Date(work.created_at);
    return `Работа ${date.toLocaleDateString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
    })}`;
  };

  return (
    <aside className="w-[300px] shrink-0 flex flex-col gap-4 p-6 bg-[var(--color-bg-secondary)] overflow-y-auto">
      <FilePicker
        onFileSelected={(file) => onUpload?.(file)}
        variant="primary"
        className="w-full h-12 text-base font-bold"
      >
        + Загрузить
      </FilePicker>

      <div className="h-px w-full bg-[var(--color-border-default)]" />

      <h2 className="text-xl font-bold text-[var(--color-text-secondary)]">
        История
      </h2>

      {works.length === 0 ? (
        <p className="text-sm text-[var(--color-text-secondary)]">
          Загруженных работ пока нет
        </p>
      ) : (
        <ul className="flex flex-col gap-1">
          {works.map((work) => {
            const isActive = String(work.id) === String(activeWorkId);
            return (
              <li key={work.id}>
                <button
                  onClick={() => onSelectWork(work)}
                  className={`w-full flex items-center gap-2 p-2 rounded-md transition-all text-left ${
                    isActive
                      ? 'bg-[var(--color-bg-positive)] ring-1 ring-[var(--color-accent-primary)]'
                      : 'bg-[var(--color-bg-lite)] hover:opacity-90'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-[var(--color-accent-primary)] shrink-0" />
                  <span className="text-sm font-bold text-[var(--color-text-secondary)] truncate">
                    {formatTitle(work)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
};
