import { createRoot } from "react-dom/client";
import "../../apps/web/src/styles/base.css";
import "#theme.css";
import { ThemePreview } from "@/theme-preview";

createRoot(document.getElementById("root")!).render(<ThemePreview id={__THEME_ID__} />);
