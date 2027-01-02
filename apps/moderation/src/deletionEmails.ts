import type { Language } from "@tact/api"

/** What we write to somebody who asks by email to delete their account. */
interface Emails {
  /**
   * After a phone number, also when no account has it. Otherwise anyone could find out from us
   * who is on Tact.
   */
  readonly texted: string
  /** Goes to the address that the account signs in with, and nowhere else. */
  readonly withCode: (code: string) => string
  /** To the same address, because only its owner reads that. */
  readonly nobody: string
  readonly wrongCode: string
  readonly deleted: string
}

export const deletionEmails: Record<Language, Emails> = {
  pl: {
    texted: `Cześć,

dziękujemy za wiadomość. Jeśli jest u nas konto z tym numerem, właśnie wysłaliśmy na ten numer SMS z kodem. Odpisz nam tym kodem w ciągu 7 dni, a usuniemy konto. W ten sposób nikt inny go nie usunie.

Jeśli SMS nie przyjdzie, sprawdź, czy podany numer jest poprawny. Nie masz już tego numeru, ale logujesz się też przez Google lub Apple? Napisz nam, z jakiego adresu.

Tact`,
    withCode: (code) => `Cześć,

ktoś prosi nas o usunięcie konta Tact, do którego logujesz się tym adresem. Jeśli to Ty, odpisz nam tym kodem w ciągu 7 dni, a usuniemy konto:

${code}

Jeśli to nie Ty, nikomu nie podawaj kodu. Wtedy nic się nie stanie.

Tact`,
    nobody: `Cześć,

nie znaleźliśmy konta, do którego logujesz się tym adresem. Napisz nam, jakiego numeru telefonu używasz w Tact, a wyślemy na niego kod.

Tact`,
    wrongCode: `Cześć,

ten kod się nie zgadza albo już nie działa, więc niczego nie usunęliśmy. Sprawdź najnowszy kod od nas i wyślij go jeszcze raz. Jeśli go nie masz, napisz, a wyślemy nowy.

Tact`,
    deleted: `Cześć,

Twoje konto w Tact jest usunięte. Niektóre rzeczy musimy zachować jeszcze przez jakiś czas. Co to jest i jak długo, przeczytasz w polityce prywatności.

Dziękujemy za czas spędzony z nami.

Tact`,
  },
  en: {
    texted: `Hi,

thank you for writing. If there is an account with this number, we have just sent a text message with a code to it. Answer us with this code within 7 days, and we delete the account. This way nobody else can delete it.

If no text arrives, check that the number you gave us is right. You don’t have this number any more, but also sign in with Google or Apple? Tell us with which address.

Tact`,
    withCode: (code) => `Hi,

someone asks us to delete the Tact account that you sign in to with this address. If it was you, answer us with this code within 7 days, and we delete the account:

${code}

If it wasn’t you, don’t give this code to anyone. Then nothing happens.

Tact`,
    nobody: `Hi,

we found no account that signs in with this address. Tell us the phone number you use in Tact, and we send a code to it.

Tact`,
    wrongCode: `Hi,

this code is not right or doesn’t work any more, so we haven’t deleted anything. Look for our newest code and send it again. If you don’t have it, tell us, and we send a new one.

Tact`,
    deleted: `Hi,

your Tact account is deleted. Some things we have to keep for a while longer. You can read in our privacy policy what they are and for how long.

Thank you for having been with us.

Tact`,
  },
  uk: {
    texted: `Привіт!

Дякуємо за лист. Якщо в нас є акаунт із цим номером, ми щойно надіслали на нього SMS із кодом. Надішли нам цей код у відповідь протягом 7 днів, і ми видалимо акаунт. Так ніхто інший не зможе його видалити.

Якщо SMS не прийде, перевір, чи правильний номер. Не маєш більше цього номера, але входиш також через Google або Apple? Напиши нам, з якої адреси.

Tact`,
    withCode: (code) => `Привіт!

Хтось просить нас видалити акаунт Tact, у який ти входиш із цією адресою. Якщо це ти, надішли нам цей код у відповідь протягом 7 днів, і ми видалимо акаунт:

${code}

Якщо це не ти, нікому не кажи цей код. Тоді нічого не станеться.

Tact`,
    nobody: `Привіт!

Ми не знайшли акаунта, у який входять із цією адресою. Напиши нам номер телефону, який використовуєш у Tact, і ми надішлемо на нього код.

Tact`,
    wrongCode: `Привіт!

Цей код неправильний або вже не діє, тому ми нічого не видалили. Знайди наш найновіший код і надішли його ще раз. Якщо його немає, напиши нам, і ми надішлемо новий.

Tact`,
    deleted: `Привіт!

Твій акаунт у Tact видалено. Дещо ми маємо зберігати ще якийсь час. Що саме і як довго, можна прочитати в політиці приватності.

Дякуємо за час із нами.

Tact`,
  },
  ru: {
    texted: `Привет!

Спасибо за письмо. Если у нас есть аккаунт с этим номером, мы только что отправили на него SMS с кодом. Пришли нам этот код в ответ в течение 7 дней, и мы удалим аккаунт. Так никто другой не сможет его удалить.

Если SMS не придёт, проверь, правильный ли номер. У тебя больше нет этого номера, но ты входишь ещё и через Google или Apple? Напиши нам, с какого адреса.

Tact`,
    withCode: (code) => `Привет!

Кто-то просит нас удалить аккаунт Tact, в который ты входишь с этим адресом. Если это ты, пришли нам этот код в ответ в течение 7 дней, и мы удалим аккаунт:

${code}

Если это не ты, никому не говори этот код. Тогда ничего не произойдёт.

Tact`,
    nobody: `Привет!

Мы не нашли аккаунта, в который входят с этим адресом. Напиши нам номер телефона, который используешь в Tact, и мы отправим на него код.

Tact`,
    wrongCode: `Привет!

Этот код неправильный или уже не действует, поэтому мы ничего не удалили. Найди наш самый новый код и пришли его ещё раз. Если его нет, напиши нам, и мы отправим новый.

Tact`,
    deleted: `Привет!

Твой аккаунт в Tact удалён. Кое-что мы должны хранить ещё какое-то время. Что именно и как долго, можно прочитать в политике конфиденциальности.

Спасибо за время с нами.

Tact`,
  },
  de: {
    texted: `Hallo,

danke für deine Nachricht. Falls es ein Konto mit dieser Nummer gibt, haben wir gerade eine SMS mit einem Code dorthin geschickt. Antworte uns innerhalb von 7 Tagen mit diesem Code, dann löschen wir das Konto. So kann es niemand anderes löschen.

Wenn keine SMS ankommt, prüfe bitte, ob die Nummer stimmt. Du hast diese Nummer nicht mehr, meldest dich aber auch mit Google oder Apple an? Schreib uns, mit welcher Adresse.

Tact`,
    withCode: (code) => `Hallo,

jemand bittet uns, das Tact-Konto zu löschen, bei dem du dich mit dieser Adresse anmeldest. Wenn du das bist, antworte uns innerhalb von 7 Tagen mit diesem Code, dann löschen wir das Konto:

${code}

Wenn du das nicht bist, gib den Code niemandem. Dann passiert nichts.

Tact`,
    nobody: `Hallo,

wir haben kein Konto gefunden, das sich mit dieser Adresse anmeldet. Schreib uns, welche Telefonnummer du bei Tact benutzt, dann schicken wir einen Code dorthin.

Tact`,
    wrongCode: `Hallo,

dieser Code stimmt nicht oder gilt nicht mehr, deshalb haben wir nichts gelöscht. Such unseren neuesten Code und schick ihn noch einmal. Wenn du ihn nicht hast, schreib uns, dann schicken wir einen neuen.

Tact`,
    deleted: `Hallo,

dein Tact-Konto ist gelöscht. Einiges müssen wir noch eine Weile aufbewahren. Was das ist und wie lange, steht in unserer Datenschutzerklärung.

Danke, dass du dabei warst.

Tact`,
  },
  es: {
    texted: `Hola:

Gracias por escribirnos. Si hay una cuenta con este número, acabamos de enviarle un SMS con un código. Respóndenos con ese código en un plazo de 7 días y borraremos la cuenta. Así nadie más puede borrarla.

Si no llega ningún SMS, comprueba que el número sea correcto. ¿Ya no tienes este número, pero también entras con Google o Apple? Dinos con qué dirección.

Tact`,
    withCode: (code) => `Hola:

Alguien nos pide borrar la cuenta de Tact en la que entras con esta dirección. Si eres tú, respóndenos con este código en un plazo de 7 días y borraremos la cuenta:

${code}

Si no eres tú, no le des este código a nadie. Así no pasará nada.

Tact`,
    nobody: `Hola:

No hemos encontrado ninguna cuenta que entre con esta dirección. Dinos qué número de teléfono usas en Tact y le enviaremos un código.

Tact`,
    wrongCode: `Hola:

Este código no es correcto o ya no funciona, así que no hemos borrado nada. Busca nuestro código más reciente y envíalo otra vez. Si no lo tienes, dínoslo y te enviaremos uno nuevo.

Tact`,
    deleted: `Hola:

Tu cuenta de Tact está borrada. Algunas cosas tenemos que guardarlas un tiempo más. En nuestra política de privacidad puedes leer cuáles y durante cuánto tiempo.

Gracias por haber estado con nosotros.

Tact`,
  },
}
