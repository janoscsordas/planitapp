import { Link, createFileRoute } from "@tanstack/react-router";
import { DataRow, Details, Fill, LegalPage, List, Section } from "@/components/legal/legal-page";
import { hosting, operator, retention, usTransferBasis } from "@/lib/legal";

/*
 * Adatvédelmi tájékoztató (GDPR 13. cikk). It has to describe what the app really does: when the data the app keeps,
 * or how long it keeps it, changes, change this page too. Operator details and retention times: lib/legal.ts.
 */
export const Route = createFileRoute("/privacy")({
  component: PrivacyPage,
});

const mail = (address: string) => (address.startsWith("[") ? <Fill value={address} /> : <a href={`mailto:${address}`} className="text-foreground underline underline-offset-4">{address}</a>);

function PrivacyPage() {
  return (
    <LegalPage
      title="Adatvédelmi tájékoztató"
      intro={
        <p>
          Ez a tájékoztató leírja, hogy a PlanitApp használata során milyen személyes adatokat kezelünk, mire használjuk őket, kinek adjuk át, meddig
          őrizzük, és milyen jogai vannak az adataival kapcsolatban. A tájékoztató az Európai Unió általános adatvédelmi rendelete (GDPR, 2016/679/EU
          rendelet) és az információs önrendelkezési jogról szóló 2011. évi CXII. törvény (Infotv.) alapján készült.
        </p>
      }
    >
      <Section title="1. Az adatkezelő">
        <Details
          rows={[
            ["Név", <Fill value={operator.name} />],
            ["Cím", <Fill value={operator.address} />],
            ["Adatvédelmi kérdések", mail(operator.privacyEmail)],
          ]}
        />
        <p>A PlanitApp-ot magánszemély üzemelteti, nem cég vagy egyéni vállalkozó.</p>
        <p>Adatvédelmi tisztviselő kijelölésére nem vagyunk kötelesek, ezért ilyet nem neveztünk ki. Kérdéseivel a fenti e-mail-címen kereshet minket.</p>
      </Section>

      <Section title="2. Milyen adatokat kezelünk, és miért">
        <p>Csak azokat az adatokat kezeljük, amelyek a szolgáltatás működéséhez és biztonságához szükségesek. Az adatait nem adjuk el, nem használjuk hirdetésre, és nem készítünk önről profilt.</p>

        <DataRow
          title="Fiókadatok"
          data="Név, e-mail-cím, felhasználónév, profilkép (ha feltölt egyet), a jelszó visszafejthetetlen lenyomata (hash), a fiók létrehozásának ideje."
          purpose="A fiók létrehozása és kezelése, bejelentkezés, a szolgáltatással kapcsolatos e-mailek küldése (például az e-mail-cím megerősítése, jelszó-visszaállítás, meghívók)."
          basis="Szerződés teljesítése (GDPR 6. cikk (1) b) pont): a fiók nélkül a szolgáltatás nem használható."
          keptFor="A fiók törléséig."
        />
        <DataRow
          title="Bejelentkezés GitHub-fiókkal"
          data="A GitHub-fiók azonosítója, a GitHub által átadott név, e-mail-cím, profilkép és felhasználónév, valamint a GitHub által kiadott hozzáférési token."
          purpose="Hogy a GitHub-fiókjával is be tudjon jelentkezni. A tokent semmi másra nem használjuk."
          basis="Szerződés teljesítése (GDPR 6. cikk (1) b) pont), ha ezt a bejelentkezési módot választja."
          keptFor="Amíg a GitHub-kapcsolatot le nem választja a fiókbeállításokban, vagy a fiók törléséig."
        />
        <DataRow
          title="Munkamenetek"
          data="IP-cím, a böngésző azonosító szövege (user agent), a bejelentkezés ideje és a munkamenet lejárata."
          purpose="Bejelentkezve tartjuk, és felismerjük a gyanús belépéseket."
          basis="Jogos érdek (GDPR 6. cikk (1) f) pont): a fiókok és a szolgáltatás biztonsága."
          keptFor="Kijelentkezésig, vagy amíg a munkamenet lejár (7 nap használat nélkül). A lejárt munkameneteket óránként töröljük."
        />
        <DataRow
          title="Projektek és a bennük létrehozott tartalom"
          data="Projektek, feladatok, hibajegyek, üzenetek, reakciók, említések, értesítések, valamint az, hogy ki hozta létre vagy módosította őket, és mikor. A tagságok és a szerepkörök."
          purpose="A szolgáltatás nyújtása: a projekt tagjai ezeket látják és szerkesztik együtt."
          basis="Szerződés teljesítése (GDPR 6. cikk (1) b) pont)."
          keptFor={
            <>
              Amíg a projekt tulajdonosa törli a projektet. Ha a fiókját törli, az ön által írt üzenetek, feladatok és hibajegyek a projektben maradnak,
              mert a csapat munkájának részei, de a neve lekerül róluk. Ennek jogalapja a projekt többi tagjának jogos érdeke (GDPR 6. cikk (1) f) pont).
            </>
          }
        />
        <DataRow
          title="Meghívók"
          data="A meghívott személy e-mail-címe, a meghívó küldője, a szerepkör és a lejárat."
          purpose="A meghívó e-mail elküldése, és hogy a meghívott csatlakozhasson a projekthez."
          basis="Jogos érdek (GDPR 6. cikk (1) f) pont): a meghívó csapat érdeke, hogy új tagot hívhasson meg. A meghívott a meghívót figyelmen kívül hagyhatja vagy elutasíthatja."
          keptFor="A meghívó 48 óra után lejár. Az adatait a projekt törléséig őrizzük."
        />
        <DataRow
          title="Szervernaplók"
          data="IP-cím, a kérés ideje, a megnyitott cím és a válasz állapota."
          purpose="A szolgáltatás üzemeltetése, hibák felderítése, a visszaélések (például túlterheléses támadások) kivédése."
          basis="Jogos érdek (GDPR 6. cikk (1) f) pont): a szolgáltatás biztonsága és működése."
          keptFor={<Fill value={retention.serverLogs} />}
        />
        <DataRow
          title="Biztonsági mentések"
          data="Az adatbázis és a feltöltött profilképek másolata."
          purpose="Hogy hiba vagy adatvesztés esetén helyre tudjuk állítani a szolgáltatást."
          basis="Jogos érdek (GDPR 6. cikk (1) f) pont): a szolgáltatás és az adatok épsége."
          keptFor={
            <>
              <Fill value={retention.backups} />, utána a mentések automatikusan törlődnek. A törölt adatok ezért a mentésekből csak ennyi idő után
              tűnnek el véglegesen.
            </>
          }
        />
        <DataRow
          title="Kapcsolatfelvétel"
          data="Az e-mail-címe és a levelében leírt adatok."
          purpose="A kérdése, kérése vagy panasza megválaszolása."
          basis="Jogos érdek (GDPR 6. cikk (1) f) pont), panasz esetén jogi kötelezettség (GDPR 6. cikk (1) c) pont)."
          keptFor="Az ügy lezárásáig, panasz esetén a jogszabályban előírt ideig (öt év)."
        />
      </Section>

      <Section title="3. Ki fér hozzá az adataihoz">
        <p>
          <strong className="text-foreground">A projektek többi tagja.</strong> Akikkel közös projektben van, látják a nevét, a felhasználónevét, a profilképét és
          a projektben létrehozott tartalmat. Az e-mail-címét a projekt tagjai a taglistában láthatják.
        </p>
        <p>
          <strong className="text-foreground">Adatfeldolgozók.</strong> Néhány feladatra külső szolgáltatót veszünk igénybe. Ők az adatokat csak a megbízásunkból és
          az utasításaink szerint kezelhetik:
        </p>
        <List>
          <li>
            Tárhely és adatbázis: <Fill value={hosting.name} /> (<Fill value={hosting.address} />). Az adatokat itt tároljuk: <Fill value={hosting.location} />.
          </li>
          <li>
            E-mail-küldés: Resend, Inc. (Amerikai Egyesült Államok). A szolgáltatással kapcsolatos e-maileket küldi ki, ehhez megkapja a címzett e-mail-címét és
            a levél tartalmát.
          </li>
          <li>A feltöltött profilképek tárolása: Cloudflare, Inc. (Amerikai Egyesült Államok), a Cloudflare R2 szolgáltatással.</li>
        </List>
        <p>Az amerikai adatfeldolgozókhoz történő adattovábbítás alapja: {usTransferBasis}.</p>
        <p>
          <strong className="text-foreground">GitHub.</strong> Ha GitHub-fiókkal jelentkezik be, a bejelentkezés a GitHub, Inc. (Amerikai Egyesült Államok)
          oldalán történik. A GitHub ilyenkor önálló adatkezelő, és a saját adatvédelmi szabályai szerint jár el.
        </p>
        <p>Hatóságnak vagy bíróságnak csak akkor adunk ki adatot, ha erre jogszabály kötelez.</p>
      </Section>

      <Section id="sutik" title="4. Sütik és a böngészőben tárolt adatok">
        <p>Ezeket a sütiket használjuk:</p>
        <List>
          <li>Munkamenet-süti: bejelentkezve tartja. Kijelentkezéskor törlődik, egyébként 7 nap használat nélkül lejár.</li>
          <li>GitHub-bejelentkezés sütije: csak akkor jön létre, ha GitHub-fiókkal jelentkezik be, a bejelentkezést védi, és néhány perc után lejár.</li>
          <li>Oldalsáv sütije: megjegyzi, hogy az oldalsávot nyitva vagy összecsukva használja. 7 nap után lejár.</li>
        </List>
        <p>
          A böngészője helyi tárolójában megjegyezzük, hogy világos vagy sötét megjelenést választott, hogy a feladatokat táblán vagy listában nézi, és hogy
          bezárta a sütikről szóló tájékoztatást. Ezek addig maradnak meg, amíg a böngészőjében nem törli őket. Ha frissítés miatt újra kell tölteni az
          oldalt, ennek idejét a lap bezárásáig jegyezzük meg.
        </p>
        <p>Ezek a működéshez vagy az ön által választott beállításokhoz kellenek, ezért nem kérünk hozzájárulást hozzájuk.</p>
        <p>Nem használunk analitikai, követő vagy hirdetési sütiket, és nem töltünk be külső szolgáltatótól betűtípust vagy szkriptet.</p>
      </Section>

      <Section title="5. Hogyan védjük az adatokat">
        <List>
          <li>Az oldal és az alkalmazás csak titkosított (HTTPS) kapcsolaton érhető el.</li>
          <li>A jelszavakat nem tároljuk, csak egy visszafejthetetlen lenyomatukat.</li>
          <li>Minden projekt adataihoz csak a projekt tagjai férnek hozzá; ezt a szerver minden kérésnél ellenőrzi.</li>
          <li>Ha a jelszavát e-mailes linkkel visszaállítják, erről értesítjük. Az e-mail-cím módosítását a régi címről is jóvá kell hagyni.</li>
        </List>
        <p>Ha adatvédelmi incidens történik, amely kockázattal jár az ön jogaira, a jogszabály szerint értesítjük önt és a hatóságot.</p>
      </Section>

      <Section title="6. Az ön jogai">
        <p>Az adataival kapcsolatban a következő jogai vannak:</p>
        <List>
          <li>
            <strong className="text-foreground">Hozzáférés:</strong> megkérdezheti, milyen adatait kezeljük, és másolatot kérhet róluk.
          </li>
          <li>
            <strong className="text-foreground">Helyesbítés:</strong> a nevét, felhasználónevét, profilképét és e-mail-címét a fiókbeállításokban bármikor
            módosíthatja.
          </li>
          <li>
            <strong className="text-foreground">Törlés:</strong> a fiókját a fiókbeállításokban törölheti. Előtte a saját projektjeit törölnie kell, vagy át kell adnia
            másnak.
          </li>
          <li>
            <strong className="text-foreground">Korlátozás:</strong> kérheti, hogy bizonyos ideig ne használjuk az adatait, például amíg egy vitatott kérdést
            tisztázunk.
          </li>
          <li>
            <strong className="text-foreground">Adathordozhatóság:</strong> kérheti, hogy az adatait géppel olvasható formában adjuk ki.
          </li>
          <li>
            <strong className="text-foreground">Tiltakozás:</strong> tiltakozhat az ellen, hogy jogos érdek alapján kezeljük az adatait.
          </li>
        </List>
        <p>
          Ha a fiókbeállításokban nem tudja elintézni, írjon nekünk: {mail(operator.privacyEmail)}. Legfeljebb egy hónapon belül válaszolunk. Ha szükséges,
          a kérés teljesítése előtt ellenőrizzük, hogy valóban a fiók tulajdonosa kéri-e.
        </p>
      </Section>

      <Section title="7. Jogorvoslat">
        <p>Ha úgy érzi, hogy megsértettük az adatvédelmi jogait, kérjük, előbb keressen minket, hogy orvosolhassuk. Panaszt tehet a hatóságnál is:</p>
        <Details
          rows={[
            ["Hatóság", "Nemzeti Adatvédelmi és Információszabadság Hatóság (NAIH)"],
            ["Cím", "1055 Budapest, Falk Miksa utca 9–11."],
            ["Postacím", "1363 Budapest, Pf. 9."],
            ["E-mail", "ugyfelszolgalat@naih.hu"],
            ["Weboldal", "www.naih.hu"],
          ]}
        />
        <p>Bírósághoz is fordulhat. A pert a lakóhelye vagy a tartózkodási helye szerinti törvényszék előtt is megindíthatja.</p>
      </Section>

      <Section title="8. Korhatár">
        <p>A PlanitApp-ot csak 16. életévét betöltött személy használhatja. Ha tudomásunkra jut, hogy egy fiók fiatalabb felhasználóé, a fiókot töröljük.</p>
      </Section>

      <Section title="9. A tájékoztató módosítása">
        <p>
          Ha a tájékoztató lényegesen változik, a hatálybalépés előtt e-mailben vagy az alkalmazásban értesítjük. A korábbi változatokat kérésre elküldjük. Lásd
          még az{" "}
          <Link to="/terms" className="text-foreground underline underline-offset-4">
            Általános Szerződési Feltételeket
          </Link>
          .
        </p>
      </Section>
    </LegalPage>
  );
}
