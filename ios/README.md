# KikikiKu Music — iOS playback prototype (0.1)

This is the first native iPhone test target, not a signed or distributed app.
It loads the same HTTPS service using a persistent WKWebView and Apple's public
inline-media and autoplay settings. It does not extract audio or modify the
NicoNico embedded player. The App Icon uses the existing rabbit logo.

## Build on macOS
1. Install Xcode and XcodeGen (brew install xcodegen).
2. From the repository root, run `bash ios/prepare.sh`.
3. Open `ios/KikikiKuMusic.xcodeproj`.
4. Choose your signing team and an iPhone, then Run. Enable Developer Mode if requested.
5. Simulator compile check: `xcodebuild -project ios/KikikiKuMusic.xcodeproj -scheme KikikiKuMusic -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build`.

Bundle ID (provisional): `io.github.4kikiki.kikikikumusic`.

## Real-device acceptance tests
- Search a song and start playback; check portrait player fits the screen.
- Queue at least three songs. Let the first and second finish without touching
  the screen; confirm that audio actually starts, not only the UI status.
- Minimize/expand and navigate to search/library without interrupting playback.
- Test screen lock, interruption by calls, and return from background.
- Confirm retry UI after network loss and the external NicoNico watch link.

## Not ready for distribution
Google OAuth must not run in an embedded WebView. The web app detects the
prototype's user agent and displays an explicit notice instead. Guest search
and playback can be tested; cloud account login requires a registered iOS OAuth
client, Google Sign-In SDK/system-browser flow, and verified server token
audience/nonce integration. Existing web authentication is unchanged.
Safari/Chrome login and local browser data are separate from WKWebView data.
No signing certificate or secret is stored in GitHub. The background audio
entitlement and WebKit settings are experimental until verified on iPhone.
App Store/TestFlight distribution and content rights/review requirements
must be checked before release.
