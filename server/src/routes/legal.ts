import { Router } from "express";
import { privacyPolicy } from "../privacyContent.js";

const router = Router();
const { translations, updatedOn, email } = privacyPolicy;
const languages = Object.entries(translations).map(([code, { name }]) => ({ code, name }));

router.get("/privacy", (req, res) => {
  const requested = req.query.lang;
  const language = typeof requested === "string" && Object.hasOwn(translations, requested)
    ? requested
    : req.acceptsLanguages(languages.map(({ code }) => code)) || "pl";
  const document = translations[language];
  const updatedAt = new Intl.DateTimeFormat(document.locale, {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(updatedOn));

  res.vary("Accept-Language");
  res.set("Content-Language", language);
  res.render("privacy", {
    ...document,
    appName: "Budget Planner",
    email,
    language,
    languages,
    updatedAt,
  });
});

export default router;
