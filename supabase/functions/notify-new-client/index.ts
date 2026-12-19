const ALLOWED_ORIGINS = new Set([
  "https://3bnteam.github.io",
]);

const SERVICE_LABELS = {
  "business-website": "موقع شركة",
  "online-store": "متجر إلكتروني",
  "landing-page": "صفحة هبوط",
  "booking-system": "نظام حجوزات",
  other: "أخرى",
};

function jsonResponse(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function isValidRequest(record) {
  return record
    && typeof record.name === "string"
    && record.name.trim().length >= 2
    && record.name.length <= 100
    && typeof record.phone === "string"
    && /^[0-9+() -]{8,20}$/.test(record.phone)
    && Object.hasOwn(SERVICE_LABELS, record.service)
    && typeof record.message === "string"
    && record.message.trim().length >= 2
    && record.message.length <= 2000;
}

async function sendEmail(record, serviceLabel) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: Deno.env.get("RESEND_FROM_EMAIL"),
      to: ["basuony9999999@gmail.com"],
      subject: `طلب موقع جديد من ${record.name}`,
      text: [
        "تم تسجيل طلب جديد على موقع 3BN.",
        `الاسم: ${record.name}`,
        `رقم الهاتف: ${record.phone}`,
        `الخدمة: ${serviceLabel}`,
        `تفاصيل المشروع: ${record.message}`,
      ].join("\n"),
      html: `<h2>طلب موقع جديد على 3BN</h2><p><strong>الاسم:</strong> ${escapeHtml(record.name)}</p><p><strong>رقم الهاتف:</strong> ${escapeHtml(record.phone)}</p><p><strong>الخدمة:</strong> ${escapeHtml(serviceLabel)}</p><p><strong>تفاصيل المشروع:</strong><br>${escapeHtml(record.message).replace(/\n/g, "<br>")}</p>`,
    }),
  });

  if (!response.ok) {
    console.error("Email notification provider rejected the request:", response.status, await response.text());
    throw new Error("Email notification failed");
  }
}

async function sendWhatsApp(record, serviceLabel) {
  const phoneNumberId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID");
  const apiVersion = Deno.env.get("WHATSAPP_API_VERSION") || "v23.0";
  const response = await fetch(`https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${Deno.env.get("WHATSAPP_ACCESS_TOKEN")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: Deno.env.get("WHATSAPP_RECIPIENT"),
      type: "template",
      template: {
        name: Deno.env.get("WHATSAPP_TEMPLATE_NAME"),
        language: { code: Deno.env.get("WHATSAPP_TEMPLATE_LANG") || "ar" },
        components: [{
          type: "body",
          parameters: [
            { type: "text", text: record.name },
            { type: "text", text: record.phone },
            { type: "text", text: serviceLabel },
            { type: "text", text: record.message.slice(0, 1000) },
          ],
        }],
      },
    }),
  });

  if (!response.ok) {
    console.error("WhatsApp notification provider rejected the request:", response.status, await response.text());
    throw new Error("WhatsApp notification failed");
  }
}

Deno.serve(async (request) => {
  const origin = request.headers.get("Origin");
  const corsHeaders = origin && ALLOWED_ORIGINS.has(origin)
    ? { "Access-Control-Allow-Origin": origin, "Vary": "Origin" }
    : {};

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        ...corsHeaders,
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "authorization, content-type, x-webhook-secret",
      },
    });
  }

  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405, corsHeaders);
  }

  const expectedSecret = Deno.env.get("NOTIFICATION_WEBHOOK_SECRET");
  if (!expectedSecret || request.headers.get("x-webhook-secret") !== expectedSecret) {
    return jsonResponse({ error: "Unauthorized" }, 401, corsHeaders);
  }

  let event;
  try {
    event = await request.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON" }, 400, corsHeaders);
  }

  if (event.type !== "INSERT" || event.schema !== "public" || event.table !== "client_requests") {
    return jsonResponse({ error: "Unsupported database event" }, 400, corsHeaders);
  }

  const record = event.record;
  if (!isValidRequest(record)) {
    return jsonResponse({ error: "Invalid client request" }, 400, corsHeaders);
  }

  const serviceLabel = SERVICE_LABELS[record.service];
  const notifications = await Promise.allSettled([
    sendEmail(record, serviceLabel),
    sendWhatsApp(record, serviceLabel),
  ]);
  const failedChannels = notifications.flatMap((result, index) =>
    result.status === "rejected" ? [index === 0 ? "email" : "whatsapp"] : []
  );

  if (failedChannels.length > 0) {
    console.error("Client request notification delivery failed:", {
      requestId: record.id,
      channels: failedChannels,
    });
    return jsonResponse({ error: "One or more notifications could not be delivered" }, 502, corsHeaders);
  }

  return jsonResponse({ sent: true }, 200, corsHeaders);
});
