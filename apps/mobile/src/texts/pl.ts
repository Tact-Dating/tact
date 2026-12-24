import type { Texts } from "./en.ts"
import { polishForm } from "./plural.ts"
import { providerNames } from "./providerNames.ts"

export const pl: Texts = {
  common: {
    back: "Wstecz",
    continue: "Dalej",
    tryAgain: "Spróbuj ponownie",
    unreachable: "Nie możemy teraz połączyć się z Tact.",
  },
  time: {
    minutes: (n) => `${n} min`,
    hours: (n) => `${n} godz.`,
    date: (day, month, year) => `${day} ${month} ${year}`,
  },
  problems: {
    unreachable: "Nie możemy teraz połączyć się z Tact. Spróbuj za chwilę.",
    unknown: "Coś poszło nie tak. Spróbuj ponownie.",
    wrongCode: "To nie ten kod. Sprawdź go i spróbuj ponownie.",
    codeExpired: "Ten kod już nie działa. Wyślij nowy.",
    tooManyCodes: (wait) => `Za dużo kodów. Za ${wait} możesz dostać nowy.`,
    notVerified: "Nie udało się potwierdzić tego logowania. Spróbuj ponownie.",
    unavailable: "Ten sposób logowania teraz nie działa. Wybierz inny.",
    resting: (days) =>
      `Ten sposób logowania był do niedawna na innym koncie. Zadziała znowu za ${days} ${polishForm(days, "dzień", "dni", "dni")}.`,
    taken:
      "Ten sposób logowania należy do innego konta. Jeśli to twoje konto, wyloguj się tutaj i zaloguj na tamto.",
    otherWay: "Masz już konto z tym adresem e-mail. Zaloguj się tak jak wcześniej.",
    confirmFirst: "To trwało za długo. Zacznij od nowa.",
    lastWay: "To twój jedyny sposób logowania, więc zostaje.",
    banned: "To konto jest zablokowane za łamanie naszych zasad.",
    tooYoung: "Tact jest od 18 lat.",
  },
  welcome: {
    note: { title: "To randka", what: "Deser,", when: "piątek, 19:00" },
    title: "Mniej ghostingu. Więcej randek.",
    text: "Umówcie się na randkę, a czat nie zniknie. To nie to? Czas na pożegnanie.",
    start: "Zaczynamy",
    known: "Mam już konto",
  },
  born: {
    title: "Kiedy masz urodziny?",
    day: "Dzień",
    month: "Miesiąc",
    year: "Rok",
    months: [
      "stycznia",
      "lutego",
      "marca",
      "kwietnia",
      "maja",
      "czerwca",
      "lipca",
      "sierpnia",
      "września",
      "października",
      "listopada",
      "grudnia",
    ],
    notChosen: "Nie wybrano",
    noSuchDate: "Nie ma takiej daty. Sprawdź dzień.",
    rule: "Inni widzą twój wiek, nigdy datę. Później nie można jej zmienić.",
    yourAge: (age) =>
      `Masz ${age} ${polishForm(age, "rok", "lata", "lat")}. Inni widzą twój wiek, nigdy datę.`,
    sure: {
      question: (age) => `Masz ${age} ${polishForm(age, "rok", "lata", "lat")}?`,
      text: (date) => `Wybrana data: ${date}. Później nie można jej zmienić.`,
      yes: "Tak, zgadza się",
      no: "Nie, zmień datę",
    },
  },
  young: {
    title: "Tact jest dla dorosłych",
    text: "Trzeba mieć 18 lat, więc nie możemy założyć ci konta. Podanej daty nie zapisujemy.",
  },
  signIn: {
    title: "Jedna osoba, jedno konto",
    text: "Dzięki logowaniu trudniej usunąć aplikację i wrócić jako ktoś nowy.",
    privacy: "Twój e-mail pozostaje ukryty. Imię widać tylko w czacie z tobą.",
    terms: "Przechodząc dalej, akceptujesz nasz Regulamin i Politykę prywatności.",
    with: (provider) => `Kontynuuj z ${providerNames[provider]}`,
    withPhone: "Użyj numeru telefonu",
  },
  number: {
    title: "Jaki masz numer?",
    newTitle: "Twój nowy numer",
    text: "Wyślemy kod, żeby sprawdzić, czy jest twój. Nikt w Tact nie widzi twojego numeru.",
    label: "Numer telefonu",
    onlyPolish:
      "Na razie wysyłamy SMS-y tylko na polskie numery, te z +48. Google i Apple działają wszędzie.",
    send: "Wyślij kod",
  },
  code: {
    title: "Wpisz kod",
    sentTo: (number) => `Wysłaliśmy sześć cyfr na ${number}.`,
    label: "Sześciocyfrowy kod",
    again: "Wyślij jeszcze raz",
    sentAgain: "Wysłano ponownie",
  },
  name: {
    title: "Jak się do ciebie zwracać?",
    placeholder: "Twoje imię",
    surprise: "Zaskocz mnie",
    text: "Prawdziwe imię albo dowolne inne. Widać je tylko w twoich czatach, nigdy przy przeglądaniu profili.",
    length: (min, max) => `Użyj od ${min} do ${max} znaków.`,
    contact: "Bez numerów, linków i innych aplikacji. Możesz je podać w czacie.",
    staff: "To brzmi jak ktoś z ekipy Tact. Wybierz coś innego.",
  },
  who: {
    title: "Ty i osoby, które lubisz",
    text: "Pytamy, żeby pokazywać ci tylko osoby, które też chcą poznać kogoś takiego jak ty.",
    me: "Ja",
    meOptions: { woman: "Kobieta", man: "Mężczyzna", "non-binary": "Osoba niebinarna" },
    them: "Chcę poznać",
    themOptions: { woman: "Kobiety", man: "Mężczyzn", "non-binary": "Osoby niebinarne" },
    shown: "Profil pokazuje twoją płeć, ale nie to, kogo chcesz poznać.",
  },
  chats: {
    title: "Czaty",
    empty: "Na razie nic tu nie ma.",
  },
  chat: {
    back: "Wróć do czatów",
    connecting: "Łączenie",
    noLimit: "Bez limitu czasu",
    endsNow: "Właśnie znika",
    endsIn: (wait) => `Zniknie za ${wait}`,
    goneTitle: "Tego czatu już nie ma",
    goneText: "Zniknął po obu stronach.",
    keep: "Zachowaj ten czat",
    undoKeep: "Czekamy na drugą osobę. Cofnij",
    theyKeep: (name) => `${name} chce zachować ten czat. Zachowaj`,
    tooMany: (wait) => `Za dużo wiadomości. Za ${wait} napiszesz więcej.`,
    message: "Wiadomość",
    send: "Wyślij",
    paused: "Ten czat jest wstrzymany. Teraz nie można pisać.",
  },
  settings: {
    title: "Ustawienia",
    signOut: "Wyloguj się",
  },
  face: {
    title: "Szybki test twarzy",
    why: "Robi go każdy, zanim zacznie lajkować, czatować i pokazywać się innym. Patrzysz w kamerę i obracasz głowę, kiedy poprosimy.",
    more: "Dzięki temu jest mniej fałszywych profili. Bez paszportu i dowodu.",
    againTitle: "Jeszcze jeden test twarzy",
    againWhy:
      "Moderacja musi wiedzieć, że z tego konta korzysta prawdziwa osoba. Do tego czasu nikt cię nie widzi, a twoje czaty są zamknięte.",
    againMore: "Prosimy o to, gdy coś na koncie budzi wątpliwości, na przykład po zgłoszeniu.",
    privacy: "Skan zostaje w twoim telefonie. My wiemy tylko, czy test się udał.",
    start: "Zacznij test",
    later: "Później, najpierw się rozejrzę",
    fit: {
      title: "Zmieść twarz w kółku",
      hint: "Znajdź trochę światła i zdejmij okulary przeciwsłoneczne.",
    },
    ready: "Zaczynamy",
    closer: { title: "Trochę bliżej", hint: "Wypełnij twarzą kropkowany owal." },
    ahead: { title: "Patrz prosto", hint: "Nie ruszaj się przez chwilę." },
    moves: {
      left: { title: "Obróć głowę w lewo", hint: "Powoli, potem zatrzymaj." },
      right: { title: "Obróć głowę w prawo", hint: "Powoli, potem zatrzymaj." },
      up: { title: "Spójrz w górę", hint: "Rusz tylko głową, nie telefonem." },
      down: { title: "Spójrz w dół", hint: "Rusz tylko głową, nie telefonem." },
      smile: { title: "Uśmiechnij się", hint: "Patrz w kamerę i nie przestawaj." },
      blink: { title: "Mrugnij dwa razy", hint: "Potem znów spójrz w kamerę." },
    },
    wrongWay: "Teraz w drugą stronę.",
    failures: {
      notSeen: {
        title: "Słabo cię widać",
        hint: "Może jest za ciemno. Stań przodem do okna albo lampy i trzymaj całą twarz w kółku.",
      },
      notAlone: { title: "Ktoś jest obok ciebie", hint: "W kółku może być tylko twoja twarz." },
      noMove: {
        title: "Umknął nam ten ruch",
        hint: "Rusz głową trochę mocniej i po każdym ruchu wracaj do środka.",
      },
    },
    noCamera: {
      title: "Tact nie ma dostępu do kamery",
      hint: "Zezwól na kamerę w ustawieniach telefonu i wróć tutaj.",
    },
    openSettings: "Otwórz ustawienia",
    brokenCamera: {
      title: "Kamera nie ruszyła",
      hint: "Zamknij inne aplikacje, które jej używają, i spróbuj ponownie.",
    },
    saving: "Chwileczkę",
    notSaved: {
      title: "Test zaliczony",
      hint: "Tylko nie udało się tego zapisać. Nie musisz go powtarzać.",
    },
    done: { title: "Gotowe", hint: "Test twarzy zaliczony." },
    setting: "Test twarzy",
    startShort: "Zacznij test",
    notDone: "Jeszcze przed tobą. Do tego czasu nikt cię nie widzi.",
    neededAgain: "Potrzebny jest nowy. Do tego czasu nikt cię nie widzi.",
    passed: (date) => `Zaliczony ${date}`,
    passedToday: "Zaliczony dzisiaj",
    closed: {
      title: "Ten czat jest na razie zamknięty",
      hint: "Zrób test twarzy, żeby go otworzyć.",
    },
  },
  consent: {
    title: "Twoja zgoda",
    isGiven: "Dopasowywanie cię do innych osób",
    isWithdrawn: "Wycofana. Twój profil jest ukryty.",
    given: (day) =>
      `Zgoda z dnia ${day}. Jeśli ją wycofasz, od razu ukryjemy twój profil, a przeglądanie profili i czaty przestaną działać.`,
    withdraw: "Wycofaj zgodę",
    withdrawnTitle: "Zgoda wycofana",
    withdrawn: (day) =>
      `Twój profil jest ukryty, a przeglądanie profili i czaty nie działają. Jeśli nie zgodzisz się ponownie do ${day}, usuniemy twoje odpowiedzi o płci i o tym, kogo chcesz poznać.`,
    answersDeleted:
      "Twój profil jest ukryty, a przeglądanie profili i czaty nie działają. Usunęliśmy twoje odpowiedzi o płci i o tym, kogo chcesz poznać, więc zapytamy jeszcze raz.",
    agree: "Zgadzam się ponownie",
    answer: "Odpowiedz jeszcze raz",
  },
  hidden: {
    title: "Twój profil jest ukryty",
    text: "Twoja zgoda na dopasowywanie jest wycofana. Przeglądanie profili i czaty wrócą, gdy znowu się zgodzisz.",
    action: "Zobacz treść zgody",
  },
  deleting: {
    title: "Usuń moje konto",
    short: "Profil i czaty znikną na zawsze.",
    question: "Usunąć konto?",
    text: "Twój profil i czaty znikną na zawsze, także u osób, z którymi piszesz. Przez 30 dni nie założysz nowego konta z tym samym logowaniem.",
    apple:
      "Aby usunąć Tact także ze swojego konta Apple, znajdź „Zaloguj się przez Apple” w ustawieniach Apple.",
    keep: "Zostaw moje konto",
    action: "Usuń na zawsze",
  },
  language: {
    title: "Język",
    asPhone: "Taki jak w telefonie",
  },
  logins: {
    title: "Jak się logujesz",
    phone: "Telefon",
    listAnd: "i",
    hiddenEmail: "Połączono, e-mail ukryty",
    notConnected: "Nie połączono",
    connect: "Połącz",
    disconnect: "Odłącz",
    change: "Zmień",
    changeNumber: "Zmień swój numer",
    onlyYou: "Widzisz to tylko ty. Nigdy nie pokazujemy tego na profilu.",
    onlyWay:
      "To twój jedyny sposób logowania. Połącz jeszcze jeden, żeby nie stracić konta razem z nim.",
    askConnect: (kind) =>
      kind === "phone" ? "Połączyć numer telefonu?" : `Połączyć ${providerNames[kind]}?`,
    askDisconnect: (kind) =>
      kind === "phone" ? "Odłączyć numer telefonu?" : `Odłączyć ${providerNames[kind]}?`,
    askReplace: "Zmienić numer?",
    connected: (kind) =>
      kind === "phone" ? "Połączono numer telefonu." : `Połączono ${providerNames[kind]}.`,
    disconnected: (kind) =>
      kind === "phone" ? "Odłączono numer telefonu." : `Odłączono ${providerNames[kind]}.`,
    replaced: "Numer zmieniony.",
    stillWith: (kind) =>
      kind === "phone"
        ? "Nadal możesz logować się numerem telefonu."
        : `Nadal możesz logować się przez ${providerNames[kind]}.`,
    confirmByCode: (number) => `Wyślemy kod na ${number}, żeby potwierdzić, że to ty.`,
    yourPhone: "twój telefon",
    confirmFirst: (provider) => `Najpierw potwierdź przez ${providerNames[provider]}, że to ty.`,
    confirmWith: (provider) => `Potwierdź przez ${providerNames[provider]}`,
    notNow: "Nie teraz",
    keepIt: "Zostaw, jak jest",
    itsYou: "Dzięki, to ty",
    nowTheNewOne: (provider) =>
      `Teraz zaloguj się do ${providerNames[provider]} na konto, które chcesz połączyć.`,
    takenTitle: "Ten numer należy do innego konta",
    takenText:
      "Jeden numer otwiera jedno konto. Jeśli tamto konto jest twoje, wyloguj się tutaj i zaloguj tym numerem.",
    otherNumber: "Użyj innego numeru",
    leaveIt: "Zostaw, jak było",
  },
}
