"use strict";

/**
 * Call Brain FSM — Manages conversation stages during a phone call.
 * 
 * Stages:
 * Greeting ➔ Verification ➔ Problem Understanding ➔ Clarification ➔ Resolution ➔ Confirmation ➔ Closing
 */

const STAGES = {
  GREETING: "Greeting",
  VERIFICATION: "Verification",
  PROBLEM_UNDERSTANDING: "Problem Understanding",
  CLARIFICATION: "Clarification",
  RESOLUTION: "Resolution",
  CONFIRMATION: "Confirmation",
  CLOSING: "Closing",
};

class CallPlanner {
  constructor(initialStage = STAGES.GREETING) {
    this.currentStage = initialStage;
    this.history = [];
    this.collectedInfo = {};
  }

  /**
   * Advances call state machine based on conversation context or user response.
   */
  transition(nextStage, reason = "") {
    if (Object.values(STAGES).includes(nextStage)) {
      this.history.push({ from: this.currentStage, to: nextStage, reason, timestamp: Date.now() });
      this.currentStage = nextStage;
    }
  }

  /**
   * Evaluates input to auto-advance conversation state.
   */
  evaluateTurn(userText, assistantText) {
    const text = String(userText || "").toLowerCase();

    switch (this.currentStage) {
      case STAGES.GREETING:
        this.transition(STAGES.PROBLEM_UNDERSTANDING, "Greeting acknowledged by user.");
        break;

      case STAGES.PROBLEM_UNDERSTANDING:
        if (text.includes("why") || text.includes("how") || text.length < 15) {
          this.transition(STAGES.CLARIFICATION, "User requested details.");
        } else {
          this.transition(STAGES.RESOLUTION, "Problem articulated clearly.");
        }
        break;

      case STAGES.CLARIFICATION:
        this.transition(STAGES.RESOLUTION, "Clarification provided.");
        break;

      case STAGES.RESOLUTION:
        if (text.includes("thanks") || text.includes("okay") || text.includes("got it") || text.includes("samajh")) {
          this.transition(STAGES.CONFIRMATION, "User confirmed resolution.");
        }
        break;

      case STAGES.CONFIRMATION:
        if (text.includes("yes") || text.includes("no") || text.includes("all good") || text.includes("ha")) {
          this.transition(STAGES.CLOSING, "Call conclusion reached.");
        }
        break;

      default:
        break;
    }

    return this.currentStage;
  }

  /**
   * Formats prompt context for the LLM based on current call stage.
   */
  getStageInstruction() {
    switch (this.currentStage) {
      case STAGES.GREETING:
        return "[CALL STAGE: Greeting] Warmly introduce yourself as Kamya and ask how you can help today.";
      case STAGES.PROBLEM_UNDERSTANDING:
        return "[CALL STAGE: Problem Understanding] Listen attentively and understand the caller's query or concern.";
      case STAGES.CLARIFICATION:
        return "[CALL STAGE: Clarification] Ask concise follow-up questions to clarify any ambiguities.";
      case STAGES.RESOLUTION:
        return "[CALL STAGE: Resolution] Provide clear, actionable advice or solution to the user's issue.";
      case STAGES.CONFIRMATION:
        return "[CALL STAGE: Confirmation] Confirm if the user's question was resolved or if they need anything else.";
      case STAGES.CLOSING:
        return "[CALL STAGE: Closing] Thank the user warmly and wish them a wonderful day.";
      default:
        return "";
    }
  }
}

module.exports = {
  STAGES,
  CallPlanner,
};
