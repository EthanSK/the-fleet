// Static illustrations for The Fleet. The dashboard clock belongs to the time
// labels alone, never to the chart or its ships. — GPT-6.3 Astra

import AppKit
import SwiftUI
import FleetKit

/// SwiftPM supplies the test and development resources. The signed app
/// carries the same two originals in Contents/Resources. — GPT-6.3 Astra
@MainActor
public enum ChartArt {
    static let horizon = load("Horizon")
    static let ships = load("Steamships")

    private static func load(_ name: String) -> NSImage? {
        let bundle = Bundle.main.bundleURL.pathExtension == "app" ? Bundle.main : Bundle.module
        return bundle.url(forResource: name, withExtension: "png").flatMap { NSImage(contentsOf: $0) }
    }

    public static var isComplete: Bool {
        [horizon, ships].allSatisfy { $0?.isValid == true }
    }
}

/// One steampunk ship per computer. The app and website share the same
/// three square illustrations, left to right in Steamships.png. — GPT-6.3 Astra
enum ShipDesign: Int, CaseIterable {
    case galleon, cutter, ironclad

    init(kind: DeviceKind) {
        switch kind {
        case .macMini, .iMac: self = .cutter
        case .linux, .macPro: self = .ironclad
        case .macBook, .macStudio, .mac: self = .galleon
        }
    }

    /// Reserve each hardware type's usual ship first. Matching computers can
    /// then use spare designs without taking another type's ship. Sorting by
    /// ID keeps the result independent of activity, list order and default.
    static func distinguish(_ workers: inout [WorkerItem]) {
        var spare = allCases.filter { design in !workers.contains { $0.ship == design } }
        guard !spare.isEmpty, workers.count > 1 else { return }
        var used = Set<Self>()
        for i in workers.indices.sorted(by: { workers[$0].id < workers[$1].id }) {
            if !used.insert(workers[i].ship).inserted {
                workers[i].alternateShip = spare.removeFirst()
                if spare.isEmpty { return }
            }
        }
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
    static let portraits: [ShipDesign: NSImage] = {
        guard let strip = ChartArt.ships?.cgImage(forProposedRect: nil, context: nil, hints: nil),
              strip.width == strip.height * ShipDesign.allCases.count else { return [:] }
        var cache: [ShipDesign: NSImage] = [:]
        let widths = Set(Size.allCases.flatMap { [$0.rawValue, $0.rawValue * 2] })
        for portrait in ShipDesign.allCases {
            let side = strip.height
            let rect = CGRect(x: portrait.rawValue * side, y: 0, width: side, height: side)
            guard let crop = strip.cropping(to: rect) else { continue }
            let image = NSImage(size: NSSize(width: Size.card.rawValue, height: Size.card.rawValue))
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
            if image.isValid { cache[portrait] = image }
        }
        return cache
    }()

    var body: some View {
        let side = CGFloat(size.rawValue)
        if let image = Self.portraits[worker.ship] {
            Image(nsImage: image).resizable().interpolation(.high)
                .frame(width: side, height: side)
                .accessibilityLabel(worker.kind.title)
        } else {
            DeviceGlyph(kind: worker.kind, size: side)
        }
    }
}

/// The open ocean extends behind the native toolbar and fades into the chart
/// under the first row of ships. Only the time labels need to tick. — GPT-6.3 Astra
struct FleetHorizon: View {
    var body: some View {
        GeometryReader { box in
            ZStack {
                Color(red: 0.025, green: 0.114, blue: 0.143)
                if let ocean = ChartArt.horizon {
                    Image(nsImage: ocean).resizable().interpolation(.high)
                        .scaledToFill()
                        .frame(width: box.size.width, height: box.size.height)
                        .clipped()
                }
            }
        }
        .frame(height: 194)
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
