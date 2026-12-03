# Windows-only iOS distribution setup

The unsigned simulator and device builds passed in workflow run 47072705693.
The signed distribution workflow is prepared but has not been run. An App Store
IPA exported here is not directly sideloadable; upload to App Store Connect,
then use TestFlight for device testing and approved App Store distribution.

## Owner actions (Windows or iPhone)
1. Review App Store requirements and third-party content permissions before
   paying for Apple Developer Program membership. Enrollment is an owner-only
   identity/payment step. Individual accounts display the legal name publicly.
2. Enroll at https://developer.apple.com/programs/enroll/
3. Once active, create the explicit iOS App ID
   `io.github.4kikiki.kikikikumusic` in Certificates, Identifiers & Profiles.
   Create the corresponding App Store Connect app record.
4. In App Store Connect > Users and Access > Integrations > App Store Connect API,
   request API access if needed. Create a dedicated team key with the permissions
   needed for signing/provisioning and upload (Admin may be required).
   Keep the key private; never send it in chat or commit it.
5. GitHub repository Settings > Environments > New environment:
   `ios-distribution`. Restrict deployment branches to main. Review the exact
   release commit before running. Add environment secrets:
   APPLE_TEAM_ID, ASC_KEY_ID, ASC_ISSUER_ID, ASC_PRIVATE_KEY (complete .p8 contents).
   Configure approval protection if available and appropriate.
6. Actions > iOS signed distribution > Run workflow (main).
   Default exports a signed App Store IPA; enabling upload sends a build to
   App Store Connect. This workflow never submits for review or releases an app.
   If cloud signing fails, use the diagnostic log to configure distribution
   signing assets or a dedicated signing service; don't disable signing.

## Remaining release gates
- Real iPhone playback/queue transition/lock-screen tests.
- iOS Google authentication using a supported native/system flow and server
  validation; consider Sign in with Apple per App Review 4.8.
- Account deletion, privacy policy and privacy disclosures, moderation for
  public/shared user-created content.
- Verify NicoNico's permission for this streaming use, including external
  player visibility and background playback. Do not remove ads or extract media.
- App Review minimum functionality (not merely a repackaged website).
- App Store Connect metadata, age rating, review access and screenshots.
- Unlisted distribution requires separate approval and is not guaranteed.
  Request it only for a final app submitted for review, keep release manual.
- No undisclosed user-level analytics.

Owner credentials and signing materials are not present in this repository.
The workflow uses Apple's documented Xcode cloud signing flags and a manual
trigger. Signed export/upload is unverified until enrollment and configuration.
