// Gera a assinatura HMAC-SHA1 de um corpo de webhook, para testar
// POST /webhooks/kiwify sem a Kiwify.
// Uso:
//   KIWIFY_WEBHOOK_TOKEN=meu-token bun scripts/sign-webhook.ts '{"webhook_event_type":"order_approved","Customer":{"email":"joice@teste.com","full_name":"Joice Teste"},"order_id":"ord_teste_1"}'
// Saida: a assinatura hex — cole em ?signature=... na URL do teste.
const token = process.env.KIWIFY_WEBHOOK_TOKEN ?? "";
const raw = process.argv[2] ?? "";
if (!token || !raw) {
  console.error("Uso: KIWIFY_WEBHOOK_TOKEN=... bun scripts/sign-webhook.ts '<json>'");
  process.exit(1);
}
const { createHmac } = await import("node:crypto");
console.log(createHmac("sha1", token).update(raw, "utf8").digest("hex"));
