// Chart artwork for The Fleet. The dashboard clock belongs to the time
// labels alone, never to the chart or its ships. — GPT-6.3 Astra

import AppKit
import SwiftUI
import FleetKit

/// SwiftPM supplies the test and development resources. The signed app
/// carries the same artwork in Contents/Resources. — GPT-6.3 Astra
@MainActor
public enum ChartArt {
    private static let resources = Bundle.main.bundleURL.pathExtension == "app" ? Bundle.main : Bundle.module
    static let horizon = load("Horizon")
    static let ocean = resources.url(forResource: "Ocean", withExtension: "mp4")
    static let ships = load("Steamships")

    private static func load(_ name: String) -> NSImage? {
        resources.url(forResource: name, withExtension: "png").flatMap { NSImage(contentsOf: $0) }
    }

    public static var isComplete: Bool {
        ocean != nil && [horizon, ships].allSatisfy { $0?.isValid == true }
    }
}

/// One steampunk ship per computer. Persist names so a release can reorder
/// the sheet without changing anyone's ship. Keep cases in reading order
/// in tools/site-assets.sh. — GPT-6.3 Astra
enum ShipDesign: String, CaseIterable {
    case galleon, cutter, ironclad
    case crescent, dragon, sun, lighthouse, phoenix, nautilus, blossom, spade, tug
    case stars, trawler, longship, riverboat, kraken, angler, sunrise, icebreaker, coral
    case garden, carp, compass, ferry, raven, turtle, windmill, crown, trimaran

    /// The original hardware-based artwork for computers already registered
    /// when this Mac first sees the fleet. The hardware glyph stays independent.
    init(kind: DeviceKind) {
        switch kind {
        case .macMini, .iMac: self = .cutter
        case .linux, .macPro: self = .ironclad
        case .macBook, .macStudio, .mac: self = .galleon
        }
    }

    /// Draw only on a confirmed inventory change. New ships use every design
    /// before repeating, even when several arrive together via the CLI.
    static func assign(_ devices: [String: DeviceKind], previous: [String: String]?) -> [String: String] {
        var result = (previous ?? [:]).filter { devices[$0.key] != nil && Self(rawValue: $0.value) != nil }
        if previous == nil {
            // Preserve the old ID tie-break and spare designs on upgrade.
            let originals: [Self] = [.galleon, .cutter, .ironclad]
            let preferred = devices.mapValues { Self(kind: $0) }
            var spare = originals.filter { !preferred.values.contains($0) }
            var seen = Set<Self>()
            for id in preferred.keys.sorted() {
                guard let design = preferred[id] else { continue }
                if seen.insert(design).inserted { result[id] = design.rawValue }
                else if !spare.isEmpty { result[id] = spare.removeFirst().rawValue }
            }
        }
        var counts = Dictionary(grouping: result.values, by: { $0 }).mapValues(\.count)
        for id in devices.keys where result[id] == nil {
            let least = allCases.map { counts[$0.rawValue, default: 0] }.min() ?? 0
            let options = allCases.filter { counts[$0.rawValue, default: 0] == least }
            guard let chosen = options.randomElement() else { continue }
            result[id] = chosen.rawValue
            counts[chosen.rawValue, default: 0] += 1
        }
        return result
    }
}

struct ShipIcon: View {
    let worker: WorkerItem
    let size: Size

    enum Size: Int, CaseIterable {
        case sidebar = 40, settings = 64, card = 96, detail = 128
    }

    /// Filter the tiny rigging once, at actual sidebar, card and detail pixel
    /// sizes. Scaling the full strip in SwiftUI lost lines on 1× displays. — GPT-6.3 Astra
    private static var cache: [ShipDesign: NSImage] = [:]

    static func portrait(_ design: ShipDesign) -> NSImage? {
        if let image = cache[design] { return image }
        let columns = 6
        guard let sheet = ChartArt.ships?.cgImage(forProposedRect: nil, context: nil, hints: nil),
              sheet.width.isMultiple(of: columns),
              sheet.height == sheet.width / columns * (ShipDesign.allCases.count / columns),
              let index = ShipDesign.allCases.firstIndex(of: design) else { return nil }
        let side = sheet.width / columns
        let rect = CGRect(x: index % columns * side, y: index / columns * side, width: side, height: side)
        guard let crop = sheet.cropping(to: rect) else { return nil }
        let image = NSImage(size: NSSize(width: Size.card.rawValue, height: Size.card.rawValue))
        let widths = Set(Size.allCases.flatMap { [$0.rawValue, $0.rawValue * 2] })
        for pixels in widths.sorted() {
            guard let context = CGContext(data: nil, width: pixels, height: pixels,
                bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(),
                bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { continue }
            context.interpolationQuality = .high
            context.draw(crop, in: CGRect(x: 0, y: 0, width: pixels, height: pixels))
            guard let filtered = context.makeImage() else { continue }
            let rep = NSBitmapImageRep(cgImage: filtered)
            rep.size = image.size
            image.addRepresentation(rep)
        }
        guard image.isValid else { return nil }
        cache[design] = image
        return image
    }

    var body: some View {
        let side = CGFloat(size.rawValue)
        if let image = Self.portrait(worker.ship) {
            Image(nsImage: image).resizable().interpolation(.high)
                .frame(width: side, height: side)
                .accessibilityLabel(worker.kind.title)
        } else {
            DeviceGlyph(kind: worker.kind, size: side)
        }
    }
}

/// The open ocean extends behind the native toolbar and fades into the chart
/// under the first row of ships. The horizon is halfway down the original
/// painting. Crop the moving water with it so the reflection tracks the sun
/// at every window width. — GPT-6.3 Astra
struct FleetHorizon: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var onScreen = false

    var body: some View {
        GeometryReader { box in
            ZStack {
                Color(red: 0.025, green: 0.114, blue: 0.143)
                if let ocean = ChartArt.horizon {
                    Image(nsImage: ocean).resizable().interpolation(.high)
                        .scaledToFill()
                        .overlay(alignment: .bottom) {
                            if onScreen, !reduceMotion, let url = ChartArt.ocean {
                                OceanStrip(url: url)
                                    .frame(height: max(box.size.height, box.size.width / 3) / 2)
                            }
                        }
                        .frame(width: box.size.width, height: box.size.height)
                        .clipped()
                }
            }
        }
        .frame(height: 194)
        .onAppear { onScreen = true }
        .onDisappear { onScreen = false }
        // Fade the sky, still water and playback together. Masking each
        // layer separately makes the bottom of the banner too opaque.
        .compositingGroup()
        // End just inside the view. A gradient ending at the boundary can
        // leave its last rasterised row partly opaque on a 1× display.
        .mask(LinearGradient(stops: [.init(color: .black, location: 0.79),
                                     .init(color: .clear, location: 0.98)],
                             startPoint: .top, endPoint: .bottom))
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

/// A compass rose with alternating inked facets, like a printed portolan chart.
/// All marks are decorative and drawn only on layout or appearance changes. — GPT-6.3 Astra
struct CompassRose: View {
    var body: some View {
        Canvas { context, size in
            let r = min(size.width, size.height) / 2
            context.translateBy(x: size.width / 2, y: size.height / 2)
            let ink = GraphicsContext.Shading.foreground
            for radius in [0.69 * r, 0.77 * r] {
                context.stroke(Path(ellipseIn: CGRect(x: -radius, y: -radius, width: radius * 2, height: radius * 2)),
                               with: ink, lineWidth: max(0.7, r / 80))
            }
            for i in 0..<8 {
                let tip = CGPoint(x: 0, y: -r * (i.isMultiple(of: 2) ? 1 : 0.66))
                var ray = Path()
                ray.move(to: .zero)
                ray.addLine(to: CGPoint(x: -0.13 * r, y: -0.13 * r))
                ray.addLine(to: tip)
                ray.closeSubpath()
                context.fill(ray, with: ink)
                ray.move(to: tip)
                ray.addLine(to: CGPoint(x: 0.13 * r, y: -0.13 * r))
                context.stroke(ray, with: ink, lineWidth: max(0.6, r / 80))
                context.rotate(by: .degrees(45))
            }
        }
        .aspectRatio(1, contentMode: .fit)
        .accessibilityHidden(true)
        .allowsHitTesting(false)
    }
}

/// Chart lines sit behind the opaque cards, leaving labels and gauges clear. — GPT-6.3 Astra
struct ChartWater: View {
    @Environment(\.colorSchemeContrast) private var contrast

    var body: some View {
        FleetPalette.sea.overlay {
            if contrast == .standard {
                GeometryReader { box in
                    let width = box.size.width, height = box.size.height
                    let centre = CGPoint(x: width * 0.76, y: height * 0.76)
                    Canvas { context, size in
                        var lines = Path()
                        for x in stride(from: CGFloat(0), to: size.width, by: 48) {
                            lines.move(to: CGPoint(x: x, y: 0))
                            lines.addLine(to: CGPoint(x: x, y: size.height))
                        }
                        for y in stride(from: CGFloat(0), to: size.height, by: 48) {
                            lines.move(to: CGPoint(x: 0, y: y))
                            lines.addLine(to: CGPoint(x: size.width, y: y))
                        }
                        for i in 0..<16 {
                            let angle = CGFloat(i) * .pi / 8
                            let length = width + height
                            lines.move(to: centre)
                            lines.addLine(to: CGPoint(x: centre.x + cos(angle) * length, y: centre.y + sin(angle) * length))
                        }
                        context.stroke(lines, with: .color(FleetPalette.brass.opacity(0.105)), lineWidth: 0.65)
                    }
                    CompassRose().foregroundStyle(FleetPalette.brass.opacity(0.19))
                        .frame(width: min(172, width * 0.24, height * 0.33)).position(centre)
                }
                .clipped()
            }
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}
