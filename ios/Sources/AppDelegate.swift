import UIKit
import WebKit
import AVFoundation

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        let window = UIWindow(frame: UIScreen.main.bounds)
        window.rootViewController = MusicViewController()
        window.makeKeyAndVisible()
        self.window = window
        return true
    }
}

final class MusicViewController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private let startURL = URL(string: "https://4kikiki.github.io/kikikikiku-music/")!
    private let sky = UIColor(red: 137/255, green: 189/255, blue: 211/255, alpha: 1)
    private var webView: WKWebView!
    private let retryButton = UIButton(type: .system)
    private let loading = UIActivityIndicatorView(style: .medium)

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = sky
        // Playback prototype: use public WebKit media settings, without changing
        // NicoNico's player, extracting media or bypassing its access controls.
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.allowsPictureInPictureMediaPlayback = true
        config.allowsAirPlayForMediaPlayback = true
        config.applicationNameForUserAgent = "KikikiKuNative/0.1"
        webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.backgroundColor = sky
        webView.isOpaque = false
        webView.scrollView.backgroundColor = sky
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.bounces = false
        webView.allowsBackForwardNavigationGestures = false
        webView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(webView)
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: safe.topAnchor),
            webView.bottomAnchor.constraint(equalTo: safe.bottomAnchor),
            webView.leadingAnchor.constraint(equalTo: safe.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: safe.trailingAnchor)
        ])
        loading.color = UIColor(red: 41/255, green: 75/255, blue: 89/255, alpha: 1)
        loading.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(loading)
        NSLayoutConstraint.activate([loading.centerXAnchor.constraint(equalTo: view.centerXAnchor), loading.centerYAnchor.constraint(equalTo: view.centerYAnchor)])
        retryButton.setTitle("読み込み直す", for: .normal)
        retryButton.tintColor = .white
        retryButton.backgroundColor = sky
        retryButton.layer.cornerRadius = 12
        retryButton.contentEdgeInsets = UIEdgeInsets(top: 12, left: 20, bottom: 12, right: 20)
        retryButton.translatesAutoresizingMaskIntoConstraints = false
        retryButton.addTarget(self, action: #selector(reloadMusic), for: .touchUpInside)
        retryButton.isHidden = true
        view.addSubview(retryButton)
        NSLayoutConstraint.activate([retryButton.centerXAnchor.constraint(equalTo: view.centerXAnchor), retryButton.centerYAnchor.constraint(equalTo: view.centerYAnchor)])
        // Category alone does not activate audio or interrupt other apps.
        // Background playback remains an on-device test, not a guarantee.
        do { try AVAudioSession.sharedInstance().setCategory(.playback, mode: .default) }
        catch { print("Audio session category unavailable") }
        reloadMusic()
    }

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    @objc private func reloadMusic() {
        retryButton.isHidden = true
        loading.startAnimating()
        webView.load(URLRequest(url: startURL))
    }

    private func isAppPage(_ url: URL) -> Bool {
        url.scheme == "https" && url.host == startURL.host &&
        (url.path == "/kikikikiku-music" || url.path.hasPrefix("/kikikikiku-music/"))
    }

    private func openExternal(_ url: URL) {
        guard url.scheme == "https" || url.scheme == "http" else { return }
        UIApplication.shared.open(url)
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        // Allow the official embedded player and its normal subframe resources.
        if let frame = action.targetFrame, !frame.isMainFrame {
            decisionHandler(.allow)
            return
        }
        if isAppPage(url) {
            decisionHandler(.allow)
            return
        }
        // External links leave the app; arbitrary redirects must not replace it.
        decisionHandler(.cancel)
        if action.navigationType == .linkActivated { openExternal(url) }
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if action.targetFrame == nil, let url = action.request.url, action.navigationType == .linkActivated {
            if isAppPage(url) { webView.load(action.request) } else { openExternal(url) }
        }
        return nil
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        loading.stopAnimating()
        retryButton.isHidden = true
    }

    private func showRetry() {
        loading.stopAnimating()
        retryButton.isHidden = false
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { showRetry() }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { showRetry() }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { showRetry() }
}
