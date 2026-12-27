// Vertalingen van vaste onderdelen in meldingen (vooral Duits van de Autobahn GmbH, en een paar vaste NDW-woorden).
// Wegnummers, plaatsnamen en projectnamen blijven zoals ze zijn.
// Volgorde van de talen in elke regel: nl, en, de, pl, fr, lt, lv, et, cs, hu, ro, bg
(() => {
const ORDER = ['nl', 'en', 'de', 'pl', 'fr', 'lt', 'lv', 'et', 'cs', 'hu', 'ro', 'bg'];

// Duitse (en een paar Nederlandse) teksten die hetzelfde betekenen als een woord dat al vertaald wordt.
// Sleutel in kleine letters; waarde = Nederlandse sleutel uit de vertalingen.
window.MELD_ALIAS = {
  'fahrstreifen gesperrt': 'Rijstrook dicht', 'fahrbahn gesperrt': 'Rijbaan dicht', 'vollsperrung': 'Weg dicht', 'gesperrt': 'Afsluiting',
  'stehender verkehr': 'Stilstaand verkeer', 'im stillstand': 'Stilstaand verkeer', 'stockender verkehr': 'Langzaam rijdend verkeer',
  'unfall': 'Ongeval', 'panne': 'Pechgeval', 'ongeval(len)': 'Ongeval',
  'fahrstreifen blockiert': 'Rijstrook geblokkeerd', 'seitenstreifen blockiert': 'Vluchtstrook geblokkeerd', 'seitenstreifen gesperrt': 'Vluchtstrook dicht',
  'liegengebliebener lkw': 'Vrachtwagen met pech', 'liegengebliebenes fahrzeug': 'Voertuig met pech', 'defektes fahrzeug': 'Voertuig met pech',
  'lkw beteiligt': 'Vrachtwagen betrokken', 'fahrbahnschäden': 'Schade aan wegdek', 'brückenschäden': 'Schade aan brug',
  'unfallaufnahme': 'Ongeval wordt onderzocht', 'bergungsarbeiten': 'Bergingswerkzaamheden',
  'gegenstände auf der fahrbahn': 'Voorwerpen op de weg', 'gefahr durch gegenstände auf der fahrbahn': 'Voorwerpen op de weg',
  'verlorene ladung': 'Verloren lading', 'ölspur': 'Oliespoor', 'fahrzeugbrand': 'Voertuigbrand', 'brand': 'Voertuigbrand',
  'glätte': 'Gladheid', 'schneeglätte': 'Gladheid', 'glatteis': 'Gladheid', 'nebel': 'Mist',
  'tiere auf der fahrbahn': 'Dieren op de weg', 'personen auf der fahrbahn': 'Personen op de weg',
  'falschfahrer': 'Spookrijder', 'geisterfahrer': 'Spookrijder', 'polizeieinsatz': 'Politie-inzet',
  'rettungsarbeiten': 'Hulpdiensten aan het werk', 'rettungseinsatz': 'Hulpdiensten aan het werk',
  'baustelle': 'Wegwerkzaamheden', 'tagesbaustelle': 'Wegwerkzaamheden', 'wanderbaustelle': 'Wegwerkzaamheden',
  'schwertransport': 'Exceptioneel transport', 'verkehrsmeldung': 'Verkeersmelding'
};

const W = {
  // soort werk (bij Duitse afsluitingen)
  'Wegdek vernieuwen': ['Wegdek vernieuwen', 'Road surface renewal', 'Fahrbahnerneuerung', 'Wymiana nawierzchni', 'Réfection de la chaussée', 'Dangos atnaujinimas', 'Seguma atjaunošana', 'Teekatte uuendamine', 'Obnova vozovky', 'Útburkolat-felújítás', 'Refacerea carosabilului', 'Подмяна на пътната настилка'],
  'Nieuwbouw brug': ['Nieuwbouw brug', 'New bridge construction', 'Brückenneubau', 'Budowa nowego mostu', 'Construction d’un nouveau pont', 'Naujo tilto statyba', 'Jauna tilta būvniecība', 'Uue silla ehitus', 'Stavba nového mostu', 'Új híd építése', 'Construcția unui pod nou', 'Строеж на нов мост'],
  'Werk aan brug': ['Werk aan brug', 'Bridge works', 'Arbeiten an einer Brücke', 'Prace na moście', 'Travaux sur un pont', 'Tilto darbai', 'Darbi uz tilta', 'Sillatööd', 'Práce na mostě', 'Hídfelújítás', 'Lucrări la pod', 'Ремонт на мост'],
  'Verbreding van de weg': ['Verbreding van de weg', 'Road widening', 'Ausbau der Straße', 'Poszerzenie drogi', 'Élargissement de la route', 'Kelio platinimas', 'Ceļa paplašināšana', 'Tee laiendamine', 'Rozšíření silnice', 'Útszélesítés', 'Lărgirea drumului', 'Разширяване на пътя'],
  'Ombouw van de weg': ['Ombouw van de weg', 'Road reconstruction', 'Umbau der Straße', 'Przebudowa drogi', 'Réaménagement de la route', 'Kelio rekonstrukcija', 'Ceļa pārbūve', 'Tee ümberehitus', 'Přestavba silnice', 'Útátépítés', 'Reconstrucția drumului', 'Реконструкция на пътя'],
  'Werk aan tunnel': ['Werk aan tunnel', 'Tunnel works', 'Arbeiten im Tunnel', 'Prace w tunelu', 'Travaux dans un tunnel', 'Tunelio darbai', 'Darbi tunelī', 'Tunnelitööd', 'Práce v tunelu', 'Alagútfelújítás', 'Lucrări în tunel', 'Ремонт в тунел'],
  'Groenonderhoud': ['Groenonderhoud (maaien, bomen)', 'Verge maintenance (mowing, trees)', 'Grünpflege', 'Pielęgnacja zieleni', 'Entretien des espaces verts', 'Želdinių priežiūra', 'Zaļās zonas kopšana', 'Haljastuse hooldus', 'Údržba zeleně', 'Zöldterület-karbantartás', 'Întreținerea spațiilor verzi', 'Поддръжка на зелените площи'],
  'Reparatie wegdek': ['Reparatie wegdek', 'Road surface repair', 'Fahrbahnreparatur', 'Naprawa nawierzchni', 'Réparation de la chaussée', 'Dangos remontas', 'Seguma remonts', 'Teekatte remont', 'Oprava vozovky', 'Útburkolat-javítás', 'Repararea carosabilului', 'Ремонт на настилката'],
  'Werk aan vangrails': ['Werk aan vangrails', 'Crash barrier works', 'Arbeiten an Schutzplanken', 'Prace przy barierach ochronnych', 'Travaux sur les glissières de sécurité', 'Apsauginių atitvarų darbai', 'Aizsargbarjeru darbi', 'Piirdetarade tööd', 'Práce na svodidlech', 'Szalagkorlát-javítás', 'Lucrări la parapete', 'Ремонт на мантинели'],
  'Herstel na ongeval': ['Herstel na ongeval', 'Repairs after an accident', 'Beseitigung von Unfallfolgen', 'Usuwanie skutków wypadku', 'Réparations après un accident', 'Avarijos padarinių šalinimas', 'Avārijas seku novēršana', 'Õnnetuse tagajärgede kõrvaldamine', 'Odstraňování následků nehody', 'Baleset utáni helyreállítás', 'Remedieri după un accident', 'Отстраняване на последствия от катастрофа'],
  'Bouw geluidsscherm': ['Bouw geluidsscherm', 'Noise barrier construction', 'Bau einer Lärmschutzwand', 'Budowa ekranu akustycznego', 'Construction d’un mur antibruit', 'Triukšmo sienutės statyba', 'Trokšņa barjeras būvniecība', 'Mürakaitseseina ehitus', 'Stavba protihlukové stěny', 'Zajvédő fal építése', 'Construcția unui panou fonoabsorbant', 'Изграждане на шумозащитна стена'],
  'Exceptioneel transport': ['Exceptioneel transport', 'Abnormal load transport', 'Großraum- und Schwertransport', 'Transport ponadgabarytowy', 'Convoi exceptionnel', 'Negabaritinis krovinys', 'Lielgabarīta krava', 'Ülegabariidiline vedu', 'Nadrozměrná přeprava', 'Túlméretes szállítás', 'Transport agabaritic', 'Извънгабаритен транспорт'],
  // korte meldingen (Duitse files en ongevallen)
  'Rijstrook geblokkeerd': ['Rijstrook geblokkeerd', 'Lane blocked', 'Fahrstreifen blockiert', 'Pas ruchu zablokowany', 'Voie bloquée', 'Eismo juosta užblokuota', 'Josla bloķēta', 'Sõidurada blokeeritud', 'Jízdní pruh zablokován', 'Forgalmi sáv elzárva', 'Bandă blocată', 'Лентата е блокирана'],
  'Vluchtstrook geblokkeerd': ['Vluchtstrook geblokkeerd', 'Hard shoulder blocked', 'Seitenstreifen blockiert', 'Pas awaryjny zablokowany', 'Bande d’arrêt d’urgence bloquée', 'Avarinė juosta užblokuota', 'Nomales josla bloķēta', 'Peatumisrada blokeeritud', 'Odstavný pruh zablokován', 'Leállósáv elzárva', 'Banda de urgență blocată', 'Аварийната лента е блокирана'],
  'Vluchtstrook dicht': ['Vluchtstrook dicht', 'Hard shoulder closed', 'Seitenstreifen gesperrt', 'Pas awaryjny zamknięty', 'Bande d’arrêt d’urgence fermée', 'Avarinė juosta uždaryta', 'Nomales josla slēgta', 'Peatumisrada suletud', 'Odstavný pruh uzavřen', 'Leállósáv lezárva', 'Banda de urgență închisă', 'Аварийната лента е затворена'],
  'Vrachtwagen met pech': ['Vrachtwagen met pech', 'Broken-down truck', 'Liegengebliebener Lkw', 'Zepsuta ciężarówka', 'Poids lourd en panne', 'Sugedęs sunkvežimis', 'Salūzis kravas auto', 'Rikkis veok', 'Porouchaný kamion', 'Lerobbant kamion', 'Camion defect', 'Аварирал камион'],
  'Voertuig met pech': ['Voertuig met pech', 'Broken-down vehicle', 'Liegengebliebenes Fahrzeug', 'Zepsuty pojazd', 'Véhicule en panne', 'Sugedęs automobilis', 'Salūzis transportlīdzeklis', 'Rikkis sõiduk', 'Porouchané vozidlo', 'Lerobbant jármű', 'Vehicul defect', 'Аварирало превозно средство'],
  'Vrachtwagen betrokken': ['Vrachtwagen betrokken', 'Truck involved', 'Lkw beteiligt', 'Z udziałem ciężarówki', 'Poids lourd impliqué', 'Dalyvauja sunkvežimis', 'Iesaistīts kravas auto', 'Osaleb veok', 'Účastní se kamion', 'Kamion is érintett', 'Implicat un camion', 'Участва камион'],
  'Schade aan wegdek': ['Schade aan wegdek', 'Road surface damage', 'Fahrbahnschäden', 'Uszkodzona nawierzchnia', 'Chaussée endommagée', 'Pažeista kelio danga', 'Bojāts ceļa segums', 'Teekatte kahjustused', 'Poškozená vozovka', 'Útburkolat-sérülés', 'Carosabil deteriorat', 'Повредена настилка'],
  'Schade aan brug': ['Schade aan brug', 'Bridge damage', 'Brückenschäden', 'Uszkodzony most', 'Pont endommagé', 'Pažeistas tiltas', 'Bojāts tilts', 'Silla kahjustused', 'Poškozený most', 'Hídkárosodás', 'Pod deteriorat', 'Повреден мост'],
  'Ongeval wordt onderzocht': ['Ongeval wordt onderzocht', 'Accident investigation', 'Unfallaufnahme', 'Oględziny miejsca wypadku', 'Constat d’accident en cours', 'Avarijos tyrimas', 'Avārijas izmeklēšana', 'Õnnetuse vormistamine', 'Vyšetřování nehody', 'Baleseti helyszínelés', 'Cercetarea accidentului', 'Оглед на катастрофата'],
  'Bergingswerkzaamheden': ['Bergingswerkzaamheden', 'Recovery work', 'Bergungsarbeiten', 'Usuwanie pojazdu z drogi', 'Travaux de dépannage', 'Evakuacijos darbai', 'Evakuācijas darbi', 'Sõiduki teelt eemaldamine', 'Vyprošťovací práce', 'Járműmentés', 'Lucrări de tractare', 'Работи по изтегляне'],
  'Voorwerpen op de weg': ['Voorwerpen op de weg', 'Objects on the road', 'Gegenstände auf der Fahrbahn', 'Przedmioty na jezdni', 'Objets sur la chaussée', 'Daiktai ant kelio', 'Priekšmeti uz brauktuves', 'Esemed teel', 'Předměty na vozovce', 'Tárgyak az úttesten', 'Obiecte pe carosabil', 'Предмети на пътя'],
  'Verloren lading': ['Verloren lading', 'Lost load', 'Verlorene Ladung', 'Zgubiony ładunek', 'Chargement perdu', 'Pamestas krovinys', 'Pazaudēta krava', 'Kaotatud koorem', 'Ztracený náklad', 'Elhagyott rakomány', 'Încărcătură pierdută', 'Изпуснат товар'],
  'Oliespoor': ['Oliespoor', 'Oil spill', 'Ölspur', 'Plama oleju', 'Traînée d’huile', 'Alyvos dėmė', 'Eļļas plankums', 'Õlilaik', 'Olejová skvrna', 'Olajfolt', 'Pată de ulei', 'Разлято масло'],
  'Voertuigbrand': ['Voertuigbrand', 'Vehicle fire', 'Fahrzeugbrand', 'Pożar pojazdu', 'Véhicule en feu', 'Dega transporto priemonė', 'Transportlīdzekļa ugunsgrēks', 'Sõidukipõleng', 'Požár vozidla', 'Járműtűz', 'Vehicul în flăcări', 'Горящо превозно средство'],
  'Gladheid': ['Gladheid', 'Slippery road', 'Glätte', 'Ślisko', 'Chaussée glissante', 'Slidu', 'Slidens ceļš', 'Libedus', 'Náledí', 'Síkos út', 'Drum alunecos', 'Хлъзгав път'],
  'Slecht zicht': ['Slecht zicht', 'Poor visibility', 'Schlechte Sicht', 'Słaba widoczność', 'Mauvaise visibilité', 'Prastas matomumas', 'Slikta redzamība', 'Halb nähtavus', 'Špatná viditelnost', 'Rossz látási viszonyok', 'Vizibilitate redusă', 'Лоша видимост'],
  'Slecht weer': ['Slecht weer', 'Bad weather', 'Unwetter', 'Zła pogoda', 'Intempéries', 'Blogas oras', 'Slikti laikapstākļi', 'Halb ilm', 'Špatné počasí', 'Rossz idő', 'Vreme rea', 'Лошо време'],
  'Mist': ['Mist', 'Fog', 'Nebel', 'Mgła', 'Brouillard', 'Rūkas', 'Migla', 'Udu', 'Mlha', 'Köd', 'Ceață', 'Мъгла'],
  'Dieren op de weg': ['Dieren op de weg', 'Animals on the road', 'Tiere auf der Fahrbahn', 'Zwierzęta na jezdni', 'Animaux sur la chaussée', 'Gyvūnai ant kelio', 'Dzīvnieki uz brauktuves', 'Loomad teel', 'Zvířata na vozovce', 'Állatok az úttesten', 'Animale pe carosabil', 'Животни на пътя'],
  'Personen op de weg': ['Personen op de weg', 'People on the road', 'Personen auf der Fahrbahn', 'Ludzie na jezdni', 'Personnes sur la chaussée', 'Žmonės ant kelio', 'Cilvēki uz brauktuves', 'Inimesed teel', 'Osoby na vozovce', 'Gyalogosok az úttesten', 'Persoane pe carosabil', 'Хора на пътя'],
  'Spookrijder': ['Spookrijder', 'Wrong-way driver', 'Falschfahrer', 'Kierowca jadący pod prąd', 'Conducteur à contresens', 'Vairuotojas prieš eismą', 'Braucējs pretējā virzienā', 'Vastassuunas sõitja', 'Řidič v protisměru', 'Szellemautós', 'Șofer pe contrasens', 'Шофьор в насрещното платно'],
  'Politie-inzet': ['Politie-inzet', 'Police operation', 'Polizeieinsatz', 'Akcja policji', 'Intervention de police', 'Policijos operacija', 'Policijas darbība', 'Politseioperatsioon', 'Policejní zásah', 'Rendőri intézkedés', 'Intervenție a poliției', 'Полицейска акция'],
  'Hulpdiensten aan het werk': ['Hulpdiensten aan het werk', 'Emergency services at work', 'Rettungsarbeiten', 'Akcja ratunkowa', 'Secours sur place', 'Gelbėjimo darbai', 'Glābšanas darbi', 'Päästetööd', 'Záchranné práce', 'Mentési munkálatok', 'Echipaje de intervenție', 'Спасителни работи'],
  'Verkeersmelding': ['Verkeersmelding', 'Traffic report', 'Verkehrsmeldung', 'Komunikat drogowy', 'Info trafic', 'Eismo pranešimas', 'Satiksmes ziņojums', 'Liiklusteade', 'Dopravní hlášení', 'Forgalmi hír', 'Info trafic', 'Пътна информация'],
  // vaste NDW-woorden (Nederland)
  'Pijlwagen': ['Pijlwagen', 'Arrow board vehicle', 'Fahrbare Absperrtafel', 'Pojazd ze strzałką', 'Véhicule avec flèche lumineuse', 'Automobilis su rodyklės ženklu', 'Transportlīdzeklis ar bultas zīmi', 'Noolega hoiatusauto', 'Vozidlo se šipkou', 'Nyilas figyelmeztető jármű', 'Vehicul cu săgeată luminoasă', 'Автомобил със светеща стрелка'],
  'Botsabsorber': ['Botsabsorber', 'Crash cushion vehicle', 'Anpralldämpfer', 'Pojazd z amortyzatorem zderzeniowym', 'Véhicule avec absorbeur de choc', 'Smūgio slopintuvas', 'Trieciena slāpētājs', 'Põrkesummuti', 'Vozidlo s tlumičem nárazu', 'Ütközéscsillapító jármű', 'Vehicul cu atenuator de impact', 'Автомобил с ударопоглъщател'],
  'Voorwaarschuwing': ['Voorwaarschuwing', 'Advance warning', 'Vorwarnung', 'Wcześniejsze ostrzeżenie', 'Pré-signalisation', 'Išankstinis įspėjimas', 'Iepriekšējs brīdinājums', 'Eelhoiatus', 'Předběžné varování', 'Előzetes figyelmeztetés', 'Avertizare prealabilă', 'Предварително предупреждение'],
  'Verkeer wordt omgeleid': ['Verkeer wordt omgeleid', 'Traffic is being diverted', 'Verkehr wird umgeleitet', 'Ruch jest kierowany objazdem', 'La circulation est déviée', 'Eismas nukreipiamas', 'Satiksme tiek novirzīta', 'Liiklus suunatakse ümber', 'Doprava je odkloněna', 'A forgalmat elterelik', 'Traficul este deviat', 'Движението се отклонява'],
  // Denemarken
  'Water op de weg': ['Water op de weg', 'Water on the road', 'Wasser auf der Fahrbahn', 'Woda na jezdni', 'Eau sur la chaussée', 'Vanduo ant kelio', 'Ūdens uz brauktuves', 'Vesi teel', 'Voda na vozovce', 'Víz az úttesten', 'Apă pe carosabil', 'Вода на пътя'],
  'Harde wind': ['Harde wind', 'Strong wind', 'Starker Wind', 'Silny wiatr', 'Vent fort', 'Stiprus vėjas', 'Stiprs vējš', 'Tugev tuul', 'Silný vítr', 'Erős szél', 'Vânt puternic', 'Силен вятър'],
  'Langzaam rijdend voertuig': ['Langzaam rijdend voertuig', 'Slow-moving vehicle', 'Langsam fahrendes Fahrzeug', 'Wolno jadący pojazd', 'Véhicule lent', 'Lėtai važiuojanti transporto priemonė', 'Lēni braucošs transportlīdzeklis', 'Aeglaselt liikuv sõiduk', 'Pomalu jedoucí vozidlo', 'Lassan haladó jármű', 'Vehicul lent', 'Бавно движещо се превозно средство'],
  'Er wordt met voorwerpen gegooid': ['Er wordt met voorwerpen gegooid', 'Objects being thrown at vehicles', 'Gegenstände werden auf Fahrzeuge geworfen', 'Rzucanie przedmiotami w pojazdy', 'Jets d’objets sur les véhicules', 'Į automobilius mėtomi daiktai', 'Uz transportlīdzekļiem met priekšmetus', 'Sõidukeid loobitakse esemetega', 'Házení předmětů na vozidla', 'Tárgyakat dobálnak a járművekre', 'Se aruncă obiecte în vehicule', 'Хвърлят се предмети по превозни средства'],
  'Rechterrijstrook': ['Rechterrijstrook', 'Right lane', 'Rechter Fahrstreifen', 'Prawy pas', 'Voie de droite', 'Dešinioji juosta', 'Labā josla', 'Parem sõidurada', 'Pravý pruh', 'Jobb sáv', 'Banda din dreapta', 'Дясна лента'],
  'Linkerrijstrook': ['Linkerrijstrook', 'Left lane', 'Linker Fahrstreifen', 'Lewy pas', 'Voie de gauche', 'Kairioji juosta', 'Kreisā josla', 'Vasak sõidurada', 'Levý pruh', 'Bal sáv', 'Banda din stânga', 'Лява лента'],
  'Vluchtstrook': ['Vluchtstrook', 'Hard shoulder', 'Seitenstreifen', 'Pas awaryjny', 'Bande d’arrêt d’urgence', 'Avarinė juosta', 'Avārijas josla', 'Ohutusriba', 'Odstavný pruh', 'Leállósáv', 'Banda de urgență', 'Аварийна лента'],
  'Nog 1 rijstrook open': ['Nog 1 rijstrook open', '1 lane open', '1 Fahrstreifen frei', '1 pas otwarty', '1 voie ouverte', 'Atvira 1 juosta', 'Atvērta 1 josla', 'Avatud 1 sõidurada', 'Otevřen 1 pruh', '1 sáv járható', '1 bandă deschisă', 'Отворена 1 лента'],
  'Nog 2 rijstroken open': ['Nog 2 rijstroken open', '2 lanes open', '2 Fahrstreifen frei', '2 pasy otwarte', '2 voies ouvertes', 'Atviros 2 juostos', 'Atvērtas 2 joslas', 'Avatud 2 sõidurada', 'Otevřeny 2 pruhy', '2 sáv járható', '2 benzi deschise', 'Отворени 2 ленти'],
  'Nog 3 rijstroken open': ['Nog 3 rijstroken open', '3 lanes open', '3 Fahrstreifen frei', '3 pasy otwarte', '3 voies ouvertes', 'Atviros 3 juostos', 'Atvērtas 3 joslas', 'Avatud 3 sõidurada', 'Otevřeny 3 pruhy', '3 sáv járható', '3 benzi deschise', 'Отворени 3 ленти'],
  // Polen (GDDKiA)
  'Om en om rijden': ['Om en om rijden', 'Alternating traffic', 'Wechselseitiger Verkehr', 'Ruch wahadłowy', 'Circulation alternée', 'Eismas pakaitomis', 'Satiksme pamīšus', 'Vahelduv liiklus', 'Kyvadlový provoz', 'Váltakozó forgalom', 'Circulație alternativă', 'Редуващо се движение'],
  'Tijdelijk verkeerslicht': ['Tijdelijk verkeerslicht', 'Temporary traffic lights', 'Baustellenampel', 'Tymczasowa sygnalizacja świetlna', 'Feux provisoires', 'Laikinas šviesoforas', 'Pagaidu luksofors', 'Ajutine foor', 'Dočasný semafor', 'Ideiglenes jelzőlámpa', 'Semafor temporar', 'Временен светофар'],
  'Verkeer over de andere rijbaan': ['Verkeer over de andere rijbaan', 'Traffic uses the other carriageway', 'Verkehr über die Gegenfahrbahn', 'Ruch przeciwległą jezdnią', 'Circulation sur la chaussée opposée', 'Eismas kita važiuojamąja dalimi', 'Satiksme pa pretējo brauktuvi', 'Liiklus vastassuuna sõiduteel', 'Provoz v protisměrném pásu', 'Forgalom a másik útpályán', 'Trafic pe celălalt sens', 'Движение по другото платно'],
  'Politie regelt het verkeer': ['Politie regelt het verkeer', 'Police directing traffic', 'Polizei regelt den Verkehr', 'Policja kieruje ruchem', 'La police règle la circulation', 'Eismą reguliuoja policija', 'Satiksmi regulē policija', 'Liiklust reguleerib politsei', 'Provoz řídí policie', 'Rendőr irányítja a forgalmat', 'Poliția dirijează traficul', 'Полиция регулира движението'],
  'Inhaalverbod': ['Inhaalverbod', 'No overtaking', 'Überholverbot', 'Zakaz wyprzedzania', 'Interdiction de dépasser', 'Draudžiama lenkti', 'Apdzīt aizliegts', 'Möödasõidukeeld', 'Zákaz předjíždění', 'Előzni tilos', 'Depășirea interzisă', 'Забранено изпреварване'],
  'Oude bom gevonden': ['Oude bom gevonden', 'Unexploded bomb found', 'Bombenfund', 'Niewybuch', 'Découverte d’une bombe', 'Rastas sprogmuo', 'Atrasts nesprāgušas munīcijas priekšmets', 'Leitud lõhkekeha', 'Nález nevybuchlé munice', 'Fel nem robbant bomba', 'Bombă neexplodată', 'Открит невзривен боеприпас'],
  'Demonstratie': ['Demonstratie', 'Demonstration', 'Demonstration', 'Protest', 'Manifestation', 'Demonstracija', 'Demonstrācija', 'Meeleavaldus', 'Demonstrace', 'Tüntetés', 'Manifestație', 'Демонстрация'],
  'Evenement': ['Evenement', 'Event', 'Veranstaltung', 'Impreza masowa', 'Événement', 'Renginys', 'Pasākums', 'Üritus', 'Akce', 'Rendezvény', 'Eveniment', 'Събитие'],
  'Grenscontrole': ['Grenscontrole', 'Border control', 'Grenzkontrolle', 'Kontrola graniczna', 'Contrôle aux frontières', 'Pasienio kontrolė', 'Robežkontrole', 'Piirikontroll', 'Hraniční kontrola', 'Határellenőrzés', 'Control la frontieră', 'Граничен контрол'],
  'Boom op de weg': ['Boom op de weg', 'Tree on the road', 'Baum auf der Fahrbahn', 'Drzewo na drodze', 'Arbre sur la chaussée', 'Medis ant kelio', 'Koks uz ceļa', 'Puu teel', 'Strom na silnici', 'Fa az úton', 'Copac pe drum', 'Дърво на пътя'],
  'Verkeerslicht kapot': ['Verkeerslicht kapot', 'Traffic lights out of order', 'Ampel ausgefallen', 'Awaria sygnalizacji świetlnej', 'Feux en panne', 'Neveikia šviesoforas', 'Nedarbojas luksofors', 'Foor ei tööta', 'Nefunkční semafor', 'Nem működik a jelzőlámpa', 'Semafor defect', 'Светофарът не работи'],
  'Druk verkeer': ['Druk verkeer', 'Heavy traffic', 'Starker Verkehr', 'Duże natężenie ruchu', 'Trafic dense', 'Intensyvus eismas', 'Intensīva satiksme', 'Tihe liiklus', 'Hustý provoz', 'Erős forgalom', 'Trafic intens', 'Натоварено движение'],
  'Grensovergang dicht': ['Grensovergang dicht', 'Border crossing closed', 'Grenzübergang geschlossen', 'Przejście graniczne zamknięte', 'Poste-frontière fermé', 'Pasienio punktas uždarytas', 'Robežpunkts slēgts', 'Piiripunkt suletud', 'Hraniční přechod uzavřen', 'Határátkelő lezárva', 'Punct de frontieră închis', 'Граничният пункт е затворен'],
  'Parkeerplaats dicht': ['Parkeerplaats dicht', 'Parking area closed', 'Parkplatz geschlossen', 'Parking zamknięty', 'Aire de stationnement fermée', 'Stovėjimo aikštelė uždaryta', 'Stāvvieta slēgta', 'Parkla suletud', 'Parkoviště uzavřeno', 'Parkoló lezárva', 'Parcare închisă', 'Паркингът е затворен'],
  'Aslastbeperking': ['Aslastbeperking', 'Axle load limit', 'Achslastbeschränkung', 'Ograniczenie nacisku na oś', 'Charge par essieu limitée', 'Ašies apkrovos ribojimas', 'Ass slodzes ierobežojums', 'Teljekoormuse piirang', 'Omezení nápravového zatížení', 'Tengelyterhelés-korlátozás', 'Limită de sarcină pe osie', 'Ограничение на осовото натоварване'],
  'Verboden voor vrachtwagens': ['Verboden voor vrachtwagens', 'No trucks', 'Für Lkw gesperrt', 'Zakaz ruchu ciężarówek', 'Interdit aux poids lourds', 'Sunkvežimiams draudžiama', 'Kravas auto aizliegts', 'Veokitele keelatud', 'Zákaz kamionů', 'Teherautóval behajtani tilos', 'Interzis camioanelor', 'Забранено за камиони']
};

// losse stukjes tekst rond de meldingen
const MD = {
  nl: {from: x => `uit richting ${x}`, dir: 'richting', width: x => `max. breedte ${x} m`, det: 'Omleiding en toelichting (Duitse tekst):', proj: 'Project:', tr: 'Vertaal deze tekst'},
  en: {from: x => `coming from ${x}`, dir: 'direction', width: x => `max. width ${x} m`, det: 'Diversion and details (German text):', proj: 'Project:', tr: 'Translate this text'},
  de: {from: x => `aus Richtung ${x}`, dir: 'Fahrtrichtung', width: x => `max. Breite ${x} m`, det: 'Umleitung und Hinweise:', proj: 'Projekt:', tr: ''},
  pl: {from: x => `z kierunku ${x}`, dir: 'kierunek', width: x => `maks. szerokość ${x} m`, det: 'Objazd i szczegóły (tekst po niemiecku):', proj: 'Projekt:', tr: 'Przetłumacz ten tekst'},
  fr: {from: x => `en provenance de ${x}`, dir: 'direction', width: x => `largeur max. ${x} m`, det: 'Déviation et détails (texte en allemand) :', proj: 'Chantier :', tr: 'Traduire ce texte'},
  lt: {from: x => `iš ${x} pusės`, dir: 'kryptis', width: x => `didž. plotis ${x} m`, det: 'Apvažiavimas ir paaiškinimai (tekstas vokiečių k.):', proj: 'Projektas:', tr: 'Išversti šį tekstą'},
  lv: {from: x => `no ${x} puses`, dir: 'virziens', width: x => `maks. platums ${x} m`, det: 'Apbraucamais ceļš un paskaidrojumi (teksts vāciski):', proj: 'Projekts:', tr: 'Tulkot šo tekstu'},
  et: {from: x => `${x} suunast`, dir: 'suund', width: x => `max laius ${x} m`, det: 'Ümbersõit ja selgitus (tekst saksa keeles):', proj: 'Projekt:', tr: 'Tõlgi see tekst'},
  cs: {from: x => `od ${x}`, dir: 'směr', width: x => `max. šířka ${x} m`, det: 'Objížďka a podrobnosti (text v němčině):', proj: 'Stavba:', tr: 'Přeložit tento text'},
  hu: {from: x => `${x} felől`, dir: 'irány', width: x => `max. szélesség ${x} m`, det: 'Terelés és részletek (német szöveg):', proj: 'Projekt:', tr: 'Szöveg lefordítása'},
  ro: {from: x => `dinspre ${x}`, dir: 'direcția', width: x => `lățime max. ${x} m`, det: 'Ocolire și detalii (text în germană):', proj: 'Proiect:', tr: 'Traduceți acest text'},
  bg: {from: x => `от посока ${x}`, dir: 'посока', width: x => `макс. ширина ${x} м`, det: 'Обход и подробности (текст на немски):', proj: 'Проект:', tr: 'Преведи този текст'}
};

ORDER.forEach((l, i) => {
  const L = window.I18N[l];
  if (!L) return;
  for (const k in W) L.words[k] = W[k][i];
  L.md = MD[l];
});
})();
