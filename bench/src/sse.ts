// Server-sent events over fetch. Only what the switchboard sends: id, data, retry and comments.

export interface SseMessage {
  id?: string;
  event: string;
  data: string;
}

export async function* parseSse(body: AsyncIterable<Uint8Array>): AsyncGenerator<SseMessage> {
  const decoder = new TextDecoder();
  let buf = '';
  let id: string | undefined;
  let event = 'message';
  let data: string[] = [];

  const lines = function* (final: boolean): Generator<string> {
    for (;;) {
      const m = /\r\n|\r|\n/.exec(buf);
      // A lone \r at the end may be the first half of \r\n still in flight.
      if (!m || (!final && m[0] === '\r' && m.index === buf.length - 1)) return;
      yield buf.slice(0, m.index);
      buf = buf.slice(m.index + m[0].length);
    }
  };

  const take = function* (line: string): Generator<SseMessage> {
    if (line === '') {
      if (data.length) yield { ...(id === undefined ? {} : { id }), event, data: data.join('\n') };
      event = 'message';
      data = [];
      return;
    }
    if (line.startsWith(':')) return;
    const i = line.indexOf(':');
    const field = i < 0 ? line : line.slice(0, i);
    let value = i < 0 ? '' : line.slice(i + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    if (field === 'data') data.push(value);
    else if (field === 'event') event = value;
    else if (field === 'id' && !value.includes('\0')) id = value;
  };

  for await (const chunk of body) {
    buf += decoder.decode(chunk, { stream: true });
    for (const line of lines(false)) yield* take(line);
  }
  buf += decoder.decode();
  for (const line of lines(true)) yield* take(line);
}
