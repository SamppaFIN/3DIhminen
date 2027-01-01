# Data

Lihastohtorin data on staattista JSONia. Jokaisella datatiedostolla on JSON Schema -skeema kansiossa `schema/`. `npm test` validoi kaikki tämän kansion `*.json`-tiedostot skeemojaan vasten. Jos tiedostolla ei ole skeemaa, testi epäonnistuu.

| Tiedosto | Skeema | Sisältö |
|---|---|---|
| `muscles.json` | `schema/muscle.schema.json` | Lihakset (S2.2) |
| `structures.json` | `schema/structure.schema.json` | Jänteet ja kalvot, joiden kautta kytkökset kulkevat (S2.3) |
| `connections.json` | `schema/connection.schema.json` | Kytkökset lihasten, rakenteiden ja kipualueiden välillä (S2.3) |
| `sources.json` | `schema/source.schema.json` | Lähdeluettelo, johon muu data viittaa id:llä (S5.2) |

## Lihas (`muscles.json`)

| Kenttä | Tyyppi | Pakollinen | Kuvaus |
|---|---|---|---|
| `id` | string, `snake_case` | ✓ | Pysyvä tunniste |
| `meshes` | string[], vähintään 1 | | 3D-mallin meshien nimet täsmälleen mallitiedoston mukaisina, esim. kaksi päätä = kaksi meshiä (S1.1) |
| `name.fi` | string | ✓ | Suomenkielinen nimi |
| `name.la` | string | ✓ | Latinankielinen nimi (näytetään kursiivilla) |
| `origin` | string | ✓ | Origo |
| `insertion` | string | ✓ | Insertio |
| `action` | string | ✓ | Toiminta |
| `layer` | `"superficial"` \| `"deep"` | ✓ | Kerros 3D-näkymän kerrosvalitsimessa (S1.3) |
| `sources` | string[], vähintään 1 | ✓ | Viittaukset `sources.json`-tiedoston id:ihin |

Tekstikentät kirjoitetaan suomeksi. Muita kenttiä ei sallita.

```json
{
  "id": "soleus",
  "name": { "fi": "leveä kantalihas", "la": "Musculus soleus" },
  "origin": "…",
  "insertion": "…",
  "action": "…",
  "layer": "superficial",
  "sources": ["teachme-leg-posterior", "fipat-ta2"]
}
```

### Nimeäminen

- **`id`:** latinankielinen nimi `snake_case`-muodossa ilman sanaa *musculus*. Jos rakenteella on samanniminen vastine toisessa raajassa, id saa TA2:n tapaan `_pedis`- tai `_manus`-päätteen (esim. `lumbricales_pedis` ja `lumbricales_manus`). Näin id:t eivät mene päällekkäin, kun malli laajenee koko kehoon.
- **`name.la`:** Terminologia Anatomica 2 (FIPAT 2019) -nimistön `Musculus …`-muoto. Jos TA2:n ensisijainen termi on uutta muotoa (esim. *Flexor longus hallucis*), käytetään TA2:n latinankielistä synonyymiä (*Musculus flexor hallucis longus*), koska se on oppikirjoista tutumpi. Jos synonyymi on oppikirjoista poikkeava (*Musculus major psoae*), käytetään TA2:n ensisijaista termiä (*Psoas major*).
- **`name.fi`:** Deltan käännös TA2:n latinan- ja englanninkielisistä termeistä (päätös 2026-10-03: englanninkielinen nimistölähde riittää). Nimiä ei ole tarkistettu suomenkielistä sanakirjaa vasten.

### Kerrosjako (`layer`)

`layer` on käyttöliittymän ryhmittely. Kerrosvalitsimen kolmas kerros, jänteet ja kalvot, ei ole datassa: siihen kuuluvat mallin `Fascia`-ryhmän solmut ja ne `Muscles`-ryhmän solmut, joilla on jännemateriaali eivätkä ne kuulu minkään lihaksen `meshes`-listaan (`src/viewer/layers.ts`). Neljäs kerros, verisuonet, ei myöskään ole datassa: siihen kuuluvat mallin `Vessels`-ryhmän solmut, ja se on oletuksena piilossa. Samoin viides ja kuudes, hermot (`Nerves`) sekä nivelsiteet ja limapussit (`Ligaments`, myös nivelkapselit, kierukat ja jännetupet). Lihasten kerros on johdettu lähteiden sijaintikuvauksista seuraavasti:

- **Säären takaosasto:** TA2:n ja TeachMeAnatomyn pinnallinen osa on `superficial` ja syvä osa `deep`.
- **Etu- ja sivuosasto:** lihas on `deep`, jos lähde sanoo sen olevan toisen lihaksen alla. Isonvarpaan pitkä ojentajalihas ja lyhyt pohjeluulihas ovat siksi `deep`.
- **Poikkeus etuosastossa:** varpaiden pitkä ojentajalihas on luokiteltu `superficial`-kerrokseen, vaikka TeachMe kuvaa sen olevan "lateraalisesti ja syvemmällä" kuin etummainen säärilihas. Kolmas pohjeluulihas seuraa sitä, koska niillä on yhteinen lähtökohta. Molemmat tarkistetaan mallia vasten S1.3:ssa.
- **Jalkaterä:** jalkapöydän lihakset ja jalkapohjan kerros 1 ovat `superficial`, jalkapohjan kerrokset 2–4 `deep`.
- **Yläraaja:** lihas on `deep`, jos TeachMe sijoittaa sen syvään kerrokseen tai sanoo sen olevan toisen lihaksen alla (esim. olkalihas ja korppiolkalihas hauislihaksen alla, lapaluun kohottaja ja suunnikaslihakset epäkäslihaksen alla). Kyynärvarren etuosaston keskikerros (sormien pinnallinen koukistajalihas) luetaan `deep`-kerrokseen, koska käyttöliittymässä on vain kaksi kerrosta.
- **Kiertäjäkalvosin:** sen neljä lihasta ovat ryhmänä `deep`. TeachMe ei kuvaa niiden syvyyttä, joten jako on käyttöliittymäpäätös: pinnallisen kerroksen piilottaminen paljastaa koko kalvosimen.
- **Kämmenselän puoleiset luidenväliset lihakset** ovat `superficial`, koska TeachMe kuvaa ne kämmenselän pinnallisimmiksi lihaksiksi.
- **Lantionpohja:** häntälihas on `deep`, kuten pakaran syvät lihakset. TeachMe ei kuvaa sen syvyyttä, joten jako on käyttöliittymäpäätös: lihas on lantion sisäpinnalla.

## Rakenne (`structures.json`)

Jänne, kalvo, väliseinämä tai pidäke, joka ei ole lihas (esim. akillesjänne). Jokaisella mallin jänne- ja kalvosolmulla on tietue, jotta sen voi valita ja sen tiedot näyttää (S12.6). Kentät `id`, `meshes`, `name.fi`, `name.la` ja `sources` ovat pakollisia ja tarkoittavat samaa kuin lihaksella. Valinnaiset kentät:

| Kenttä | Kuvaus |
|---|---|
| `description` | Mikä ja missä rakenne on ja mitä siihen kiinnittyy, lähteen mukaan |
| `function` | Rakenteen tehtävä, jos lähde kertoo sen |

Jos lähde nimeää rakenteen mutta ei kuvaa sitä, kuvaus jätetään pois ja `sources` sisältää vain nimistölähteen.

## Verisuoni (`vessels.json`)

Mallien `Vessels`-ryhmien suonet ja sydämen lokerot, jotta suonen voi valita hausta tai napauttamalla sitä mallissa, kun verisuonikerros on näkyvissä (S14.5). Jokaisella suonisolmulla on tietue (datatesti valvoo). Kentät `id`, `meshes`, `name.fi` ja `sources` ovat pakollisia:

- **`id`:** mallin englanninkielinen nimi `snake_case`-muodossa (mallin kirjoitusvirheet korjattuina), koska kaikilla suonilla ei ole TA2-termiä.
- **`name.la`:** TA2:n (Part IV, Caput XII) latinankielinen termi, haettu virallisesta PDF:stä TA2-numeron perusteella. Sulkeet (TA2:n merkintä vaihtelevasta rakenteesta) on poistettu. Puuttuu, jos TA2:ssa ei ole mallin suonelle termiä; silloin lähde on malli itse (`open3d-lower-limb` tai `open3d-upper-limb`).
- **`name.fi`:** Deltan käännös TA2:n ja mallin englanninkielisistä nimistä, kuten lihaksilla.

Kuvauksia ei vielä ole: TA2 nimeää suonet mutta ei kuvaa niiden kulkua.

## Hermo, nivelside ja limapussi (`nerves.json`, `ligaments.json`)

Mallien `Nerves`- ja `Ligaments`-ryhmien rakenteet samassa muodossa kuin verisuonet (skeema `schema/layer-part.schema.json` on kaikille kolmelle yhteinen), jotta ne voi valita hausta tai napauttamalla (S15.3). `ligaments.json` sisältää myös nivelkapselit, kierukat, limapussit ja jännetupet. Latinankieliset termit ovat TA2:n osista Part V, Caput XIV (hermot), Part II, Caput III (nivelet) ja Part II, Caput IV (limapussit ja jännetupet). Kolmen tiedoston id:t ja `meshes`-nimet ovat yhteisessä nimiavaruudessa, koska sovellus etsii napautetun rakenteen niistä kaikista (datatesti valvoo).

Raajojen rakenteet ovat raajamalleista, vartalon, pään ja kaulan rakenteet `nerves-ligaments.glb`-mallista (Z-Anatomy); saman rakenteen osat eri malleissa ovat samassa tietueessa (esim. sympaattinen hermorunko). Hermojuurille (L1–S5, C5–T1), nivelkapseleille ja muille rakenteille, joille TA2:ssa ei ole omaa termiä, `name.la` puuttuu ja lähde on malli. Jos mallin osa kattaa useamman TA2-termin (esim. luuväliset ja takimmaiset risti-suoliluusiteet), latina puuttuu, ettei yhtä termiä esitetä koko osan nimenä.

## Kytkös (`connections.json`)

| Kenttä | Tyyppi | Kuvaus |
|---|---|---|
| `id` | string, `kebab-case` | Pysyvä tunniste |
| `type` | `shared_tissue` \| `attachment` \| `referred_pain` \| `continuous` | Yhteinen jänne tai kalvo, kiinnittyminen toiseen rakenteeseen tai yhteinen kiinnityskohta, heijastekipu, tai rakenteen jatkuminen toiseen rakenteeseen. `continuous` yhdistää vain rakenteita ja näkyy rakenteen tiedoissa, mutta kipuhaku ja lihasten kytkökset eivät kulje sen kautta: raajaa ympäröivä kalvo yhdistäisi muuten raajan jokaisen kipukohdan kaikkiin kalvoon kiinnittyviin lihaksiin. |
| `from` | `muscle:<id>` \| `structure:<id>` | Kytköksen toinen pää |
| `to` | `muscle:<id>` \| `structure:<id>` \| `region:<id>` | Toinen pää. Alue (`region`, ks. `src/viewer/regions.ts`) vain heijastekivussa. |
| `evidence` | `anatomy` \| `cadaver_study` \| `experimental` \| `contested` | Näytön taso: anatominen perustieto, ruumiinavaus- tai kudostutkimus, koe (terveiden koehenkilöiden lihakseen on aiheutettu kipu, yleensä suolaliuoksella, ja he ovat kertoneet, missä se tuntuu) tai tieteellisesti kiistanalainen |
| `description` | string | Käyttäjälle näytettävä kuvaus siitä, mitä lähteet kertovat |
| `sources` | string[], vähintään 1 | Viittaukset `sources.json`-tiedoston id:ihin |

Kaikki kentät ovat pakollisia. Heijastekipu kulkee aina lihaksesta alueeseen, ja muut tyypit yhdistävät vain lihaksia ja rakenteita. Skeema tarkistaa molemmat.

Kuvaus kertoo, mitä lähteet raportoivat, eikä koskaan väitä, että jokin aiheuttaa kipua. Heijastekivun alue on se, jonka lähde nimeää: jos tutkimus kertoo vain, että kipu oli potilaalle tuttu, mutta ei erottele lihaksia tai paikkoja, kytköstä ei lisätä. Kokeesta sanotaan, että se kertoo kivun säteilyn suunnan, ei yksittäisen ihmisen kivun lähdettä. Kiistanalaisessa näytössä kiistanalaisuus sanotaan kuvauksessa ääneen, ja sen lähteeksi merkitään kriittinen arvio.

## Lähde (`sources.json`)

| Kenttä | Tyyppi | Pakollinen | Kuvaus |
|---|---|---|---|
| `id` | string, `kebab-case` | ✓ | Pysyvä tunniste, johon data viittaa |
| `label` | string | ✓ | Lyhyt merkintä väitteen vieressä, esim. "Snow ym. 1995" |
| `citation` | string | ✓ | Täydellinen viite: tekijät, nimeke, painos tai lehti, vuosi ja tarvittaessa luku tai sivu |
| `url` | string, `http(s)://` | | Linkki lähteeseen |

## Säännöt

- Jokaisella tietueella on vähintään yksi lähde. Väitteitä ei lisätä ilman lähdettä (CLAUDE.md, terveystiedon periaate).
- Id:t ovat yksikäsitteisiä, jokainen `sources`-viittaus osoittaa olemassa olevaan lähteeseen ja jokainen kytkös olemassa olevaan lihakseen, rakenteeseen tai alueeseen. Testi tarkistaa kaikki kolme.
- Jos lähteestä on luettu vain tiivistelmä, viitteessä lukee "Tiivistelmä luettu". Väitteet perustuvat silloin vain tiivistelmään.
- `meshes` sisältää 3D-mallin solmujen (node) nimet. three.js nimeää objektit solmujen mukaan, ja testi vaatii jokaiselle lihakselle meshit ja tarkistaa, että nimet löytyvät tiedostosta `public/models/lower-limb.glb`. Skeemassa kenttä on valinnainen, koska testi valvoo sitä mallikohtaisesti.
- Malli tuotetaan skriptillä `scripts/extract-lower-limb.mjs`, joka ottaa mukaan lähdemallin kaikki lihakset ja luut, `structures.json`:n rakenteet sekä lähdemallin kalvot, väliseinämät ja pidäkkeet omana `Fascia`-ryhmänään. Mallissa voi siis olla lihaksia ja kalvoja, joille ei vielä ole dataa; niitä ei näytetä kipuhaun tuloksissa. Kun rakenne lisätään, aja skripti uudelleen (lähde ja tarkistussumma: `public/models/ATTRIBUTION.md`). Kiinnityskohdat tuottaa `scripts/extract-attachments.mjs` lihasten `attachmentMeshes`-kentistä.

## Lähdepolitiikka (päätös 2026-10-03)

- **Lihasdata:** pääviite TeachMeAnatomy. StatPearls (NCBI Bookshelf) on hyväksytty lähde, mutta NCBI:n captcha estää Deltaa lukemasta sitä, joten StatPearls-viitteet lisää ihminen.
- **OpenStax:** ei käytetä tekoälyn luonnostelemassa datassa, koska OpenStaxin käyttöehdot kieltävät sisällön syöttämisen kielimalleihin. Ihminen voi käyttää sitä viitteenä, mutta ei ainoana lähteenä, koska sen taulukoissa on virheitä.
- **Kirjoitetaan omin sanoin.** Lähteistä poimitaan faktat, tekstiä tai kuvia ei kopioida.
- **Viitataan vain luettuun.** Viite osoittaa sivuun tai lukuun, josta tieto on tarkistettu.
- **Kytkökset (S2.3):** jokaisella kytköksellä on näytön taso (esim. anatominen oppikirjatieto, ruumiinavaustutkimus, kliininen havainto, kiistanalainen). Käyttöliittymä muotoilee väitteen tason mukaan: "voi liittyä", ei koskaan "syy on".
