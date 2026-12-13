// Nautical chart paper in daylight, deep ocean ink at night. Brass is for
// furniture and type. Green, blue, amber and red remain operational. — GPT-6.3 Astra

import SwiftUI
import AppKit
import FleetKit

public enum FleetPalette {
    static func dynamic(light: UInt32, dark: UInt32, lightAlpha: Double = 1, darkAlpha: Double = 1) -> Color {
        Color(nsColor: NSColor(name: nil) { appearance in
            let isDark = appearance.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua
            let value = isDark ? dark : light
            return NSColor(srgbRed: CGFloat((value >> 16) & 0xFF) / 255, green: CGFloat((value >> 8) & 0xFF) / 255,
                           blue: CGFloat(value & 0xFF) / 255, alpha: isDark ? darkAlpha : lightAlpha)
        })
    }

    static let sea = dynamic(light: 0xEEE8D9, dark: 0x071921)
    static let gold = Color(red: 0.94, green: 0.76, blue: 0.45)
    static let brass = dynamic(light: 0x80561B, dark: 0xEAC07A)
    static let ink = dynamic(light: 0x182F34, dark: 0xF7E9C9)
    static let sidebar = dynamic(light: 0xE4DAC5, dark: 0x0A2029)

    public static let cleared = dynamic(light: 0x006A50, dark: 0x5CDEB2)
    public static let taxiway = dynamic(light: 0x165E99, dark: 0x79C7FA)
    public static let hold = dynamic(light: 0x954900, dark: 0xFFB55F)
    public static let stop = dynamic(light: 0xBC3023, dark: 0xFF8479)
    public static let idle = dynamic(light: 0x546168, dark: 0xA3B6BA)

    static let plateTop = dynamic(light: 0xFFFCF1, dark: 0x14333D)
    static let plateBottom = dynamic(light: 0xF8F2E3, dark: 0x0E252F)
    static let plateEdge = dynamic(light: 0x89632D, dark: 0xD5AB66, lightAlpha: 0.36, darkAlpha: 0.35)
    static let plateHighlight = dynamic(light: 0xFFFFFF, dark: 0xF3D7A6, lightAlpha: 0.82, darkAlpha: 0.13)
    static let well = dynamic(light: 0xE8DECB, dark: 0x071C24)
    static let wellEdge = dynamic(light: 0x835C23, dark: 0xD5AB66, lightAlpha: 0.31, darkAlpha: 0.24)
    static let ledOff = dynamic(light: 0xD8D2BE, dark: 0x35505A)
    static let engraving = dynamic(light: 0x775221, dark: 0xE3C189)

    public static func color(for condition: WorkerCondition) -> Color {
        switch condition {
        case .available: return cleared
        case .running: return taxiway
        case .reserved, .busy, .full: return hold
        case .unavailable, .unreachable, .blocked: return stop
        case .checking, .dispatcher: return idle
        }
    }

    enum Lamp: Equatable { case cleared, taxiway, hold, stop, idle }

    /// A run's verdict is green or amber: failing tests are a valid result.
    /// Work that never reached a verdict (cancelled, aborted by a source
    /// change, refused) is grey. Red is kept for The Fleet's own errors.
    static func lamp(forOutcome outcome: String) -> Lamp {
        switch outcome {
        case "passed": return .cleared
        case "running": return .taxiway
        case "failed", "timed-out": return .hold
        case "error": return .stop
        default: return .idle
        }
    }

    public static func color(forOutcome outcome: String) -> Color {
        switch lamp(forOutcome: outcome) {
        case .cleared: return cleared
        case .taxiway: return taxiway
        case .hold: return hold
        case .stop: return stop
        case .idle: return idle
        }
    }

    public static func color(forPressure pressure: MemoryPressure?) -> Color {
        switch pressure {
        case .critical: return stop
        case .elevated: return hold
        default: return cleared
        }
    }
}

extension Font {
    /// Ship names and titles use the system serif. Numbers keep their fixed width. — GPT-6.3 Astra
    static func nameplate(_ size: CGFloat, weight: Font.Weight = .semibold) -> Font {
        .system(size: size, weight: weight, design: .serif)
    }

    static let eyebrow = Font.system(size: 10, weight: .semibold).width(.expanded)

    static func data(_ size: CGFloat = 12, weight: Font.Weight = .regular) -> Font {
        .system(size: size, weight: weight, design: .monospaced)
    }
}

/// Outcome names for finished runs and the live state of operations.
enum OutcomeText {
    static func title(_ outcome: String) -> String {
        switch outcome {
        case "passed": return "Passed"
        case "failed": return "Failed"
        case "timed-out": return "Timed out"
        case "cancelled": return "Cancelled"
        case "aborted": return "Aborted"
        case "refused": return "Refused"
        case "error": return "Error"
        case "running": return "Running"
        default: return outcome.capitalized
        }
    }

    /// What an outcome means, shown when hovering its badge.
    static func help(_ outcome: String) -> String? {
        switch outcome {
        case "failed": return "The job ran and its checks failed."
        case "timed-out": return "The job ran past its time limit."
        case "cancelled": return "Cancelled before it finished."
        case "aborted": return "Source changed before the job started, so nothing ran."
        case "refused": return "No ship accepted the job, so nothing ran."
        case "error": return "The Fleet couldn't run, verify or clean up this job."
        default: return nil
        }
    }

    /// An operation's outcome: the service's once it reports one, otherwise
    /// named from the exit code, as older services left it.
    static func outcome(running: Bool, reported: String?, exitCode: Int?) -> String {
        running ? "running" : (reported ?? outcome(forExitCode: exitCode))
    }

    /// The same mapping as the service's `outcomeForExitCode`, for a finished
    /// operation the service hasn't named.
    static func outcome(forExitCode code: Int?) -> String {
        switch code {
        case 0: return "passed"
        case 1: return "failed"
        case 6: return "timed-out"
        case 7: return "cancelled"
        case 3, 4: return "refused"
        default: return "error"
        }
    }

    /// A worker's recent job, named by its receipt when this Mac has one,
    /// otherwise as the service names the worker's reason. The worker's record
    /// alone can't tell a source-change abort from a failed upload, so anything
    /// it can't name stays an error.
    static func outcome(of job: RemoteJob, recorded: String?) -> String {
        if let recorded { return recorded }
        switch job.reason {
        case "completed": return ["0", "-", ""].contains(job.exitCode) ? "passed" : "failed"
        case "timeout": return "timed-out"
        case "cancelled", "disconnected": return "cancelled"
        default: return "error"
        }
    }

    /// The line under a finished operation: its exit code's meaning, or the
    /// outcome's own when the code alone would mislead, such as exit 2 for a
    /// source-change abort.
    static func meaning(of outcome: String, exitCode: Int?) -> String? {
        guard let exitCode else { return nil }
        return outcome == Self.outcome(forExitCode: exitCode) ? ExitMeaning.title(exitCode) : help(outcome)
    }
}
