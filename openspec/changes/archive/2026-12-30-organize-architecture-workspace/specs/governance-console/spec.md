## ADDED Requirements

### Requirement: Current and historical architecture
Web SHALL separate current architecture from historical records and remove standalone ADR controls without changing existing ADR files or links.

#### Scenario: Browse architecture
- **WHEN** the architecture page loads
- **THEN** show the explicitly configured valid overview first, keep other current files readable, and show history collapsed only if records exist

#### Scenario: Missing overview
- **WHEN** no valid overview is configured
- **THEN** explain how to configure it and do not pick a substitute automatically

### Requirement: Repository architecture prompt
Web SHALL display a copyable architecture prompt and support previewed project-level edits and restoring the built-in text.

#### Scenario: Use the default
- **WHEN** no customization exists and the dialog opens
- **THEN** show the built-in prompt without writing a file or calling a model

#### Scenario: Save or restore
- **WHEN** the user confirms a valid, current preview
- **THEN** save the setting under the configured OpenSpec root, preserve other keys, and reject stale previews
