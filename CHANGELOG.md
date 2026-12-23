# Changelog

All notable changes are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/). No release has been tagged yet.

## [Unreleased]

### Added

- Saathi, a conversational front door to the agent chain, documented in the README (#107).
- Repository standards: security policy, contributing guide, code of conduct, issue
  templates, Dependabot, `.editorconfig`.

### Changed

- Carbon credits are smaller and stricter. Biochar is credited up to what the lot's dry
  matter could yield (across all batches of one match), a kiln at or below 450 °C uses
  the lower IPCC permanence, mixed feedstock uses the lowest IPCC carbon content, and
  the debits now include returning the biochar to the field and the kiln's start-up
  gas. Credits round down and debits round up. A batch that nets zero or less is
  refused, and so are non-finite inputs. See `docs/CARBON-METHOD.md`.

### Fixed

- After a matching round the map frames that round's routes and rings the selected
  route's ends, so routes are readable at any zoom (#108).
