// Instrução visual de instalação no iPhone (28/12/2026, foto e regra de
// Felipe): imagem fiel passo a passo, seta numerada grande e pouca
// palavra, pensando em quem não lê bem. Compacto (Felipe: "informações
// ficaram muito grandes"): os 4 passos cabem numa tela de celular
// (390x844) sem rolagem, acima da navegação inferior. No Safari atual o Compartilhar
// não aparece direto na barra compacta: primeiro toca-se no ≡ à
// esquerda do endereço. Cartão acima da navegação inferior do
// aplicativo, sem cobri-la e sem bloquear toques fora dele.
const CSS = `
.instv-card{position:fixed;left:12px;right:12px;bottom:calc(92px + env(safe-area-inset-bottom));z-index:2147483000;max-width:430px;margin:0 auto;background:#fff;color:#111;border-radius:20px;padding:12px 14px 10px;box-shadow:0 18px 50px rgba(0,0,0,.45);font-family:system-ui,-apple-system,'Segoe UI',sans-serif;text-align:left;max-height:calc(100dvh - 112px - env(safe-area-inset-bottom));overflow-y:auto;-webkit-overflow-scrolling:touch}
.instv-topo{display:flex;align-items:center;gap:8px}
.instv-topo h3{margin:0;font-size:16.5px;line-height:1.15;flex:1}
.instv-fechar{width:30px;height:30px;flex:none;border:0;border-radius:50%;background:#eee;color:#111;font-size:18px;cursor:pointer}
.instv-passo{margin-top:9px}
.instv-rotulo{display:flex;align-items:center;gap:7px;font-size:15px;font-weight:900}
.instv-num{width:23px;height:23px;flex:none;border-radius:50%;background:#f97316;color:#fff;display:flex;align-items:center;justify-content:center;font-size:13.5px;font-weight:900}
.instv-foto{position:relative;margin-top:3px;background:#e9e9ee;border-radius:14px;padding:17px 8px 7px}
.instv-seta{position:absolute;top:-3px;transform:translateX(-50%);display:flex;align-items:center;gap:1px;pointer-events:none;animation:instv-pula .7s ease-in-out infinite alternate}
.instv-seta .instv-num{width:20px;height:20px;font-size:12px;box-shadow:0 2px 8px rgba(0,0,0,.35)}
@keyframes instv-pula{from{margin-top:0}to{margin-top:7px}}
@keyframes instv-anel{0%{box-shadow:0 0 0 0 rgba(0,122,255,.55)}100%{box-shadow:0 0 0 11px rgba(0,122,255,0)}}
.instv-alvo{border:3px solid #007aff;background:#e8f2ff;animation:instv-anel 1.1s ease-out infinite}
.instv-barra{display:flex;align-items:center;gap:8px}
.instv-circulo{width:40px;height:40px;flex:none;border-radius:50%;background:#fff;box-shadow:0 2px 10px rgba(0,0,0,.18);display:flex;align-items:center;justify-content:center;color:#111}
.instv-capsula{flex:1;min-width:0;height:40px;border-radius:999px;background:#fff;box-shadow:0 2px 10px rgba(0,0,0,.18);display:flex;align-items:center;gap:6px;padding:0 10px 0 5px}
.instv-menu{width:29px;height:29px;flex:none;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:900;color:#007aff}
.instv-dominio{flex:1;min-width:0;text-align:center;font-size:12.5px;color:#555;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.instv-linha{background:#fff;border-radius:13px;min-height:44px;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:5px 12px;box-shadow:0 2px 10px rgba(0,0,0,.12);font-size:15px}
.instv-icone-alvo{width:34px;height:34px;flex:none;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#007aff}
.instv-topobarra{background:#fff;border-radius:13px;min-height:42px;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:5px 12px;box-shadow:0 2px 10px rgba(0,0,0,.12)}
.instv-adicionar{border-radius:999px;padding:5px 11px;color:#007aff;font-weight:900;font-size:15px;white-space:nowrap}
.instv-app{display:flex;align-items:center;gap:9px;margin-top:6px;background:#fff;border-radius:13px;padding:6px 12px;box-shadow:0 2px 10px rgba(0,0,0,.12)}
.instv-app-icone{width:32px;height:32px;flex:none;border-radius:9px;background:linear-gradient(145deg,#0b2239,#f59e0b)}
.instv-obs{margin:8px 0 0;font-size:11.5px;line-height:1.35;color:#555}
.instv-entendi{display:block;width:100%;margin-top:8px;padding:11px;border:0;border-radius:999px;background:#007aff;color:#fff;font-size:15.5px;font-weight:900;cursor:pointer}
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
      <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="#f97316" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 3v15" />
        <path d="m5.5 12.5 6.5 6.5 6.5-6.5" />
      </svg>
    </span>
  );
}

// Chrome no iPhone (30/12/2026, cliente de Felipe usa Chrome como
// padrao): o Compartilhar fica a direita do endereco, sem o passo do
// menu do Safari. Safari continua exatamente como estava.
export function ehChromeIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) && /CriOS/i.test(navigator.userAgent);
}

export function CartaoInstalarIos({ nomeApp, aoFechar }: { nomeApp: string; aoFechar: () => void }) {
  const chrome = ehChromeIos();
  if (chrome) {
    return (
      <div className="instv-card" role="dialog" aria-label="Instalar no iPhone pelo Chrome">
        <style>{CSS}</style>
        <div className="instv-topo">
          <span style={{ color: "#007aff" }}><IconeCompartilharIos tamanho={26} /></span>
          <h3>Instalar no iPhone pelo Chrome</h3>
          <button type="button" className="instv-fechar" aria-label="Fechar" onClick={aoFechar}>×</button>
        </div>

        <div className="instv-passo">
          <div className="instv-rotulo"><span className="instv-num">1</span>Compartilhar <span style={{ color: "#007aff" }}><IconeCompartilharIos tamanho={22} /></span></div>
          <div className="instv-foto">
            <SetaNumerada n={1} esquerda="90%" />
            <div className="instv-barra" aria-label="Barra de endereço do Chrome no iPhone, com o Compartilhar à direita do endereço">
              <span className="instv-capsula">
                <span className="instv-dominio">endereço do site</span>
              </span>
              <span className="instv-circulo instv-alvo" style={{ color: "#007aff" }}>
                <IconeCompartilharIos tamanho={22} />
              </span>
            </div>
          </div>
        </div>

        <div className="instv-passo">
          <div className="instv-rotulo"><span className="instv-num">2</span>Adicionar à Tela de Início</div>
          <div className="instv-foto">
            <SetaNumerada n={2} esquerda="86%" />
            <div className="instv-linha">
              <span>Adicionar à Tela de Início</span>
              <span className="instv-icone-alvo instv-alvo">
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4.5" /><path d="M12 8.5v7M8.5 12h7" /></svg>
              </span>
            </div>
          </div>
        </div>

        <div className="instv-passo">
          <div className="instv-rotulo"><span className="instv-num">3</span>Adicionar</div>
          <div className="instv-foto">
            <SetaNumerada n={3} esquerda="82%" />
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

        <p className="instv-obs">Não apareceu Adicionar à Tela de Início? Atualize o Chrome na App Store e repita — ou abra esta página no Safari e instale por lá.</p>
        <button type="button" className="instv-entendi" onClick={aoFechar}>Entendi</button>
      </div>
    );
  }
  return (
    <div className="instv-card" role="dialog" aria-label="Instalar no iPhone pelo Safari">
      <style>{CSS}</style>
      <div className="instv-topo">
        <span style={{ color: "#007aff" }}><IconeCompartilharIos tamanho={26} /></span>
        <h3>Instalar no iPhone</h3>
        <button type="button" className="instv-fechar" aria-label="Fechar" onClick={aoFechar}>×</button>
      </div>

      <div className="instv-passo">
        <div className="instv-rotulo"><span className="instv-num">1</span>Toque aqui</div>
        <div className="instv-foto">
          <SetaNumerada n={1} esquerda="24%" />
          <div className="instv-barra" aria-label="Barra de baixo do Safari: voltar, endereço com o botão de três linhas à esquerda, atualizar e abas">
            <span className="instv-circulo">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m14.5 5-7 7 7 7" /></svg>
            </span>
            <span className="instv-capsula">
              <span className="instv-menu instv-alvo" aria-hidden="true">≡</span>
              <span className="instv-dominio">endereço do site</span>
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#333" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.6" /><path d="M20 3v4.5h-4.5" /></svg>
            </span>
            <span className="instv-circulo">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2.5" /><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4H6.5A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8" /></svg>
            </span>
          </div>
        </div>
      </div>

      <div className="instv-passo">
        <div className="instv-rotulo"><span className="instv-num">2</span>Compartilhar <span style={{ color: "#007aff" }}><IconeCompartilharIos tamanho={22} /></span></div>
        <div className="instv-foto">
          <SetaNumerada n={2} esquerda="86%" />
          <div className="instv-linha">
            <span>Compartilhar</span>
            <span className="instv-icone-alvo instv-alvo"><IconeCompartilharIos tamanho={22} /></span>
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
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4.5" /><path d="M12 8.5v7M8.5 12h7" /></svg>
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

      <p className="instv-obs">Compartilhar direto na barra ou ⋯? Toque nele e vá ao passo 2.</p>
      <button type="button" className="instv-entendi" onClick={aoFechar}>Entendi</button>
    </div>
  );
}
