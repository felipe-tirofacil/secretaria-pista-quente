// ---------------------------------------------------------------------------
// Cliente de API REST — SUBSTITUI o api.ts original do artefato, que usava
// createActionClient do @hatch/space-sdk (POST ./actions).
// Mesmos metodos e mesmos formatos de resposta; App.tsx nao muda as chamadas.
// ---------------------------------------------------------------------------

async function post(path: string, body?: unknown): Promise<any> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return res.json();
}

async function postForm(path: string, form: FormData): Promise<any> {
  const res = await fetch(path, { method: "POST", body: form });
  return res.json();
}

async function get(path: string): Promise<any> {
  const res = await fetch(path);
  return res.json();
}

export const api = {
  login: (args: { email: string; password: string }) =>
    post("/api/login", args),
  logout: () => post("/api/logout"),
  getMySubscription: () => get("/api/me"),
  requestFirstAccess: (args: { email: string }) =>
    post("/api/request-first-access", args),
  setPassword: (args: { email: string; token: string; password: string }) =>
    post("/api/set-password", args),
  requestManualActivation: (args: { email: string; message?: string }) =>
    post("/api/request-manual-activation", args),
  listCirculars: () => get("/api/circulars"),
  submitCircular: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return postForm("/api/circulars", form);
  },
  getMyPage: () => get("/api/page"),
  saveInstructorPage: (args: Record<string, unknown>) =>
    post("/api/page", args),
  saveAffiliateLink: (args: { linkAfiliado: string }) =>
    post("/api/page/affiliate-link", args),
  saveProductAffiliateLink: (args: { product: string; link: string }) =>
    post("/api/page/product-affiliate-link", args),
  uploadPagePhoto: (args: {
    file: File;
    kind: "perfil" | "capa" | "arma";
    armaNome?: string;
  }) => {
    const form = new FormData();
    form.append("file", args.file);
    form.append("kind", args.kind);
    if (args.armaNome) form.append("armaNome", args.armaNome);
    return postForm("/api/page/photo", form);
  },
  requestPageCreation: () => post("/api/page/request-creation"),
  // --- Clube de Tiro — Termo de Curso de Fundamentos Práticos -------------
  getClubSettings: () => get("/api/club/settings"),
  saveClubSettings: (args: { clube: string }) =>
    post("/api/club/settings", args),
  createCourseTerm: (args: { whatsapp: string }) =>
    post("/api/club/terms", args),
  listCourseTerms: () => get("/api/club/terms"),
  getCourseTermDetail: (args: { id: number }) =>
    get(`/api/club/terms/${args.id}`),
  closeCourseTerm: (args: { id: number }) =>
    post(`/api/club/terms/${args.id}/close`),
  // --- Página pública do termo (link único, sem login) --------------------
  getPublicTerm: (token: string) =>
    get(`/api/public/term/${encodeURIComponent(token)}`),
  submitPublicTerm: (args: {
    token: string;
    nome: string;
    cpf: string;
    documento: File;
  }) => {
    const form = new FormData();
    form.append("nome", args.nome);
    form.append("cpf", args.cpf);
    form.append("aceite", "true");
    form.append("documento", args.documento);
    return postForm(`/api/public/term/${encodeURIComponent(args.token)}/submit`, form);
  },
};
