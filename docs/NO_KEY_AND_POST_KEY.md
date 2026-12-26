# AI: before and after the Gemini key

## Before the key (today)
- Build, tests, deployment and every screen work without `GEMINI_API_KEY`.
- Job fit, eligibility, message suggestions, CV truth checks and interview feedback run on fixed rules and are labelled **Rule-based check**.
- AI buttons are visible but disabled, with the reason beside them. The one example of AI output is marked **Demo, not AI**.
- Connections (`/settings/integrations`) says no AI is connected.

## Adding the key
1. Create a key in Google AI Studio. Choose a model that supports JSON schema output, and copy its exact id from Google's current model list.
2. In Vercel, open the `careermasterprep` project in the Hellioss team, then Settings, Environment Variables. Add for **Production**:
   - `GEMINI_API_KEY`: the key, marked sensitive
   - `GEMINI_MODEL`: the model id. Without it the app says "Needs a model" and AI stays off.
   - `AI_DAILY_LIMIT`: optional, calls per person in 24 hours (default 50)
3. Redeploy. Environment changes only reach new deployments.
4. Check without showing the key: `https://careermasterprep.vercel.app/api/health` must say `"ai":"ready"`.
5. For local work, put the same names in `.env.local`. Never commit them.

Do not set `GEMINI_BASE_URL`. It exists so tests can use a local stand-in.

## First checks with a real key
Use invented data first. The sample data in Settings is enough.
1. A job: press **Ask AI**. The badge names the model. Every piece of evidence shows your own fact and words that are in the posting.
2. A CV linked to that job: press **Suggest wording**. Suggestions with a number, skill or employer that is not in your facts are left out.
3. A finished interview: press **Ask for AI feedback**. Every score quotes something you said.
4. Set `AI_DAILY_LIMIT` to 1, redeploy, and ask twice. The second answer must be the limit message. Set it back.
5. Then try one real job post and your own CV.
6. Read Google's terms on how prompts are kept and used for your kind of key, and watch the cost there. It is separate from the development budget.

## What has been tested without a real key
The real adapter and Google's SDK run against a local stand-in server, in unit tests and in a browser test that goes through all three features. The stand-in breaks a rule
on purpose in every answer, and the tests prove those parts are thrown away. **No real Gemini model has answered yet.** Answer quality, speed and cost are unknown.
