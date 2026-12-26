import { Badge, EngineBadge } from "@/components/ui/badge";
import { EmptyState, Exhibit } from "@/components/ui/page";
import type { Message } from "@/db";
import { formatDate } from "@/lib/dates";
import { STAGE_LABELS, type Stage } from "@/lib/domain/stages";
import { MESSAGE_CHANNELS } from "@/lib/messages/channels";
import { canSuggest } from "@/lib/messages/classify";
import { DeleteMessage } from "./delete-message";
import { MessageForm } from "./message-form";
import { SuggestionButtons } from "./suggestion-buttons";

const LONG = 320;

export function Messages({ applicationId, stage, messages, today }: { applicationId: string; stage: Stage; messages: Message[]; today: string }) {
  return (
    <Exhibit title="Messages" source={messages.length ? `${messages.length} ${messages.length === 1 ? "message" : "messages"} you pasted` : undefined} flush actions={<MessageForm applicationId={applicationId} today={today} />}>
      {messages.length === 0 ? (
        <div className="px-4 lg:px-6">
          <EmptyState title="No messages yet">
            Paste what the recruiter wrote. If the words point to a new stage, you get a suggestion with the quote, and nothing moves until you approve it.
          </EmptyState>
        </div>
      ) : (
        <ul className="divide-y divide-border border-t border-border">
          {messages.map((m) => (
            <li key={m.id} id={`message-${m.id}`} className="flex scroll-mt-4 flex-col gap-3 px-4 py-4 target:bg-accent-soft lg:px-6">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <h3 className="text-sm font-semibold">{m.subject || `${MESSAGE_CHANNELS[m.channel]} without a subject`}</h3>
                  <p className="text-xs text-text-muted">
                    {MESSAGE_CHANNELS[m.channel]}
                    {m.sender && ` from ${m.sender}`}, {m.receivedOn ? formatDate(m.receivedOn) : "no date"}
                  </p>
                </div>
                <DeleteMessage id={m.id} name={m.subject || MESSAGE_CHANNELS[m.channel]} />
              </div>
              <Suggestion message={m} stage={stage} today={today} />
              <Body text={m.body} />
            </li>
          ))}
        </ul>
      )}
    </Exhibit>
  );
}

function Suggestion({ message: m, stage, today }: { message: Message; stage: Stage; today: string }) {
  if (!m.suggestedStage || m.suggestionStatus === "none") return null;
  const to = STAGE_LABELS[m.suggestedStage];
  if (m.suggestionStatus !== "pending" || !canSuggest(stage, m.suggestedStage)) {
    const outcome = { accepted: `You approved the move to ${to}.`, dismissed: `You dismissed the suggestion to move to ${to}.`, pending: `This suggested ${to}. It no longer applies at ${STAGE_LABELS[stage]}.` };
    return (
      <p className="flex flex-wrap items-center gap-2 text-sm text-text-muted">
        {outcome[m.suggestionStatus]} <EngineBadge engine="rules" />
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-3 rounded-md border border-border bg-surface p-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-semibold">
          {m.suggestionConfidence === "high" ? "This looks like a move to" : "This might be a move to"} {to}
        </p>
        <EngineBadge engine="rules" />
        {m.suggestionConfidence === "low" && <Badge tone="warning">Low confidence</Badge>}
      </div>
      <blockquote className="border-l-2 border-accent pl-3 text-sm">“{m.suggestionQuote}”</blockquote>
      {m.suggestionConfidence === "low" && <p className="text-xs text-text-muted">The wording is conditional or general. Read the message before you decide.</p>}
      <SuggestionButtons messageId={m.id} from={stage} to={m.suggestedStage} unsure={m.suggestionConfidence === "low"} today={today} />
    </div>
  );
}

function Body({ text }: { text: string }) {
  if (text.length <= LONG && text.split("\n").length <= 6) return <p className="text-sm whitespace-pre-wrap">{text}</p>;
  return (
    <details className="group text-sm">
      <summary className="flex min-h-11 list-none flex-col gap-1 [&::-webkit-details-marker]:hidden">
        <span className="line-clamp-2 text-text-muted group-open:hidden">{text.slice(0, LONG)}</span>
        <span className="py-1 font-semibold text-accent-strong">
          <span className="group-open:hidden">Show the full message</span>
          <span className="hidden group-open:inline">Hide the message</span>
        </span>
      </summary>
      <p className="whitespace-pre-wrap">{text}</p>
    </details>
  );
}
