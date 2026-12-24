import type { LoginKind } from "@tact/api"
import type { Texts } from "./en.ts"
import { oneOrMore } from "./plural.ts"
import { providerNames } from "./providerNames.ts"

const Login = (kind: LoginKind) => (kind === "phone" ? "Deine Nummer" : providerNames[kind])

export const de: Texts = {
  common: {
    back: "Zurück",
    continue: "Weiter",
    tryAgain: "Noch mal versuchen",
    unreachable: "Tact ist gerade nicht erreichbar.",
  },
  time: {
    minutes: (n) => `${n} Min.`,
    hours: (n) => `${n} Std.`,
    date: (day, month, year) => `${day}. ${month} ${year}`,
  },
  problems: {
    unreachable: "Tact ist gerade nicht erreichbar. Versuch es gleich noch mal.",
    unknown: "Da ist etwas schiefgelaufen. Versuch es noch mal.",
    wrongCode: "Das ist nicht der richtige Code. Schau noch mal nach.",
    codeExpired: "Dieser Code gilt nicht mehr. Lass dir einen neuen schicken.",
    tooManyCodes: (wait) => `Zu viele Codes. In ${wait} kannst du einen neuen bekommen.`,
    notVerified: "Diese Anmeldung ließ sich nicht bestätigen. Versuch es noch mal.",
    unavailable: "Diese Anmeldung funktioniert gerade nicht. Nimm eine andere.",
    resting: (days) =>
      `Diese Anmeldung gehörte bis vor Kurzem zu einem anderen Konto. Sie geht wieder in ${days} ${oneOrMore(days, "Tag", "Tagen")}.`,
    taken:
      "Diese Anmeldung gehört zu einem anderen Konto. Wenn es deins ist, melde dich hier ab und dort an.",
    otherWay: "Mit dieser E-Mail gibt es schon ein Konto. Melde dich so an wie beim letzten Mal.",
    confirmFirst: "Das hat zu lange gedauert. Fang bitte noch mal an.",
    lastWay: "Das ist deine einzige Anmeldung, deshalb bleibt sie.",
    banned: "Dieses Konto ist gesperrt, weil es gegen unsere Regeln verstoßen hat.",
    tooYoung: "Tact ist ab 18.",
  },
  welcome: {
    note: { title: "Ein Date", what: "Dessert,", when: "Fr., 19 Uhr" },
    title: "Weniger Ghosting. Mehr echte Dates.",
    text: "Macht ein Date aus und euer Chat bleibt offen. Passt nicht? Dann sagst du Tschüss.",
    start: "Los geht’s",
    known: "Ich habe schon ein Konto",
  },
  born: {
    title: "Wann bist du geboren?",
    day: "Tag",
    month: "Monat",
    year: "Jahr",
    months: [
      "Januar",
      "Februar",
      "März",
      "April",
      "Mai",
      "Juni",
      "Juli",
      "August",
      "September",
      "Oktober",
      "November",
      "Dezember",
    ],
    notChosen: "Nicht gewählt",
    noSuchDate: "Dieses Datum gibt es nicht. Prüf den Tag.",
    rule: "Andere sehen dein Alter, nie das Datum. Du kannst es später nicht ändern.",
    yourAge: (age) => `Du bist ${age}. Andere sehen dein Alter, nie das Datum.`,
    sure: {
      question: (age) => `Bist du ${age}?`,
      text: (date) => `Dein Datum: ${date}. Du kannst es später nicht ändern.`,
      yes: "Ja, stimmt",
      no: "Nein, Datum ändern",
    },
  },
  young: {
    title: "Tact ist für Erwachsene",
    text: "Du musst 18 sein, deshalb können wir dir kein Konto eröffnen. Das Datum speichern wir nicht.",
  },
  signIn: {
    title: "Ein Mensch, ein Konto",
    text: "Mit Anmeldung ist es schwerer, die App zu löschen und als jemand Neues zurückzukommen.",
    privacy: "Deine E-Mail bleibt verborgen. Deinen Namen sieht man nur im Chat mit dir.",
    terms:
      "Wenn du weitermachst, stimmst du unseren Nutzungsbedingungen und der Datenschutzerklärung zu.",
    with: (provider) => `Weiter mit ${providerNames[provider]}`,
    withPhone: "Weiter mit Telefonnummer",
  },
  number: {
    title: "Wie ist deine Nummer?",
    newTitle: "Deine neue Nummer",
    text: "Wir schicken dir einen Code, um zu prüfen, ob sie dir gehört. Niemand in Tact sieht deine Nummer.",
    label: "Telefonnummer",
    onlyPolish:
      "Im Moment können wir nur an polnische Nummern SMS schicken, also die mit +48. Google und Apple gehen überall.",
    send: "Code schicken",
  },
  code: {
    title: "Gib den Code ein",
    sentTo: (number) => `Wir haben sechs Ziffern an ${number} geschickt.`,
    label: "Sechsstelliger Code",
    again: "Noch mal schicken",
    sentAgain: "Noch mal geschickt",
  },
  name: {
    title: "Wie sollen wir dich nennen?",
    placeholder: "Dein Name",
    surprise: "Überrasch mich",
    text: "Dein echter Name oder irgendein anderer. Er steht nur in deinen Chats, nie im Feed.",
    length: (min, max) => `Nimm ${min} bis ${max} Zeichen.`,
    contact: "Bitte ohne Nummern, Links und andere Apps. Die kannst du im Chat teilen.",
    staff: "Das klingt nach jemandem aus dem Tact-Team. Nimm einen anderen Namen.",
  },
  who: {
    title: "Du und wen du magst",
    text: "Wir fragen, damit du nur Leute triffst, die auch dich treffen möchten.",
    me: "Ich bin",
    meOptions: { woman: "Frau", man: "Mann", "non-binary": "Nichtbinär" },
    them: "Ich möchte kennenlernen",
    themOptions: { woman: "Frauen", man: "Männer", "non-binary": "Nichtbinäre Menschen" },
    shown: "Dein Profil zeigt dein Geschlecht, aber nicht, wen du kennenlernen möchtest.",
  },
  chats: {
    title: "Chats",
    empty: "Hier ist noch nichts.",
  },
  chat: {
    back: "Zurück zu den Chats",
    connecting: "Verbinden",
    noLimit: "Ohne Zeitlimit",
    endsNow: "Verschwindet gerade",
    endsIn: (wait) => `Verschwindet in ${wait}`,
    goneTitle: "Diesen Chat gibt es nicht mehr",
    goneText: "Er wurde für euch beide gelöscht.",
    keep: "Diesen Chat behalten",
    undoKeep: "Anfrage zum Behalten läuft. Zurücknehmen",
    theyKeep: (name) => `${name} möchte diesen Chat behalten. Behalten`,
    tooMany: (wait) => `Zu viele Nachrichten. In ${wait} kannst du wieder schreiben.`,
    message: "Nachricht",
    send: "Senden",
    paused: "Dieser Chat ist pausiert. Du kannst gerade nicht schreiben.",
  },
  settings: {
    title: "Einstellungen",
    signOut: "Abmelden",
  },
  face: {
    title: "Kurzer Gesichtscheck",
    why: "Den machen alle, bevor sie liken, chatten oder gesehen werden. Du schaust in die Kamera und drehst den Kopf, wenn wir es sagen.",
    more: "So bleiben Fake-Profile draußen. Ganz ohne Ausweis.",
    againTitle: "Noch ein Gesichtscheck",
    againWhy:
      "Unsere Moderation muss wissen, dass hinter diesem Konto ein echter Mensch steckt. Bis dahin sieht dich niemand und deine Chats sind geschlossen.",
    againMore:
      "Darum bitten wir, wenn bei einem Konto Zweifel aufkommen, zum Beispiel nach einer Meldung.",
    privacy: "Der Scan bleibt auf deinem Handy. Wir erfahren nur, ob es geklappt hat.",
    start: "Check starten",
    later: "Später, erst mal umsehen",
    fit: {
      title: "Gesicht in den Kreis",
      hint: "Such dir gutes Licht und nimm die Sonnenbrille ab.",
    },
    ready: "Los geht’s",
    closer: { title: "Komm näher", hint: "Füll das gepunktete Oval mit deinem Gesicht." },
    ahead: { title: "Schau geradeaus", hint: "Halt kurz still." },
    moves: {
      left: { title: "Dreh den Kopf nach links", hint: "Langsam, dann halten." },
      right: { title: "Dreh den Kopf nach rechts", hint: "Langsam, dann halten." },
      up: { title: "Schau nach oben", hint: "Beweg nur den Kopf, nicht das Handy." },
      down: { title: "Schau nach unten", hint: "Beweg nur den Kopf, nicht das Handy." },
      smile: { title: "Lächle mal", hint: "Schau in die Kamera und halt es kurz." },
      blink: { title: "Blinzle zweimal", hint: "Dann schau wieder in die Kamera." },
    },
    wrongWay: "Jetzt in die andere Richtung.",
    failures: {
      notSeen: {
        title: "Wir sehen dich nicht gut",
        hint: "Vielleicht ist es zu dunkel. Dreh dich zu einem Fenster oder einer Lampe und halt das ganze Gesicht im Kreis.",
      },
      notAlone: { title: "Da ist noch jemand", hint: "Nur dein Gesicht darf im Kreis sein." },
      noMove: {
        title: "Das haben wir verpasst",
        hint: "Beweg den Kopf etwas weiter und komm nach jeder Bewegung zurück zur Mitte.",
      },
    },
    noCamera: {
      title: "Tact darf nicht an die Kamera",
      hint: "Erlaub die Kamera in den Einstellungen deines Handys und komm dann zurück.",
    },
    openSettings: "Einstellungen öffnen",
    brokenCamera: {
      title: "Die Kamera startet nicht",
      hint: "Schließ andere Apps, die sie nutzen, und versuch es noch mal.",
    },
    saving: "Moment",
    notSaved: {
      title: "Geschafft",
      hint: "Nur das Speichern hat nicht geklappt. Den Check musst du nicht wiederholen.",
    },
    done: { title: "Fertig", hint: "Du hast den Gesichtscheck bestanden." },
    setting: "Gesichtscheck",
    startShort: "Starten",
    notDone: "Noch offen. Bis dahin sieht dich niemand.",
    neededAgain: "Wir brauchen einen neuen. Bis dahin sieht dich niemand.",
    passed: (date) => `Bestanden am ${date}`,
    passedToday: "Heute bestanden",
    closed: {
      title: "Dieser Chat ist gerade zu",
      hint: "Mach den Gesichtscheck, um ihn wieder zu öffnen.",
    },
  },
  consent: {
    title: "Deine Einwilligung",
    isGiven: "Dich mit Menschen zusammenbringen",
    isWithdrawn: "Widerrufen. Dein Profil ist verborgen.",
    given: (day) =>
      `Du hast am ${day} eingewilligt. Wenn du das widerrufst, verbergen wir sofort dein Profil, und Feed und Chats stoppen.`,
    withdraw: "Einwilligung widerrufen",
    withdrawnTitle: "Du hast widerrufen",
    withdrawn: (day) =>
      `Dein Profil ist verborgen, Feed und Chats sind gestoppt. Wenn du bis zum ${day} nicht wieder einwilligst, löschen wir deine Antworten zu deinem Geschlecht und dazu, wen du kennenlernen möchtest.`,
    answersDeleted:
      "Dein Profil ist verborgen, Feed und Chats sind gestoppt. Deine Antworten zu deinem Geschlecht und dazu, wen du kennenlernen möchtest, haben wir gelöscht. Deshalb fragen wir dich noch mal.",
    agree: "Ich willige wieder ein",
    answer: "Noch mal antworten",
  },
  hidden: {
    title: "Dein Profil ist verborgen",
    text: "Du hast deine Einwilligung widerrufen. Feed und Chats gehen weiter, sobald du wieder einwilligst.",
    action: "Einwilligung ansehen",
  },
  deleting: {
    title: "Mein Konto löschen",
    short: "Profil und Chats sind dann für immer weg.",
    question: "Konto löschen?",
    text: "Dein Profil und deine Chats werden für immer gelöscht, auch bei den Leuten, mit denen du schreibst. Mit derselben Anmeldung kannst du 30 Tage lang kein neues Konto eröffnen.",
    apple:
      "Um Tact auch aus deinem Apple Account zu entfernen, such in deinen Apple-Einstellungen nach „Mit Apple anmelden“.",
    keep: "Konto behalten",
    action: "Für immer löschen",
  },
  language: {
    title: "Sprache",
    asPhone: "Wie auf dem Handy",
  },
  logins: {
    title: "So meldest du dich an",
    phone: "Telefon",
    listAnd: "und",
    hiddenEmail: "Verbunden, E-Mail verborgen",
    notConnected: "Nicht verbunden",
    connect: "Verbinden",
    disconnect: "Trennen",
    change: "Ändern",
    changeNumber: "Deine Nummer ändern",
    onlyYou: "Das siehst nur du. In deinem Profil steht es nie.",
    onlyWay:
      "Das ist deine einzige Anmeldung. Verbinde noch eine, damit du dein Konto nicht mit ihr verlierst.",
    askConnect: (kind) => `${Login(kind)} verbinden?`,
    askDisconnect: (kind) => `${Login(kind)} trennen?`,
    askReplace: "Deine Nummer ändern?",
    connected: (kind) => `${Login(kind)} ist verbunden.`,
    disconnected: (kind) => `${Login(kind)} ist getrennt.`,
    replaced: "Deine Nummer ist geändert.",
    stillWith: (kind) =>
      kind === "phone"
        ? "Du kannst dich weiter mit deiner Nummer anmelden."
        : `Du kannst dich weiter mit ${providerNames[kind]} anmelden.`,
    confirmByCode: (number) =>
      `Um sicherzugehen, dass du es bist, schicken wir einen Code an ${number}.`,
    yourPhone: "dein Telefon",
    confirmFirst: (provider) => `Bestätige zuerst mit ${providerNames[provider]}, dass du es bist.`,
    confirmWith: (provider) => `Mit ${providerNames[provider]} bestätigen`,
    notNow: "Nicht jetzt",
    keepIt: "Alles so lassen",
    itsYou: "Danke, du bist es",
    nowTheNewOne: (provider) =>
      `Melde dich jetzt bei ${providerNames[provider]} mit dem Konto an, das du verbinden möchtest.`,
    takenTitle: "Diese Nummer gehört zu einem anderen Konto",
    takenText:
      "Eine Nummer öffnet ein Konto. Wenn das andere Konto deins ist, melde dich hier ab und mit dieser Nummer wieder an.",
    otherNumber: "Andere Nummer nehmen",
    leaveIt: "Alles beim Alten lassen",
  },
}
