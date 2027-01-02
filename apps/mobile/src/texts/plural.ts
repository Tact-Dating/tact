/**
 * Which form of a word goes with a whole number. The JavaScript engine on phones
 * has no Intl.PluralRules, and these languages need only a few lines.
 */

/** English, German, Spanish: "1 day", "2 days". */
export const oneOrMore = (n: number, one: string, more: string) => (n === 1 ? one : more)

const isFew = (n: number) => n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)

/** Polish: "1 rok", "2 lata", "5 lat", "21 lat". */
export const polishForm = (n: number, one: string, few: string, many: string) =>
  n === 1 ? one : isFew(n) ? few : many

/** Ukrainian and Russian: "1 день", "2 дні", "5 днів", "21 день". */
export const slavicForm = (n: number, one: string, few: string, many: string) =>
  n % 10 === 1 && n % 100 !== 11 ? one : isFew(n) ? few : many

/** For things of which nobody has more than three, such as photos. */
export const oneToThree = (n: number, one: string, two: string, three: string) =>
  n === 1 ? one : n === 2 ? two : three
