/**
 * WhatsApp client via Evolution API
 * Self-hosted, open source — https://github.com/EvolutionAPI/evolution-api
 */

const EVOLUTION_URL = process.env.EVOLUTION_API_URL ?? '';
const EVOLUTION_KEY = process.env.EVOLUTION_API_KEY ?? '';
const INSTANCE_NAME = process.env.EVOLUTION_INSTANCE ?? 'recadito';

export type NotificationType =
  | 'ORDER_CONFIRMED'
  | 'ORDER_READY'
  | 'REWARD_WON'
  | 'STOCK_ALERT';

const TEMPLATES: Record<NotificationType, (data: Record<string, string>) => string> = {
  ORDER_CONFIRMED: (d) =>
    `✅ *¡Hola ${d.name}!* Tu pedido *#${d.orderId}* fue confirmado.\n🏪 Estamos preparándolo. Te avisamos cuando esté en camino.`,

  ORDER_READY: (d) =>
    `🚚 *¡Tu pedido está en camino!* 🎉\n📦 Pedido *#${d.orderId}* salió para tu dirección.\n⏱ Tiempo estimado: ${d.eta ?? '30-45 min'}`,

  REWARD_WON: (d) =>
    `🏆 *¡Felicitaciones ${d.name}!* Ganaste el premio de esta semana.\n🎁 Premio: *${d.prize}*\nTe contactamos para coordinar la entrega.`,

  STOCK_ALERT: (d) =>
    `⚠️ *Alerta de Stock*\nEl producto *${d.product}* llegó al mínimo (${d.currentStock} unidades).\nStock mínimo configurado: ${d.minStock}`,
};

interface SendResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

/**
 * Normaliza número argentino al formato requerido por Evolution API
 * Ej: "3515001234" → "5493515001234"
 */
function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('549')) return digits;
  if (digits.startsWith('54'))  return `549${digits.slice(2)}`;
  if (digits.startsWith('0'))   return `549${digits.slice(1)}`;
  return `549${digits}`;
}

export async function sendWhatsApp(
  phone: string,
  type: NotificationType,
  data: Record<string, string>
): Promise<SendResult> {
  if (!EVOLUTION_URL || !EVOLUTION_KEY) {
    console.warn('[WhatsApp] Evolution API no configurada. Saltando envío.');
    return { success: false, error: 'Evolution API no configurada' };
  }

  const number = normalizePhone(phone);
  const message = TEMPLATES[type](data);

  try {
    const res = await fetch(
      `${EVOLUTION_URL}/message/sendText/${INSTANCE_NAME}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': EVOLUTION_KEY,
        },
        body: JSON.stringify({ number, textMessage: { text: message } }),
      }
    );

    if (!res.ok) {
      const body = await res.text();
      return { success: false, error: `HTTP ${res.status}: ${body}` };
    }

    const json = await res.json() as { key?: { id?: string } };
    return { success: true, messageId: json?.key?.id };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, error: msg };
  }
}
