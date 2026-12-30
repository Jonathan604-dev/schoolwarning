/**
 * SMS delivery through Africa's Talking.
 * Env: AT_USERNAME, AT_API_KEY, optional AT_SENDER_ID (must be registered with them).
 * Use AT_USERNAME=sandbox to test without sending real messages.
 */
export const isSmsConfigured = () => Boolean(process.env.AT_USERNAME && process.env.AT_API_KEY);

/** Returns +2507XXXXXXXX, or null when the number is not a Rwandan mobile number. */
export const normalizePhone = (raw) => {
  const digits = String(raw || "").replace(/\D/g, "");
  const match = digits.match(/^(?:250|0)?(7[2389]\d{7})$/);
  return match ? `+250${match[1]}` : null;
};

export const sendSms = async (phones, message) => {
  if (!isSmsConfigured()) return { ok: false, error: "SMS provider is not configured." };
  const host = process.env.AT_USERNAME === "sandbox" ? "api.sandbox.africastalking.com" : "api.africastalking.com";
  const body = new URLSearchParams({ username: process.env.AT_USERNAME, to: phones.join(","), message });
  if (process.env.AT_SENDER_ID) body.set("from", process.env.AT_SENDER_ID);

  try {
    const response = await fetch(process.env.AT_API_URL || `https://${host}/version1/messaging`, {
      method: "POST",
      headers: { apiKey: process.env.AT_API_KEY, Accept: "application/json" },
      body,
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return { ok: false, error: `Provider returned HTTP ${response.status}.` };
    const data = await response.json();
    const recipients = data?.SMSMessageData?.Recipients || [];
    const accepted = recipients.filter((r) => [100, 101, 102].includes(Number(r.statusCode)));
    if (accepted.length === phones.length) return { ok: true, accepted: accepted.length };
    const reasons = recipients.filter((r) => !accepted.includes(r)).map((r) => r.status);
    return {
      ok: accepted.length > 0,
      accepted: accepted.length,
      error: reasons.join(", ") || data?.SMSMessageData?.Message || "Provider rejected the message.",
    };
  } catch (err) {
    return { ok: false, error: err.message };
  }
};
