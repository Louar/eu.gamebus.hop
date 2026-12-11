Feature: Run inside a GameBus iframe
  Scenario Outline: Task lock outranks page collections and the link
    Given the host supplies a tap task <order> clap collections
    Then tap is locked
    Examples:
      | order  |
      | before |
      | after  |

  Scenario: A saved score updates the leaderboard without starting another run
    Given the showcase sends visible group members and their scores in a different order
    When I start a run
    And I clear 4 cacti
    And I let the next cactus hit me
    Then the host receives a create for 4
    When the showcase returns updated scores with the saved run
    Then the leaderboard shows the runner's new score of 4 at the correct rank
    And the result is 4 and replay has focus

  Scenario: Permission policy prevents clap capture in a locked task
    Given the host locks clap without delegating the microphone
    When I start a run
    Then microphone denial offers retry
    And the mode picker is absent
    When I start a run
    Then microphone denial offers retry

  Scenario: Invalid settings fall back without blocking first play
    Given a GameBus page sends invalid settings for a clap link
    Then clap is selected but editable
    And the mode warning is visible

  Scenario: Host roster and scores produce competition standings
    Given the showcase sends visible group members and their scores in a different order
    Then Noor and Sam tie on nine, Bo has zero and Alex is unplayed
    And no countdown is shown
    When the showcase refreshes the scores without visible members
    Then the ranked scores remain visible with participant numbers instead of names
    When the host sends an empty roster
    Then the empty standings are visible

  Scenario: The exclusive wave deadline does not end a run
    Given a GameBus page sends only a wave deadline
    Then only the countdown is visible
    When the host extends the deadline
    Then the countdown shows the revised time
    When I start a run
    And the wave expires during the run
    Then GameBus has received 0 creates
    When I let the next cactus hit me
    Then the result is 0 and replay has focus
    And GameBus has received 1 creates
    When the host clears collections
    Then no countdown is shown

  Scenario: A late acknowledgement belongs to the finished run
    Given the host supplies a tap task before clap collections
    When I start a run
    And I clear 4 cacti
    And I let the next cactus hit me
    Then the result is 4 and replay has focus
    When I start a run
    And the host acknowledges the first run
    And the host pushes refreshed standings while I am playing
    Then the dinosaur is grounded with zero points
    And GameBus has received 1 creates
    When I let the next cactus hit me
    Then the refreshed standings are visible
    When I select Dutch
    Then the previous result and standings stay visible in Dutch

  Scenario: Rapid replay, two collisions, and out-of-order receipts
    Given the host supplies a tap task before clap collections
    When I start a run
    And I clear 4 cacti
    Then GameBus has received 0 creates
    When I let the next cactus hit me
    Then the result is 4 and replay has focus
    And the host receives a create for 4
    When I start a run
    Then the dinosaur is grounded with zero points
    When the host pushes refreshed standings while I am playing
    And I let the next cactus hit me
    Then the result is 0 and replay has focus
    And the host receives a create for 0
    When the host rejects the newest write and acknowledges the oldest twice
    Then GameBus has received 2 creates
    And the refreshed standings are visible

  Scenario: Timeout and late receipt do not resubmit
    Given the host supplies a tap task after clap collections
    When I start a run
    And I let the next cactus hit me
    And the host acknowledges after timeout
    Then GameBus has received 1 creates
    And the result is 0 and replay has focus

  Scenario: An iframe sibling cannot change the locked configuration
    Given the host supplies a tap task before clap collections
    When a sibling on the trusted origin sends a clap task
    Then tap is locked
