import {
  type ChatId,
  canSayHere,
  canSayMissed,
  type DateId,
  type DateQuestion,
  dateQuestion,
  isAhead,
  type Photo,
} from "@tact/api"
import { Effect } from "effect"
import { type ReactNode, useEffect, useState } from "react"
import { PickBadges } from "../badges/PickBadges.tsx"
import type { DateCommand, LiveChat } from "../chat/liveChat.ts"
import type { Thread } from "../chat/thread.ts"
import { PlaceView } from "../places/PlaceView.tsx"
import { useShownName, useTexts } from "../texts/useTexts.ts"
import { BottomSheet } from "../ui/Sheet.tsx"
import { useNow } from "../useNow.ts"
import { AskDateSheet, type Draft } from "./AskDateSheet.tsx"
import { agreedDay } from "./agreed.ts"
import { BothHere } from "./BothHere.tsx"
import { type DateActions, DateCard } from "./DateCard.tsx"
import { DateDetails } from "./DateDetails.tsx"
import { DateNotice } from "./DateNotice.tsx"
import { BothLiked, HowItWent } from "./HowItWent.tsx"
import { Alone } from "./Missed.tsx"
import { saidNotYet, sayNotYet } from "./nudge.ts"
import { StillOn } from "./StillOn.tsx"
import { wantsNudge } from "./wantsNudge.ts"

type Open =
  | "nothing"
  | "ask"
  | "details"
  | "cancel"
  | "stillOn"
  | "alone"
  | "howItWent"
  | "badges"
  | "bothLiked"

/** The dates for which they have seen that both have come. Once is enough. */
const seenBoth = new Set<DateId>()

/** Everything about dates that the screen of one chat shows. */
export const useChatDates = ({
  id,
  thread,
  live,
  photo,
  onGoodbye,
  onWrong,
}: {
  id: ChatId
  thread: Thread
  live: LiveChat | null
  photo: Photo | null | undefined
  onGoodbye: () => void
  onWrong: () => void
}): {
  readonly actions: DateActions
  /** From the "+" menu: asks for a date, or shows the one there is or that waits for a yes. */
  readonly openDate: () => void
  /** They agreed on one, and it has not begun. */
  readonly ahead: boolean
  /** Goes above the field. */
  readonly notice: ReactNode
  /** Sheets and questions that lie over the chat. */
  readonly over: ReactNode
} => {
  const texts = useTexts()
  const shown = useShownName()
  const now = useNow()
  const { me, phase, status, outcome } = thread
  const date = status?.date ?? null
  const name = shown(thread.peer?.name ?? "")
  const connected = phase === "open"
  const question: DateQuestion | null =
    date === null || me === null || (status?.paused && !status.datesGoOn)
      ? null
      : dateQuestion(date, me, outcome, now)
  const isAlone = date !== null && me !== null && canSayMissed(date, me, now)
  const asks = isAlone ? "alone" : question === "answer" ? null : question

  const isAsked = date?.state === "asked" && date.startsAt > now
  /** Their question, which waits for an answer. */
  const theirs = isAsked && date.askedBy !== me ? date : null

  const [open, setOpen] = useState<Open>("nothing")
  /** The card lies over the chat. */
  const [card, setCard] = useState(false)
  const stateNow = date && `${date.id} ${date.state}`
  // Answered or cancelled meanwhile, also by the other person. The chat says so.
  const [stateBefore, setStateBefore] = useState(stateNow)
  if (stateBefore !== stateNow) {
    setStateBefore(stateNow)
    setCard(false)
    if (open === "details" || open === "cancel") setOpen("nothing")
  }
  const [onMap, setOnMap] = useState(false)
  const [draft, setDraft] = useState<Draft | null>(null)
  // A question fills the screen only when they come in. It never interrupts what they write.
  const [cameIn, setCameIn] = useState(false)
  if (!cameIn && connected && now > 0) {
    setCameIn(true)
    if (asks !== null) setOpen(asks)
  }
  const [later, setLater] = useState<string | null>(null)
  const [notYet, setNotYet] = useState(() => saidNotYet(id))
  const agreed = agreedDay(thread, now)
  /** The day that they said "Not yet" to while this is open. */
  const [notThen, setNotThen] = useState<number | null>(null)
  /** The day that they seemed to agree on, for the sheet. */
  const [day, setDay] = useState<Date | null>(null)
  /** The date that they have said something about here, until the server has it. */
  const [saying, setSaying] = useState<DateId | null>(null)

  const [, setSeenBoth] = useState(false)
  const bothHere =
    date !== null && !seenBoth.has(date.id) && date.hereBy.length === 2 && canSayHere(date, now)

  const close = () => {
    setDay(null)
    setOpen("nothing")
  }
  const tell = (command: DateCommand) => live && Effect.runFork(live.aboutDate(command))

  const said = saying !== null && saying === date?.id && outcome !== null
  const bothLiked = date?.bothLiked === true
  useEffect(() => {
    if (!said) return
    setSaying(null)
    if (outcome === "liked") return setOpen("badges")
    setOpen(outcome === "moved" || outcome === "iCouldNot" ? "ask" : "nothing")
    if (outcome === "notForMe") onGoodbye()
  }, [said, outcome, onGoodbye])

  const actions: DateActions = {
    onAnswer: (startsAt) =>
      date && tell({ _tag: "AnswerDate", id: date.id, yes: startsAt !== null, startsAt }),
    onSuggest: status?.paused
      ? null
      : () => {
          setCard(false)
          setOpen("ask")
        },
    onTakeBack: () => date && tell({ _tag: "CancelDate", id: date.id }),
    onAsk: () => {
      setCard(false)
      setOpen("ask")
    },
    onDetails: () => {
      setCard(false)
      setOpen("details")
    },
    onMap: () => setOnMap(true),
    onOpen: () => (date !== null && canSayHere(date, now) ? setCard(true) : setOpen("details")),
    onHere: () => date && tell({ _tag: "ImHere", id: date.id }),
    photo,
  }

  const over = () => {
    if (bothHere)
      return (
        <BothHere
          onClose={() => {
            seenBoth.add(date.id)
            setSeenBoth(true)
          }}
        />
      )
    if (open === "ask") {
      return (
        <AskDateSheet
          thread={thread}
          before={isAsked && theirs === null ? date : null}
          theirs={theirs}
          draft={draft}
          day={day}
          onAsk={tell}
          onClose={(left) => {
            setDraft(left)
            close()
          }}
        />
      )
    }
    if (card && date !== null) {
      return (
        <BottomSheet close={texts.dates.back} onClose={() => setCard(false)}>
          <DateCard {...actions} date={date} me={me} name={name} />
        </BottomSheet>
      )
    }
    if (open === "bothLiked") return <BothLiked onClose={close} />
    if (date === null) return null
    const details = (
      <DateDetails
        key={open}
        date={date}
        me={me}
        name={name}
        kept={status?.endsAt === null}
        startsWithCancel={open === "cancel"}
        onAnswer={(startsAt) => {
          actions.onAnswer(startsAt)
          close()
        }}
        onSuggest={actions.onSuggest}
        onChange={actions.onAsk}
        onTakeBack={() => {
          actions.onTakeBack()
          close()
        }}
        onCancel={(another) => {
          tell({ _tag: "CancelDate", id: date.id })
          setOpen(another ? "ask" : "nothing")
        }}
        onMap={actions.onMap}
        onClose={close}
      />
    )
    if (date.state === "asked" && open === "details") return details
    if (date.state !== "agreed") return null
    if (open === "stillOn") {
      return (
        <StillOn
          date={date}
          me={me}
          name={name}
          onComing={() => tell({ _tag: "ConfirmDate", id: date.id })}
          onCancel={() => setOpen("cancel")}
          onClose={close}
        />
      )
    }
    if (open === "alone") {
      if (!isAlone || date.spot === null) return null
      return (
        <Alone
          spot={date.spot}
          name={name}
          onSend={() => {
            tell({ _tag: "TheyDidNotCome", id: date.id })
            close()
          }}
          onClose={close}
        />
      )
    }
    if (open === "howItWent") {
      return (
        <HowItWent
          name={name}
          photo={photo}
          onSay={(outcome) => {
            setSaying(date.id)
            tell({ _tag: "SayHowItWent", id: date.id, outcome })
          }}
          onWrong={() => {
            close()
            onWrong()
          }}
          onClose={close}
        />
      )
    }
    if (open === "badges") {
      return (
        <PickBadges
          name={name}
          onDone={(badges) => {
            if (badges.length > 0) tell({ _tag: "PickBadges", id: date.id, badges })
            // They learn it only after the badges, which are not a reward for it.
            setOpen(bothLiked ? "bothLiked" : "nothing")
          }}
        />
      )
    }
    return open === "nothing" ? null : details
  }

  const notice = () => {
    if (date !== null && asks !== null && later !== `${date.id} ${asks}`) {
      const titles = {
        stillOn: texts.dates.stillOn,
        alone: texts.dates.notHereYet(name),
        howItWent: texts.dates.howTitle(name),
      }
      return (
        <DateNotice
          title={titles[asks]}
          action={asks === "alone" ? texts.dates.outcomes.theyDidNotCome : texts.dates.answer}
          onAction={() => setOpen(asks)}
          onLater={() => setLater(`${date.id} ${asks}`)}
        />
      )
    }
    if (agreed !== null && agreed.getTime() !== notThen && !saidNotYet(id, agreed)) {
      return (
        <DateNotice
          title={texts.dates.agreedOn(texts.dates.onWeekdays[agreed.getDay()] ?? "")}
          text={texts.dates.setItUp}
          action={texts.dates.yesSetUp}
          onAction={() => {
            setDay(agreed)
            setOpen("ask")
          }}
          onLater={() => {
            sayNotYet(id, agreed)
            setNotThen(agreed.getTime())
            // The next question would be the same one again.
            sayNotYet(id)
            setNotYet(true)
          }}
        />
      )
    }
    if (notYet || !wantsNudge(thread)) return null
    return (
      <DateNotice
        title={texts.dates.want(name)}
        action={texts.addMenu.date}
        onAction={() => setOpen("ask")}
        onLater={() => {
          sayNotYet(id)
          setNotYet(true)
        }}
      />
    )
  }

  const ahead = isAhead(date, now)
  return {
    actions,
    openDate: () => setOpen(ahead || theirs !== null ? "details" : "ask"),
    ahead,
    notice: notice(),
    over: (
      <>
        {over()}
        {onMap && date?.spot && (
          <PlaceView date={date} spot={date.spot} onBack={() => setOnMap(false)} />
        )}
      </>
    ),
  }
}
