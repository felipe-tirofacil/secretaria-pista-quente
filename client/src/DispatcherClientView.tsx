// ---------------------------------------------------------------------------
// Página pública do cliente do despachante — hospedada aqui
// (tirofacil.com.br/despachante/<slug>), com o Google Drive funcionando
// para o público. Mesmo fluxo em 4 etapas da demonstração aprovada pelo
// Felipe (artefato pagina-do-despachante-demonstracao): serviço, checklist
// de documentos com anexo de foto/PDF por item, dados/endereço, revisão
// com ficha para o WhatsApp — e os anexos sobem de verdade para o Google
// Drive do despachante conectado (POST /api/public/despachante/:slug/anexo).
// Sem conexão, mantém a prévia local + WhatsApp, sem quebrar nada.
//
// Regra do nome (corrigida na demonstração em 09/12/2026): o anexo é
// feito na etapa 2, mas o nome do cliente só é preenchido na etapa 3 —
// por isso o upload fica pendente até o nome existir e só então é
// enviado, para o POST nunca ir com o cliente vazio.
// ---------------------------------------------------------------------------
import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import capaDemoUrl from "./assets/despachante-capa.webp";
import perfilDemoUrl from "./assets/despachante-perfil.webp";
import documentosDemoUrl from "./assets/despachante-documentos.webp";

// Imagens da demonstração aprovada (artefato
// pagina-do-despachante-demonstracao): capa ilustrada, foto de perfil
// fictícia e ilustração do checklist. São o visual padrão da página
// quando o despachante não enviou foto de capa/perfil — igualzinho à
// demo, sem a barra branca da plataforma Muse (que não faz parte da
// página).

export interface DispatcherPageData {
  nome: string;
  slug: string;
  whatsapp: string;
  whatsappExibido: string;
  instagram: string;
  cidade: string;
  uf: string;
  servicos: string;
  observacoes: string;
  fotoPerfilUrl: string | null;
  fotoCapaUrl: string | null;
}

interface Service {
  name: string;
  desc: string;
  // Ícone da demonstração: SVG de traço, dentro do quadrado
  // arredondado contornado em azul-claro à esquerda do card.
  icon: string;
  docs: [string, string][];
}

// Mesmos serviços e checklists da demonstração aprovada — não mudar o
// conteúdo sem o Felipe pedir.
const SERVICES: Record<string, Service> = {
  cr: {
    name: "CR — Certificado de Registro (CAC)",
    desc: "Primeiro CR de caçador, atirador desportivo ou colecionador, junto ao Exército.",
    icon: "M12 3l7 3v5c0 4.5-3 8.4-7 10-4-1.6-7-5.5-7-10V6l7-3z M9.5 12l2 2 3.5-4",
    docs: [
      ["Certidões de antecedentes — Federal, Estadual, Eleitoral e Militar", "As quatro certidões, dentro da validade."],
      ["Comprovante de ocupação lícita", "Carteira de trabalho, contrato, declaração do empregador ou equivalente."],
      ["Comprovante de residência", "Conta ou documento no seu nome, no endereço declarado."],
      ["Segundo endereço de guarda, quando houver", "Se a arma ficar guardada em outro local, esse endereço também entra no processo."],
      ["Laudo de capacidade técnica", "Avaliação com instrutor de tiro credenciado."],
      ["Laudo psicológico", "Avaliação com psicólogo credenciado."],
      ["Declaração de não responder a inquérito ou processo", "Declaração assinada, no modelo do processo."],
      ["Filiação a entidade de tiro", "Comprovante de filiação vigente."],
      ["Habitualidade", "Comprovantes das habitualidades exigidas para o nível."],
    ],
  },
  renovacao: {
    name: "Renovação de CRAF",
    desc: "Renovação do registro da arma, com a documentação atualizada do titular.",
    icon: "M4 5v6h6 M20 19v-6h-6 M5.5 11a8 8 0 0 1 14-2.5L20 11 M19 13a8 8 0 0 1-14 2.5L4 13",
    docs: [
      ["Certidões de antecedentes — Federal, Estadual, Eleitoral e Militar", "As quatro certidões, atualizadas e dentro da validade."],
      ["Comprovante de ocupação lícita", "Documento atual que comprove sua ocupação."],
      ["Comprovante de residência", "No endereço atual declarado."],
      ["Segundo endereço de guarda, quando houver", "Se a arma ficar guardada em outro local."],
      ["Laudo de capacidade técnica", "Avaliação com instrutor de tiro credenciado."],
      ["Laudo psicológico", "Avaliação com psicólogo credenciado."],
      ["Declaração de não responder a inquérito ou processo", "Declaração assinada, no modelo do processo."],
      ["Filiação a entidade de tiro", "Comprovante de filiação vigente."],
      ["Habitualidade", "Comprovantes das habitualidades do período."],
    ],
  },
  posse: {
    name: "Posse de arma (Polícia Federal)",
    desc: "Aquisição e registro para posse de arma em casa ou no local de trabalho.",
    icon: "M4 11l8-7 8 7 M6 10v9h12v-9 M10 19v-5h4v5",
    docs: [
      ["Requerimento", "Formulário do processo, preenchido e assinado."],
      ["Foto 3x4", "Foto recente, no padrão de documento."],
      ["RG", "Documento de identidade legível, frente e verso."],
      ["CPF", "Cadastro de Pessoa Física."],
      ["Certidões de antecedentes", "Certidões exigidas, dentro da validade."],
      ["Comprovante de ocupação lícita", "Documento que comprove sua ocupação."],
      ["Comprovante de residência", "No endereço onde a arma ficará."],
      ["Laudo psicológico", "Avaliação com psicólogo credenciado."],
      ["Avaliação do instrutor", "Laudo de capacidade técnica com instrutor credenciado."],
    ],
  },
  craf: {
    name: "CRAF — Registro da arma",
    desc: "Emissão do CRAF de arma já adquirida, com compra autorizada.",
    icon: "M7 3h7l4 4v14H7z M14 3v4h4 M10 12h5 M10 16h5",
    docs: [
      ["Documento pessoal", "RG ou CNH legível, frente e verso."],
      ["Nota fiscal da arma", "Nota fiscal de compra da arma."],
      ["Autorização de compra deferida", "Autorização já aprovada no processo de aquisição."],
    ],
  },
  guia: {
    name: "Guia de Tráfego",
    desc: "Autorização para transportar a arma entre origem e destino declarados.",
    icon: "M4 18V6l5-2v14l-5 2z M9 4l6 2v14l-6-2 M15 6l5-2v14l-5 2 M17.5 10h.01",
    docs: [
      ["Documento pessoal", "RG ou CNH legível, frente e verso."],
      ["CRAF da arma", "Registro da arma que será transportada."],
      ["CR, quando aplicável", "Certificado de Registro do titular, se o caso exigir."],
      ["Endereços de origem e destino", "Preenchidos na etapa de dados desta ficha."],
      ["Finalidade do transporte", "Treinamento, competição, manutenção ou outra finalidade declarada."],
    ],
  },
  nivel: {
    name: "Alteração de Nível (CAC)",
    desc: "Mudança de nível do atirador, com comprovação de habitualidade e participações.",
    icon: "M4 19V10 M10 19V5 M16 19v-8 M21 19H3 M16 5l1.5 1.5L21 3",
    docs: [
      ["Documento pessoal", "RG ou CNH legível, frente e verso."],
      ["Certidões de antecedentes", "Certidões exigidas, dentro da validade."],
      ["Comprovante de ocupação lícita", "Documento que comprove sua ocupação."],
      ["Comprovante de residência", "No endereço atual declarado."],
      ["Capacidade técnica", "Laudo/avaliação com instrutor credenciado."],
      ["Participações em treinamentos e competições", "Comprovantes das participações exigidas para o novo nível."],
      ["Filiação a entidade de tiro", "Comprovante de filiação vigente."],
      ["Habitualidade", "Comprovantes das habitualidades exigidas para o nível pretendido."],
    ],
  },
};

type DriveStatus = "pending" | "sending" | "saved" | "local";
interface Attachment {
  name: string;
  size: number;
  type: string;
  dataUrl: string | null;
  driveStatus: DriveStatus;
  driveConnected: boolean;
  uploadedCliente?: string;
  uploading?: boolean;
  triedWithName?: boolean;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace(".", ",")} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

function maskCPF(v: string): string {
  v = v.replace(/\D/g, "").slice(0, 11);
  return v.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}
function maskTel(v: string): string {
  v = v.replace(/\D/g, "").slice(0, 11);
  if (v.length > 6) return `(${v.slice(0, 2)}) ${v.slice(2, v.length - 4)}-${v.slice(-4)}`;
  if (v.length > 2) return `(${v.slice(0, 2)}) ${v.slice(2)}`;
  if (v.length > 0) return `(${v}`;
  return v;
}
function maskCEP(v: string): string {
  v = v.replace(/\D/g, "").slice(0, 8);
  return v.length > 5 ? `${v.slice(0, 5)}-${v.slice(5)}` : v;
}

const UFS = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];

export function DispatcherClientView({ slug }: { slug: string }) {
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [page, setPage] = useState<DispatcherPageData | null>(null);
  const [driveConnected, setDriveConnected] = useState(false);
  const [step, setStep] = useState(1);
  const [service, setService] = useState<string | null>(null);
  const [docStatus, setDocStatus] = useState("");
  const [attachments, setAttachments] = useState<Record<string, Attachment>>({});
  const [form, setForm] = useState({
    nome: "", cpf: "", tel: "", email: "", cep: "", uf: "",
    rua: "", num: "", comp: "", bairro: "", cidade: "", guarda: "",
    origem: "", destino: "", finalidade: "", obs: "",
  });
  const [fieldErr, setFieldErr] = useState<Record<string, boolean>>({});
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);
  const progressRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    api.getPublicDispatcherPage(slug).then((res: any) => {
      if (!alive) return;
      if (res?.ok && res.page) {
        setPage(res.page);
        setDriveConnected(Boolean(res.driveConnected));
      } else {
        setNotFound(true);
      }
      setLoading(false);
    }).catch(() => {
      if (!alive) return;
      setNotFound(true);
      setLoading(false);
    });
    return () => { alive = false; };
  }, [slug]);

  function setField(key: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFieldErr((prev) => ({ ...prev, [key]: false }));
  }

  function go(n: number) {
    setStep(n);
    setErr("");
    progressRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function attachKey(idx: number): string {
    return `${service}_${idx}`;
  }

  function updateAttachment(key: string, patch: Partial<Attachment>) {
    setAttachments((prev) => {
      const cur = prev[key];
      if (!cur) return prev;
      return { ...prev, [key]: { ...cur, ...patch } };
    });
  }

  async function uploadAttachment(idx: number) {
    const key = attachKey(idx);
    const att = attachments[key];
    if (!att || !att.dataUrl || att.uploading) return;
    const clienteName = form.nome.trim();
    if (!clienteName) {
      updateAttachment(key, { driveStatus: "pending", driveConnected: false });
      return;
    }
    const svc = service ? SERVICES[service] : undefined;
    const itemTitle = svc?.docs[idx]?.[0] ?? "";
    const base64 = att.dataUrl.includes(",") ? att.dataUrl.split(",").slice(1).join(",") : att.dataUrl;
    updateAttachment(key, { driveStatus: "sending", uploading: true, triedWithName: true });
    try {
      const data = await api.uploadDispatcherAttachment({
        slug,
        cliente: clienteName,
        servico: svc?.name ?? service ?? "",
        item: itemTitle,
        filename: att.name,
        mimeType: att.type || "application/octet-stream",
        dataBase64: base64,
      });
      if (data?.driveConnected) {
        updateAttachment(key, { driveStatus: "saved", driveConnected: true, uploadedCliente: clienteName, uploading: false });
      } else {
        updateAttachment(key, { driveStatus: "local", driveConnected: false, uploading: false });
      }
    } catch {
      updateAttachment(key, { driveStatus: "local", driveConnected: false, uploading: false });
    }
  }

  function flushDriveUploads() {
    if (!service) return;
    const nome = form.nome.trim();
    if (!nome) return;
    const svc = SERVICES[service];
    if (!svc) return;
    svc.docs.forEach((_d, idx) => {
      const att = attachments[attachKey(idx)];
      if (!att || !att.dataUrl) return;
      if (att.driveStatus === "pending") void uploadAttachment(idx);
      else if (att.driveStatus === "saved" && att.uploadedCliente !== nome) void uploadAttachment(idx);
      else if (att.driveStatus === "local" && !att.triedWithName) void uploadAttachment(idx);
    });
  }

  function handleFile(idx: number, file: File | null) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : null;
      const key = attachKey(idx);
      setAttachments((prev) => ({
        ...prev,
        [key]: {
          name: file.name,
          size: file.size,
          type: file.type || (file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : ""),
          dataUrl,
          driveStatus: dataUrl ? (form.nome.trim() ? "sending" : "pending") : "local",
          driveConnected: false,
        },
      }));
      if (dataUrl) void uploadAttachment(idx);
    };
    reader.onerror = () => {
      const key = attachKey(idx);
      setAttachments((prev) => ({
        ...prev,
        [key]: { name: file.name, size: file.size, type: file.type || "", dataUrl: null, driveStatus: "local", driveConnected: false },
      }));
    };
    reader.readAsDataURL(file);
  }

  function attachedInfo() {
    if (!service) return { done: [] as { idx: number; title: string; file: Attachment }[], missing: [] as { idx: number; title: string }[], total: 0 };
    const svc = SERVICES[service];
    const done: { idx: number; title: string; file: Attachment }[] = [];
    const missing: { idx: number; title: string }[] = [];
    svc.docs.forEach((d, idx) => {
      const a = attachments[attachKey(idx)];
      if (a) done.push({ idx, title: d[0], file: a });
      else missing.push({ idx, title: d[0] });
    });
    return { done, missing, total: svc.docs.length };
  }

  function validate(): boolean {
    const errs: Record<string, boolean> = {};
    if (form.nome.trim().split(" ").length < 2) errs.nome = true;
    if (form.cpf.replace(/\D/g, "").length !== 11) errs.cpf = true;
    if (form.tel.replace(/\D/g, "").length < 10) errs.tel = true;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errs.email = true;
    if (form.cep.replace(/\D/g, "").length !== 8) errs.cep = true;
    if (!form.uf) errs.uf = true;
    if (!form.rua.trim()) errs.rua = true;
    if (!form.num.trim()) errs.num = true;
    if (!form.bairro.trim()) errs.bairro = true;
    if (!form.cidade.trim()) errs.cidade = true;
    if (service === "guia") {
      if (!form.origem.trim()) errs.origem = true;
      if (!form.destino.trim()) errs.destino = true;
      if (!form.finalidade.trim()) errs.finalidade = true;
    }
    setFieldErr(errs);
    return Object.keys(errs).length === 0;
  }

  function endereco(): string {
    if (!form.rua.trim()) return "—";
    let e = `${form.rua.trim()}, ${form.num.trim()}`;
    if (form.comp.trim()) e += ` — ${form.comp.trim()}`;
    e += ` · ${form.bairro.trim()} · ${form.cidade.trim()}/${form.uf} · CEP ${form.cep.trim()}`;
    return e;
  }

  function fichaText(): string {
    const svc = service ? SERVICES[service] : undefined;
    const info = attachedInfo();
    const v = (s: string) => (s.trim() ? s.trim() : "—");
    const lines: string[] = [];
    lines.push("📋 *FICHA DO CLIENTE — DESPACHANTE*");
    lines.push("━━━━━━━━━━━━━━━");
    lines.push(`🔹 *Serviço:* ${svc?.name ?? "—"}`);
    lines.push(`🔹 *Documentos:* ${docStatus || "Não informado"}`);
    lines.push("");
    lines.push("👤 *DADOS PESSOAIS*");
    lines.push(`• *Nome:* ${v(form.nome)}`);
    lines.push(`• *CPF:* ${v(form.cpf)}`);
    lines.push(`• *Telefone/WhatsApp:* ${v(form.tel)}`);
    lines.push(`• *E-mail:* ${v(form.email)}`);
    lines.push("");
    lines.push("🏠 *ENDEREÇO*");
    lines.push(`• ${endereco()}`);
    if (form.guarda.trim()) lines.push(`• *Segundo endereço de guarda:* ${form.guarda.trim()}`);
    if (service === "guia") {
      lines.push("");
      lines.push("🧭 *TRANSPORTE — GUIA DE TRÁFEGO*");
      lines.push(`• *Origem:* ${form.origem.trim()}`);
      lines.push(`• *Destino:* ${form.destino.trim()}`);
      lines.push(`• *Finalidade:* ${form.finalidade.trim()}`);
    }
    lines.push("");
    lines.push(`📎 *DOCUMENTOS ANEXADOS (${info.done.length} de ${info.total})*`);
    if (info.done.length === 0) {
      lines.push("• Nenhum arquivo anexado na página");
    } else {
      info.done.forEach((it) => {
        const suffix = it.file.driveStatus === "saved"
          ? " — Salvo no Google Drive do despachante"
          : (it.file.driveStatus === "sending" || it.file.driveStatus === "pending")
            ? " — Enviando para o Google Drive do despachante" : "";
        lines.push(`✅ ${it.title} — _${it.file.name}_${suffix}`);
      });
    }
    if (info.missing.length) {
      lines.push("");
      lines.push(`⚠️ *DOCUMENTOS QUE FALTAM (${info.missing.length})*`);
      info.missing.forEach((it) => lines.push(`• ${it.title}`));
    } else {
      lines.push("");
      lines.push("✅ *Checklist completo — todos os documentos anexados.*");
    }
    if (form.obs.trim()) {
      lines.push("");
      lines.push("📝 *OBSERVAÇÕES*");
      lines.push(form.obs.trim());
    }
    lines.push("");
    lines.push(info.missing.length ? "_Os documentos que faltam serão enviados em seguida nesta conversa._" : "_Arquivos anexados na página do despachante._");
    // Rodapé da Tiro Fácil (pedido do Felipe, 10/12/2026): toda
    // mensagem enviada ao cliente pelo WhatsApp termina informando
    // que foi emitida por tirofacil.com.br.
    lines.push("");
    lines.push("— Mensagem emitida por tirofacil.com.br");
    return lines.join("\n");
  }

  // --- Render: carregando / não encontrada ---------------------------------
  if (loading) {
    return (
      <div className="min-h-[80vh] bg-[#0a1628] px-5 py-10 text-center text-[#b3c4db]">
        <p>Carregando a página do despachante…</p>
      </div>
    );
  }
  if (notFound || !page) {
    return (
      <div className="mx-auto flex min-h-[80vh] w-full max-w-sm flex-col justify-center bg-[#0a1628] px-5 py-8 text-[#eef3fb]">
        <h1 className="text-center font-bold text-2xl">Página não encontrada</h1>
        <p className="mt-3 text-center text-sm text-[#b3c4db]">
          Este link de despachante não existe mais ou foi digitado errado. Confira o endereço ou fale com o suporte: suporte@tirofacil.com.br.
        </p>
      </div>
    );
  }

  const svc = service ? SERVICES[service] : undefined;
  const info = attachedInfo();
  const ficha = step === 4 ? fichaText() : "";
  const waHref = `https://wa.me/${page.whatsapp}?text=${encodeURIComponent(ficha)}`;
  // Nome bicolor igual à demonstração: primeiro nome em branco,
  // o resto do nome em azul-claro.
  const nameWords = page.nome.split(" ").filter(Boolean);
  const nameParts = { first: nameWords[0] ?? page.nome, rest: nameWords.slice(1).join(" ") };
  const inputCls = (bad?: boolean) =>
    `w-full rounded-[11px] border-[1.5px] bg-[#0f2342] px-3 py-[11px] text-base text-[#eef3fb] outline-none ${bad ? "border-[#ff9c8a]" : "border-[#2e4f7a] focus:border-[#7db1ec]"}`;
  const labelCls = "mb-[5px] block text-[13.5px] font-semibold uppercase tracking-[0.04em] text-[#b3c4db]";

  function driveNote(att: Attachment): string {
    if (att.driveStatus === "sending") return "Enviando para o Google Drive do despachante…";
    if (att.driveStatus === "pending") return "Aguardando seu nome (etapa 3) para enviar ao Google Drive do despachante";
    if (att.driveStatus === "saved") return "✓ Salvo no Google Drive do despachante";
    return "Drive não conectado — arquivo fica na prévia desta página e listado na ficha do WhatsApp";
  }

  return (
    <div className="min-h-screen bg-[#0a1628] text-[#eef3fb]" style={{ fontFamily: "Barlow, system-ui, sans-serif" }}>
      <div className="mx-auto max-w-[680px] px-4 pb-12">
        {/* Logo Tiro Fácil — igual à demonstração: marca quadrada azul
            com alvo branco, "TIRO FÁCIL" em branco com "FÁCIL" em azul-claro. */}
        <div className="flex items-center px-0.5 py-3.5">
          <a href="https://tirofacil.com.br/" target="_blank" rel="noopener" className="flex items-center gap-2.5 text-[#eef3fb] no-underline">
            <span className="grid h-[38px] w-[38px] flex-none place-items-center rounded-[10px] bg-[#2b6ac8] text-white" aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1" fill="currentColor" /></svg>
            </span>
            <span>
              <span className="block text-2xl font-bold uppercase leading-none tracking-wide" style={{ fontFamily: "'Barlow Condensed', sans-serif" }}>Tiro <span className="text-[#7db1ec]">Fácil</span></span>
              <span className="mt-0.5 block text-[11px] uppercase tracking-wider text-[#8da3bf]">tirofacil.com.br</span>
            </span>
          </a>
        </div>

        {/* Capa e perfil — igual à demonstração: capa ilustrada (ou a
            foto de capa do despachante, quando ele enviou uma) e foto
            de perfil (ou a foto fictícia da demo), nome bicolor:
            primeiro nome em branco, resto em azul-claro. */}
        <div className="relative -mx-4">
          <img src={page.fotoCapaUrl ?? capaDemoUrl} alt={page.fotoCapaUrl ? `Foto de capa de ${page.nome}` : "Mesa de trabalho com pastas, checklists e celular"} className="h-[160px] w-full object-cover md:h-[190px]" style={{ objectPosition: "center 38%" }} />
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[#0a1628]" aria-hidden="true" />
        </div>
        <div className="relative z-[3] -mt-[38px] flex items-end gap-4 md:-mt-[52px]">
          <img src={page.fotoPerfilUrl ?? perfilDemoUrl} alt={`Foto de perfil de ${page.nome}`} className="h-[88px] w-[88px] flex-none rounded-full border-[3px] border-[#7db1ec] bg-[#132c52] object-cover md:h-[104px] md:w-[104px]" />
          <div className="min-w-0 pb-1.5">
            <h1 className="text-[27px] font-bold uppercase leading-none md:text-[32px]" style={{ fontFamily: "'Barlow Condensed', sans-serif" }}>{nameParts.first} <span className="text-[#7db1ec]">{nameParts.rest}</span></h1>
            <div className="mt-1 text-[15px] font-semibold text-[#7db1ec]">Despachante documentalista — armas e CAC</div>
            <div className="text-sm text-[#b3c4db]">{page.cidade} · {page.uf} &nbsp;·&nbsp; Atendimento pelo WhatsApp</div>
          </div>
        </div>

        <div className="mt-5">
          <h2 className="text-[26px] font-bold uppercase leading-tight" style={{ fontFamily: "'Barlow Condensed', sans-serif" }}>Seu processo sem papelada perdida</h2>
          <p className="mt-1.5 text-[#b3c4db]">Escolha o serviço, veja exatamente quais documentos separar, preencha seus dados uma única vez e envie tudo organizado direto para o meu WhatsApp. Nada de documento pela metade nem conversa picada.</p>
          <div className="mt-4 grid grid-cols-4 gap-2">
            {["Escolha o serviço", "Anexe os documentos", "Preencha seus dados", "Envie pelo WhatsApp"].map((t, i) => (
              <div key={t} className="rounded-xl border border-[#2e4f7a] bg-[#132c52] px-2 py-2.5 text-center">
                <b className="block text-xl text-[#7db1ec]">{i + 1}</b>
                <span className="block text-xs leading-tight text-[#b3c4db]">{t}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Progresso */}
        <div ref={progressRef} className="sticky top-0 z-20 -mx-4 mt-[22px] border-b border-[#2e4f7a] bg-[#0a1628f2] px-4 pb-2.5 pt-3 backdrop-blur">
          <div className="flex gap-1.5">
            {["Serviço", "Documentos", "Seus dados", "Revisão"].map((t, i) => (
              <div key={t} className={`flex-1 pt-1.5 text-center text-xs font-semibold uppercase ${step === i + 1 ? "text-[#7db1ec]" : step > i + 1 ? "text-[#b3c4db]" : "text-[#8da3bf]"}`}>
                <span className={`mb-[7px] block h-[5px] rounded-full ${step >= i + 1 ? "bg-[#7db1ec]" : "bg-[#1e3a5f]"}`} />
                {t}
              </div>
            ))}
          </div>
        </div>

        {/* Pular para */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <span className="mr-0.5 text-xs font-bold uppercase tracking-wide text-[#8da3bf]">Pular para:</span>
          {["1 · Serviço", "2 · Documentos", "3 · Seus dados", "4 · Revisão"].map((t, i) => (
            <button key={t} type="button" onClick={() => {
              if (i === 0) { go(1); return; }
              if (!service) { setService("cr"); }
              if (i === 3) { flushDriveUploads(); }
              go(i + 1);
            }} className="min-h-[38px] rounded-full border border-[#41699c] bg-transparent px-3.5 py-2 text-[13.5px] font-semibold text-[#b3c4db]">{t}</button>
          ))}
        </div>

        {/* ETAPA 1 — Serviço */}
        {step === 1 && (
          <section className="mt-[22px]">
            <h2 className="text-[27px] font-bold uppercase leading-tight" style={{ fontFamily: "'Barlow Condensed', sans-serif" }}>Qual serviço você precisa?</h2>
            <p className="mt-0.5 text-[15px] text-[#b3c4db]">Toque em um serviço para ver os documentos exigidos.</p>
            <div className="mt-3.5 grid gap-2.5">
              {Object.entries(SERVICES).map(([key, s]) => (
                <button key={key} type="button" onClick={() => { setService(key); setErr(""); }}
                  className={`flex w-full items-start gap-3 rounded-[14px] border-[1.5px] p-[15px_14px] text-left ${service === key ? "border-[#7db1ec] bg-[#1b3a68]" : "border-[#2e4f7a] bg-[#132c52]"}`}>
                  <span className="grid h-11 w-11 flex-none place-items-center rounded-[11px] border border-[#41699c] bg-[#1a3766] text-[#7db1ec]" aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={s.icon} /></svg>
                  </span>
                  <span className="min-w-0 flex-1">
                    <b className="block text-[17.5px] leading-snug">{s.name}</b>
                    <small className="mt-0.5 block text-sm leading-snug text-[#b3c4db]">{s.desc}</small>
                  </span>
                  <span className={`flex-none whitespace-nowrap rounded-full border px-2 py-1 text-xs font-bold ${service === key ? "border-[#2b6ac8] bg-[#2b6ac8] text-white" : "border-[#2e4f7a] bg-[#0f2342] text-[#b3c4db]"}`}>{s.docs.length} documentos</span>
                </button>
              ))}
            </div>
            {err && <p className="mt-2.5 text-sm text-[#ff9c8a]">{err}</p>}
            <div className="mt-[22px] flex gap-2.5">
              <button type="button" onClick={() => { if (!service) { setErr("Escolha um serviço para continuar."); return; } go(2); }}
                className="min-h-[52px] flex-1 rounded-xl bg-[#2b6ac8] px-4 py-3.5 text-base font-bold text-white">Ver documentos do serviço →</button>
            </div>
          </section>
        )}

        {/* ETAPA 2 — Checklist */}
        {step === 2 && svc && (
          <section className="mt-[22px]">
            <div className="mb-3.5 flex items-center gap-3.5">
              <img src={documentosDemoUrl} alt="Ilustração de prancheta com checklist, documento e pasta, em azul-marinho e azul" className="h-16 w-16 flex-none rounded-xl border border-[#41699c] object-cover" />
              <div>
                <h2 className="text-[27px] font-bold uppercase leading-tight" style={{ fontFamily: "'Barlow Condensed', sans-serif" }}>Checklist de documentos</h2>
                <p className="mt-0.5 text-[15px] text-[#b3c4db]">Separe estes documentos antes de enviar.</p>
              </div>
            </div>
            <div className="mt-3.5 overflow-hidden rounded-[14px] border border-[#2e4f7a] bg-[#132c52]">
              <div className="flex items-baseline justify-between gap-2.5 border-b border-[#2e4f7a] px-4 py-3.5">
                <b className="text-[17px]">{svc.name}</b>
                <span className="whitespace-nowrap text-[13.5px] font-bold text-[#7db1ec]">{info.done.length} de {info.total} anexados</span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 border-b border-[#2e4f7a] bg-[#0f2342] px-4 py-2.5">
                <strong className="whitespace-nowrap text-sm"><b className="text-[#7db1ec]">{info.done.length}</b> de {info.total} anexados</strong>
                <div className="h-2 min-w-20 flex-1 overflow-hidden rounded-full bg-[#1e3a5f]">
                  <i className="block h-full rounded-full bg-[#7db1ec] transition-all" style={{ width: info.total ? `${Math.round((info.done.length / info.total) * 100)}%` : "0%" }} />
                </div>
                <span className="whitespace-nowrap text-xs text-[#8da3bf]">{info.done.length === 0 ? "Toque em Anexar em cada item" : info.missing.length === 0 ? "Tudo anexado ✓" : `Faltam ${info.missing.length}`}</span>
              </div>
              <ul className="list-none py-1.5">
                {svc.docs.map((d, idx) => {
                  const att = attachments[attachKey(idx)];
                  const isImg = att?.type?.startsWith("image/") && att.dataUrl;
                  return (
                    <li key={idx} className={`px-4 py-3 ${att ? "border-l-[3px] border-[#7db1ec]" : ""} ${idx > 0 ? "border-t border-[#23406a]" : ""}`}>
                      <div className="flex items-start gap-2.5">
                        <span className={`mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full border text-[13px] font-bold ${att ? "border-[#2b6ac8] bg-[#2b6ac8] text-white" : "border-[#41699c] bg-[#1a3766] text-[#7db1ec]"}`}>✓</span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-base">{d[0]}</span>
                          <small className="block text-[13.5px] text-[#b3c4db]">{d[1]}</small>
                        </span>
                      </div>
                      <div className="ml-[35px] mt-2.5">
                        <input type="file" accept="image/*,application/pdf,.pdf" className="sr-only" id={`dp-file-${idx}`}
                          onChange={(e) => { handleFile(idx, e.target.files?.[0] ?? null); e.target.value = ""; }} />
                        <label htmlFor={`dp-file-${idx}`}
                          className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border-[1.5px] px-3.5 py-2 text-sm font-bold ${att ? "border-[#2b6ac8] bg-[#2b6ac8] text-white" : "border-dashed border-[#41699c] text-[#7db1ec]"}`}>
                          {att ? "Trocar arquivo" : "Anexar foto ou PDF"}
                        </label>
                        {att && (
                          <div className="mt-2 flex items-center gap-2.5 rounded-[11px] border border-[#2e4f7a] bg-[#0f2342] p-2">
                            {isImg ? (
                              <img src={att.dataUrl ?? ""} alt={`Prévia de ${d[0]}`} className="h-14 w-14 flex-none rounded-lg border border-[#41699c] object-cover" />
                            ) : (
                              <span className="grid h-14 w-14 flex-none place-items-center rounded-lg border border-[#5a2a24] bg-[#2a1210] text-[13px] font-extrabold text-[#ff9a8a]">PDF</span>
                            )}
                            <span className="min-w-0 flex-1">
                              <b className="block truncate text-sm leading-snug" title={att.name}>{att.name}</b>
                              <small className="mt-0.5 block text-xs text-[#b3c4db]">{formatSize(att.size)}{att.type?.includes("pdf") ? " · PDF" : " · Foto"}</small>
                              <span className="font-bold text-xs text-[#7ee2a8]">✓ Anexado</span>
                              <span className={`mt-0.5 block text-xs leading-snug ${att.driveStatus === "saved" ? "font-bold text-[#7ee2a8]" : "text-[#8da3bf]"}`}>{driveNote(att)}</span>
                            </span>
                            <button type="button" aria-label={`Remover anexo de ${d[0]}`}
                              onClick={() => setAttachments((prev) => { const next = { ...prev }; delete next[attachKey(idx)]; return next; })}
                              className="grid h-9 w-9 flex-none place-items-center rounded-full border border-[#41699c] text-lg leading-none text-[#b3c4db]">×</button>
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className="mt-3 rounded-[14px] border border-dashed border-[#41699c] bg-[#0f2342] p-3.5 text-sm text-[#b3c4db]">
              <strong className="text-[#eef3fb]">Anexe aqui mesmo:</strong> toque em <strong className="text-[#eef3fb]">Anexar</strong> em cada documento para enviar foto ou PDF direto nesta página. Quando o Google Drive do despachante está conectado, o arquivo é salvo lá, organizado na pasta com o seu nome — por isso o envio acontece assim que você informa seu nome na etapa 3, e você vê a confirmação em cada item; se não estiver, ele fica na prévia desta página e listado na ficha do WhatsApp. Confira a prévia antes de continuar — documento ilegível ou cortado atrasa o processo. O que faltar aparece listado na revisão.
            </div>

            <h3 className="mt-5 text-xl uppercase text-[#7db1ec]">Situação dos seus documentos</h3>
            <div className="mt-2.5 grid gap-2">
              {["Já tenho todos os documentos separados", "Tenho parte dos documentos", "Ainda vou providenciar os documentos"].map((v, i) => (
                <button key={v} type="button" onClick={() => { setDocStatus(v); setErr(""); }}
                  className={`flex items-center gap-2.5 rounded-xl border-[1.5px] p-[13px_14px] text-left text-base ${docStatus === v ? "border-[#7db1ec] bg-[#1b3a68]" : "border-[#2e4f7a] bg-[#132c52]"}`}>
                  <span className={`h-5 w-5 flex-none rounded-full border-2 ${docStatus === v ? "border-[#7db1ec] bg-[#7db1ec] shadow-[inset_0_0_0_4px_#1b3a68]" : "border-[#41699c]"}`} />
                  {["Já tenho todos separados", "Tenho parte deles", "Ainda vou providenciar"][i]}
                </button>
              ))}
            </div>
            {err && <p className="mt-2.5 text-sm text-[#ff9c8a]">{err}</p>}
            <div className="mt-[22px] flex gap-2.5">
              <button type="button" onClick={() => go(1)} className="min-h-[52px] rounded-xl border-[1.5px] border-[#41699c] px-[18px] py-3.5 text-base font-bold">← Voltar</button>
              <button type="button" onClick={() => { if (!docStatus) { setErr("Informe a situação dos documentos."); return; } go(3); }}
                className="min-h-[52px] flex-1 rounded-xl bg-[#2b6ac8] px-4 py-3.5 text-base font-bold text-white">Preencher meus dados →</button>
            </div>
          </section>
        )}

        {/* ETAPA 3 — Dados */}
        {step === 3 && (
          <section className="mt-[22px]">
            <h2 className="text-[27px] font-bold uppercase leading-tight" style={{ fontFamily: "'Barlow Condensed', sans-serif" }}>Seus dados</h2>
            <p className="mt-0.5 text-[15px] text-[#b3c4db]">Preencha com atenção: é assim que seu nome vai para o processo.</p>

            <h3 className="mt-5 text-xl uppercase text-[#7db1ec]">Dados pessoais</h3>
            <div className="mt-2.5 grid gap-3">
              <label className="block"><span className={labelCls}>Nome completo *</span>
                <input value={form.nome} onChange={(e) => setField("nome", e.target.value)} onBlur={() => flushDriveUploads()} placeholder="Seu nome completo" className={inputCls(fieldErr.nome)} /></label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block"><span className={labelCls}>CPF *</span>
                  <input value={form.cpf} onChange={(e) => setField("cpf", maskCPF(e.target.value))} inputMode="numeric" placeholder="000.000.000-00" className={inputCls(fieldErr.cpf)} /></label>
                <label className="block"><span className={labelCls}>Telefone / WhatsApp *</span>
                  <input value={form.tel} onChange={(e) => setField("tel", maskTel(e.target.value))} inputMode="tel" placeholder="(00) 00000-0000" className={inputCls(fieldErr.tel)} /></label>
              </div>
              <label className="block"><span className={labelCls}>E-mail *</span>
                <input value={form.email} onChange={(e) => setField("email", e.target.value)} type="email" placeholder="voce@email.com" className={inputCls(fieldErr.email)} /></label>
            </div>

            <h3 className="mt-5 text-xl uppercase text-[#7db1ec]">Endereço</h3>
            <div className="mt-2.5 grid gap-3">
              <div className="grid grid-cols-[1fr_84px] gap-3">
                <label className="block"><span className={labelCls}>CEP *</span>
                  <input value={form.cep} onChange={(e) => setField("cep", maskCEP(e.target.value))} inputMode="numeric" placeholder="00000-000" className={inputCls(fieldErr.cep)} /></label>
                <label className="block"><span className={labelCls}>UF *</span>
                  <select value={form.uf} onChange={(e) => setField("uf", e.target.value)} className={inputCls(fieldErr.uf)}>
                    <option value="">—</option>
                    {UFS.map((u) => <option key={u} value={u}>{u}</option>)}
                  </select></label>
              </div>
              <label className="block"><span className={labelCls}>Endereço (rua / avenida) *</span>
                <input value={form.rua} onChange={(e) => setField("rua", e.target.value)} placeholder="Rua, avenida…" className={inputCls(fieldErr.rua)} /></label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block"><span className={labelCls}>Número *</span>
                  <input value={form.num} onChange={(e) => setField("num", e.target.value)} inputMode="numeric" placeholder="Nº" className={inputCls(fieldErr.num)} /></label>
                <label className="block"><span className={labelCls}>Complemento <i className="font-normal normal-case">(opcional)</i></span>
                  <input value={form.comp} onChange={(e) => setField("comp", e.target.value)} placeholder="Apto, bloco, casa…" className={inputCls()} /></label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block"><span className={labelCls}>Bairro *</span>
                  <input value={form.bairro} onChange={(e) => setField("bairro", e.target.value)} placeholder="Seu bairro" className={inputCls(fieldErr.bairro)} /></label>
                <label className="block"><span className={labelCls}>Cidade *</span>
                  <input value={form.cidade} onChange={(e) => setField("cidade", e.target.value)} placeholder="Sua cidade" className={inputCls(fieldErr.cidade)} /></label>
              </div>
              <label className="block"><span className={labelCls}>Segundo endereço de guarda <i className="font-normal normal-case">(se a arma ficar em outro local)</i></span>
                <input value={form.guarda} onChange={(e) => setField("guarda", e.target.value)} placeholder="Endereço completo, se houver" className={inputCls()} /></label>
            </div>

            {service === "guia" && (
              <div className="mt-2.5 grid gap-3">
                <h3 className="mt-2 text-xl uppercase text-[#7db1ec]">Dados do transporte — Guia de Tráfego</h3>
                <label className="block"><span className={labelCls}>Endereço de origem *</span>
                  <input value={form.origem} onChange={(e) => setField("origem", e.target.value)} placeholder="De onde a arma sai" className={inputCls(fieldErr.origem)} /></label>
                <label className="block"><span className={labelCls}>Endereço de destino *</span>
                  <input value={form.destino} onChange={(e) => setField("destino", e.target.value)} placeholder="Para onde a arma vai" className={inputCls(fieldErr.destino)} /></label>
                <label className="block"><span className={labelCls}>Finalidade do transporte *</span>
                  <input value={form.finalidade} onChange={(e) => setField("finalidade", e.target.value)} placeholder="Ex.: treinamento, competição, manutenção…" className={inputCls(fieldErr.finalidade)} /></label>
              </div>
            )}

            <h3 className="mt-5 text-xl uppercase text-[#7db1ec]">Observações</h3>
            <label className="mt-2.5 block"><span className={labelCls}>Algo que o despachante precise saber? <i className="font-normal normal-case">(opcional)</i></span>
              <textarea value={form.obs} onChange={(e) => setField("obs", e.target.value)} placeholder="Ex.: processo urgente, arma já comprada, dúvida sobre algum documento…" rows={3} className={`${inputCls()} resize-y`} /></label>

            {err && <p className="mt-2.5 text-sm text-[#ff9c8a]">{err}</p>}
            <div className="mt-[22px] flex gap-2.5">
              <button type="button" onClick={() => go(2)} className="min-h-[52px] rounded-xl border-[1.5px] border-[#41699c] px-[18px] py-3.5 text-base font-bold">← Voltar</button>
              <button type="button" onClick={() => { if (!validate()) { setErr("Confira os campos destacados: todos com * são obrigatórios."); return; } setErr(""); flushDriveUploads(); go(4); }}
                className="min-h-[52px] flex-1 rounded-xl bg-[#2b6ac8] px-4 py-3.5 text-base font-bold text-white">Revisar e montar a ficha →</button>
            </div>
          </section>
        )}

        {/* ETAPA 4 — Revisão */}
        {step === 4 && svc && (
          <section className="mt-[22px]">
            <h2 className="text-[27px] font-bold uppercase leading-tight" style={{ fontFamily: "'Barlow Condensed', sans-serif" }}>Revisão e envio</h2>
            <p className="mt-0.5 text-[15px] text-[#b3c4db]">Confira tudo. Se estiver certo, envie a ficha pelo WhatsApp.</p>

            <dl className="mt-3.5 rounded-[14px] border border-[#2e4f7a] bg-[#132c52] px-4 py-1.5">
              {((): [string, string][] => {
                const rows: [string, string][] = [
                  ["Serviço", svc.name],
                  ["Documentos", docStatus || "Não informado"],
                  ["Anexados", `${info.done.length} de ${info.total}${info.missing.length ? ` · faltam ${info.missing.length}` : " · completo"}`],
                  ["Nome", form.nome.trim() || "—"],
                  ["CPF", form.cpf.trim() || "—"],
                  ["WhatsApp", form.tel.trim() || "—"],
                  ["E-mail", form.email.trim() || "—"],
                  ["Endereço", endereco()],
                ];
                if (form.guarda.trim()) rows.push(["End. de guarda", form.guarda.trim()]);
                if (service === "guia") rows.push(["Origem", form.origem.trim()], ["Destino", form.destino.trim()], ["Finalidade", form.finalidade.trim()]);
                if (form.obs.trim()) rows.push(["Observações", form.obs.trim()]);
                return rows;
              })().map(([k, val]) => (
                <div key={k} className="flex justify-between gap-3.5 border-t border-[#23406a] py-2.5 first:border-t-0">
                  <dt className="flex-none text-sm text-[#b3c4db]">{k}</dt>
                  <dd className="text-right text-[15.5px] font-semibold break-words">{val}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-4 overflow-hidden rounded-[14px] border border-[#2e4f7a] bg-[#132c52]">
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#2e4f7a] px-4 py-3.5">
                <b className="text-base">Documentos anexados</b>
                {info.missing.length === 0
                  ? <span className="rounded-full bg-[#2b6ac8] px-2.5 py-1 text-[13px] font-extrabold text-white">Completo ✓</span>
                  : <span className="rounded-full border border-[#41699c] bg-[#1a3766] px-2.5 py-1 text-[13px] font-extrabold text-[#7db1ec]">{info.done.length} de {info.total} anexados</span>}
              </div>
              <div className="px-4 py-3">
                <h4 className="text-[13px] font-bold uppercase tracking-wide text-[#7ee2a8]">✓ Anexados ({info.done.length})</h4>
                {info.done.length === 0 ? (
                  <p className="pb-2.5 pt-1 text-sm text-[#b3c4db]">Nenhum arquivo anexado ainda. Volte à etapa 2 e toque em Anexar em cada item.</p>
                ) : (
                  <ul className="list-none pb-2">
                    {info.done.map((it) => (
                      <li key={it.idx} className="flex gap-2 border-t border-[#23406a] py-2 text-sm first:border-t-0">
                        <span className="mt-0.5 flex h-[22px] w-[22px] flex-none items-center justify-center rounded-full border border-[#2f6b45] bg-[#12351f] text-xs font-extrabold text-[#7ee2a8]">✓</span>
                        <span>{it.title}<small className="block text-xs text-[#b3c4db] break-all">{it.file.name} · {formatSize(it.file.size)}{it.file.driveStatus === "saved" ? " · Salvo no Google Drive do despachante" : (it.file.driveStatus === "sending" || it.file.driveStatus === "pending") ? " · Enviando para o Google Drive…" : ""}</small></span>
                      </li>
                    ))}
                  </ul>
                )}
                <h4 className="pt-2 text-[13px] font-bold uppercase tracking-wide text-[#ffb0a6]">○ Que faltam ({info.missing.length})</h4>
                {info.missing.length === 0 ? (
                  <p className="pb-2.5 pt-1 text-sm text-[#b3c4db]">Nada pendente — todos os documentos do checklist foram anexados.</p>
                ) : (
                  <ul className="list-none pb-2">
                    {info.missing.map((it) => (
                      <li key={it.idx} className="flex gap-2 border-t border-[#23406a] py-2 text-sm first:border-t-0">
                        <span className="mt-0.5 flex h-[22px] w-[22px] flex-none items-center justify-center rounded-full border border-[#5a2a24] bg-[#2a1512] text-xs font-extrabold text-[#ff9a8a]">!</span>
                        <span>{it.title}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="mt-4 rounded-[14px] border border-[#2e4f7a] bg-[#0f2342] p-4">
              <h3 className="text-[15px] font-bold uppercase tracking-wide text-[#7db1ec]">Ficha que será enviada</h3>
              <p className="mt-1 text-[13.5px] text-[#b3c4db]">Texto formatado, pronto para o WhatsApp do despachante.</p>
              <pre className="mt-2.5 max-h-[380px] overflow-auto whitespace-pre-wrap break-words rounded-[10px] bg-black/35 p-3 font-mono text-[13.5px] leading-relaxed">{ficha}</pre>
              <div className="mt-3 grid gap-2">
                <a href={waHref} target="_blank" rel="noopener" className="flex min-h-[52px] items-center justify-center rounded-xl bg-[#25d366] px-4 py-3.5 text-base font-bold text-[#062b16] no-underline">Enviar para o despachante no WhatsApp</a>
                <button type="button" onClick={() => {
                  const done = () => setCopied(true);
                  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(ficha).then(done, () => { setCopied(false); });
                }} className="min-h-[52px] rounded-xl border-[1.5px] border-[#7db1ec] bg-transparent px-4 py-3.5 text-base font-bold text-[#7db1ec]">Copiar a ficha</button>
                {copied && <span className="text-center text-sm text-[#7ee2a8]">Ficha copiada. É só colar na conversa.</span>}
              </div>
            </div>
            <p className="mt-3.5 rounded-[14px] border border-dashed border-[#41699c] bg-[#0f2342] p-3.5 text-sm text-[#b3c4db]">
              <strong className="text-[#eef3fb]">Sobre os anexos:</strong> os arquivos que você anexou na etapa 2 já estão listados acima e na ficha. Os que mostram “Salvo no Google Drive do despachante” já estão na pasta do despachante. Se faltar algum, volte à etapa de documentos e anexe — ou envie depois pelo WhatsApp avisando qual item é.
            </p>
            <div className="mt-[22px] flex gap-2.5">
              <button type="button" onClick={() => go(3)} className="min-h-[52px] rounded-xl border-[1.5px] border-[#41699c] px-[18px] py-3.5 text-base font-bold">← Corrigir dados</button>
            </div>
          </section>
        )}

        {/* FAQ — igual à demonstração: sinal "+" azul-claro à direita
            de cada pergunta (vira "–" quando aberta), sem o "▶" à esquerda. */}
        <div className="faq-demo mt-7">
          <style>{`.faq-demo summary{list-style:none;display:flex;justify-content:space-between;gap:10px;align-items:center}
.faq-demo summary::-webkit-details-marker{display:none}
.faq-demo summary::after{content:"+";color:#7db1ec;font-size:22px;font-weight:700;line-height:1}
.faq-demo details[open] summary::after{content:"–"}`}</style>
          <h2 className="text-2xl font-bold uppercase" style={{ fontFamily: "'Barlow Condensed', sans-serif" }}>Perguntas frequentes</h2>
          <details className="mt-2.5 rounded-xl border border-[#2e4f7a] bg-[#132c52] px-4 py-1">
            <summary className="cursor-pointer py-2.5 font-semibold">Preciso ter todos os documentos para enviar a ficha?</summary>
            <p className="mb-3 text-[15px] text-[#b3c4db]">Não. Envie a ficha marcando a situação dos seus documentos na etapa 2. O despachante já abre seu atendimento e te diz exatamente o que falta, sem você perder a vez.</p>
          </details>
          <details className="mt-2.5 rounded-xl border border-[#2e4f7a] bg-[#132c52] px-4 py-1">
            <summary className="cursor-pointer py-2.5 font-semibold">Como envio os documentos?</summary>
            <p className="mb-3 text-[15px] text-[#b3c4db]">Direto aqui na página: na etapa 2, toque em Anexar em cada item do checklist e escolha a foto ou o PDF daquele documento. Você vê a prévia na hora e confere o que falta na revisão. Se o despachante tiver o Google Drive conectado, cada arquivo salvo mostra “Salvo no Google Drive do despachante”; se não tiver, o arquivo fica na prévia e listado na ficha para envio pelo WhatsApp. Evite foto cortada, com sombra ou reflexo.</p>
          </details>
          <details className="mt-2.5 rounded-xl border border-[#2e4f7a] bg-[#132c52] px-4 py-1">
            <summary className="cursor-pointer py-2.5 font-semibold">Meus dados ficam salvos nesta página?</summary>
            <p className="mb-3 text-[15px] text-[#b3c4db]">A ficha é gerada no seu aparelho e só vai para onde você enviar — o WhatsApp do despachante. Os documentos anexados, quando o Drive do despachante está conectado, são salvos direto no Google Drive dele; quando não está, ficam só na prévia desta página durante o preenchimento.</p>
          </details>
        </div>

        <footer className="mt-9 border-t border-[#2e4f7a] pt-[18px] text-center text-[13.5px] text-[#8da3bf]">
          <strong className="text-[#b3c4db]">{page.nome} — Despachante documentalista</strong><br />
          Atendimento pelo WhatsApp: {page.whatsappExibido}<br />
          Página no padrão <strong className="text-[#b3c4db]">Tiro Fácil</strong> para despachantes.
          {driveConnected && <><br /><span className="text-[#7ee2a8]">✓ Google Drive conectado — seus documentos vão direto para a pasta do despachante.</span></>}
        </footer>
      </div>
    </div>
  );
}
