import type { KnownPerson } from "@tact/api/moderation"
import { useEffect } from "react"
import { addressOf } from "./address.ts"
import type { Desk } from "./api.ts"
import { usePhotoTally } from "./photoTally.ts"
import { type Question, questionsOf, summaryOf } from "./questions.ts"
import { Button } from "./ui/button.tsx"
import { cn } from "./ui/cn.ts"
import { Icon } from "./ui/icons.tsx"
import { Face, Label, Line, Lines, Page, Text, Tile, Title } from "./ui/parts.tsx"
import { useNow } from "./useNow.ts"

/** Everything that needs a moderator, as one list of questions. */
export function TodoPage({ desk }: { desk: Desk }) {
  const now = useNow()
  const questions = questionsOf(desk, now)
  const { forget } = usePhotoTally()
  // Whoever comes back here starts to count the photos anew.
  useEffect(forget, [forget])
  const [first] = questions
  return (
    <Page hasTabs>
      <div className="flex items-start justify-between gap-4 pt-2">
        <Title className="text-[38px]">{summaryOf(questions)}</Title>
        <a
          href={addressOf({ at: "settings" })}
          aria-label="Settings"
          className="-mr-2.5 flex size-11 shrink-0 items-center justify-center lg:hidden"
        >
          <Icon name="person" />
        </a>
      </div>
      {first === undefined ? (
        <Text className="text-[17px]">Come back later, or look for someone under Find.</Text>
      ) : (
        <>
          <QuestionList questions={questions} people={desk.people} className="lg:hidden" />
          <Button asChild className="hidden self-start lg:inline-flex">
            <a href={addressOf(first.to)}>Begin with the first one</a>
          </Button>
        </>
      )}
    </Page>
  )
}

/** On a phone this is the page. On a computer it stays at the side. */
export function QuestionList({
  questions,
  people,
  current,
  className,
}: {
  questions: ReadonlyArray<Question>
  people: ReadonlyArray<KnownPerson>
  /** The address that is open now. */
  current?: string
  className?: string
}) {
  const groups = [
    { title: "Can’t wait", isUrgent: true },
    { title: "This week", isUrgent: false },
  ].map((group) => ({
    ...group,
    all: questions.filter(({ urgent }) => urgent === group.isUrgent),
  }))
  return (
    <div className={cn("flex flex-col gap-5", className)}>
      {groups.map(
        ({ title, isUrgent, all }) =>
          all.length > 0 && (
            <section key={title}>
              <Label className={isUrgent ? "text-brick" : ""}>{title}</Label>
              <Lines aria-label={title}>
                {all.map((each) => (
                  <Line
                    key={each.key}
                    href={addressOf(each.to)}
                    title={each.title}
                    sub={each.sub}
                    left={<Sign question={each} people={people} />}
                    current={current?.startsWith(addressOf(each.to)) ?? false}
                    className="aria-[current]:bg-white lg:-mx-2 lg:rounded-md lg:border-t-0 lg:px-2"
                  />
                ))}
              </Lines>
            </section>
          ),
      )}
    </div>
  )
}

export const Sign = ({
  question: { about, icon },
  people,
}: {
  question: Question
  people: ReadonlyArray<KnownPerson>
}) => {
  if (icon === "lock") return <Tile icon="lock" color="brick" />
  if (icon === "photos") return <Tile icon="blur" color="night" />
  return <Face person={people.find(({ id }) => id === about)} />
}
