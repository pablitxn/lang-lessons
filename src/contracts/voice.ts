import type { ExerciseContext, ExerciseIdentity, SentenceStage } from './curriculum';
import type { AssessmentBatch, AttemptRef, HintRequest, HintResult } from './evidence';

export type ProviderMode = 'mock' | 'openai-realtime';
export type VoiceState = 'offline' | 'connecting' | 'ready' | 'reconnecting' | 'error';
export interface VoiceConnectOptions {
  sessionId: string;
  /** Local media may prepare in parallel. Await the canonical segment before sending SDP. */
  segment?: import('./session').CallSegmentRef | Promise<import('./session').CallSegmentRef>;
  /** Abort on unmount, stop, mode change or session replacement. */
  signal: AbortSignal;
}
export interface LearnerInput extends ExerciseIdentity {
  inputId: string;
  kind: 'typed' | 'utterance';
  text: string;
  attempts: readonly AttemptRef[];
  /** Only real audio transport may supply this reference; text is not pronunciation. */
  utteranceId?: string;
}
export interface LearnerQuestion extends ExerciseIdentity { requestId: string; text: string }
interface VoiceEventBase { eventId: string; sessionId: string }
/** Adapter-owned capture receipt. Missing receipts cannot create sentence evidence. */
export interface SentenceAudioScope {
  capturedStage: SentenceStage;
  /** False after any stage transition, including returning to the captured stage. */
  eligible: boolean;
}
export type VoiceEvent = VoiceEventBase & (
  | { type: 'state'; state: VoiceState }
  | { type: 'microphone'; muted: boolean }
  | { type: 'response-pending'; count: number }
  | { type: 'transcription-pending'; count: number }
  | { type: 'presentation-hold'; id: string; held: boolean }
  | { type: 'speech'; speaker: 'learner' | 'assistant'; active: boolean }
  | { type: 'intent'; intent: 'question' | 'question-resolved' | 'practice' | 'pause' | 'stop' | 'change-mode' }
  | { type: 'transcript'; identity: ExerciseIdentity; utteranceId: string; text: string; final: boolean; uncertain: boolean; sentenceScope?: SentenceAudioScope }
  /** The assessor can already hear this item. Its display transcript may arrive later. */
  | { type: 'audio-committed'; identity: ExerciseIdentity; utteranceId: string; text: ''; final: true; uncertain: false; sentenceScope?: SentenceAudioScope }
  | { type: 'assessment'; batch: AssessmentBatch }
  | { type: 'hint'; hint: HintResult }
  | { type: 'feedback'; identity: ExerciseIdentity; text: string }
  | { type: 'error'; code: 'permission' | 'connection' | 'configuration' | 'provider' | 'invalid-event'; retryable: boolean; message: string }
  | { type: 'usage'; elapsedMs: number; inputTokens?: number; outputTokens?: number }
);
/** Provider messages are untrusted input. Validate JSON before emitting these events. */
export interface VoiceAdapter {
  readonly mode: ProviderMode;
  connect(options: VoiceConnectOptions): Promise<void>;
  setContext(context: ExerciseContext): void;
  submit(input: LearnerInput): Promise<void>;
  requestHint(request: HintRequest): Promise<void>;
  /** Cancel hint generation/playback after editing, an attempt or a stage change. */
  cancelPendingHints?(): void;
  /** Questions are conversational input, never oral assessment evidence. */
  askQuestion?(question: LearnerQuestion): Promise<void>;
  interrupt(): void;
  setMuted(muted: boolean): void;
  /** Idempotent; stop tracks, output audio, timers, fetches and data channels. */
  disconnect(): void;
  subscribe(listener: (event: VoiceEvent) => void): () => void;
}
/** A server exchanges SDP for the browser. Permanent API keys never enter client JS. */
export interface RealtimeSessionRequest { sdp: string }
export interface RealtimeSessionResponse { sdp: string; maxDurationSeconds: number; releaseToken: string; provider: 'live' }
