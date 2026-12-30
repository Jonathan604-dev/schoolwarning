import dotenv from "dotenv";
dotenv.config();

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";

/**
 * Call Groq Cloud API for chat completion
 * @param {Array} messages - Chat messages structure
 * @param {object} options - Generation options
 * @returns {Promise<string>} AI response string
 */
export const callGroq = async (messages, options = {}) => {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey || apiKey === "your_groq_api_key_here") {
    return null;
  }

  try {
    const response = await fetch(GROQ_API_URL, {
      method: "POST",
      signal: AbortSignal.timeout(15000),
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: options.model || "llama3-8b-8192",
        messages,
        temperature: options.temperature !== undefined ? options.temperature : 0.7,
        max_tokens: options.max_tokens || 1024,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[GROQ ERROR] Status ${response.status}: ${errorText}`);
      return null;
    }

    const data = await response.json();
    return data.choices?.[0]?.message?.content || null;
  } catch (error) {
    console.error("[GROQ SERVICE EXCEPTION] Failed to call Groq API:", error);
    return null;
  }
};
