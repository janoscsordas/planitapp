/*
 * Everything the privacy policy and the terms (routes/privacy.tsx, routes/terms.tsx) say about who runs the service.
 * Values in [brackets] are placeholders: the pages show them highlighted until they're filled in here.
 */

/** When the current versions of the documents took effect. Change it whenever their text changes. */
export const LEGAL_EFFECTIVE_DATE = "[HATÁLYBALÉPÉS DÁTUMA, pl. 2027. január 15.]";

/**
 * The operator: who provides the service (szolgáltató) and controls the data (adatkezelő). A private person, so there's
 * no registration or tax number; as a sole trader or company those have to be added here and to both pages.
 */
export const operator = {
  name: "Csordás János",
  address: "[POSTAI CÍM]",
  email: "janoscsordas@protonmail.com",
  /** For privacy requests; may be the same as `email`. */
  privacyEmail: "janoscsordas@protonmail.com",
};

/** Where the servers run. The Hungarian e-commerce act (Ektv.) requires these to be published. */
export const hosting = {
  name: "netcup GmbH",
  address: "Emmy-Noether-Straße 10, 76131 Karlsruhe, Németország",
  contact: "impressum@netcup.com, www.netcup.com",
  /** Where the data is physically stored. */
  location: "[AZ ADATKÖZPONT ORSZÁGA, pl. Németország (EU)]",
};

export const retention = {
  serverLogs: "[NAPLÓK MEGŐRZÉSE, pl. 30 nap]",
  backups: "[BIZTONSÁGI MENTÉSEK MEGŐRZÉSE, pl. 30 nap]",
};

/** What covers transfers to our processors in the USA (Resend, Cloudflare), according to their data processing addenda. */
export const usTransferBasis = "az EU–USA adatvédelmi keretrendszer, illetve az Európai Bizottság által elfogadott általános adatvédelmi kikötések (SCC)";

export const isPlaceholder = (value: string) => value.startsWith("[");
