/*
 * Everything the privacy policy and the terms (routes/privacy.tsx, routes/terms.tsx) say about who runs the service.
 * Values in [brackets] are placeholders: the pages show them highlighted until they're filled in here.
 */

/** When the current versions of the documents took effect. Change it whenever their text changes. */
export const LEGAL_EFFECTIVE_DATE = "[HATÁLYBALÉPÉS DÁTUMA, pl. 2027. január 15.]";

/** The operator: the company or person who provides the service (szolgáltató) and controls the data (adatkezelő). */
export const operator = {
  name: "[ÜZEMELTETŐ NEVE (cég vagy egyéni vállalkozó)]",
  address: "[SZÉKHELY / CÍM]",
  /** Cégjegyzékszám, or the sole trader's nyilvántartási szám. */
  registrationNumber: "[CÉGJEGYZÉKSZÁM / NYILVÁNTARTÁSI SZÁM]",
  registeredBy: "[NYILVÁNTARTÓ HATÓSÁG, pl. Fővárosi Törvényszék Cégbírósága]",
  taxNumber: "[ADÓSZÁM]",
  email: "[KAPCSOLATI E-MAIL, pl. hello@planitapp.hu]",
  /** For privacy requests; may be the same as `email`. */
  privacyEmail: "[ADATVÉDELMI E-MAIL, pl. adatvedelem@planitapp.hu]",
};

/** Where the servers run. The Hungarian e-commerce act (Ektv.) requires these to be published. */
export const hosting = {
  name: "[TÁRHELYSZOLGÁLTATÓ NEVE]",
  address: "[TÁRHELYSZOLGÁLTATÓ CÍME]",
  contact: "[TÁRHELYSZOLGÁLTATÓ E-MAIL / WEBOLDAL]",
  /** Where the data is physically stored. */
  location: "[AZ ADATKÖZPONT ORSZÁGA, pl. Németország (EU)]",
};

export const retention = {
  serverLogs: "[NAPLÓK MEGŐRZÉSE, pl. 30 nap]",
  backups: "[BIZTONSÁGI MENTÉSEK MEGŐRZÉSE, pl. 30 nap]",
};

/** How email delivery (Resend, USA) is covered for transfers outside the EU. Check it against Resend's current DPA. */
export const emailTransferBasis = "[ELLENŐRIZENDŐ: az EU–USA adatvédelmi keretrendszer vagy általános adatvédelmi kikötések (SCC)]";

export const isPlaceholder = (value: string) => value.startsWith("[");
