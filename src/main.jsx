import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles/studio.css";

const rootEl = document.getElementById("root");

if (window.self !== window.top) {
  createRoot(rootEl).render(
    <div
      style={{
        width: "100vw",
        height: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#090b10",
        color: "#94a3b8",
        fontFamily: "Inter, system-ui, sans-serif",
        fontSize: "24px",
        textAlign: "center",
        padding: "32px"
      }}
    >
      Scene file not found
    </div>
  );
} else {
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}
