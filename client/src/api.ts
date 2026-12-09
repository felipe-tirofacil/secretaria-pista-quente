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
};
