import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Component, StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./theme.css";

const queryClient = new QueryClient();

// Rede de segurança (11/12/2026): sem error boundary, qualquer erro
// de render desmontava a árvore inteira e a Secretaria ficava em
// branco — foi o que aconteceu com a sessão expirada no PC do clube.
// Com o boundary, o erro mostra esta tela com recarregar, em vez do
// branco. É só a última linha de defesa: a correção principal é o
// tratamento de 401 no transporte (api.ts) e a validação da sessão
// na abertura (App.tsx).
class ErrorBoundary extends Component<{ children: ReactNode }, { erro: boolean }> {
  state = { erro: false };
  static getDerivedStateFromError() {
    return { erro: true };
  }
  render() {
    if (this.state.erro) {
      return (
        <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, padding: 24, textAlign: "center", background: "#e9eef4", color: "#0a1628", fontFamily: "system-ui, sans-serif" }}>
          <p style={{ fontWeight: 700 }}>Algo deu errado ao carregar a Secretaria.</p>
          <p style={{ fontSize: 14 }}>Toque abaixo para recarregar. Se pedir login, entre de novo com o seu e-mail e senha.</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{ padding: "10px 18px", borderRadius: 10, border: "none", background: "#0a1628", color: "#fff", fontWeight: 700, cursor: "pointer" }}
          >
            Recarregar a página
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const rootEl = document.getElementById("root");
if (!rootEl) throw new Error("missing #root element");

createRoot(rootEl).render(
  <StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>,
);
