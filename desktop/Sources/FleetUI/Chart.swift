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
    static let seals = load("ShipSeals")

    private static func load(_ name: String) -> NSImage? {
        let bundle = Bundle.main.bundleURL.pathExtension == "app" ? Bundle.main : Bundle.module
        return bundle.url(forResource: name, withExtension: "png").flatMap { NSImage(contentsOf: $0) }
    }

    public static var isComplete: Bool {
        [horizon, seals].allSatisfy { $0?.isValid == true }
    }
}

/// Pirate ship portraits use the reported or user-selected device kind,
/// never a private machine name. Keep the hardware symbol beside the model. — GPT-6.3 Astra
struct ShipSeal: View {
    let kind: DeviceKind
    let size: CGFloat

    /// The three centres on the engraved strip are slightly uneven. — GPT-6.3 Astra
    enum Portrait: Int, CaseIterable {
        case galleon = 371, cutter = 1082, frigate = 1795

        init(kind: DeviceKind) {
            switch kind {
            case .macMini, .iMac: self = .cutter
            case .linux, .macPro: self = .frigate
            case .macBook, .macStudio, .mac: self = .galleon
            }
        }
    }

    /// Filter the tiny rigging once, at actual sidebar, card and detail pixel
    /// sizes. Scaling the full strip in SwiftUI lost lines on 1× displays. — GPT-6.3 Astra
    static let portraits: [Portrait: NSImage] = {
        guard let strip = ChartArt.seals?.cgImage(forProposedRect: nil, context: nil, hints: nil) else { return [:] }
        var cache: [Portrait: NSImage] = [:]
        for portrait in Portrait.allCases {
            let rect = CGRect(x: portrait.rawValue - 321, y: 37, width: 642, height: 642)
            guard let crop = strip.cropping(to: rect) else { continue }
            let image = NSImage(size: NSSize(width: 56, height: 56))
            for pixels in [24, 48, 56, 84, 112, 168] {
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
        if let image = Self.portraits[Portrait(kind: kind)] {
            Image(nsImage: image).resizable().interpolation(.high)
                .frame(width: size, height: size)
                .clipShape(Circle())
                .accessibilityLabel(kind.title)
        } else {
            DeviceGlyph(kind: kind, size: size)
        }
    }
}

/// A split window can still draw a grey strip with SwiftUI's toolbar background
/// hidden. Make only the Overview window's title bar transparent. Keep the
/// native window name, drag area and controls. — GPT-6.3 Astra
struct OceanTitlebar: NSViewRepresentable {
    final class Anchor: NSView {
        private var original: (transparent: Bool, separator: NSTitlebarSeparatorStyle)?

        override func viewWillMove(toWindow newWindow: NSWindow?) {
            if let window, let original {
                window.titlebarAppearsTransparent = original.transparent
                window.titlebarSeparatorStyle = original.separator
                self.original = nil
            }
            super.viewWillMove(toWindow: newWindow)
        }

        override func viewDidMoveToWindow() {
            super.viewDidMoveToWindow()
            guard let window else { return }
            original = (window.titlebarAppearsTransparent, window.titlebarSeparatorStyle)
            window.titlebarAppearsTransparent = true
            window.titlebarSeparatorStyle = .none
        }
    }

    func makeNSView(context: Context) -> Anchor { Anchor() }
    func updateNSView(_ view: Anchor, context: Context) {}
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
        .mask(LinearGradient(stops: [.init(color: .black, location: 0.79),
                                     .init(color: .clear, location: 1)],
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
