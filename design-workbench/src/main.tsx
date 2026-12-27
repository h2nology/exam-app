import { createRoot } from "react-dom/client";
import "@/index.css";
import "#theme.css";
import { ThemePreview } from "@/theme-preview";

createRoot(document.getElementById("root")!).render(<ThemePreview id={__THEME_ID__} />);
