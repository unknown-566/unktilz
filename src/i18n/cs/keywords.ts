// Czech search words for each tool ("keywords:<slug>", read by matches() in src/registry/index.ts).
// Search ignores accents and letter case and finds parts of words, so list the full forms people
// type (sloučit, sloučení, spojit…) and other words for the same thing. The tool's Czech name,
// meta and English keywords are searched too, no need to repeat them.

export default {
  // ---- audio ----
  'keywords:vocal-remover': 'odstranit zpěv odstranění zpěvu odstranit vokály bez zpěvu karaoke instrumentálka podklad jen zpěv a cappella acapella izolovat zpěv rozdělit písničku stopy text písně vypnout slova ztlumit slovo cenzura písnička hudba umělá inteligence',
  'keywords:audio-cutter': 'stříhat zvuk střih střihač ořezat oříznout zkrátit písničku vystřihnout část vyříznout vyzvánění vyzváněcí tón zvuková vlna mp3 nahrávka',
  'keywords:color-picker': 'výběr barvy vybrat barvu barva barvy převod barev převodník hex na rgb rgb na hex kapátko kontrast barvoslepost odstíny světlejší tmavší doplňková paleta minecraft kódy barev mapart obarvená kůže',
  'keywords:image-palette': 'paleta barev paleta z obrázku barvy z obrázku hlavní barvy převládající barvy vytáhnout barvy barevné schéma odstíny fotka fotky gimp tailwind',
  'keywords:gradient': 'přechod přechody barevný přechod gradient generátor přechodů css přechod lineární kruhový kuželový pozadí tapeta tailwind duha',
  'keywords:audio-converter': 'převést zvuk převádění převodník konvertor konvertovat konverze audio hudba hudbu písnička písničku nahrávka zvukový soubor změnit formát',
  'keywords:bad-audio': 'zkazit zvuk zničit pokazit zkreslení zkreslit hlasitý nahlas uši basy zesílit basy rozbitý zvuk vtip meme',

  // ---- video ----
  'keywords:video-converter': 'převést video převádění převodník konvertor konvertovat konverze formát videa zmenšit video zvuk z videa video na gif',
  'keywords:bad-video': 'zkazit video zničit video pokazit nízká kvalita rozmazané zkreslení vtip meme',
  'keywords:downloader': 'stahování stáhnout stažení stahovač video videa hudba hudbu písnička písničky zvuk z youtube na mp3 playlist titulky',

  // ---- PDF ----
  'keywords:merge-pdf': 'sloučit sloučení spojit spojení dohromady připojit jeden soubor více souborů dokument dokumenty',
  'keywords:split-pdf': 'rozdělit rozdělení oddělit vyjmout vybrat stránky extrahovat stránky rozříznout více souborů dokument',
  'keywords:organize-pdf': 'uspořádat uspořádání seřadit pořadí stránek přesunout otočit otočení smazat stránky odstranit stránky upravit pdf dokument',
  'keywords:compress-pdf': 'komprimovat komprese zkomprimovat zmenšit zmenšení menší soubor velikost dokument',
  'keywords:images-to-pdf': 'obrázky do pdf fotky do pdf fotka převést sken skenování naskenovat vytvořit pdf jpg na pdf rozpoznání textu ocr dokument',
  'keywords:pdf-to-images': 'pdf na obrázky převést stránky jako obrázky pdf na jpg pdf na png vytáhnout obrázky export dokument',

  // ---- image ----
  'keywords:image-converter': 'převést obrázek obrázků převádění převodník konvertor konvertovat konverze fotka fotku fotky formát ikona změnit formát',
  'keywords:resize-image': 'změnit velikost zmenšit zvětšit zmenšení zvětšení obrázek fotku fotky rozlišení pixely menší soubor',
  'keywords:crop-image': 'oříznout oříznutí ořez ořezat výřez vyříznout oříznout fotku obrázek fotka čtverec kruh kulatý profilovka profilový obrázek avatar poměr stran otočit zrcadlit převrátit screenshot instagram',
  'keywords:bg-remover': 'odstranit pozadí smazat pozadí odebrat pozadí bez pozadí průhledné pozadí průhlednost vyříznout fotka fotku obrázek umělá inteligence',
  'keywords:gif-maker': 'vytvořit gif udělat gif gify animace animovaný obrázek z videa z fotek fotky popisek text meme',

  // ---- dev ----
  'keywords:encode-encrypt': 'šifra šifry šifrování zašifrovat šifrovat rozšifrovat dešifrovat dešifrování kódování zakódovat dekódovat heslo hesla hash hashe kontrolní součet otisk souboru tajná zpráva tajné písmo morseovka morseova abeceda caesarova šifra posun písmen převod na binárku dvojková soustava šestnáctková ověřit stažený soubor klíč',
  'keywords:json-formatter': 'formátovat zformátovat formátování kontrola zkontrolovat ověřit validace chyba odsazení zmenšit minifikace',
  'keywords:word-counter': 'počet slov spočítat slova znaky písmena počet znaků věty odstavce délka textu doba čtení počítadlo',
  'keywords:bitwise': 'bitové operace bitový posun posunout bity rotace maska dvojkový doplněk binární and or xor not bitově',
  'keywords:uuid-generator': 'vygenerovat vytvořit generovat náhodné id identifikátor unikátní guid',

  // ---- calc & generators ----
  'keywords:enchant-order': 'enchant enchanty očarování očarovat kovadlina pořadí kniha knihy spojit levely xp moc drahé too expensive mending',
  'keywords:screen-recorder': 'nahrávání obrazovky nahrát obrazovku záznam obrazovky nahrávka video karta okno mikrofon zvuk hlas diktafon natočit návod',
  'keywords:unit-converter': 'převod převodník jednotky jednotek měny měn kurz kurzy směna euro dolar koruna km míle kg libry stupně celsius fahrenheit palce stopy litry galony plocha objem rychlost čas',
  'keywords:timer': 'časovač minutka odpočet stopky stopovat pomodoro soustředění učení přestávka budík kolo kola alarm',
  'keywords:password-generator': 'heslo hesla generátor vytvořit vygenerovat náhodné silné bezpečné heslo síla hesla kontrola hesla prolomení pin slova fráze',
  'keywords:qr-code': 'qr kód kódy vytvořit vygenerovat generátor odkaz wifi heslo kontakt vizitka platba e-mail sms poloha místo událost logo naskenovat čárový kód',

  // ---- Minecraft ----
  'keywords:advanced-server-list': 'seznam serverů profil profily ikona serveru počet hráčů popis serveru generátor',
  'keywords:chunk-finder': 'najít chunk hledat souřadnice region soubor regionu svět',
  'keywords:circle-generator': 'kruh kruhy koule dvanáctistěn kopule tvar tvary elipsa válec stavba stavění',
  'keywords:color-codes': 'barvy barva barevný text barva textu formátování textu chat tučné kurzíva přechod duha',
  'keywords:give-generator': 'příkaz dát předmět předměty očarování očarovaný meč nástroj brnění generátor příkazů',
  'keywords:summon-generator': 'vyvolat příkaz entita entity mob moby jezdec jezdci vesničan obchod obchody armor stand póza hologram plovoucí text creeper boss generátor příkazů',
  'keywords:tellraw-generator': 'zpráva zprávy chat titulek nadpis podnadpis action bar barevný text klikací odkaz najetí myší json text příkaz generátor příkazů',
  'keywords:setblock-generator': 'položit blok bloky vyplnit oblast cedule truhla spawner command block hlava stavy bloku vyplnění generátor příkazů',
  'keywords:map-art': 'mapa mapy obrázek na mapu obraz převést obrázek stavba schematic',
  'keywords:motd-generator': 'zpráva serveru popis serveru uvítací text barevný text',
  'keywords:nether-portal': 'portál portály souřadnice přepočet propojit portály spojit portály výpočet',
  'keywords:player-head': 'hlava hlavu hráče lebka skin příkaz dekorace',
  'keywords:seed-map': 'mapa světa seed biomy struktury vesnice najít vesnici svět',
  'keywords:server-properties': 'nastavení serveru konfigurace upravit vlastnosti',
  'keywords:server-status': 'je server online ping hráči online zjistit kontrola serveru stav',
  'keywords:resource-pack': 'resource pack texture pack balíček zdrojů balíček textur textury textura vlastní textury upravit textury předělat bloky itemy hd pixel art vytvořit pack zvuky zvuk vyměnit zvuky vlastní itemy přejmenovat itemy texty překlad pozadí menu panorama hlavní menu splash nápisy',
  'keywords:skin-editor': 'upravit skin kreslit skin vytvořit skin malovat postava',
  'keywords:skin-viewer': 'stáhnout skin stažení skinu zobrazit skin náhled skinu prohlížeč hráč',
  'keywords:slime-chunks': 'sliz slizy farma najít hledat seed',
  'keywords:stack-calculator': 'kalkulačka počet kusů předmětů truhla truhly kolik stacků přepočet',
  'keywords:uuid-lookup': 'zjistit uuid najít hráče jméno hráče přezdívka nick',
  'keywords:xp-calculator': 'kalkulačka zkušenosti zkušenostní body úroveň úrovně level levely kolik xp',
} as Record<string, string>;
