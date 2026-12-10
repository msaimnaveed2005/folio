Folio A Book Reading Platform

You can use this platform for reading your favourite books with an AI integrated bot which can generate images and suggest you books based on your current choice

- In Development right now

## Ask Folio

To use GroqCloud, create a [Groq API key](https://console.groq.com/keys), save it as `GROQ_API_KEY` in `server/.env`, and restart the server. Folio defaults to `openai/gpt-oss-20b` on GroqCloud. You can set `GROQ_MODEL` to another model that supports structured output through the [Groq Responses API](https://console.groq.com/docs/responses-api).

To use OpenAI, leave `GROQ_API_KEY` empty and set both `OPENAI_API_KEY` and `OPENAI_MODEL`. Choose a model with [Structured Outputs support](https://developers.openai.com/api/docs/guides/structured-outputs). The rest of Folio runs without an AI provider.

Open **Ask Folio** in either reading layout to ask a question or recap a character. Select a passage to explain or translate it. Folio sends the request and relevant excerpts to the configured provider. It verifies the visible reading position against the stored text and checks that any quoted evidence appears in the excerpts. If the position can’t be matched, questions use earlier chapters only.

Run `npm --prefix server test` to check the reading boundary with a mock provider.
