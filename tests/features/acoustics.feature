@acoustics
Feature: Recognize acoustic onsets without microphone hardware
  Scenario Outline: The production worklet recognizes distinct onsets at the device sample rate
    When the browser renders the acoustic fixtures at <rate> Hz
    Then the worklet reports the expected clap counts without passing microphone sound through

    Examples:
      | rate  |
      | 44100 |
      | 48000 |

  Scenario: Only a fresh acoustic onset can jump in clap mode
    Given I start Hop with a controlled microphone
    When I use the keyboard and touch the clap playfield
    Then the dinosaur stays on the ground
    When the microphone plays a clap
    Then the dinosaur jumps
    When microphone capture is interrupted
    Then Hop pauses and releases its capture
    When I resume microphone play
    Then the recalibrated dinosaur can jump to a new clap

  Scenario: A distinct second clap boosts the airborne dinosaur
    Given I start Hop with a controlled microphone
    When the microphone plays a clap
    Then a second clap in midair lifts the dinosaur above its normal jump

  Scenario: A finished run cannot deliver a stale clap to its replay
    Given I start Hop with a controlled microphone
    When I advance to a clap-mode collision
    Then the microphone track and context are closed
    When I replay and deliver the old capture callback
    Then the dinosaur stays on the ground

  Scenario: Leaving the start flow releases a later microphone grant
    Given a microphone permission request is pending
    When I cancel before granting the microphone
    Then the late microphone track is stopped without starting the game
