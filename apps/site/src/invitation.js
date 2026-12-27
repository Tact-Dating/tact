// The only script of the site. It shows the code that comes after the "#" of the address,
// copies it, opens the app with it, and takes it along to the other languages.
const paper = document.querySelector(".code")

const opens = [...document.querySelectorAll(".opens")].map((link) => ({ link, start: link.href }))

const show = () => {
  const [code] = /^[A-Z2-9]{6}$/.exec(location.hash.slice(1).toUpperCase()) ?? []
  const spaced = code && `${code.slice(0, 3)} ${code.slice(3)}`
  paper.hidden = !code
  paper.querySelector("strong").textContent = spaced ?? ""
  for (const each of document.querySelectorAll("button.copies")) each.hidden = !code
  for (const { link, start } of opens) {
    link.hidden = !code
    link.href = start + (code ?? "")
  }
  for (const link of document.querySelectorAll("nav a")) link.hash = code ?? ""
  return spaced
}

for (const button of document.querySelectorAll(".copies")) {
  const label = button.textContent
  button.addEventListener("click", () => {
    const code = show()
    if (!code || !navigator.clipboard) return
    navigator.clipboard.writeText(code).then(
      () => {
        if (!button.dataset.done) return
        button.textContent = button.dataset.done
        setTimeout(() => {
          button.textContent = label
        }, 2000)
      },
      // Then they type it. It stands right above.
      () => undefined,
    )
  })
}

addEventListener("hashchange", show)
show()
