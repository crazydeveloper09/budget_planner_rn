import { Router } from "express";
import rateLimit from "express-rate-limit";

const router = Router();
const feedbackLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Za dużo zgłoszeń. Spróbuj ponownie później." },
});

function readText(value: unknown, limit: number) {
  if (typeof value !== "string" || value.length > limit) return null;
  return value.trim();
}

router.post("/feedback", feedbackLimit, async (req, res) => {
  const { kind, title, description, email, version, platform } = req.body ?? {};
  const name = readText(title, 120);
  const details = readText(description, 3000);
  const contact = readText(email ?? "", 254);
  const appVersion = readText(version ?? "", 40);
  if ((kind !== "issue" && kind !== "suggestion") || !name || !details ||
      contact === null || (contact && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) ||
      appVersion === null || !["ios", "android", "web", "other"].includes(platform)) {
    res.status(400).json({ error: "Sprawdź dane zgłoszenia." });
    return;
  }

  const token = process.env.CLICKUP_API_TOKEN?.trim();
  const listId = process.env.CLICKUP_LIST_ID?.trim();
  if (!token || !listId || !/^\d+$/.test(listId)) {
    res.status(503).json({ error: "Formularz zgłoszeń jest chwilowo niedostępny." });
    return;
  }

  const typeLabel = kind === "issue" ? "Uwaga" : "Pomysł";
  const metadata = [`Platforma: ${platform}`];
  if (appVersion) metadata.push(`Wersja aplikacji: ${appVersion}`);
  if (contact) metadata.push(`E-mail kontaktowy: ${contact}`);

  try {
    const response = await fetch(`https://api.clickup.com/api/v2/list/${listId}/task`, {
      method: "POST",
      headers: { Authorization: token, "Content-Type": "application/json" },
      body: JSON.stringify({ name: `[${typeLabel}] ${name}`, description: [details, metadata.join("\n")].join("\n\n") }),
      signal: AbortSignal.timeout(8000),
      redirect: "error",
    });
    if (response.ok) {
      res.status(201).json({ ok: true });
      return;
    }
  } catch {
    // Network failures are surfaced to the form without exposing report content or the token.
  }
  res.status(502).json({ error: "Nie udało się wysłać zgłoszenia. Spróbuj ponownie." });
});

export default router;
