import { Link, createFileRoute } from "@tanstack/react-router";
import { FREE_MEMBER_LIMIT, FREE_ORGANIZATION_LIMIT } from "@planit/shared";
import { Details, Fill, LegalPage, List, Section } from "@/components/legal/legal-page";
import { hosting, operator } from "@/lib/legal";

/*
 * Általános Szerződési Feltételek, with the impresszum the e-commerce act (Ektv.) requires as its first section
 * (/terms#impresszum). Operator and hosting details: lib/legal.ts.
 */
export const Route = createFileRoute("/terms")({
  component: TermsPage,
});

const link = "text-foreground underline underline-offset-4";
const mail = (address: string) => (address.startsWith("[") ? <Fill value={address} /> : <a href={`mailto:${address}`} className={link}>{address}</a>);

function TermsPage() {
  return (
    <LegalPage
      title="Általános Szerződési Feltételek"
      intro={
        <p>
          Ez a dokumentum (ÁSZF) a PlanitApp használatának feltételeit tartalmazza. A regisztrációval elfogadja ezeket a feltételeket, és szerződést köt
          velünk. Kérjük, olvassa el figyelmesen. Az adatai kezeléséről az{" "}
          <Link to="/privacy" className={link}>
            adatvédelmi tájékoztató
          </Link>{" "}
          szól.
        </p>
      }
    >
      <Section id="impresszum" title="1. A szolgáltató adatai (impresszum)">
        <Details
          rows={[
            ["Név", <Fill value={operator.name} />],
            ["Székhely", <Fill value={operator.address} />],
            ["Nyilvántartási szám", <Fill value={operator.registrationNumber} />],
            ["Nyilvántartó hatóság", <Fill value={operator.registeredBy} />],
            ["Adószám", <Fill value={operator.taxNumber} />],
            ["E-mail", mail(operator.email)],
          ]}
        />
        <p>A tárhelyszolgáltató adatai:</p>
        <Details
          rows={[
            ["Név", <Fill value={hosting.name} />],
            ["Cím", <Fill value={hosting.address} />],
            ["Elérhetőség", <Fill value={hosting.contact} />],
          ]}
        />
      </Section>

      <Section title="2. Fogalmak">
        <List>
          <li>
            <strong className="text-foreground">Szolgáltatás:</strong> a PlanitApp webes alkalmazás és minden funkciója, amely a planitapp.hu címen érhető el.
          </li>
          <li>
            <strong className="text-foreground">Felhasználó (ön):</strong> aki regisztrált és fiókkal rendelkezik.
          </li>
          <li>
            <strong className="text-foreground">Projekt:</strong> a felhasználók közös munkaterülete feladatokkal, hibajegyekkel és csevegéssel.
          </li>
          <li>
            <strong className="text-foreground">Tulajdonos, adminisztrátor, tag:</strong> a projekten belüli szerepkörök. A tulajdonos hozza létre a projektet,
            és felel érte.
          </li>
          <li>
            <strong className="text-foreground">Tartalom:</strong> minden, amit a felhasználók a szolgáltatásba feltöltenek vagy beírnak (például feladatok,
            hibajegyek, üzenetek, profilkép).
          </li>
        </List>
      </Section>

      <Section title="3. A szolgáltatás">
        <p>
          A PlanitApp feladatkezelő alkalmazás csapatoknak: a projekt tagjai közösen vezethetik a feladataikat és a hibajegyeiket, és csevegésben
          egyeztethetnek. A változásokat a projekt minden tagja azonnal látja.
        </p>
        <p>
          A szolgáltatást folyamatosan fejlesztjük, ezért a funkciók változhatnak. Egy lényeges funkció megszüntetéséről előre értesítjük a
          felhasználókat.
        </p>
      </Section>

      <Section title="4. Regisztráció és a szerződés létrejötte">
        <List>
          <li>A szolgáltatást 16. életévét betöltött személy használhatja.</li>
          <li>
            Regisztrálni e-mail-címmel és jelszóval, vagy GitHub-fiókkal lehet. Az adatokat a regisztráció elküldése előtt bármikor javíthatja az űrlapon.
          </li>
          <li>
            A szerződés akkor jön létre, amikor megerősíti az e-mail-címét (GitHub-fiókkal az első bejelentkezéskor). A regisztrációról e-mailt küldünk.
          </li>
          <li>
            A szerződés elektronikus úton jön létre, magyar nyelven. Írásba foglalt szerződésnek nem minősül, és nem iktatjuk; ez az ÁSZF mindig elérhető
            ezen az oldalon. Magatartási kódexnek nem vetettük alá magunkat.
          </li>
          <li>
            A fiókadatai valóságnak megfelelő megadásáért, a jelszava titokban tartásáért és a fiókjával végzett minden tevékenységért ön felel. Ha úgy gondolja,
            hogy illetéktelen fért hozzá a fiókjához, változtassa meg a jelszavát, és írjon nekünk.
          </li>
        </List>
      </Section>

      <Section title="5. Projektek és szerepkörök">
        <List>
          <li>
            Minden felhasználó legfeljebb {FREE_ORGANIZATION_LIMIT} saját projektet hozhat létre ingyenesen. Más projektjeiben korlátlan számban lehet tag.
            Egy ingyenes projektnek legfeljebb {FREE_MEMBER_LIMIT} tagja lehet, a tulajdonossal együtt.
          </li>
          <li>
            A projekt tulajdonosa dönti el, kit hív meg a projektbe, és milyen szerepkört ad neki. Ő felel azért, hogy csak olyan személyeket hívjon meg, akik
            jogosultak a projekt tartalmát látni.
          </li>
          <li>
            Ha a tulajdonos törli a projektet, a projekt teljes tartalma véglegesen törlődik, minden tag számára. Ezt nem lehet visszavonni.
          </li>
          <li>A tagok bármikor kiléphetnek egy projektből. Az általuk létrehozott tartalom a projektben marad.</li>
        </List>
      </Section>

      <Section title="6. A felhasználók tartalma">
        <List>
          <li>A tartalom azé marad, aki létrehozta (vagy akinek a nevében létrehozta). Nem tartunk igényt a tartalomra.</li>
          <li>
            A feltöltéssel engedélyt ad, hogy a tartalmat tároljuk, és megjelenítsük a projekt tagjainak, amíg ez a szolgáltatás nyújtásához szükséges. Az
            engedély nem kizárólagos, díjmentes, és a tartalom törlésével megszűnik (a biztonsági mentésekre vonatkozó, az adatvédelmi tájékoztatóban leírt
            határidővel).
          </li>
          <li>
            Ön felel azért, hogy a tartalom nem sérti jogszabályt vagy más jogát (például szerzői jogot, személyiségi jogot vagy üzleti titkot).
          </li>
        </List>
      </Section>

      <Section title="7. Tiltott használat">
        <p>A szolgáltatást nem használhatja arra, hogy:</p>
        <List>
          <li>jogszabályt sértő, gyűlöletkeltő, zaklató vagy mások jogait sértő tartalmat tegyen közzé;</li>
          <li>kéretlen leveleket küldjön, például tömegesen meghívókat olyanoknak, akik nem kérték;</li>
          <li>kártékony kódot terjesszen, vagy illetéktelenül hozzáférjen más fiókjához vagy projektjéhez;</li>
          <li>túlterhelje vagy megzavarja a szolgáltatást, vagy automatizált eszközzel tömegesen kérdezzen le adatokat;</li>
          <li>megkerülje a szolgáltatás korlátait vagy biztonsági intézkedéseit.</li>
        </List>
        <p>
          Ha ezeket megsérti, a tartalmat eltávolíthatjuk, a fiókot pedig felfüggeszthetjük vagy megszüntethetjük. Jogellenes tartalmat itt jelezhet nekünk:{" "}
          {mail(operator.email)}.
        </p>
      </Section>

      <Section title="8. Díjak">
        <p>
          A szolgáltatás jelenleg ingyenes. Később fizetős csomagokat vezethetünk be további funkciókkal vagy magasabb korlátokkal. Ezekről legalább 30 nappal
          előre értesítjük a felhasználókat, és a fizetős csomag csak akkor vonatkozik önre, ha kifejezetten megrendeli. A díjakat és a fizetés feltételeit
          ekkor az ÁSZF-ben rögzítjük.
        </p>
      </Section>

      <Section title="9. Rendelkezésre állás">
        <p>
          Igyekszünk a szolgáltatást folyamatosan elérhetővé tenni, de ezt nem garantáljuk. Karbantartás, fejlesztés vagy rajtunk kívül álló ok (például a
          tárhelyszolgáltató hibája) miatt a szolgáltatás átmenetileg elérhetetlen lehet. A tervezett karbantartásokat lehetőleg előre jelezzük.
        </p>
      </Section>

      <Section title="10. Felelősség">
        <List>
          <li>A szolgáltatást a jelenlegi állapotában, ingyenesen nyújtjuk.</li>
          <li>
            Nem felelünk a felhasználók által közzétett tartalomért, és azokért a károkért, amelyek abból erednek, hogy a szolgáltatás átmenetileg nem érhető el.
          </li>
          <li>Felelősségünk a jogszabályok által megengedett legnagyobb mértékben korlátozott.</li>
          <li>
            Ez nem korlátozza a felelősségünket a szándékosan vagy súlyos gondatlansággal okozott, valamint az életet, a testi épséget vagy az egészséget
            megsértő károkért, és nem érinti a fogyasztóknak jogszabályban biztosított jogait.
          </li>
        </List>
      </Section>

      <Section title="11. A szerződés megszűnése">
        <List>
          <li>
            A fiókját a fiókbeállításokban bármikor, indoklás nélkül törölheti; ezzel a szerződés megszűnik. Előtte a saját projektjeit törölnie kell, vagy át kell
            adnia másnak. Hogy mi lesz ilyenkor az adataival, az adatvédelmi tájékoztató írja le.
          </li>
          <li>
            Mi 30 napos felmondási idővel, e-mailben mondhatjuk fel a szerződést. Ha a felhasználó súlyosan megsérti az ÁSZF-et (7. pont), a fiókját azonnal
            megszüntethetjük.
          </li>
          <li>Ha a szolgáltatást végleg megszüntetjük, legalább 60 nappal előre értesítjük a felhasználókat, hogy legyen idejük felkészülni rá.</li>
        </List>
      </Section>

      <Section title="12. Az ÁSZF módosítása">
        <p>
          Az ÁSZF-et módosíthatjuk. A módosításról legalább 15 nappal a hatálybalépés előtt e-mailben vagy az alkalmazásban értesítjük. Ha a módosítással nem ért
          egyet, a hatálybalépés előtt törölheti a fiókját. Ha a hatálybalépés után is használja a szolgáltatást, azzal elfogadja a módosított feltételeket.
        </p>
      </Section>

      <Section title="13. Panaszkezelés és jogviták">
        <List>
          <li>
            Panaszát ide küldheti: {mail(operator.email)}. 30 napon belül írásban, indoklással válaszolunk. A panaszt és a választ öt évig megőrizzük.
          </li>
          <li>
            Ha ön fogyasztó, és a panaszát nem sikerül rendeznünk, a lakóhelye vagy tartózkodási helye szerinti kereskedelmi és iparkamara mellett működő
            békéltető testülethez fordulhat, amelynek eljárása ingyenes. Panaszt tehet a fogyasztóvédelmi hatóságnál (a lakóhelye szerinti
            kormányhivatalnál) is.
          </li>
          <li>Bírósághoz is fordulhat. A szerződésre a magyar jog az irányadó, a fogyasztót megillető, kötelezően alkalmazandó jogok sérelme nélkül.</li>
        </List>
      </Section>
    </LegalPage>
  );
}
