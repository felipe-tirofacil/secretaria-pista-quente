// ---------------------------------------------------------------------------
// Assinatura digital ICP-Brasil (certificado A1) no termo já preenchido.
// O fluxo inteiro de chave acontece no navegador do instrutor:
//   - o PDF do termo é gerado aqui (icpSign.ts), a partir dos dados do termo;
//   - o .pfx e a senha ficam só na memória desta aba e NUNCA são enviados
//     ao servidor — só o PDF já assinado vai para o servidor;
//   - a senha é apagada do estado ao terminar (e some ao fechar a aba).
// Quem não tem certificado usa o caminho de baixo: baixa o PDF do termo e
// assina fora (Acrobat, gov.br, outro assinador) e depois anexa o PDF já
// assinado aqui — o termo fica guardado com o PDF assinado do mesmo jeito.
// ---------------------------------------------------------------------------
import { useRef, useState } from "react";
import { assinarPdfComA1, baixarArquivo, gerarPdfTermo, type TermoPdfDados } from "./icpSign";
import { CampoSenha } from "./CampoSenha";

interface Props {
  termId: number;
  /** Dados do Termo de Curso (gerador padrão). Opcional quando
   *  `pdfGenerator` é passado (ex.: Termo de Autorização gov.br). */
  termo?: TermoPdfDados;
  /** Gera o PDF do termo a assinar. Sem ele, usa gerarPdfTermo(termo). */
  pdfGenerator?: () => Promise<Uint8Array>;
  /** Nome do arquivo do PDF assinado. Sem ele, usa termo-curso-<nome>.pdf. */
  nomeArquivoPdf?: string;
  /** Título do bloco. Padrão: "Assinatura digital ICP-Brasil (certificado A1)". */
  titulo?: string;
  pdfAssinadoIcpUrl?: string | null;
  pdfAssinadoIcpNome?: string;
  pdfAssinadoIcpEm?: string;
  /** Envia o PDF já assinado ao servidor. Sem ele (protótipo), só baixa. */
  onUploadSignedPdf?: (file: File, signerName: string) => Promise<any>;
  onSigned?: () => void;
  btnPrimarySmCls: string;
  btnSecondarySmCls: string;
}

function nomeArquivoTermo(termo: TermoPdfDados): string {
  const base = (termo.nome || "termo").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "termo";
  return `termo-curso-${base}.pdf`;
}

export function IcpTermoSign(props: Props) {
  const { termId } = props;
  const [pfxNome, setPfxNome] = useState("");
  const [senha, setSenha] = useState("");
  const [status, setStatus] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [assinadoAgora, setAssinadoAgora] = useState("");
  const pfxRef = useRef<HTMLInputElement | null>(null);
  const externoRef = useRef<HTMLInputElement | null>(null);
  const [nomeExterno, setNomeExterno] = useState("");

  const limparSegredos = () => {
    setSenha("");
    setPfxNome("");
    if (pfxRef.current) pfxRef.current.value = "";
  };

  const gerarPdf = async (): Promise<Uint8Array> => {
    setStatus("Gerando o PDF do termo…");
    if (props.pdfGenerator) return props.pdfGenerator();
    if (!props.termo) throw new Error("Não foi possível gerar o PDF do termo.");
    return gerarPdfTermo(props.termo);
  };

  const nomeArquivo = (): string =>
    props.nomeArquivoPdf ?? (props.termo ? nomeArquivoTermo(props.termo) : "termo.pdf");

  const handleAssinar = async () => {
    setErro("");
    setStatus("");
    const arquivo = pfxRef.current?.files?.[0];
    if (!arquivo) {
      setErro("Escolha o arquivo do certificado (.pfx ou .p12) no seu aparelho.");
      return;
    }
    if (!/\.p12$|\.pfx$/i.test(arquivo.name)) {
      setErro("O arquivo do certificado precisa ser .pfx ou .p12.");
      return;
    }
    if (!senha) {
      setErro("Digite a senha do certificado. Ela fica só neste aparelho e não é enviada ao servidor.");
      return;
    }
    setOcupado(true);
    try {
      const pdfBytes = await gerarPdf();
      setStatus("Lendo o certificado e assinando o PDF neste aparelho… (a chave privada não sai daqui)");
      const pfxBytes = new Uint8Array(await arquivo.arrayBuffer());
      const { bytes, signerName } = await assinarPdfComA1(pdfBytes, pfxBytes, senha);
      // Apaga a senha da memória assim que a assinatura termina.
      limparSegredos();
      if (props.onUploadSignedPdf) {
        setStatus(`Assinado por ${signerName}. Enviando o PDF já assinado ao servidor…`);
        const file = new File([bytes as unknown as BlobPart], nomeArquivo(), { type: "application/pdf" });
        const res = await props.onUploadSignedPdf(file, signerName);
        if (!res?.ok) throw new Error(res?.message || "Não foi possível guardar o PDF assinado no servidor.");
        setAssinadoAgora(signerName);
        setStatus(`PDF assinado digitalmente por ${signerName} e guardado junto do termo.`);
        props.onSigned?.();
      } else {
        baixarArquivo(bytes, nomeArquivo(), "application/pdf");
        setAssinadoAgora(signerName);
        setStatus(`PDF assinado digitalmente por ${signerName} e baixado. Guarde este arquivo: ele é o termo com assinatura ICP.`);
      }
    } catch (e: any) {
      limparSegredos();
      setErro(e?.message || "Não foi possível assinar. Confira o arquivo e a senha do certificado.");
    } finally {
      setOcupado(false);
    }
  };

  const handleBaixarSemAssinar = async () => {
    setErro("");
    setOcupado(true);
    try {
      const pdfBytes = await gerarPdf();
      baixarArquivo(pdfBytes, nomeArquivo(), "application/pdf");
      setStatus("PDF do termo baixado sem assinatura digital. Assine fora daqui (Acrobat, gov.br ou outro assinador) e depois anexe o PDF já assinado abaixo.");
    } catch {
      setErro("Não foi possível gerar o PDF do termo. Tente de novo.");
    } finally {
      setOcupado(false);
    }
  };

  const handleAnexarExterno = async () => {
    setErro("");
    const arquivo = externoRef.current?.files?.[0];
    if (!arquivo) {
      setErro("Escolha o PDF já assinado para anexar.");
      return;
    }
    if (arquivo.type !== "application/pdf" && !/\.pdf$/i.test(arquivo.name)) {
      setErro("O arquivo anexado precisa ser um PDF.");
      return;
    }
    if (!props.onUploadSignedPdf) {
      setErro("Aqui o PDF já assinado só pode ser baixado — na Secretaria hospedada ele fica guardado junto do termo.");
      return;
    }
    setOcupado(true);
    try {
      const res = await props.onUploadSignedPdf(arquivo, nomeExterno.trim() || "Assinatura digital externa");
      if (!res?.ok) throw new Error(res?.message || "Não foi possível guardar o PDF assinado.");
      setAssinadoAgora(nomeExterno.trim() || "Assinatura digital externa");
      setStatus("PDF já assinado anexado e guardado junto do termo.");
      setNomeExterno("");
      if (externoRef.current) externoRef.current.value = "";
      props.onSigned?.();
    } catch (e: any) {
      setErro(e?.message || "Não foi possível anexar o PDF assinado.");
    } finally {
      setOcupado(false);
    }
  };

  const jaAssinado = Boolean(props.pdfAssinadoIcpUrl);

  return (
    <div className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
      <p className="text-sm font-bold">{props.titulo ?? "Assinatura digital ICP-Brasil (certificado A1)"}</p>
      <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
        Se o clube de tiro, o instrutor ou o(a) despachante tem certificado digital A1 (arquivo .pfx/.p12 no PC), o termo pode sair com
        assinatura digital ICP, verificável no Adobe Acrobat Reader e em validar.iti.gov.br. O arquivo do
        certificado e a senha ficam só neste aparelho e nunca são enviados ao servidor — só o PDF já assinado é
        guardado junto do termo. Feche a aba depois de assinar, para apagar tudo da memória. A assinatura
        digital fica embutida no PDF (painel de assinaturas do leitor); na página continuam as assinaturas
        desenhadas do aluno e do instrutor.
      </p>

      {jaAssinado ? (
        <div className="mt-3 rounded-xl border border-emerald-300 bg-emerald-50 p-3 dark:border-emerald-800 dark:bg-emerald-950/40">
          <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">
            Termo com assinatura digital ICP{props.pdfAssinadoIcpNome ? ` — assinado por ${props.pdfAssinadoIcpNome}` : ""}
            {props.pdfAssinadoIcpEm ? ` em ${new Date(props.pdfAssinadoIcpEm).toLocaleString("pt-BR")}` : ""}.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <a href={props.pdfAssinadoIcpUrl ?? ""} target="_blank" rel="noreferrer" className={props.btnPrimarySmCls}>
              Baixar o PDF com assinatura ICP
            </a>
          </div>
          <p className="mt-2 text-xs text-emerald-800 dark:text-emerald-200">
            Para conferir a validade, abra o PDF no Adobe Acrobat Reader (painel Assinaturas) ou em validar.iti.gov.br.
            Para assinar de novo, use os campos abaixo — o novo PDF assinado substitui este.
          </p>
        </div>
      ) : (
        <p className="mt-2 text-xs font-medium text-amber-700 dark:text-amber-300">
          Este termo ainda não tem PDF com assinatura digital ICP.
        </p>
      )}
      {assinadoAgora && !jaAssinado && (
        <p role="status" className="mt-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          Assinado por {assinadoAgora}.
        </p>
      )}

      <div className="mt-3 flex flex-col gap-2">
        <label className="text-sm font-medium" htmlFor={`icp-pfx-${termId}`}>
          Arquivo do certificado (.pfx ou .p12)
        </label>
        <input
          ref={pfxRef}
          id={`icp-pfx-${termId}`}
          type="file"
          accept=".pfx,.p12"
          onChange={(e) => setPfxNome(e.target.files?.[0]?.name ?? "")}
          className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
        />
        {pfxNome && <p className="text-xs text-[var(--dim)]">Certificado escolhido: {pfxNome}</p>}
        <label className="text-sm font-medium" htmlFor={`icp-senha-${termId}`}>
          Senha do certificado
        </label>
        <CampoSenha
          id={`icp-senha-${termId}`}
          autoComplete="off"
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
          placeholder="Senha do arquivo .pfx/.p12"
          className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
        />
        <p className="text-xs text-[var(--dim)]">
          A senha é digitada aqui, usada só para abrir o certificado nesta aba e apagada em seguida. Ela não é salva nem enviada.
        </p>
        <button type="button" onClick={() => void handleAssinar()} disabled={ocupado} className={props.btnPrimarySmCls}>
          {ocupado ? "Assinando…" : "Gerar o PDF do termo e assinar com o certificado A1"}
        </button>
        <button type="button" onClick={() => void handleBaixarSemAssinar()} disabled={ocupado} className={props.btnSecondarySmCls}>
          Baixar o PDF do termo sem assinar
        </button>
      </div>

      <div className="mt-4 border-t border-[var(--border)] pt-3">
        <p className="text-sm font-bold">Já assinou fora daqui?</p>
        <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
          Baixe o PDF acima, assine no Acrobat, no gov.br ou em outro assinador com o seu certificado (A1 ou A3) e anexe o PDF já assinado aqui.
        </p>
        <div className="mt-2 flex flex-col gap-2">
          <input
            type="text"
            value={nomeExterno}
            onChange={(e) => setNomeExterno(e.target.value)}
            placeholder="Nome de quem assinou (como está no certificado) — opcional"
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
          />
          <input
            ref={externoRef}
            type="file"
            accept="application/pdf,.pdf"
            aria-label="Anexar o PDF já assinado"
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
          />
          <button type="button" onClick={() => void handleAnexarExterno()} disabled={ocupado} className={props.btnSecondarySmCls}>
            Anexar o PDF já assinado
          </button>
        </div>
      </div>

      {status && (
        <p role="status" className="mt-3 text-xs font-medium text-emerald-700 dark:text-emerald-300">{status}</p>
      )}
      {erro && (
        <p role="alert" className="mt-3 text-xs font-medium text-red-600 dark:text-red-400">{erro}</p>
      )}
    </div>
  );
}
