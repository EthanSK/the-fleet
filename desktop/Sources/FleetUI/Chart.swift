// Static illustrations for The Fleet. The dashboard clock belongs to the time
// labels alone, never to the chart or its ships. — GPT-6.3 Astra

import AppKit
import SwiftUI
import FleetKit

/// SwiftPM supplies the test and development resources. The signed app
/// carries the same two originals in Contents/Resources. — GPT-6.3 Astra
@MainActor
public enum ChartArt {
    static let flagship = load("BlackFlag")
    static let seals = load("ShipSeals")

    private static func load(_ name: String) -> NSImage? {
        let bundle = Bundle.main.bundleURL.pathExtension == "app" ? Bundle.main : Bundle.module
        return bundle.url(forResource: name, withExtension: "png").flatMap { NSImage(contentsOf: $0) }
    }

    public static var isComplete: Bool {
        [flagship, seals].allSatisfy { $0?.isValid == true }
    }
}

/// Pirate ship portraits use the reported or user-selected device kind,
/// never a private machine name. Keep the hardware symbol beside the model. — GPT-6.3 Astra
struct ShipSeal: View {
    let kind: DeviceKind
    let size: CGFloat

    /// Centres and diameter, in pixels in the original engraved strip. — GPT-6.3 Astra
    private var centerX: CGFloat {
        switch kind {
        case .macMini, .iMac: return 1082
        case .linux, .macPro: return 1795
        case .macBook, .macStudio, .mac: return 371
        }
    }

    var body: some View {
        if let seals = ChartArt.seals {
            let scale = size / 642
            Image(nsImage: seals).resizable().interpolation(.high)
                .frame(width: 2172 * scale, height: 724 * scale)
                .offset(x: (1086 - centerX) * scale, y: 4 * scale)
                .frame(width: size, height: size)
                .clipShape(Circle())
                .accessibilityLabel(kind.title)
        } else {
            DeviceGlyph(kind: kind, size: size)
        }
    }
}

/// The right-hand engraving shrinks with the window. The title has a
/// solid ink backing even when it needs a second line. — GPT-6.3 Astra
struct FleetMasthead<Content: View>: View {
    @ViewBuilder let content: Content

    var body: some View {
        ViewThatFits(in: .horizontal) {
            content.fixedSize(horizontal: true, vertical: false).padding(.trailing, 286)
            content.padding(.trailing, 156)
        }
        .foregroundStyle(Color(red: 1, green: 0.94, blue: 0.79))
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.leading, 24)
        .padding(.trailing, 12)
        .padding(.vertical, 16)
        .frame(minHeight: 120, alignment: .leading)
        .background {
            let ink = Color(red: 0.025, green: 0.114, blue: 0.143)
            GeometryReader { box in
                let width = min(box.size.width * 0.66, box.size.height * 3)
                ZStack(alignment: .trailing) {
                    ink
                    if let ship = ChartArt.flagship {
                        Image(nsImage: ship).resizable().interpolation(.high)
                            .frame(width: width, height: width / 3)
                            .mask(LinearGradient(colors: [.clear, .black, .black, .black],
                                                 startPoint: .leading, endPoint: .trailing))
                            .mask {
                                if width < box.size.height * 3 {
                                    LinearGradient(stops: [.init(color: .clear, location: 0),
                                                           .init(color: .black, location: 0.09),
                                                           .init(color: .black, location: 0.87),
                                                           .init(color: .clear, location: 1)],
                                                   startPoint: .top, endPoint: .bottom)
                                } else {
                                    Color.black
                                }
                            }
                    }
                    LinearGradient(stops: [.init(color: ink, location: 0.45),
                                           .init(color: ink.opacity(0), location: 0.72)],
                                   startPoint: .leading, endPoint: .trailing)
                }
            }
            .accessibilityHidden(true)
        }
        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: 14, style: .continuous)
                .strokeBorder(FleetPalette.gold.opacity(0.56), lineWidth: 1)
        }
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
