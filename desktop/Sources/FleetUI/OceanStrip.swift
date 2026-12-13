import AVFoundation
import AppKit
import Combine
import SwiftUI

/// Keep the ocean on its own video layer. A per-frame SwiftUI animation
/// would make the rest of Overview redraw with the water. — GPT-6.3 Astra
struct OceanStrip: NSViewRepresentable {
    let url: URL

    func makeNSView(context: Context) -> WaterView { WaterView(url: url) }
    func updateNSView(_ view: WaterView, context: Context) {}

    static func dismantleNSView(_ view: WaterView, coordinator: ()) {
        view.disconnect()
    }
}

final class WaterView: NSView {
    private let url: URL
    private var changes: AnyCancellable?
    private var loop: AVPlayerLooper?
    private let water = AVPlayerLayer()

    init(url: URL) {
        self.url = url
        super.init(frame: .zero)
        water.videoGravity = .resize
        layer = water
        wantsLayer = true
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError() }

    override func viewDidMoveToWindow() {
        super.viewDidMoveToWindow()
        disconnect()
        guard let window else { return }
        let center = NotificationCenter.default
        changes = Publishers.Merge3(
            center.publisher(for: NSWindow.didChangeOcclusionStateNotification)
                .filter { [weak window] in ($0.object as? NSWindow) === window },
            center.publisher(for: .NSProcessInfoPowerStateDidChange),
            center.publisher(for: ProcessInfo.thermalStateDidChangeNotification)
        )
        .receive(on: DispatchQueue.main)
        .sink { [weak self] _ in self?.refresh() }
        refresh()
    }

    override func viewDidHide() {
        super.viewDidHide()
        stop()
    }

    override func viewDidUnhide() {
        super.viewDidUnhide()
        refresh()
    }

    func disconnect() {
        changes = nil
        stop()
    }

    // A visible window on another display can be inactive. Use actual
    // coverage so a fully obscured window owns no decoder. — GPT-6.3 Astra
    private func refresh() {
        let process = ProcessInfo.processInfo
        let visible = changes != nil && window?.occlusionState.contains(.visible) == true && !isHiddenOrHasHiddenAncestor
        guard Self.permitsPlayback(visible: visible, lowPower: process.isLowPowerModeEnabled,
                                   thermal: process.thermalState) else {
            stop()
            return
        }
        guard loop == nil else { return }
        let player = AVQueuePlayer()
        player.isMuted = true
        player.preventsDisplaySleepDuringVideoPlayback = false
        player.allowsExternalPlayback = false
        loop = AVPlayerLooper(player: player, templateItem: AVPlayerItem(url: url))
        water.player = player
        player.play()
    }

    static func permitsPlayback(visible: Bool, lowPower: Bool, thermal: ProcessInfo.ThermalState) -> Bool {
        visible && !lowPower && (thermal == .nominal || thermal == .fair)
    }

    private func stop() {
        water.player?.pause()
        water.player = nil
        loop?.disableLooping()
        loop = nil
    }
}
