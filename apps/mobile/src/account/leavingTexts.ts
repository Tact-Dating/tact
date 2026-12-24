/** Day and month in words, so nobody mixes up 3/4 and 4/3. */
const day = (time: number) =>
  new Date(time).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })

/** Everything the app says about withdrawing the consent and deleting the account. */
export const leavingTexts = {
  consent: {
    title: "Your consent",
    isGiven: "Matching you with people",
    isWithdrawn: "Withdrawn. Your profile is hidden.",
    given: (givenAt: number) =>
      `You agreed on ${day(givenAt)}. If you withdraw it, your profile is hidden, and your feed and chats stop at once.`,
    withdraw: "Withdraw my consent",
    withdrawnTitle: "You withdrew it",
    withdrawn: (deletedAt: number) =>
      `Your profile is hidden, and your feed and chats have stopped. If you don't agree again by ${day(deletedAt)}, we delete your answers about your sex and who you want to meet.`,
    answersDeleted:
      "Your profile is hidden, and your feed and chats have stopped. We deleted your answers about your sex and who you want to meet, so we'll ask you again.",
    agree: "I agree again",
    answer: "Answer again",
  },
  hidden: {
    title: "Your profile is hidden",
    text: "You withdrew your consent to matching. Your feed and chats stop until you agree again.",
    action: "See what I agreed to",
  },
  deleting: {
    title: "Delete my account",
    short: "Your profile and chats go for good.",
    question: "Delete your account?",
    text: "Your profile and chats are deleted for good, also for the people you chat with. You can't open a new account with the same login for 30 days.",
    apple:
      "To take Tact off your Apple account too, look for “Sign in with Apple” in your Apple settings.",
    keep: "Keep my account",
    action: "Delete for good",
  },
  chatPaused: "This chat is paused. You can't write right now.",
}
