# 🎄 De Grote Kerstquiz

Een gezellige, interactieve Kerstquiz voor een familieavond — gemaakt als leuker en persoonlijker alternatief voor Kahoot. Zet het **Hoofdscherm** via AirPlay op je Apple TV en laat iedereen vanaf de bank meespelen op zijn of haar telefoon.

Geen betaalde diensten, geen eigen server en geen accounts nodig: de app draait volledig statisch op **GitHub Pages** en verbindt de telefoons realtime met de TV via **PeerJS (WebRTC)**.

---

## ✨ Wat maakt deze quiz extra leuk?

- **Drie vraagtypes:**
  - **Meerkeuze** (4 gekleurde opties met bonuspunten voor snelheid en reeksen)
  - **Waar of niet waar**
  - **Schattingsvraag** (typ een getal — wie er het dichtst bij zit pakt de meeste punten)
  - **Ondersteuning voor afbeeldingen** bij elke vraag
- **Kerst-Powerups (1x per spel per speler):**
  - ⭐ **Kerstster (2x punten):** zet aan vóór het antwoorden om je score op die vraag te verdubbelen.
  - ❄️ **Sneeuwbal gooien:** laat het scherm van de koploper (of een willekeurige tegenstander) bij de volgende vraag ondersneeuwen. Diegene moet eerst met de vinger de sneeuw wegvegen voordat de antwoorden zichtbaar zijn!
- **Live Emoji-reacties:** tussen de vragen door en op het podium kunnen spelers op 🎄 😂 ❄️ 🔥 👏 drukken, die realtime over het TV-scherm omhoog zweven.
- **Slimme reconnect-logica:** gaat iemands iPhone op zwart of wordt de browser ververst? Via `localStorage` en automatische herverbinding haakt de speler direct weer aan zonder punten te verliezen.
- **Sfeer & geluid:** warm kerstthema (donkergroen, dieprood, goud), vallende sneeuw (met pauzeknop) en ingebouwde feestelijke geluidseffecten via de Web Audio API (met mute-knop).

---

## 💻 Lokaal testen

Zorg dat je **Node.js** (versie 18 of hoger) geïnstalleerd hebt.

1. Open een terminal in deze map (`kerstquiz`) en installeer de pakketten:
   ```bash
   npm install
   ```
2. Start de lokale ontwikkelserver:
   ```bash
   npm run dev
   ```
3. Open de getoonde URL (meestal `http://localhost:5173`) in je browser:
   - **Tabblad 1:** kies **Start als Hoofdscherm (TV)** om een kamer en QR-code te openen.
   - **Tabblad 2 (of op je telefoon):** kies **Meedoen als Speler** en vul de 4-letterige kamercode in — of klik op **Kopieer link** in de lobby en plak die in een nieuw tabblad.

> **Tip voor op de bank (Apple TV):** open de live URL op je Mac of iPad, start AirPlay naar de Apple TV en klik rechtsboven op het volledig-scherm-icoon (`⛶`). Je bedient het tempo met de knoppen onderaan óf simpelweg met de **Spatiebalk** / **Pijltje naar rechts** (`→`). Met `M` demp je het geluid.

---

## 🚀 Gratis live zetten op GitHub Pages

De app is al helemaal klaargemaakt voor GitHub Pages (inclusief relatieve paden in `vite.config.js` en een automatische GitHub Actions workflow in `.github/workflows/deploy.yml`).

1. Maak een nieuwe (openbare) repository aan op [GitHub](https://github.com/new), bijvoorbeeld `kerstquiz`.
2. Push deze projectmap naar de `main`-branch van je repository:
   ```bash
   git init
   git add .
   git commit -m "Eerste versie van De Grote Kerstquiz"
   git branch -M main
   git remote add origin https://github.com/<jouw-gebruikersnaam>/kerstquiz.git
   git push -u origin main
   ```
3. Ga op GitHub in jouw repository naar **Settings** → **Pages**.
4. Kies onder **Build and deployment** bij **Source** voor **GitHub Actions**.
5. Ga naar het tabblad **Actions**: de workflow **Deploy De Grote Kerstquiz naar GitHub Pages** bouwt en publiceert je quiz automatisch binnen ±1 minuut!
6. Open daarna jouw eigen URL:
   `https://<jouw-gebruikersnaam>.github.io/kerstquiz/`

Elke keer dat je later vragen aanpast en naar `main` pusht, wordt de live quiz automatisch bijgewerkt.

---

## 📝 Categorieën kiezen & zelf vragen toevoegen

### Snelste manier: direct in de app!
Klik op de startpagina of in de TV-lobby op **✏️ Eigen vragen & categorieën beheren**:
- **Zelf vragen aanmaken:** kies uit *Meerkeuze (4 opties)*, *Waar of niet waar* of *Schattingsvraag*.
- **Eigen categorieën maken:** kies een bestaande categorie (🎄 Kersttradities, 🎬 Kerstfilms, 🎵 Kerstmuziek, 🦌 Winter & Natuur, 🍪 Lekkers op tafel, 🏡 Eigen / Familie) of maak een eigen categorie aan (bijv. *Familie Pons*).
- **Eigen familiefoto’s toevoegen:** upload direct een foto vanaf je laptop of plak een afbeelding-URL.
- **Categorieën filteren & husselen:** in de TV-lobby vink je vóór de start met één klik aan welke categorieën je wilt spelen en of de vragen gehusseld moeten worden.
- **Back-up / delen:** met **Exporteer (.json)** en **Importeer (.json)** sla je je zelfgemaakte vragenlijst op of zet je hem makkelijk over naar een andere laptop.

### Permanent in de code aanpassen (voor GitHub Pages)
Alle standaardvragen en categorieën staan overzichtelijk in één bestand: **`src/data/questions.js`**.
Er staan al **14 Nederlandse voorbeeld-kerstvragen** verdeeld over 5 kerstcategorieën in zodat je direct kunt spelen.

### 1. Een meerkeuzevraag toevoegen
```js
{
  id: 'mijn-vraag-1',
  type: 'multiple_choice',
  category: 'Familie',
  question: 'Wie kookt er bij ons altijd de lekkerste kerststoof?',
  options: ['Oma', 'Papa', 'Mama', 'Oom Jan'],
  correctAnswer: 0, // 0 = eerste optie (A), 1 = B, 2 = C, 3 = D
  timeLimit: 20,
  explanation: 'Oma’s geheime recept wint al sinds 1998!',
}
```

### 2. Een waar/niet-waar-vraag toevoegen
```js
{
  id: 'mijn-vraag-2',
  type: 'true_false',
  category: 'Kerstweetjes',
  question: 'Kerstman-rendier Rudolph werd oorspronkelijk bedacht voor een warenhuisreclame.',
  correctAnswer: true, // true = Waar, false = Niet waar
  timeLimit: 16,
  explanation: 'Waar! Robert L. May schreef het verhaal in 1939 voor warenhuis Montgomery Ward.',
}
```

### 3. Een schattingsvraag toevoegen
```js
{
  id: 'mijn-vraag-3',
  type: 'estimation',
  category: 'Schatting',
  question: 'Hoeveel kerstballen hangen er dit jaar precies in onze kerstboom?',
  correctAnswer: 64,
  unit: 'kerstballen',
  tolerance: 20, // optioneel: bepaalt hoe mild de puntenschaal is
  timeLimit: 25,
  explanation: 'We hebben ze gisteravond stiekem allemaal geteld: precies 64!',
}
```

### 4. Afbeeldingen toevoegen aan een vraag
Je hebt twee makkelijke opties voor het veld `image`:

- **Eigen foto (aanrader voor familiefoto’s!):**
  1. Zet je foto (bijv. `kerst-2015.jpg`) in de map `public/images/`.
  2. Verwijs ernaar in `src/data/questions.js` met:
     ```js
     image: './images/kerst-2015.jpg',
     imageAlt: 'De familie voor de kerstboom in 2015',
     ```
- **Online afbeelding (URL):**
  Plak een directe link naar een afbeelding:
  ```js
  image: 'https://voorbeeld.nl/kerstfoto.jpg',
  imageAlt: 'Beschrijving van de foto',
  ```

---

## 🛠️ Projectstructuur

```text
kerstquiz/
├── .github/workflows/deploy.yml  # Automatische GitHub Pages deploy
├── public/images/                # Eigen quiz-afbeeldingen (SVG/JPG/PNG)
├── src/
│   ├── data/questions.js         # Alle quizvragen (hier pas je vragen aan!)
│   ├── game/
│   │   ├── constants.js          # Avatars, emoji's, kamercodes en PeerJS-config
│   │   ├── peerHost.js           # WebRTC host-verbinding voor het TV-scherm
│   │   ├── peerPlayer.js         # WebRTC speler-verbinding + auto-reconnect
│   │   ├── scoring.js            # Puntentelling (snelheid, reeks, 2x, schatting)
│   │   └── storage.js            # Sessie-opslag in localStorage
│   ├── components/
│   │   ├── LandingView.jsx       # Keuzescherm TV vs. Speler
│   │   ├── HostView.jsx          # 16:9 Apple TV hoofdscherm
│   │   ├── PlayerView.jsx        # Mobiele controller
│   │   ├── SnowballOverlay.jsx   # Interactieve sneeuwlaag om weg te vegen
│   │   ├── FloatingEmojis.jsx    # Zwevende live emoji-reacties
│   │   └── SnowfallCanvas.jsx    # Vallende sneeuw op de achtergrond
│   ├── utils/sound.js            # Web Audio API kerstgeluidjes
│   └── styles/app.css            # Feestelijk kerstthema & responsive styling
└── vite.config.js                # Vite-configuratie met relatieve base ('./')
```

Fijne feestdagen en veel quizplezier! 🎅✨
