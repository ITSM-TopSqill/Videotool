import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  emptyDirectorSlots,
  nextMissingSlot,
  parseDirectorUtterance,
  processDirectorTurn,
  slotsToEditorFields,
} from "@/features/video-studio/director-chat";

describe("director-chat", () => {
  it("parses duration, aspect, and style from a free-form request", () => {
    const patch = parseDirectorUtterance("Make a real estate video 90 seconds vertical cinematic", emptyDirectorSlots());
    assert.equal(patch.durationSeconds, 90);
    assert.equal(patch.aspectRatio, "9:16");
    assert.equal(patch.visualStyle, "Cinematic");
    assert.ok(patch.topic?.toLowerCase().includes("real estate"));
  });

  it("asks for the next missing slot then reaches confirm", () => {
    let slots = emptyDirectorSlots();
    let awaiting = nextMissingSlot(slots);
    assert.equal(awaiting, "topic");

    let turn = processDirectorTurn({
      text: "Product launch teaser for our new blender",
      slots,
      phase: "idle",
      awaitingSlot: "topic",
    });
    slots = turn.slots;
    assert.equal(turn.awaitingSlot, "mode");

    turn = processDirectorTurn({
      text: "Text to Video",
      slots,
      phase: "collecting",
      awaitingSlot: "mode",
    });
    slots = turn.slots;
    assert.equal(turn.awaitingSlot, "duration");

    turn = processDirectorTurn({
      text: "30s",
      slots,
      phase: "collecting",
      awaitingSlot: "duration",
    });
    slots = turn.slots;
    assert.equal(slots.durationSeconds, 30);
    assert.equal(turn.awaitingSlot, "aspect");

    turn = processDirectorTurn({
      text: "9:16",
      slots,
      phase: "collecting",
      awaitingSlot: "aspect",
    });
    slots = turn.slots;
    assert.equal(turn.awaitingSlot, "style");

    turn = processDirectorTurn({
      text: "Energetic social",
      slots,
      phase: "collecting",
      awaitingSlot: "style",
    });
    slots = turn.slots;
    assert.equal(turn.awaitingSlot, "audience");

    turn = processDirectorTurn({
      text: "Skip",
      slots,
      phase: "collecting",
      awaitingSlot: "audience",
    });
    slots = turn.slots;
    assert.equal(turn.phase, "ready");
    assert.equal(turn.awaitingSlot, "confirm");
    assert.equal(turn.shouldGenerate, false);

    turn = processDirectorTurn({
      text: "Yes, generate",
      slots,
      phase: "ready",
      awaitingSlot: "confirm",
    });
    assert.equal(turn.shouldGenerate, true);
    const fields = slotsToEditorFields(turn.slots);
    assert.equal(fields.durationSeconds, 30);
    assert.equal(fields.aspectRatio, "9:16");
    assert.equal(fields.hubMode, "text");
  });

  it("detects script mode from howto language", () => {
    const patch = parseDirectorUtterance("How-to explainer script for onboarding", emptyDirectorSlots());
    assert.equal(patch.mode, "script");
  });
});
