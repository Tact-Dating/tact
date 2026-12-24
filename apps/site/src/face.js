// Shows the face check once, when it comes into view. Without this script, or with
// less motion asked for, the first move just stays there.
const figure = document.querySelector("figure")
const drawing = figure?.querySelector(".face")
const words = figure?.querySelector("figcaption")

if (figure && drawing && words && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const watch = new IntersectionObserver(
    ([seen]) => {
      if (!seen?.isIntersecting) return
      watch.disconnect()
      for (const [i, move] of ["up", "blink", "smile", "done"].entries()) {
        setTimeout(
          () => {
            drawing.setAttribute("data-move", move)
            words.textContent = words.getAttribute(`data-${move}`)
          },
          (i + 1) * 1200,
        )
      }
    },
    { threshold: 0.7 },
  )
  watch.observe(figure)
}
