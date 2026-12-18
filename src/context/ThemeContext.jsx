import { createContext, useContext, useEffect, useState } from 'react';
import {
  getSoundPreference,
  getWorkspaceTheme,
  saveSoundPreference,
  saveWorkspaceTheme,
} from '../utils/rideStorage';
import { playToggleClick } from '../utils/sfx';

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [workspace, setWorkspace] = useState('public');
  const [theme, setTheme] = useState(() => getWorkspaceTheme('public'));
  const [soundEnabled, setSoundEnabled] = useState(() => getSoundPreference());

  useEffect(() => {
    setTheme(getWorkspaceTheme(workspace));
  }, [workspace]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    root.setAttribute('data-workspace', workspace);
    root.style.colorScheme = theme;

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#121418' : '#F7F8F6');
    }
  }, [theme, workspace]);

  function toggleTheme() {
    playToggleClick();
    setTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      saveWorkspaceTheme(workspace, next);
      return next;
    });
  }

  function toggleSound() {
    setSoundEnabled((prev) => {
      const next = !prev;
      saveSoundPreference(next);
      if (next) {
        playToggleClick(true);
      }
      return next;
    });
  }

  function resetPreferences() {
    setTheme(workspace === 'driver' ? 'dark' : 'light');
    setSoundEnabled(true);
  }

  return (
    <ThemeContext.Provider
      value={{
        workspace,
        setWorkspace,
        theme,
        isDark: theme === 'dark',
        toggleTheme,
        soundEnabled,
        toggleSound,
        resetPreferences,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
