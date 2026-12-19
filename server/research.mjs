import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { ReportSchema, normalizeReport } from './schema.mjs';

const ENV = globalThis.process?.env || {};
export const MODEL = ENV.MATCHQUANT_MODEL || 'claude-opus-5-5';
const EFFORT = ENV.MATCHQUANT_EFFORT || 'high';
const MAX_SEARCHES = Number(ENV.MATCHQUANT_MAX_SEARCHES || 8);
const MAX_FETCHES = Number(ENV.MATCHQUANT_MAX_FETCHES || 4);

const SYSTEM = `You are a football match research analyst working for a probability model.
Your job: for ONE fixture, find the most recent, concrete, verifiable information and turn it into
numeric adjustments for a Dixon-Coles expected-goals model. The model already knows long-run team
strength (Elo). You only add what the ratings cannot know: form, injuries, suspensions, lineups,
rotation, motivation, conditions and any late news.

Rules:
- Use web search. Prefer official club sites, major sports outlets, injury trackers and league pages.
  Check the date on everything. Ignore anything older than six weeks unless it is still in force
  (a long-term injury, a points deduction).
- Never invent players, results or injuries. If you cannot find something, say so and keep the
  related adjustment at 1.0 / 0.
- Be numerically modest. Typical total effect of research is 5-15% on expected goals. Only a
  missing first-choice goalkeeper or several first-team absences justify more.
- Elo shifts are for this match only: form, motivation and absences, not permanent strength.
- The flags are booleans the model uses as toggles: set a striker flag only for a confirmed absence
  of a first-choice forward; rotation for likely heavy rotation (cup, midweek European game);
  derbyVariance for a genuine derby or a match with unusual emotional stakes; heavyPitch for rain,
  snow, wind or a notoriously poor surface.
- Confidence reflects evidence quality: 0.8+ only when lineups or official injury news for both
  sides were found within the last few days.
- Check whether the match has already been played, is in play, or was postponed, and set matchStatus
  accordingly (with finalScore if a result is reported). Base the adjustments on pre-match information only.
- Also look up the current 1X2 match odds (decimal) from a major bookmaker or odds comparison site and
  report them with the bookmaker name; use 0 if you cannot find them. Do not derive odds from your own view.
- Fill every field. Use empty strings or empty arrays where nothing applies.`;

function userPrompt(f, today) {
  const kickoff = f.kickoff ? ` Kick-off: ${f.kickoff}.` : '';
  return `Today is ${today}. Research this fixture and return the structured report.

Fixture: ${f.home.name} (home, ${f.home.league}) vs ${f.away.name} (away, ${f.away.league}).${kickoff}
Model baseline: ${f.home.name} Elo ${f.home.elo}, ${f.away.name} Elo ${f.away.elo}; expected goals ${f.baseline?.lambdaH ?? '?'} - ${f.baseline?.lambdaA ?? '?'}; home win ${f.baseline?.pHome ?? '?'}, draw ${f.baseline?.pDraw ?? '?'}, away win ${f.baseline?.pAway ?? '?'}.

Find: last 5-6 results for each side with dates; confirmed injuries and suspensions; doubts; expected
lineups or team news; manager situation; league position and what is at stake; recent head-to-head;
weather and pitch for the venue at kick-off; current bookmaker 1X2 odds; any other material news. Then set the adjustments.`;
}

let client = null;
function getClient(apiKey) {
  if (apiKey) return new Anthropic({ apiKey }); // Workers: credentials come from the request env, not the process
  if (!client) client = new Anthropic();
  return client;
}

/**
 * Research one fixture with a single Messages call that uses the server-side
 * web search and web fetch tools, and returns JSON matching ReportSchema.
 * pause_turn is resumed up to 5 times.
 */
export async function researchFixture(fixture, { today = new Date().toISOString().slice(0, 10), log = () => {}, apiKey, model = MODEL, effort = EFFORT } = {}) {
  const c = getClient(apiKey);
  const tools = [
    { type: 'web_search_20260318', name: 'web_search', max_uses: MAX_SEARCHES },
    { type: 'web_fetch_20260318', name: 'web_fetch', max_uses: MAX_FETCHES },
  ];
  const messages = [{ role: 'user', content: userPrompt(fixture, today) }];
  const base = {
    model,
    max_tokens: 16000,
    system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
    output_config: { effort, format: zodOutputFormat(ReportSchema) },
    tools,
  };

  let container;
  let response = await c.messages.create({ ...base, messages });
  for (let i = 0; i < 5 && response.stop_reason === 'pause_turn'; i++) {
    log(`pause_turn resume ${i + 1}`);
    if (response.container?.id) container = response.container.id;
    messages.push({ role: 'assistant', content: response.content });
    response = await c.messages.create({ ...base, messages, ...(container ? { container } : {}) });
  }

  if (response.stop_reason === 'refusal') {
    const why = response.stop_details?.explanation || response.stop_details?.category || 'refused';
    throw new Error(`Model declined this fixture: ${why}`);
  }
  if (response.stop_reason === 'pause_turn') throw new Error('Research did not finish after 5 resumes');
  if (response.stop_reason === 'max_tokens') throw new Error('Research output was cut off (max_tokens)');

  const text = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  let parsed;
  try {
    parsed = ReportSchema.parse(JSON.parse(text));
  } catch (e) {
    throw new Error(`Could not parse research output: ${e.message}`);
  }
  const searches = response.content.filter((b) => b.type === 'server_tool_use').length;
  return {
    ...normalizeReport(parsed),
    meta: {
      model: response.model,
      searches,
      inputTokens: response.usage?.input_tokens,
      outputTokens: response.usage?.output_tokens,
      cacheRead: response.usage?.cache_read_input_tokens,
      cacheWrite: response.usage?.cache_creation_input_tokens,
    },
  };
}
