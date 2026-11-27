import { useCallback, useEffect, useState } from "react";
export type Theme = "light" | "dark" | "system";
export function useTheme() {
  const [theme, updateTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem("git-theme");
    return saved === "light" || saved === "dark" ? saved : "dark";
  });
  const setTheme = useCallback((value: Theme) => {
    localStorage.setItem("git-theme", value);
    updateTheme(value);
  }, []);
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      document.documentElement.dataset.theme =
        theme === "system" ? (media.matches ? "dark" : "light") : theme;
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme]);
  return { theme, setTheme };
}
