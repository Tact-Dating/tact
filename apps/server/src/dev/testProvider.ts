import type { Provider } from "@tact/api"
import { TestIdToken } from "@tact/api/dev"
import { Option, Schema } from "effect"

/**
 * Stands in for Google's and Apple's sign-in page. It takes the same questions
 * and posts back the same answer, but believes any email it is given.
 */
export const testProviderPage = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>Test sign-in</title>
<style>
  body { font: 17px/1.4 system-ui; max-width: 340px; margin: 48px auto; padding: 0 20px }
  input, button { font: inherit; box-sizing: border-box; width: 100%; padding: 12px; margin: 8px 0 }
</style>
<h1></h1>
<p>Any email works, and the same one opens the same account.</p>
<form method="post">
  <input type="email" aria-label="Email" value="ania@example.com" required>
  <input type="hidden" name="state">
  <button>Continue</button>
  <button name="error" value="access_denied" formnovalidate>Cancel</button>
</form>
<script>
  const asked = new URLSearchParams(location.search)
  const provider = asked.get("provider")
  document.querySelector("h1").textContent = "Not the real " + (provider === "apple" ? "Apple" : "Google")
  const form = document.forms[0]
  form.action = asked.get("redirect_uri")
  form.elements.state.value = asked.get("state")
  const encode = (value) =>
    btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value))))
      .replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "")
  form.addEventListener("submit", ({ submitter }) => {
    if (submitter?.name === "error") return
    const email = form.querySelector("[type=email]").value.toLowerCase()
    const token = document.createElement("input")
    token.type = "hidden"
    token.name = "id_token"
    token.value = [
      encode({ alg: "none" }),
      encode({
        iss: "tact-test-provider", provider, sub: "test-" + email, email,
        email_verified: true, nonce: asked.get("nonce"),
      }),
      "unsigned",
    ].join(".")
    form.append(token)
  })
</script>
</html>`

const decodeToken = Schema.decodeUnknownOption(Schema.fromJsonString(TestIdToken))

/** Only for development: anyone can write such a token. */
export const isTestToken = (provider: Provider, token: string, nonce: string) => {
  const claims = decodeToken(Buffer.from(token.split(".")[1] ?? "", "base64url").toString())
  return Option.exists(claims, (each) => each.provider === provider && each.nonce === nonce)
}
