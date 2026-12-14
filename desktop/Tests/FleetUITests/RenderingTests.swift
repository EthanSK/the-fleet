// Headless rendering of the real views with the service's data shapes, in
// light and dark appearance and at narrow and wide sizes. This proves the view
// bodies evaluate and draw for every worker condition; physical window checks
// (focus, hover, sheets, resizing) remain a manual step.

import XCTest
import SwiftUI
import ImageIO
import AVFoundation
@testable import FleetUI
@testable import FleetKit

@MainActor
final class RenderingTests: XCTestCase {
    /// Screens lay out inline here: ImageRenderer can't draw AppKit-backed scroll views.
    private func render<V: View>(_ view: V, width: CGFloat, scheme: ColorScheme, file: StaticString = #filePath, line: UInt = #line) -> CGImage? {
        let renderer = ImageRenderer(content: view.frame(width: width).padding(12).background(Color(nsColor: .windowBackgroundColor))
            .environment(\.colorScheme, scheme).environment(\.fleetInlineScroll, true))
        renderer.scale = 1
        let image = renderer.cgImage
        XCTAssertNotNil(image, "renders", file: file, line: line)
        if let image {
            XCTAssertGreaterThanOrEqual(CGFloat(image.width), width, file: file, line: line)
            XCTAssertTrue(hasInk(image), "draws something visible", file: file, line: line)
        }
        return image
    }

    /// True when some pixel differs from the first pixel, so content was drawn over the background.
    private func hasInk(_ image: CGImage) -> Bool {
        let width = image.width, height = image.height
        var pixels = [UInt8](repeating: 0, count: width * height * 4)
        guard let context = CGContext(data: &pixels, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width * 4,
                                      space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return false }
        context.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
        let first = Array(pixels[0..<4])
        return stride(from: 0, to: pixels.count, by: 4 * 7).contains { Array(pixels[$0..<$0 + 4]) != first }
    }

    private func loadedStore() async throws -> FleetStore {
        let api = FakeFleetAPI()
        api.setHealth(version: "0.3.0")
        api.operationsList = [UIFixture.operation("aaaaaaaaaaaaaaaaaaaaaaaa")]
        let preferences = FleetPreferences(defaults: UserDefaults(suiteName: "fleet-render-\(UUID().uuidString)")!)
        let store = FleetStore(preferences: preferences, discovery: FleetDiscovery(userHome: NSTemporaryDirectory(), environment: [:]), makeClient: { _ in api })
        await store.refreshHealth()
        try await store.loadConfiguration()
        try await store.loadState(fresh: false)
        try await store.loadOperations()
        try await store.loadRuns()
        return store
    }

    func testRunningLampUsesOneOpacityAnimationAndStopsOnRemoval() throws {
        let view = NSView(frame: NSRect(x: 0, y: 0, width: 9, height: 9))
        view.layer = CALayer()
        view.wantsLayer = true
        let layer = try XCTUnwrap(view.layer)
        let lamp = RunningLamp(color: .blue, size: 9)
        for _ in 0..<3 { lamp.configure(layer, tint: NSColor.blue.cgColor) }
        XCTAssertEqual(layer.animationKeys(), ["pulse"])
        let pulse = try XCTUnwrap(layer.animation(forKey: "pulse") as? CABasicAnimation)
        XCTAssertEqual(pulse.keyPath, "opacity")
        XCTAssertTrue(pulse.autoreverses)
        XCTAssertEqual(pulse.duration, 1.1)
        RunningLamp.dismantleNSView(view, coordinator: ())
        XCTAssertNil(layer.animation(forKey: "pulse"))
    }

    private func ship(_ id: String, _ kind: DeviceKind) -> WorkerItem {
        WorkerItem(id: id, settings: nil, observation: nil,
                   status: WorkerStatus(condition: .available, detail: nil, job: nil, reservation: nil),
                   kind: kind, isDefault: false)
    }

    func testExistingFleetKeepsTheOriginalThreePortraits() {
        let devices: [String: DeviceKind] = ["west": .macMini, "east": .macMini, "deck": .macBook]
        let saved = ShipDesign.assign(devices, previous: nil)
        XCTAssertEqual(saved, ["west": "ironclad", "east": "cutter", "deck": "galleon"])
        XCTAssertEqual(ShipDesign.assign(["desk": .macMini, "laptop": .macBook, "pc": .linux], previous: nil),
                       ["desk": "cutter", "laptop": "galleon", "pc": "ironclad"])
    }

    func testNewShipsDrawWithoutReplacementAndKeepTheirPortrait() throws {
        var devices: [String: DeviceKind] = [:]
        var saved: [String: String] = [:]
        for n in 1...61 {
            devices["ship-\(n)"] = .macMini
            let next = ShipDesign.assign(devices, previous: saved)
            XCTAssertTrue(saved.allSatisfy { next[$0.key] == $0.value })
            XCTAssertEqual(Set(next.values).count, min(n, 30))
            let counts = Dictionary(grouping: next.values, by: { $0 }).mapValues(\.count)
            XCTAssertLessThanOrEqual(try XCTUnwrap(counts.values.max()), (n + 29) / 30)
            saved = next
        }
        let entries = devices.mapValues { _ in DeviceKind.linux }
        XCTAssertEqual(ShipDesign.assign(entries, previous: saved), saved)
    }

    func testPortraitsSurviveRelaunchAndRemovalIsScopedToOneHome() throws {
        let suite = "fleet-ships-\(UUID().uuidString)"
        let defaults = try XCTUnwrap(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let prefs = FleetPreferences(defaults: defaults)
        prefs.assignShips([:], home: "first")
        XCTAssertEqual(prefs.ships["first"], [:])
        prefs.assignShips(["same": .linux, "other": .linux], home: "first")
        prefs.assignShips(["same": .macMini], home: "second")
        let restored = FleetPreferences(defaults: defaults)
        XCTAssertEqual(restored.ships, prefs.ships)
        restored.assignShips(["other": .macBook], home: "first")
        XCTAssertNil(restored.ships["first"]?["same"])
        XCTAssertEqual(restored.ships["first"]?["other"], prefs.ships["first"]?["other"])
        XCTAssertEqual(restored.ships["second"]?["same"], "cutter")
    }

    func testNewAssignmentsReplaceRemovedAndInvalidPortraits() {
        let devices: [String: DeviceKind] = ["one": .mac, "two": .mac]
        let next = ShipDesign.assign(devices, previous: ["one": "crown", "two": "unknown", "old": "raven"])
        XCTAssertEqual(next["one"], "crown")
        XCTAssertNotEqual(next["two"], "crown")
        XCTAssertNotNil(next["two"].flatMap(ShipDesign.init(rawValue:)))
        XCTAssertNil(next["old"])
    }

    func testChartArtAndShipIcons() throws {
        XCTAssertTrue(ChartArt.isComplete)
        let horizon = try XCTUnwrap(ChartArt.horizon?.representations.first)
        XCTAssertEqual(horizon.pixelsWide, 3 * horizon.pixelsHigh)
        let sheet = try XCTUnwrap(ChartArt.ships?.representations.first)
        XCTAssertEqual(sheet.pixelsWide * 5, 6 * sheet.pixelsHigh)
        XCTAssertTrue(sheet.hasAlpha)
        XCTAssertEqual(ShipDesign.allCases.count, 30)
        var distinct = Set<Data>()
        for design in ShipDesign.allCases {
            var worker = ship("test", .macMini)
            worker.alternateShip = design
            let image = try XCTUnwrap(ShipIcon.portrait(worker.ship))
            XCTAssertTrue(ShipIcon.portrait(design) === image)
            XCTAssertEqual(image.representations.map(\.pixelsWide).sorted(), [40, 64, 80, 96, 128, 192, 256])
            for size in ShipIcon.Size.allCases {
                let renderer = ImageRenderer(content: ShipIcon(worker: worker, size: size))
                renderer.scale = 1
                let rendered = try XCTUnwrap(renderer.cgImage)
                XCTAssertEqual(rendered.width, size.rawValue)
                XCTAssertEqual(rendered.height, size.rawValue)
                XCTAssertTrue(hasInk(rendered))
                let bitmap = NSBitmapImageRep(cgImage: rendered)
                if size == .sidebar { distinct.insert(try XCTUnwrap(bitmap.representation(using: .png, properties: [:]))) }
                XCTAssertLessThan(try XCTUnwrap(bitmap.colorAt(x: 0, y: 0)).alphaComponent, 0.05)
                // Twin hulls, rigging and flippers leave gaps. Measure how much of
                // each axis the ship spans rather than sampling one point on a hull.
                var bounds = CGRect.null
                for y in 0..<rendered.height {
                    for x in 0..<rendered.width where (bitmap.colorAt(x: x, y: y)?.alphaComponent ?? 0) >= 0.5 {
                        bounds = bounds.union(CGRect(x: x, y: y, width: 1, height: 1))
                    }
                }
                XCTAssertGreaterThanOrEqual(bounds.width, CGFloat(rendered.width) * 0.75, design.rawValue)
                XCTAssertGreaterThanOrEqual(bounds.height, CGFloat(rendered.height) * 0.75, design.rawValue)
            }
        }
        XCTAssertEqual(distinct.count, 30)
    }

    func testOceanStripMatchesTheBottomHalfOfTheSunsetAndHasNoAudio() async throws {
        let url = try XCTUnwrap(ChartArt.ocean)
        XCTAssertTrue(url.isFileURL)
        let asset = AVURLAsset(url: url)
        let tracks = try await asset.load(.tracks)
        XCTAssertEqual(tracks.map(\.mediaType), [.video])
        let track = try XCTUnwrap(tracks.first)
        let size = try await track.load(.naturalSize)
        let rate = try await track.load(.nominalFrameRate)
        let duration = try await asset.load(.duration)
        XCTAssertEqual(size.width, size.height * 6)
        XCTAssertEqual(rate, 24)
        XCTAssertEqual(duration.seconds, 18, accuracy: 0.01)
    }

    func testOceanPausesAndReusesTheSamePlayerUntilOverviewCloses() throws {
        let view = WaterView(url: try XCTUnwrap(ChartArt.ocean))
        let layer = try XCTUnwrap(view.layer as? AVPlayerLayer)
        view.updatePlayback(visible: false)
        XCTAssertNil(layer.player)
        view.updatePlayback(visible: true)
        let original = try XCTUnwrap(layer.player)
        for _ in 0..<3 {
            view.updatePlayback(visible: true)
            XCTAssertTrue(layer.player === original)
            XCTAssertEqual(original.rate, 1)
            view.updatePlayback(visible: false)
            XCTAssertEqual(original.rate, 0)
            XCTAssertTrue(layer.player === original)
        }
        view.updatePlayback(visible: true)
        view.disconnect()
        XCTAssertNil(layer.player)
        XCTAssertEqual(original.rate, 0)
    }

    func testOceanOffWindowDoesNotStartADecoder() throws {
        let view = WaterView(url: try XCTUnwrap(ChartArt.ocean))
        let layer = try XCTUnwrap(view.layer as? AVPlayerLayer)
        view.viewDidUnhide()
        XCTAssertNil(layer.player)
        OceanStrip.dismantleNSView(view, coordinator: ())
        XCTAssertNil(layer.player)
    }

    func testOceanReachesBothTopCornersAndFadesIntoTheChart() throws {
        for width in [440, 920, 1720] {
            let renderer = ImageRenderer(content: FleetHorizon().frame(width: CGFloat(width)))
            let image = try XCTUnwrap(renderer.cgImage)
            XCTAssertEqual(image.width, width)
            XCTAssertEqual(image.height, 194)
            let pixels = NSBitmapImageRep(cgImage: image)
            for x in [0, width / 2, width - 1] {
                let sky = try XCTUnwrap(pixels.colorAt(x: x, y: 0))
                let water = try XCTUnwrap(pixels.colorAt(x: x, y: image.height * 89 / 100))
                let edge = try XCTUnwrap(pixels.colorAt(x: x, y: image.height - 1))
                XCTAssertGreaterThan(sky.alphaComponent, 0.98)
                XCTAssertTrue((0.25...0.75).contains(water.alphaComponent), "\(width)px at \(x), opacity \(water.alphaComponent)")
                XCTAssertEqual(edge.alphaComponent, 0)
            }
        }
    }

    func testOceanOverviewFitsNarrowAndWideWindows() async throws {
        let store = try await loadedStore()
        for width: CGFloat in [440, 680, 930, 1280] {
            for scheme: ColorScheme in [.light, .dark] {
                let image = try XCTUnwrap(render(OverviewView(store: store), width: width, scheme: scheme))
                XCTAssertEqual(image.width, Int(width) + 24)
            }
        }
    }

    func testEveryWorkerConditionRendersOnItsFaceplate() throws {
        let health = WorkerHealth(os: "Darwin", host: "desk-host", model: "Mac16,10", cpuBrand: "Apple M4", osVersion: "26.1", diskFreeBytes: 3e9,
                                  memTotalBytes: 17_179_869_184, memAvailableBytes: 2e9, memPressureLevel: 4, cpuCount: 10, loadAverage: [12.6, 8, 4])
        let healthJSON = String(decoding: try JSONEncoder().encode(health), as: UTF8.self)
        let observation = decode(WorkerObservation.self, #"{"id":"desk","aliases":[],"observedAt":"2026-11-01T22:00:00.000Z","available":false,"reasons":["Not enough free disk"],"warnings":["desk is under critical memory pressure"],"health":\#(healthJSON)}"#)
        let limits = decode(WorkerLimits.self, UIFixture.limits)
        for condition in WorkerCondition.allCases {
            let job = condition == .running ? CurrentJob(label: "example/test", jobID: "job", startedAt: Date().addingTimeInterval(-75), owner: "The Fleet app", operationID: "a", orphaned: false) : nil
            let worker = WorkerItem(id: "desk", settings: nil, observation: observation, status: WorkerStatus(condition: condition, detail: "Detail for \(condition.title)", job: job, reservation: nil),
                                    kind: .macMini, isDefault: condition == .available)
            let card = DeviceCard(worker: worker, limits: limits, now: { Date() })
            _ = render(card, width: 320, scheme: .light)
            _ = render(card, width: 520, scheme: .dark)
            _ = render(DeviceCard(worker: WorkerItem(id: "desk", settings: nil, observation: nil, status: WorkerStatus(condition: condition, detail: nil, job: nil, reservation: nil),
                                                    kind: .linux, isDefault: false), limits: nil, now: { Date() }), width: 300, scheme: .dark)
        }
    }

    func testCoreStripsHandleTinyAndHugeMachines() {
        for (load, cores) in [(0.0, 1), (4.47, 10), (13.0, 10), (40.0, 64)] {
            _ = render(CoreStrip(reading: CoreLoad(load: load, cores: cores), tint: FleetPalette.taxiway), width: 300, scheme: .light)
        }
    }

    func testWorkerDetailRendersFromRealShapes() async throws {
        let store = try await loadedStore()
        XCTAssertEqual(store.worker("desk")?.status.condition, .running)
        _ = render(WorkerDetailView(store: store, workerID: "desk"), width: 900, scheme: .light)
        _ = render(WorkerDetailView(store: store, workerID: "laptop"), width: 560, scheme: .dark)
        _ = render(WorkerDetailView(store: store, workerID: "removed-elsewhere"), width: 560, scheme: .light)
    }

    func testWorkStripsAndOverviewRender() async throws {
        let store = try await loadedStore()
        _ = render(OperationStrip(store: store, operation: UIFixture.operation("aaaaaaaaaaaaaaaaaaaaaaaa")), width: 640, scheme: .light)
        _ = render(OperationStrip(store: store, operation: UIFixture.operation("cccccccccccccccccccccccc", status: "complete", exitCode: 4, finishedAt: "2026-11-01T22:07:00.000Z", machine: nil)), width: 420, scheme: .dark)
        _ = render(OperationStrip(store: store, operation: UIFixture.operation("dddddddddddddddddddddddd", status: "complete", exitCode: 2, outcome: "aborted", finishedAt: "2026-11-01T22:07:00.000Z")), width: 640, scheme: .light)
        for outcome in ["running", "passed", "failed", "timed-out", "cancelled", "aborted", "refused", "error"] {
            _ = render(OutcomeBadge(outcome: outcome), width: 140, scheme: .dark)
        }
        if let run = store.runs?.runs.first { _ = render(RunStrip(store: store, run: run), width: 640, scheme: .dark) }
        _ = render(OverviewView(store: store), width: 1100, scheme: .light)
        _ = render(NoWorkersView(store: store), width: 620, scheme: .dark)
    }

    /// Opt-in design review: writes offscreen renders as PNG files. No window is opened.
    func testWritesReviewImagesWhenAsked() async throws {
        guard let directory = ProcessInfo.processInfo.environment["FLEET_RENDER_DIR"] else { throw XCTSkip("Set FLEET_RENDER_DIR to write review images.") }
        let store = try await loadedStore()
        var workers = store.workers
        let available = WorkerItem(id: "studio", settings: nil, observation: decode(WorkerObservation.self, #"{"id":"studio","aliases":[],"observedAt":"2026-11-01T22:09:50.000Z","available":true,"reasons":[],"warnings":[],"health":{"complete":true,"os":"Darwin","model":"Mac13,1","cpuBrand":"Apple M1 Max","osVersion":"15.6","diskFreeBytes":43049885696,"memTotalBytes":34359738368,"memAvailableBytes":15249506304,"memPressureLevel":1,"cpuCount":10,"loadAverage":[1.44,1.82,1.97],"lock":{"state":"free"}}}"#),
                                   status: WorkerStatus(condition: .available, detail: nil, job: nil, reservation: nil), kind: .macStudio, isDefault: false)
        workers.append(available)
        let saved = ShipDesign.assign(Dictionary(uniqueKeysWithValues: workers.map { ($0.id, $0.kind) }), previous: nil)
        for i in workers.indices { workers[i].alternateShip = saved[workers[i].id].flatMap(ShipDesign.init(rawValue:)) }
        let capacities = HStack(alignment: .top, spacing: 16) {
            ForEach([19, 20, 0], id: \.self) { count in
                let observation = decode(WorkerObservation.self, #"""
                {"id":"laptop","aliases":[],"observedAt":"2026-11-01T22:09:50.000Z","available":\#(count == 19),
                 "reasons":[],"warnings":[],"pendingReportLimit":20,
                 "capacity":{"limit":12,"used":\#(count == 0 ? 12 : 1),"free":\#(count == 0 ? 0 : 11),"draining":false},
                 "assignments":[{"id":"slot","machineId":"laptop","fingerprint":"fixture","owner":"app","label":"Home test environment","kind":"external","createdAt":"now","state":"unverified","claim":{"mode":"shared"}}],
                 "health":{"complete":true,"model":"MacBookPro18,2","os":"Darwin","cpuBrand":"Apple M1 Max","cpuCount":10,"loadAverage":[1,2,3],"pendingArtifacts":\#(count),"lock":{"state":"free"}}}
                """#)
                let worker = WorkerItem(id: "laptop", settings: nil, observation: observation, status: WorkerStatus.derive(observation, reservations: [], operations: []), kind: .macStudio, isDefault: false)
                DeviceCard(worker: worker, limits: nil, now: Date.init).frame(width: count == 19 ? 290 : 340)
            }
        }
        let board = VStack(alignment: .leading, spacing: 16) {
            HStack(alignment: .top, spacing: 16) {
                ForEach(workers) { worker in
                    DeviceCard(worker: worker, limits: worker.settings?.limits, now: { Date(timeIntervalSince1970: 1_793_570_996) }).frame(width: 340)
                }
            }
            VStack(spacing: 6) {
                OperationStrip(store: store, operation: UIFixture.operation("aaaaaaaaaaaaaaaaaaaaaaaa"))
                if let run = store.runs?.runs.first { RunStrip(store: store, run: run) }
                OperationStrip(store: store, operation: UIFixture.operation("cccccccccccccccccccccccc", status: "complete", exitCode: 4, finishedAt: "2026-11-01T22:07:00.000Z", machine: nil))
                OperationStrip(store: store, operation: UIFixture.operation("dddddddddddddddddddddddd", status: "complete", exitCode: 1, outcome: "failed", finishedAt: "2026-11-01T22:07:00.000Z"))
                OperationStrip(store: store, operation: UIFixture.operation("eeeeeeeeeeeeeeeeeeeeeeee", status: "complete", exitCode: 2, outcome: "aborted", finishedAt: "2026-11-01T22:07:00.000Z"))
                OperationStrip(store: store, operation: UIFixture.operation("ffffffffffffffffffffffff", status: "complete", exitCode: 5, outcome: "error", finishedAt: "2026-11-01T22:07:00.000Z"))
            }
            .frame(width: 760)
        }
        func write<V: View>(_ view: V, _ name: String, scheme: ColorScheme) throws {
            let renderer = ImageRenderer(content: view.padding(24).background(Color(nsColor: .windowBackgroundColor))
                .environment(\.colorScheme, scheme).environment(\.fleetInlineScroll, true))
            renderer.scale = 2
            let image = try XCTUnwrap(renderer.cgImage)
            let url = URL(fileURLWithPath: directory).appendingPathComponent("\(name)-\(scheme == .light ? "light" : "dark").png")
            let destination = try XCTUnwrap(CGImageDestinationCreateWithURL(url as CFURL, "public.png" as CFString, 1, nil))
            CGImageDestinationAddImage(destination, image, nil)
            XCTAssertTrue(CGImageDestinationFinalize(destination))
        }
        for scheme in [ColorScheme.light, .dark] {
            try write(MacSetup(store: store, bundledCommand: URL(fileURLWithPath: "/fixture")).frame(width: 440), "setup", scheme: scheme)
            try write(NoPairingsView(found: false, configPath: "~/.agent-bridge/config", retry: {}).frame(width: 568), "pair", scheme: scheme)
            try write(board, "faceplates", scheme: scheme)
            try write(capacities, "capacity", scheme: scheme)
            try write(WorkerDetailView(store: store, workerID: "desk").frame(width: 980), "worker-detail", scheme: scheme)
            try write(OverviewView(store: store).frame(width: 920), "overview", scheme: scheme)
            try write(OverviewView(store: store).frame(width: 440), "narrow", scheme: scheme)
            try write(LocationSettings(store: store, preferences: store.preferences).frame(width: 600), "locations", scheme: scheme)
        }
    }

    func testSetupAndServiceStatesRender() async throws {
        let store = try await loadedStore()
        _ = render(ServiceDownView(store: store, problem: nil), width: 700, scheme: .light)
        _ = render(ServiceDownView(store: store, problem: "Another program owns The Fleet's socket."), width: 700, scheme: .dark)
        _ = render(OutdatedServiceBanner(), width: 700, scheme: .light)
        _ = render(NoPairingsView(found: false, configPath: "/tmp/config", retry: {}), width: 300, scheme: .dark)
        for scheme in [ColorScheme.light, .dark] {
            _ = try XCTUnwrap(render(MacSetup(store: store, bundledCommand: URL(fileURLWithPath: "/fixture")), width: 440, scheme: scheme))
            _ = try XCTUnwrap(render(NoPairingsView(found: true, configPath: "/tmp/config", retry: {}), width: 568, scheme: scheme))
        }
        _ = render(NoProjectsView(), width: 640, scheme: .light)
        _ = render(FleetHelpView(), width: 680, scheme: .dark)
        _ = render(LocationSettings(store: store, preferences: store.preferences).frame(height: 550), width: 600, scheme: .light)
        _ = render(LocationSettings(store: store, preferences: store.preferences).frame(height: 550), width: 600, scheme: .dark)
    }

    func testAppUpdateControlsRenderWithoutAServiceOrLiveFeed() {
        // XCTest has no app feed/key, so this draws the actual settings without
        // starting Sparkle, touching the service, or downloading an update.
        let updater = FleetAppUpdater()
        XCTAssertFalse(updater.canCheck)
        _ = render(AppUpdateSettings(updater: updater), width: 560, scheme: .light)
        _ = render(AppUpdateSettings(updater: updater), width: 560, scheme: .dark)
    }
}
