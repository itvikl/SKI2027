/** Lets any screen ask the assistant a question; the Assistant component listens and opens itself. */
export const ASK_EVENT = 'ski-ask'
export const askAssistant = (q: string) => dispatchEvent(new CustomEvent<string>(ASK_EVENT, {detail: q}))
