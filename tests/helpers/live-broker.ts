import type { LiveAssessment } from '../../server/live-assessment';

/** Synthetic HTTP answer and assessment channel. Neither opens a provider connection. */
export function liveAnswer(id = 'live_fixture', sdp = 'v=0\r\nfixture-answer') {
  return Response.json({ session: { id }, transport: { type: 'webrtc', sdp } }, { status: 201 });
}
export function mockAssessment(): LiveAssessment {
  return { send: () => false, subscribe(response) { response.writeHead(503).end(); }, stop() {} };
}
