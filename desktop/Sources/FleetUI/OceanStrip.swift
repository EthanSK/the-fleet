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
        // AppKit tells us when other windows cover this one. Losing keyboard
        // focus on another screen must not freeze a visible ocean. — GPT-6.3 Astra
        changes = Publishers.MergeMany([
            NSWindow.didChangeOcclusionStateNotification,
            NSWindow.didMiniaturizeNotification,
            NSWindow.didDeminiaturizeNotification
        ].map { NotificationCenter.default.publisher(for: $0, object: window) })
        .receive(on: DispatchQueue.main)
        .sink { [weak self] _ in self?.refresh() }
        refresh()
    }

    override func viewDidHide() {
        super.viewDidHide()
        water.player?.pause()
    }

    override func viewDidUnhide() {
        super.viewDidUnhide()
        refresh()
    }

    func disconnect() {
        changes = nil
        water.player?.pause()
        water.player = nil
        loop?.disableLooping()
        loop = nil
    }

    private func refresh() {
        let showing = changes != nil && window?.occlusionState.contains(.visible) == true
            && window?.isMiniaturized == false && !isHiddenOrHasHiddenAncestor
        updatePlayback(visible: showing)
    }

    // Keep the same playhead while covered. Leaving Overview dismantles the
    // view and frees the queue. FleetHorizon handles Reduce Motion. — GPT-6.3 Astra
    func updatePlayback(visible: Bool) {
        guard visible else {
            water.player?.pause()
            return
        }
        if let player = water.player {
            if player.rate == 0 { player.play() }
            return
        }
        let player = AVQueuePlayer()
        player.isMuted = true
        player.preventsDisplaySleepDuringVideoPlayback = false
        player.allowsExternalPlayback = false
        loop = AVPlayerLooper(player: player, templateItem: AVPlayerItem(url: url))
        water.player = player
        player.play()
    }
}
