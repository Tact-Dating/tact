import { Duration, Effect, Schema } from "effect"
import { FaceCheck } from "./faceCheck.ts"
import { UserId } from "./ids.ts"
import { Language } from "./language.ts"
import { nameProblem } from "./name.ts"
import { PhoneCode, PhoneNumber } from "./phone.ts"
import { Decision } from "./safety.ts"

export const Provider = Schema.Literals(["google", "apple"])
export type Provider = typeof Provider.Type

export const LoginKind = Schema.Literals(["google", "apple", "phone"])
export type LoginKind = typeof LoginKind.Type

/**
 * What Google or Apple handed to the phone. `nonce` is a secret the phone made
 * for this one try. The token holds only its hash, so a stolen token is useless.
 */
export const ProviderProof = Schema.TaggedStruct("Provider", {
  provider: Provider,
  idToken: Schema.String.check(Schema.isMaxLength(8192)),
  nonce: Schema.String.check(Schema.isMinLength(32), Schema.isMaxLength(128)),
})
export type ProviderProof = typeof ProviderProof.Type

/** A number, and the code we texted to it. */
export const PhoneProof = Schema.TaggedStruct("Phone", { phone: PhoneNumber, code: PhoneCode })
export type PhoneProof = typeof PhoneProof.Type

/** Shows that a login belongs to the person who is holding the phone. */
export const LoginProof = Schema.Union([PhoneProof, ProviderProof])
export type LoginProof = typeof LoginProof.Type

/** The same for a login the account already has, so the number isn't sent again. */
export const OwnProof = Schema.Union([
  Schema.TaggedStruct("OwnPhone", { code: PhoneCode }),
  ProviderProof,
])
export type OwnProof = typeof OwnProof.Type

export const Login = Schema.Struct({
  kind: LoginKind,
  /** Partly hidden, like "+48 ••• ••• 123". Null when the provider hides the email. */
  label: Schema.NullOr(Schema.String),
})
export type Login = typeof Login.Type

export const Sex = Schema.Literals(["woman", "man", "non-binary"])
export type Sex = typeof Sex.Type

export const ProfileName = Schema.String.check(
  Schema.makeFilter((name: string) => nameProblem(name) === null || "Name not allowed"),
)

/**
 * The privacy policy uses these exact words in Polish and English. The other
 * languages are translations of them. A change needs a new version in all
 * languages, and everyone has to be asked again.
 */
export const MATCHING_CONSENT = {
  version: 1,
  text: {
    pl: "Zgadzam się, aby Tact używał informacji o mojej płci, o tym, kogo chcę poznać, oraz wrażliwych informacji, które z własnej woli podam w profilu i na czacie. Tact używa ich, aby dopasowywać mnie do innych osób, pokazywać im mój profil, dostarczać moje wiadomości i dbać o bezpieczeństwo w aplikacji. Mogą one ujawniać moją orientację seksualną lub życie seksualne. Mogę wycofać tę zgodę w ustawieniach w każdej chwili.",
    en: "I agree that Tact uses my sex, who I want to meet, and anything sensitive I choose to share in my profile and chats. Tact uses it to match me with people, show them my profile, deliver my messages and keep the app safe. It can reveal my sexual orientation or sex life. I can withdraw this consent in Settings at any time.",
    uk: "Я даю згоду на те, щоб Tact використовував відомості про мою стать, про те, з ким я хочу познайомитися, і будь-які чутливі відомості, якими я вирішу поділитися у профілі та чатах. Tact використовує їх, щоб підбирати мені людей, показувати їм мій профіль, доставляти мої повідомлення та дбати про безпеку застосунку. Вони можуть розкривати мою сексуальну орієнтацію або статеве життя. Я можу будь-коли відкликати цю згоду в налаштуваннях.",
    ru: "Я даю согласие на то, чтобы Tact использовал сведения о моём поле, о том, с кем я хочу познакомиться, и любые чувствительные сведения, которыми я решу поделиться в профиле и чатах. Tact использует их, чтобы подбирать мне людей, показывать им мой профиль, доставлять мои сообщения и заботиться о безопасности приложения. Они могут раскрывать мою сексуальную ориентацию или половую жизнь. Я могу в любой момент отозвать это согласие в настройках.",
    de: "Ich willige ein, dass Tact mein Geschlecht, wen ich kennenlernen möchte und alle sensiblen Angaben verwendet, die ich freiwillig in meinem Profil und in Chats teile. Tact verwendet sie, um mich mit Menschen zusammenzubringen, ihnen mein Profil zu zeigen, meine Nachrichten zuzustellen und die App sicher zu halten. Sie können meine sexuelle Orientierung oder mein Sexualleben offenbaren. Ich kann diese Einwilligung jederzeit in den Einstellungen widerrufen.",
    es: "Acepto que Tact use mi sexo, a quién quiero conocer y cualquier dato sensible que yo decida compartir en mi perfil y en los chats. Tact los usa para ponerme en contacto con otras personas, mostrarles mi perfil, entregar mis mensajes y mantener segura la app. Pueden revelar mi orientación sexual o mi vida sexual. Puedo retirar este consentimiento en Ajustes en cualquier momento.",
  },
} as const

/** The version of the terms and the privacy policy that people accept. */
export const TERMS_VERSION = 1

/** The words someone agreed to. The language shows which of them they saw. */
export const MatchingConsent = Schema.Struct({
  version: Schema.Literal(MATCHING_CONSENT.version),
  language: Language,
})
export type MatchingConsent = typeof MatchingConsent.Type

export const WantsToMeet = Schema.Array(Sex).check(
  Schema.isMinLength(1),
  Schema.makeFilter((all: ReadonlyArray<Sex>) => new Set(all).size === all.length || "Repeated"),
)

export const Matching = Schema.Struct({
  sex: Sex,
  wantsToMeet: WantsToMeet,
  consent: MatchingConsent,
})
export type Matching = typeof Matching.Type

/**
 * What is still missing before someone can use Tact, in the order it is asked. "phone" is for
 * people who came with Google or Apple. It follows the date of birth, so that nobody under 18
 * gives us a number.
 */
export const SignUpStep = Schema.Literals(["birthDate", "phone", "name", "matching"])
export type SignUpStep = typeof SignUpStep.Type

/**
 * After withdrawing, the answers about sex and who to meet stay this long, so
 * that people can change their mind. The privacy policy says so.
 */
export const WITHDRAWN_ANSWERS_STAY = Duration.days(30)

/** When someone last agreed to MATCHING_CONSENT, and took it back. */
export const ConsentTimes = Schema.Struct({
  givenAt: Schema.Int,
  withdrawnAt: Schema.NullOr(Schema.Int),
})

export const Me = Schema.Struct({
  id: UserId,
  name: Schema.NullOr(Schema.String),
  next: Schema.NullOr(SignUpStep),
  /** Null before the first answer. */
  consent: Schema.NullOr(ConsentTimes),
  faceCheck: FaceCheck,
  /**
   * Whether they went through all steps of their profile. Nobody sees them before.
   * A phone that signed in before there were profiles has nothing about it.
   */
  hasProfile: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(false))),
  /**
   * What a moderator decided, as long as it holds: that the account is closed, or that a
   * new face check is needed. Null for everyone else.
   */
  decision: Schema.NullOr(Decision).pipe(Schema.withDecodingDefaultKey(Effect.succeed(null))),
})
export type Me = typeof Me.Type

/** They can only use the settings until they agree again. */
export const hasWithdrawn = ({ consent }: Pick<Me, "consent">) =>
  consent !== null && consent.withdrawnAt !== null

/** A moderator closed the account. */
export const isClosed = ({ decision }: Pick<Me, "decision">) => decision?.measure === "closed"

export const SignedIn = Schema.Struct({ token: Schema.String, me: Me })
export type SignedIn = typeof SignedIn.Type

export class AccountError extends Schema.TaggedError<AccountError>()("AccountError", {
  reason: Schema.Literals([
    /** The code is not the one we sent. */
    "wrongCode",
    /** The code is too old, was used, or was tried too often. */
    "codeExpired",
    /** Too many codes requested. `retryAfter` says how long to wait. */
    "tooManyCodes",
    /** Google or Apple did not confirm this login. */
    "notVerified",
    /** This way to sign in is not set up or not working right now. */
    "unavailable",
    /** The login was disconnected from an account. `retryAfter` says for how long it rests. */
    "resting",
    /** Another account uses this login. */
    "taken",
    /** This email already has an account that opens in another way. */
    "otherWay",
    /** A change to the logins needs a fresh confirmation first. */
    "confirmFirst",
    /** The phone number can't be disconnected, and neither can the only way to sign in. */
    "lastWay",
    /** This person was banned from Tact. */
    "banned",
    /** Under 18. Nothing about this person is kept. */
    "tooYoung",
  ]),
  /** In milliseconds from now, because a phone's clock can be wrong. */
  retryAfter: Schema.NullOr(Schema.Int),
}) {}

export type AccountProblem = AccountError["reason"]
