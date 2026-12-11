import AppKit
import Security
import UniformTypeIdentifiers
@preconcurrency import WebKit

let keychainService = "com.marginalia.reader.api"

func handleKeychain(_ arguments: [String]) -> Never {
    guard arguments.count == 4 else { exit(2) }

    let query: [String: Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: keychainService,
        kSecAttrAccount as String: arguments[3],
    ]
    switch arguments[2] {
    case "read":
        var request = query
        request[kSecReturnData as String] = true
        request[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        let result = SecItemCopyMatching(request as CFDictionary, &item)
        if result == errSecSuccess, let data = item as? Data {
            FileHandle.standardOutput.write(data)
        }
        exit(result == errSecSuccess || result == errSecItemNotFound ? 0 : 1)
    case "write":
        let data = FileHandle.standardInput.readDataToEndOfFile()
        guard !data.isEmpty, data.count <= 80_000 else { exit(2) }
        let fields = [kSecValueData as String: data]
        var result = SecItemUpdate(query as CFDictionary, fields as CFDictionary)
        if result == errSecItemNotFound {
            var item = query
            item[kSecValueData as String] = data
            item[kSecAttrLabel as String] = "Marginalia API Key"
            result = SecItemAdd(item as CFDictionary, nil)
        }
        exit(result == errSecSuccess ? 0 : 1)
    case "remove":
        let result = SecItemDelete(query as CFDictionary)
        exit(result == errSecSuccess || result == errSecItemNotFound ? 0 : 1)
    default:
        exit(2)
    }
}

if CommandLine.arguments.dropFirst().first == "--keychain" {
    handleKeychain(CommandLine.arguments)
}

final class ReaderApp: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    private var window: NSWindow?
    private var webView: WKWebView?
    private var origin: URL?
    private var service: Process?
    private var serviceOutput: Pipe?
    private var didQuit = false
    private let token = UUID().uuidString + UUID().uuidString

    func applicationDidFinishLaunching(_ notification: Notification) {
        installMenu()
        let configuration = WKWebViewConfiguration()
        if ProcessInfo.processInfo.environment["MARGINALIA_SMOKE_TEST"] == "1" {
            configuration.websiteDataStore = .nonPersistent()
            configuration.userContentController.addUserScript(WKUserScript(
                source: "window.marginaliaErrors=[]; window.addEventListener('error', e => window.marginaliaErrors.push(e.message || e.target?.src || 'error'), true); window.addEventListener('unhandledrejection', e => window.marginaliaErrors.push(String(e.reason)));",
                injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        let web = WKWebView(frame: .zero, configuration: configuration)
        web.navigationDelegate = self
        web.uiDelegate = self
        let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1250, height: 850),
                              styleMask: [.titled, .closable, .miniaturizable, .resizable],
                              backing: .buffered, defer: false)
        window.title = "Marginalia"
        window.minSize = NSSize(width: 390, height: 480)
        window.contentView = web
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        self.window = window
        self.webView = web
        startService()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        true
    }

    func applicationWillTerminate(_ notification: Notification) {
        didQuit = true
        serviceOutput?.fileHandleForReading.readabilityHandler = nil
        if let service, service.isRunning {
            service.terminate()
        }
    }

    private func startService() {
        guard let resources = Bundle.main.resourceURL, let executable = Bundle.main.executableURL else {
            fail("Marginalia could not find its application resources.")
            return
        }
        let fileManager = FileManager.default
        do {
            let defaultDirectory = try fileManager.url(for: .applicationSupportDirectory, in: .userDomainMask,
                                                       appropriateFor: nil, create: true)
                .appendingPathComponent("Marginalia", isDirectory: true)
            var environment = ProcessInfo.processInfo.environment
            let data = environment["MARGINALIA_DATA_DIR"].map { URL(fileURLWithPath: $0) } ?? defaultDirectory
            try fileManager.createDirectory(at: data, withIntermediateDirectories: true,
                                            attributes: [.posixPermissions: 0o700])
            environment["MARGINALIA_DATA_DIR"] = data.path
            environment["MARGINALIA_DESKTOP_TOKEN"] = token
            environment["MARGINALIA_KEYCHAIN_HELPER"] = executable.path
            let process = Process()
            process.executableURL = resources.appendingPathComponent("service/marginalia-service")
            process.currentDirectoryURL = data
            process.environment = environment
            let output = Pipe()
            process.standardOutput = output
            output.fileHandleForReading.readabilityHandler = { [weak self] handle in
                let data = handle.availableData
                guard !data.isEmpty, let line = String(data: data, encoding: .utf8),
                      let port = Int(line.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: "READY:", with: ""))
                else { return }
                DispatchQueue.main.async { self?.loadReader(port: port) }
            }
            process.terminationHandler = { [weak self] process in
                DispatchQueue.main.async {
                    guard let self, !self.didQuit else { return }
                    self.fail("Marginalia’s local service closed (\(process.terminationStatus)).")
                }
            }
            self.service = process
            self.serviceOutput = output
            try process.run()
        } catch {
            fail(error.localizedDescription)
        }
    }

    private func loadReader(port: Int) {
        guard let base = URL(string: "http://127.0.0.1:\(port)") else { return }
        origin = base
        var request = URLRequest(url: base.appendingPathComponent("desktop/start"))
        request.setValue(token, forHTTPHeaderField: "X-Marginalia-Desktop")
        webView?.load(request)
    }

    private func fail(_ message: String) {
        if ProcessInfo.processInfo.environment["MARGINALIA_SMOKE_TEST"] == "1" {
            FileHandle.standardError.write(Data(message.utf8))
            NSApp.terminate(nil)
            return
        }
        let alert = NSAlert()
        alert.messageText = "Marginalia"
        alert.informativeText = message
        alert.alertStyle = .warning
        alert.addButton(withTitle: "Quit / 退出")
        alert.runModal()
        NSApp.terminate(nil)
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if action.shouldPerformDownload {
            decisionHandler(.download)
            return
        }
        guard let url = action.request.url, let origin,
              url.scheme == origin.scheme, url.host == origin.host, url.port == origin.port else {
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url, url.scheme == "https", url.host == "github.com",
           url.path == "/hwqruc/marginalia-reader" || url.path.hasPrefix("/hwqruc/marginalia-reader/") {
            NSWorkspace.shared.open(url)
        }
        return nil
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        guard frame.isMainFrame, let window else { completionHandler(nil); return }
        let panel = NSOpenPanel()
        panel.canChooseFiles = true
        panel.canChooseDirectories = false
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.allowedContentTypes = [.pdf, .png, .jpeg]
        panel.beginSheetModal(for: window) { response in
            completionHandler(response == .OK ? panel.urls : nil)
        }
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String,
                  completionHandler: @escaping (URL?) -> Void) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = suggestedFilename
        guard let window else { completionHandler(nil); return }
        panel.beginSheetModal(for: window) { answer in
            completionHandler(answer == .OK ? panel.url : nil)
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if ProcessInfo.processInfo.environment["MARGINALIA_SMOKE_TEST"] == "1" {
            DispatchQueue.main.asyncAfter(deadline: .now() + 4) {
                webView.callAsyncJavaScript("""
                    const home = !!document.querySelector('.home-surface');
                    if (home) document.querySelector('.home-intro .primary')?.click();
                    for (let step=0; step<100 && !document.querySelector('.paper canvas[data-rendered=true]'); step++) {
                      await new Promise(resolve=>setTimeout(resolve,100));
                    }
                    const result = {
                      home,
                      title: document.title,
                      reader: !!document.querySelector('.paper canvas[data-rendered=true]'),
                      text: !!document.querySelector('.textLayer span'),
                      pageNotice: document.querySelector('.page-notice')?.textContent || '',
                      folder: !!document.querySelector('button[aria-label="New folder"],button[aria-label="新建文件夹"]'),
                      workspaces: []
                    };
                    for (const [key, selector] of [['map','.map-workspace'],['questions','.question-workspace'],['evidence','.evidence-workspace']]) {
                      document.querySelector('.workspace-nav .' + key)?.click();
                      for (let step=0; step<30 && !document.querySelector(selector); step++) {
                        await new Promise(resolve=>setTimeout(resolve,75));
                      }
                      if (document.querySelector(selector)) result.workspaces.push(key);
                    }
                    const studio = document.querySelector('button[aria-label="Research Studio"],button[aria-label="研究工作台"]');
                    studio?.click();
                    for (let step=0; step<35 && !document.querySelector('.studio-shell'); step++) {
                      await new Promise(resolve=>setTimeout(resolve,75));
                    }
                    result.studio=!!document.querySelector('.studio-shell');
                    result.errors=window.marginaliaErrors;
                    return JSON.stringify(result);
                    """, arguments: [:], in: nil, in: .page) { outcome in
                        switch outcome {
                        case .success(let result): print(result)
                        case .failure(let error): print(error.localizedDescription)
                        }
                        fflush(stdout)
                        NSApp.terminate(nil)
                    }
            }
        }
    }

    private func installMenu() {
        let menu = NSMenu()
        let appItem = NSMenuItem()
        menu.addItem(appItem)
        let appMenu = NSMenu()
        appItem.submenu = appMenu
        appMenu.addItem(withTitle: "Quit Marginalia", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let editItem = NSMenuItem()
        menu.addItem(editItem)
        let editMenu = NSMenu(title: "Edit")
        editItem.submenu = editMenu
        for (title, action, key) in [("Undo","undo:","z"),("Cut","cut:","x"),("Copy","copy:","c"),
                                     ("Paste","paste:","v"),("Select All","selectAll:","a")] {
            editMenu.addItem(withTitle: title, action: Selector(action), keyEquivalent: key)
        }
        NSApp.mainMenu = menu
    }
}

let app = NSApplication.shared
let delegate = ReaderApp()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
