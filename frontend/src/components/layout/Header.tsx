// src/components/layout/Header.tsx
import { useState, useRef, useEffect } from 'react';
import { Avatar } from '../ui/Avatar';
import { Sun, Moon, LogOut } from 'lucide-react';
import logo from '../../assets/logo.png';

export type Screen = 'home' | 'analysis';

interface HeaderProps {
  active?: Screen;
  onNavigate?: (screen: Screen) => void;
  theme?: 'light' | 'dark';
  toggleTheme?: () => void;
  onLogout?: () => void;
}

const navItems: { id: Screen; label: string }[] = [
  { id: 'home', label: 'Загрузить' },
  { id: 'analysis', label: 'История' },
];

export const Header = ({
  active,
  onNavigate,
  theme,
  toggleTheme,
  onLogout,
}: HeaderProps) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Закрытие меню при клике вне его области
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header className="flex items-center justify-between h-[72px] px-6 bg-[var(--color-bg-primary)] shrink-0 transition-colors duration-300">
      <button
        onClick={() => onNavigate?.('home')}
        className="w-[60px] h-[60px] flex items-center justify-center"
      >
        <img src={logo} alt="Логотип" className="w-full h-full object-contain" />
      </button>

      <nav className="flex items-center gap-[50px]">
        {navItems.map((item) => (
          <button
            key={item.id}
            onClick={() => onNavigate?.(item.id)}
            className={`text-2xl font-bold transition-colors hover:opacity-70 ${
              active === item.id
                ? 'text-[var(--color-text-primary)]'
                : 'text-[var(--color-text-secondary)]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {/* Блок с переключателем темы и аватаром */}
      <div className="flex items-center gap-4">
        {toggleTheme && (
          <button
            onClick={toggleTheme}
            className="p-2 rounded-full hover:bg-[var(--color-bg-secondary)] transition-colors text-[var(--color-text-primary)]"
            aria-label="Переключить тему"
          >
            {theme === 'dark' ? <Sun size={24} /> : <Moon size={24} />}
          </button>
        )}

        {/* Аватар + выпадающее меню */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setIsMenuOpen((prev) => !prev)}
            className="rounded-full focus:outline-none"
            aria-label="Меню профиля"
          >
            <Avatar size={60} />
          </button>

          {isMenuOpen && (
            <div className="absolute right-0 mt-2 w-44 p-1.5 rounded-xl bg-[var(--color-bg-primary)] border border-[var(--color-border-default)] shadow-lg z-50">
              <button
                type="button"
                onClick={() => {
                  setIsMenuOpen(false);
                  onLogout?.();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-bold text-red-500 hover:bg-red-500/10 transition-colors"
              >
                <LogOut size={18} />
                Выйти
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
