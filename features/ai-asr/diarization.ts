/**
 * Speaker diarization capability surface.
 * Live pyannote / cloud diarization stays gated — fixture path is for tests and UI wiring.
 */

import { isApproved, requireApproval, type EnvMap } from "@/features/ai-video/adapters/approval";
import type { TranscriptionCue } from "./registry";

export type SpeakerSegment = {
  speakerId: string;
  speakerLabel: string;
  startSeconds: number;
  endSeconds: number;
};

export type DiarizationResult = {
  segments: SpeakerSegment[];
  providerId: string;
  honesty: string;
};

export type DiarizationProvider = {
  id: string;
  label: string;
  diarize(input: { audioPathOrUrl: string; cues?: TranscriptionCue[] }): Promise<DiarizationResult>;
};

/** Deterministic fixture diarization for approved local testing (no paid API). */
export function createFixtureDiarizationProvider(): DiarizationProvider {
  return {
    id: "fixture-diarization",
    label: "Fixture speaker diarization",
    async diarize(input) {
      const cues = input.cues || [];
      if (!cues.length) {
        return {
          providerId: "fixture-diarization",
          honesty: "Fixture diarization — not a live pyannote/cloud result.",
          segments: [
            { speakerId: "spk-a", speakerLabel: "Speaker A", startSeconds: 0, endSeconds: 5 },
            { speakerId: "spk-b", speakerLabel: "Speaker B", startSeconds: 5, endSeconds: 10 },
          ],
        };
      }
      return {
        providerId: "fixture-diarization",
        honesty: "Fixture diarization alternating speakers from transcript cues — not production ASR.",
        segments: cues.map((cue, index) => ({
          speakerId: index % 2 === 0 ? "spk-a" : "spk-b",
          speakerLabel: index % 2 === 0 ? "Speaker A" : "Speaker B",
          startSeconds: cue.startSeconds,
          endSeconds: cue.endSeconds,
        })),
      };
    },
  };
}

export function discoverDiarizationProvider(environment: EnvMap = process.env): DiarizationProvider | null {
  const kind = (environment.DIARIZATION_PROVIDER?.trim() || "").toLowerCase();
  if (kind === "fixture" || environment.ASR_PROVIDER?.trim()?.toLowerCase() === "fixture") {
    return {
      ...createFixtureDiarizationProvider(),
      async diarize(input) {
        requireApproval("ASR_PROVIDER_APPROVED", "Fixture diarization", environment);
        return createFixtureDiarizationProvider().diarize(input);
      },
    };
  }
  if (kind === "pyannote" || environment.PYANNOTE_HOME?.trim()) {
    return {
      id: "pyannote",
      label: "pyannote.audio",
      async diarize() {
        requireApproval("ASR_PROVIDER_APPROVED", "pyannote diarization", environment);
        throw new Error("pyannote home may be configured, but weights/runtime were not approved for load. No diarization ran.");
      },
    };
  }
  return null;
}

export function resolveDiarizationStatus(environment: EnvMap = process.env) {
  const provider = discoverDiarizationProvider(environment);
  if (!provider) {
    return {
      configured: false,
      providerId: null as string | null,
      message: "No diarization provider configured. Set DIARIZATION_PROVIDER=fixture for local tests or pyannote after approval.",
    };
  }
  if (!isApproved("ASR_PROVIDER_APPROVED", environment)) {
    return {
      configured: false,
      providerId: provider.id,
      message: `Diarization adapter "${provider.label}" is installed but ASR_PROVIDER_APPROVED is not true.`,
    };
  }
  return {
    configured: true,
    providerId: provider.id,
    message: `Diarization adapter "${provider.label}" is approved.`,
  };
}
