import type { LiveAssessment } from '../../server/live-assessment';

/** Synthetic HTTP answer and assessment channel. Neither opens a provider connection. */
export function liveAnswer(id = 'live_fixture', sdp = 'v=0\r\nfixture-answer') {
  return Response.json({ session: { id }, transport: { type: 'webrtc', sdp } }, { status: 201 });
}
export function mockAssessment(): LiveAssessment {
  return { send: () => false, subscribe(response) { response.writeHead(503).end(); }, stop() {} };
}

export const liveStarted = JSON.stringify({ type: 'session.started', session: { id: 'live_fixture', model: 'gpt-live-1.2' } });

/** The browser receives assessment events independently of the Live data channel. */
export function assessmentStream() {
  let stream: ReadableStreamDefaultController<Uint8Array>;
  const requests: { requestId: string; acceptedTranslation?: string }[] = [];
  return {
    requests,
    handle(url: string | URL | Request, init?: RequestInit) {
      if (String(url).endsWith('/events')) return new Response(new ReadableStream<Uint8Array>({ start(controller) {
        stream = controller;
        init!.signal!.addEventListener('abort', () => controller.close(), { once: true });
      } }));
      if (String(url).endsWith('/assessment')) {
        requests.push(JSON.parse(String(init?.body)).message);
        return Response.json({ accepted: true }, { status: 202 });
      }
    },
    async receive(event: object) {
      stream.enqueue(new TextEncoder().encode(JSON.stringify(event) + '\n'));
      await new Promise(resolve => setImmediate(resolve));
    },
  };
}
