import { MotionConfig } from "framer-motion";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import ErrorBoundary from "./components/ErrorBoundary";

const query = new URLSearchParams(location.search);
const linkingResult = query.get("youtube") || query.get("social");
if (linkingResult && ["connected", "create", "retry", "return"].includes(linkingResult)
    && sessionStorage.getItem("studio-link-window") === "1") {
  sessionStorage.removeItem("studio-link-window");
  if (typeof BroadcastChannel === "function") {
    const channel = new BroadcastChannel("studio-publishing");
    channel.postMessage(linkingResult);
    channel.close();
  }
  document.getElementById("root")!.textContent = "Return to your Studio tab to check your social accounts.";
  window.close();
} else createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
    <ErrorBoundary fallbackTitle="Studio Session Interrupted">
      <App />
    </ErrorBoundary>
    </MotionConfig>
  </StrictMode>
);

// Register only in production; updates activate naturally after existing tabs close.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const register = () => { navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
    .catch(error => console.warn('Offline notice unavailable:', error)); };
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}
