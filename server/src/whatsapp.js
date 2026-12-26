// Sends reset codes by WhatsApp by itself, through Meta's WhatsApp Cloud API. Switched off until
// WHATSAPP_TOKEN and WHATSAPP_PHONE_ID are set; until then the super admin sends the code with one tap.
export const whatsappReady = () => Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID);

// WhatsApp only allows codes in an approved "Authentication" template with a Copy code button.
// The code goes in twice: once for the text and once for the button.
export async function sendWhatsappCode(mobile, code) {
  const parameters = [{ type: 'text', text: code }];
  const response = await fetch(`${process.env.WHATSAPP_URL || 'https://graph.facebook.com/v25.0'}/${process.env.WHATSAPP_PHONE_ID}/messages`, {
    method: 'POST', signal: AbortSignal.timeout(6000),
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp', recipient_type: 'individual', to: `91${mobile}`, type: 'template',
      template: {
        name: process.env.WHATSAPP_TEMPLATE || 'password_reset_code', language: { code: process.env.WHATSAPP_LANGUAGE || 'en_US' },
        components: [{ type: 'body', parameters }, { type: 'button', sub_type: 'url', index: '0', parameters }],
      },
    }),
  });
  if (!response.ok) { const x = await response.json().catch(() => ({})); throw new Error(x.error?.message || `WhatsApp answered ${response.status}`); }
}
