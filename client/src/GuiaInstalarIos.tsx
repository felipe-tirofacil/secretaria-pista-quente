// Instrução visual de instalação no iPhone (28/12/2026, foto e regra de
// Felipe): imagem fiel passo a passo, seta numerada grande e pouca
// palavra, pensando em quem não lê bem. No Safari atual o Compartilhar
// não aparece direto na barra compacta: primeiro toca-se no ≡ à
// esquerda do endereço. Cartão acima da navegação inferior do
// aplicativo, sem cobri-la e sem bloquear toques fora dele.
const CSS = `
.instv-card{position:fixed;left:12px;right:12px;bottom:calc(92px + env(safe-area-inset-bottom));z-index:2147483000;max-width:430px;margin:0 auto;background:#fff;color:#111;border-radius:24px;padding:16px 16px 14px;box-shadow:0 18px 50px rgba(0,0,0,.45);font-family:system-ui,-apple-system,'Segoe UI',sans-serif;text-align:left;max-height:calc(100dvh - 112px - env(safe-area-inset-bottom));overflow-y:auto;-webkit-overflow-scrolling:touch}
.instv-topo{display:flex;align-items:center;gap:10px}
.instv-topo h3{margin:0;font-size:19px;line-height:1.2;flex:1}
.instv-fechar{width:36px;height:36px;flex:none;border:0;border-radius:50%;background:#eee;color:#111;font-size:20px;cursor:pointer}
.instv-passo{margin-top:16px}
.instv-rotulo{display:flex;align-items:center;gap:9px;font-size:17px;font-weight:900}
.instv-num{width:29px;height:29px;flex:none;border-radius:50%;background:#f97316;color:#fff;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:900}
.instv-foto{position:relative;margin-top:30px;background:#e9e9ee;border-radius:18px;padding:12px}
.instv-seta{position:absolute;top:-30px;transform:translateX(-50%);display:flex;align-items:center;gap:1px;pointer-events:none;animation:instv-pula .7s ease-in-out infinite alternate}
.instv-seta .instv-num{width:24px;height:24px;font-size:14px;box-shadow:0 2px 8px rgba(0,0,0,.35)}
@keyframes instv-pula{from{margin-top:0}to{margin-top:7px}}
@keyframes instv-anel{0%{box-shadow:0 0 0 0 rgba(0,122,255,.55)}100%{box-shadow:0 0 0 11px rgba(0,122,255,0)}}
.instv-alvo{border:3px solid #007aff;background:#e8f2ff;animation:instv-anel 1.1s ease-out infinite}
.instv-barra{display:flex;align-items:center;gap:8px}
.instv-circulo{width:48px;height:48px;flex:none;border-radius:50%;background:#fff;box-shadow:0 2px 10px rgba(0,0,0,.18);display:flex;align-items:center;justify-content:center;color:#111}
.instv-capsula{flex:1;min-width:0;height:48px;border-radius:999px;background:#fff;box-shadow:0 2px 10px rgba(0,0,0,.18);display:flex;align-items:center;gap:8px;padding:0 12px 0 6px}
.instv-menu{width:34px;height:34px;flex:none;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:19px;font-weight:900;color:#007aff}
.instv-dominio{flex:1;min-width:0;text-align:center;font-size:13.5px;color:#555;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.instv-linha{background:#fff;border-radius:16px;min-height:58px;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 16px;box-shadow:0 2px 10px rgba(0,0,0,.12);font-size:16.5px}
.instv-icone-alvo{width:42px;height:42px;flex:none;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#007aff}
.instv-topobarra{background:#fff;border-radius:16px;min-height:54px;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 14px;box-shadow:0 2px 10px rgba(0,0,0,.12)}
.instv-adicionar{border-radius:999px;padding:8px 14px;color:#007aff;font-weight:900;font-size:16.5px;white-space:nowrap}
.instv-app{display:flex;align-items:center;gap:12px;margin-top:12px;background:#fff;border-radius:16px;padding:10px 14px;box-shadow:0 2px 10px rgba(0,0,0,.12)}
.instv-app-icone{width:46px;height:46px;flex:none;border-radius:12px;background:linear-gradient(145deg,#0b2239,#f59e0b)}
.instv-obs{margin:14px 0 0;font-size:12.5px;line-height:1.45;color:#555}
.instv-entendi{display:block;width:100%;margin-top:12px;padding:14px;border:0;border-radius:999px;background:#007aff;color:#fff;font-size:16.5px;font-weight:900;cursor:pointer}
`;

export function IconeCompartilharIos({ tamanho = 22 }: { tamanho?: number }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: "inline-block", verticalAlign: "-5px", flex: "none" }}>
      <path d="M12 14.5V3.4" />
      <path d="M8.1 6.7 12 2.8l3.9 3.9" />
      <path d="M8.8 7.4H5.7A1.7 1.7 0 0 0 4 9.1v10.1a1.7 1.7 0 0 0 1.7 1.7h12.6A1.7 1.7 0 0 0 20 19.2V9.1a1.7 1.7 0 0 0-1.7-1.7h-3.1" />
    </svg>
  );
}

function SetaNumerada({ n, esquerda }: { n: number; esquerda: string }) {
  return (
    <span className="instv-seta" style={{ left: esquerda }} aria-hidden="true">
      <span className="instv-num">{n}</span>
      <svg width="27" height="27" viewBox="0 0 24 24" fill="none" stroke="#f97316" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 3v15" />
        <path d="m5.5 12.5 6.5 6.5 6.5-6.5" />
      </svg>
    </span>
  );
}

export function CartaoInstalarIos({ nomeApp, aoFechar }: { nomeApp: string; aoFechar: () => void }) {
  return (
    <div className="instv-card" role="dialog" aria-label="Instalar no iPhone pelo Safari">
      <style>{CSS}</style>
      <div className="instv-topo">
        <span style={{ color: "#007aff" }}><IconeCompartilharIos tamanho={36} /></span>
        <h3>Instalar no iPhone</h3>
        <button type="button" className="instv-fechar" aria-label="Fechar" onClick={aoFechar}>×</button>
      </div>

      <div className="instv-passo">
        <div className="instv-rotulo"><span className="instv-num">1</span>Toque aqui</div>
        <div className="instv-foto">
          <SetaNumerada n={1} esquerda="27%" />
          <div className="instv-barra" aria-label="Barra de baixo do Safari: voltar, endereço com o botão de três linhas à esquerda, atualizar e abas">
            <span className="instv-circulo">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m14.5 5-7 7 7 7" /></svg>
            </span>
            <span className="instv-capsula">
              <span className="instv-menu instv-alvo" aria-hidden="true">≡</span>
              <span className="instv-dominio">endereço do site</span>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#333" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.6" /><path d="M20 3v4.5h-4.5" /></svg>
            </span>
            <span className="instv-circulo">
              <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2.5" /><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4H6.5A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8" /></svg>
            </span>
          </div>
        </div>
      </div>

      <div className="instv-passo">
        <div className="instv-rotulo"><span className="instv-num">2</span>Compartilhar <span style={{ color: "#007aff" }}><IconeCompartilharIos tamanho={27} /></span></div>
        <div className="instv-foto">
          <SetaNumerada n={2} esquerda="86%" />
          <div className="instv-linha">
            <span>Compartilhar</span>
            <span className="instv-icone-alvo instv-alvo"><IconeCompartilharIos tamanho={27} /></span>
          </div>
        </div>
      </div>

      <div className="instv-passo">
        <div className="instv-rotulo"><span className="instv-num">3</span>Adicionar à Tela de Início</div>
        <div className="instv-foto">
          <SetaNumerada n={3} esquerda="86%" />
          <div className="instv-linha">
            <span>Adicionar à Tela de Início</span>
            <span className="instv-icone-alvo instv-alvo">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4.5" /><path d="M12 8.5v7M8.5 12h7" /></svg>
            </span>
          </div>
        </div>
      </div>

      <div className="instv-passo">
        <div className="instv-rotulo"><span className="instv-num">4</span>Adicionar</div>
        <div className="instv-foto">
          <SetaNumerada n={4} esquerda="82%" />
          <div className="instv-topobarra">
            <span style={{ color: "#007aff", fontSize: 16 }}>Cancelar</span>
            <span className="instv-adicionar instv-alvo">Adicionar</span>
          </div>
          <div className="instv-app">
            <span className="instv-app-icone" aria-hidden="true" />
            <span style={{ fontWeight: 800 }}>{nomeApp}</span>
          </div>
        </div>
      </div>

      <p className="instv-obs">Se o seu Safari mostrar Compartilhar direto na barra, ou ⋯ ao lado do endereço, toque nele e vá ao passo 2.</p>
      <button type="button" className="instv-entendi" onClick={aoFechar}>Entendi</button>
    </div>
  );
}
