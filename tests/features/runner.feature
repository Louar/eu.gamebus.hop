Feature: Play and replay the desert runner
  Scenario: The homepage keeps only the main poster title
    Given I open standalone Hop
    Then the extra homepage labels are absent

  Scenario: The desert scrolls opposite the obstacles
    Given I open standalone Hop
    When I start a run
    Then the backdrop drifts right as the first cactus moves left

  Scenario: Choose a mode and play on a phone
    Given I open the clap link on a phone
    Then clap is selected but editable
    When I choose tap and start
    Then the dinosaur is grounded with zero points
    When I tap the playfield
    Then the dinosaur jumps without requesting audio
    And the playfield fits the phone
    And another tap in midair boosts the dinosaur

  Scenario: A fresh keypress gives one midair jump and hidden tabs do not advance
    Given I open standalone Hop
    When I start a run
    And I hold Space and press Arrow Up in midair
    Then the dinosaur lands without another jump
    When I hide the game for ten seconds
    Then it resumes at the same obstacle
    When I let the next cactus hit me
    Then the result is 0 and replay has focus
    When I start a run
    Then the dinosaur is grounded with zero points

  Scenario: Denial leaves an unlocked player a choice
    Given I open the clap link on a phone
    When I start a run
    Then microphone denial offers retry
    When I choose tap and start
    Then the dinosaur is grounded with zero points

  Scenario: Dutch interface remains available under the deployment subpath
    Given I open standalone Hop
    When I select Dutch
    Then play and the page language are Dutch
